import { suspension } from './kerbs.js'
import { startBooking } from './express.js'
import { journeyEstimate, sampleTraffic } from './journey.js'
import { couple, parked, dock, guide } from './artic.js'
import { fleet, trade, spec } from './fleet.js'
import { overlaps } from './traffic.js'
import { collide } from './sim.js'
import { advanceDay, post, recoveryCharge, money, borrow, repayLoan } from './career.js'
import { titleMenu } from './title.js'
import { snapshot, decode, restore } from './save.js'
import { trains } from './trains.js'
import { nearestPump, refuel, pumpAt } from './fuel.js'
import {
  garageAt,
  garageFor,
  nearestGarage,
  maintain,
  breakdown,
  towToGarage,
  unroadworthy,
} from './maintenance.js'
import * as T from 'three'
import { Climate, TOWN_RATE, ROAD_RATE } from './climate.js'
import { lighting } from './lighting.js'
import { streetLighting } from './streetlights.js'
import { rainfall } from './rain.js'
import { sky, clamp } from './art.js'
import { buildWorld } from './world.js'
import { truck, traffic, semiTrailer } from './vehicles.js'
import { control, matchRoad, locality, localRoads, liftAt, makeYards, wrap, route } from './map.js'
import { start, drive, resetTruck, Dispatch, wheelAngle } from './sim.js'
import { Sound } from './audio.js'
import { bind, interfaceUI } from './ui.js'
import { createCab } from './cab.js'

import { texture, canvas as paint } from './art.js'

const loading = document.getElementById('loading')
const progress = loading.querySelector('progress')
progress.value = 0.15
const canvas = document.querySelector('#game')
const renderer = new T.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
})
// Roll off sunlit highlights instead of clipping them, keeping the palette.
renderer.toneMapping = T.NeutralToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(54, 1, 0.09, 790)
const dome = sky(scene)
scene.fog = new T.FogExp2(0xd3e0e9, 0.00495)
const ambient = new T.HemisphereLight(0xeaf3ff, 0xbcb6aa, 1.51)
scene.add(ambient)
const sun = new T.DirectionalLight(0xffe8cb, 2.84)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, { left: -53, right: 53, top: 53, bottom: -53, near: 1, far: 225 })
sun.shadow.normalBias = 0.024
sun.shadow.bias = -0.00016
sun.shadow.radius = 1.75
scene.add(sun, sun.target)
const streets = streetLighting(),
  yards = makeYards(),
  world = buildWorld(scene, yards, undefined, streets.attach),
  fleetModels = [truck()],
  ai = traffic(scene, world.terrain, streets.attach)
let trailerMesh,
  lorry = fleetModels[0]
scene.add(lorry.root)
function syncTruck() {
  const next = (fleetModels[job.tier] ??= truck(spec(job)))
  if (next === lorry) return
  scene.remove(lorry.root)
  lorry = next
  streets.attach(lorry.root)
  scene.add(lorry.root)
  state.chassis = lorry.root
  pausedFrame = false
}
const p = start(),
  sound = new Sound(),
  keys = new Set()
function report(event, notice, receipt, intensity) {
  sound.play(event, intensity)
  if (event === 'paid' && receipt) {
    state.receipt = notice
    state.delivery = receipt
  }
  if (event === 'ticket') {
    state.ticket = notice
    state.ticketUntil = job.clock + 5
    return
  }
  if (notice) {
    state.notice = notice
    state.until = job.clock + (event === 'paid' ? 4 : 2.6)
  }
}
const weather = new Climate(),
  skyLight = lighting(scene, world, sun, ambient, dome, streets),
  rain = rainfall(scene)
control.set('Auto', p)
const job = new Dispatch(yards, report)
let navCache, trafficCache
function currentTraffic() {
  const time = ai.time()
  if (
    !trafficCache ||
    time < trafficCache.time ||
    time - trafficCache.time >= 0.8 ||
    Math.hypot(p.x - trafficCache.x, p.z - trafficCache.z) > 100
  ) {
    trafficCache = { time, x: p.x, z: p.z, observations: sampleTraffic(ai.cars) }
  }
  return trafficCache.observations
}
const state = {
  ai,
  p,
  job,
  sound,
  yards,
  terrain: world.terrain,
  world,
  chassis: lorry.root,
  weather,
  control,
  keys,
  liveTraffic: currentTraffic,
  nav: directions(null),
  cab: false,
  pause: '',
  until: 0,
}
const railView = trains(scene, world, sound)
streets.attach(scene)
function directions(stop = state.stop) {
  const target = stop ?? job.target
  if (!target)
    return { line: [], dist: 0, motorways: [], road: matchRoad(p.x, p.z, p.a, p.lift).r.label }
  // The player can spend minutes parked at traffic lights or loading bays.
  // Keep that route geometry until position, destination or road rules change.
  if (
    !navCache ||
    navCache.target !== target ||
    navCache.revision !== control.revision ||
    navCache.x !== p.x ||
    navCache.z !== p.z ||
    navCache.a !== p.a ||
    navCache.lift !== p.lift
  ) {
    navCache = {
      target,
      revision: control.revision,
      x: p.x,
      z: p.z,
      a: p.a,
      lift: p.lift,
      route: route(p.x, p.z, target, p.a, p.lift, true, true),
    }
  }
  const nav = navCache.route
  nav.stop = stop
  Object.assign(
    nav,
    journeyEstimate(nav.timing, weather, job.loaded ? job.weight : 0, spec(job).artic, {
      traffic: currentTraffic(),
    }),
  )
  if (job.free && !stop) startBooking(job, target, nav.seconds)
  return nav
}
const ui = interfaceUI(state, action)
progress.value = 0.3
await world.warm(p.x, p.z, (value) => (progress.value = 0.3 + 0.7 * value)).catch(console.warn)
progress.value = 1
loading.hidden = true
world.update(p.x, p.z)
const zone = new T.Mesh(
  new T.PlaneGeometry(18, 8),
  new T.MeshBasicMaterial({
    color: 0xffc42c,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: T.DoubleSide,
  }),
)
const marker = new T.Sprite(
  new T.SpriteMaterial({
    map: texture(
      paint(192, 216, (g) => {
        g.fillStyle = '#151e29'
        g.strokeStyle = '#ffd043'
        g.lineWidth = 8
        g.beginPath()
        g.roundRect(14, 8, 164, 154, 35)
        g.fill()
        g.stroke()
        g.fillStyle = '#ffd043'
        g.beginPath()
        g.moveTo(61, 176)
        g.lineTo(131, 176)
        g.lineTo(96, 208)
        g.fill()
        g.lineJoin = 'round'
        g.beginPath()
        for (const [x, y] of [
          [96, 33],
          [143, 58],
          [143, 111],
          [96, 138],
          [49, 111],
          [49, 58],
          [96, 33],
        ])
          g.lineTo(x, y)
        g.moveTo(49, 58)
        g.lineTo(96, 84)
        g.lineTo(143, 58)
        g.moveTo(96, 84)
        g.lineTo(96, 137)
        g.moveTo(72, 46)
        g.lineTo(119, 71)
        g.lineTo(119, 90)
        g.stroke()
      }),
    ),
    depthWrite: false,
    depthTest: false,
    fog: false,
  }),
)
marker.renderOrder = 30
const corners = new T.Group()
for (const s of [-1, 1])
  for (const t of [-1, 1]) {
    for (const k of [0, 1]) {
      const bar = new T.Mesh(
        new T.BoxGeometry(k ? 0.16 : 2, 0.095, k ? 2 : 0.16),
        new T.MeshBasicMaterial({ color: 0xffc127 }),
      )
      bar.position.set((k ? 9 : 8) * s, 0, (k ? 3 : 4) * t)
      corners.add(bar)
    }
  }
// Match the painted outline to the active rig's loading footprint.
for (const k of [-1, 1]) {
  const paint = new T.MeshBasicMaterial({ color: 0xffefbf })
  for (const side of [true, false]) {
    const edge = new T.Mesh(new T.BoxGeometry(side ? 0.18 : 18, 0.02, side ? 8 : 0.1), paint)
    edge.position.set(side ? 9 * k : 0, 0, side ? 0 : 4 * k)
    corners.add(edge)
  }
}
scene.add(marker, zone, corners)
const cabin = createCab(),
  walkers = world.walkers
ai.people = walkers.people
let head = 0,
  headPitch = 0
function resize() {
  renderer.setPixelRatio(
    Math.min(1.5, devicePixelRatio, Math.sqrt(2800000 / (innerWidth * innerHeight))),
  )
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  if (state.pause && state.pause !== 'title') {
    ui.modal(state.pause)
    draw(0)
  }
}
resize()
window.addEventListener('resize', resize)
let dragging = false,
  orbit = 0,
  tilt = 0,
  camHeading = p.a,
  lag = 0,
  navTimer = 0,
  signalAngle = 0
canvas.onpointerdown = (e) => {
  sound.start()
  dragging = true
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove = (e) => {
  if (state.pause) return
  if (state.cab) {
    if (dragging) {
      head = clamp(head + e.movementX * 0.0065, -1.92, 1.92)
      headPitch = clamp(headPitch - e.movementY * 0.004, -0.48, 0.48)
    } else if (e.pointerType === 'mouse') {
      const u = (e.clientX / innerWidth) * 2 - 1
      head = Math.sign(u) * clamp((Math.abs(u) - 0.29) / 0.69, 0, 1) * 1.62
      headPitch = 0
    }
  } else if (dragging) {
    orbit = clamp(orbit - e.movementX * 0.006, -Math.PI, Math.PI)
    tilt = clamp(tilt + e.movementY * 0.012, -1.4, 6)
  }
}
canvas.onlostpointercapture = () => {
  dragging = false
  head = headPitch = 0
}
canvas.ondblclick = () => (head = headPitch = 0)
function pause(mode) {
  keys.clear()
  dragging = false
  state.pause = mode
  if (mode) loading.hidden = true
  prev = performance.now()
  if (mode === 'title') {
    ui.modal('')
    title.open()
  } else {
    title.close()
    ui.modal(mode)
  }
  sound.update(p, state.cab, !!mode)
}
function compulsoryRecovery() {
  state.workshop = breakdown(p, job)
  state.stop = state.receipt = state.workshopNotice = null
  state.overhead = false
  state.until = state.ticketUntil = 0
  state.nav = directions()
  pause('recovery')
  setTimeout(() => {
    towToGarage(p, state.workshop.garage)
    state.nav = directions()
    camHeading = p.a
    head = headPitch = orbit = tilt = signalAngle = 0
    navTimer = 0
    pausedFrame = false
    pause('workshop')
  }, 3500)
}
function recover() {
  const blockers = [...ai.cars, ...ai.people]
  if (p.trailer && !p.trailer.coupled) blockers.push(p.trailer)
  if (resetTruck(p, blockers, world)) return true
  // A short cul-de-sac may have no clear slot. Try the closest depot approaches.
  const distance = (y) => Math.hypot(y.x - p.x, y.z - p.z)
  for (const yard of [...yards].sort((a, b) => distance(a) - distance(b))) {
    if (distance(yard) > 150) continue
    const test = { x: yard.x, z: yard.z, d: p.d, trailer: p.trailer }
    if (resetTruck(test, blockers, world)) {
      Object.assign(p, test)
      return true
    }
  }
  return false
}
function openBoard(from, initial = false, mapView) {
  const approach = route(p.x, p.z, from, p.a, p.lift, true, true)
  const traffic = currentTraffic()
  const estimate = journeyEstimate(approach.timing, weather, 0, spec(job).artic, { traffic })
  const travel = estimate.seconds
  state.board = job.board(from, weather, travel, {
    traffic,
    departureMinute: estimate.arrivalMinute,
    departureSeconds: travel,
  })
  state.board.distance = approach.dist
  state.board.travel = travel
  state.board.trafficDelay = estimate.trafficDelay
  state.board.initial = initial
  state.board.mapView = mapView
  state.board.preview =
    mapView && (!job.free || job.yardAt(p) !== from || Math.abs(p.v) > 0.45 || p.filling)
  pause('jobs')
}
function finishBoard() {
  state.board = null
  state.receipt = null
  state.until = 0
  state.stop = null
  state.nav = directions()
  pause('')
}
function action(key, choice) {
  const newGame = key === 'new-game'
  sound.start()
  if (state.pause === 'recovery') return
  if (state.pause === 'delivery') {
    if (state.deliverySettled && ['next-jobs', 'enter'].includes(key)) {
      state.delivery = null
      return openBoard(job.from)
    }
    return
  }
  if (state.pause === 'finance') {
    if (['escape', 'finance', 'o'].includes(key)) return pause(state.financeBack ?? 'menu')
    if (key === 'finance-loans' || key === 'finance-statement') {
      state.financeTab = key.slice(8)
      ui.modal('finance')
    } else if (key.startsWith('borrow-')) {
      const loan = borrow(job, Number(key.slice(7)))
      state.financeNotice = loan
        ? money(loan.amount) + ' credited. First repayment on Day ' + (job.career.day + 1) + '.'
        : 'This loan is outside your current credit limit.'
      if (loan) sound.play('paid')
      ui.modal('finance')
    } else if (key === 'pay-loan') {
      state.financeNotice =
        choice && repayLoan(job, choice.id, choice.amount)
          ? money(choice.amount) + ' repaid towards loan principal.'
          : 'Enter an amount within your available cash and remaining loan balance.'
      ui.modal('finance')
    }
    return
  }
  if (
    ['finance', 'o'].includes(key) &&
    ['', 'menu', 'map', 'dealer', 'workshop'].includes(state.pause) &&
    !job.failed
  ) {
    state.financeBack = state.pause
    state.financeTab = 'loans'
    state.financeNotice = null
    return pause('finance')
  }
  if (state.pause === 'workshop') {
    if (key === 'escape') {
      if (unroadworthy(p)) return
      state.workshop = null
      state.workshopNotice = null
      return pause('')
    }
    if (['repair-truck', 'service-truck', 'both-truck'].includes(key)) {
      if (maintain(p, job, key.split('-')[0], yards)) {
        state.workshopNotice =
          key === 'service-truck' ? 'Service complete.' : 'Repair complete. Roadworthy again.'
        if (!unroadworthy(p) && state.stop?.garage) state.stop = null
        state.nav = directions()
        navTimer = 0
        sound.play('paid')
        ui.modal('workshop')
      }
    }
    return
  }
  if (key === 'title' && state.pause === 'menu') return pause('title')
  if (state.pause === 'title') {
    if (key === 'resume' && state.started) return pause('')
    if (key === 'new-game') {
      if (!state.started) {
        state.started = true
        return openBoard(job.from, true)
      }
      choice = decode(fresh, state)
      key = 'restore'
    }
    if (key !== 'restore') return
  }
  if (job.failed) {
    if (key === 'enter') {
      recover()
      job.restart()
      if (spec(job).artic) p.trailer = parked(job.from)
      keys.clear()
      camHeading = p.a
      head = headPitch = orbit = tilt = 0
      navTimer = 0
      pause('')
      report('air', 'New contract • Collect at ' + job.from.name)
    }
    return
  }
  if (key === 'restore' && ['menu', 'title'].includes(state.pause)) {
    restore(state, choice)
    trafficCache = null
    state.receipt = state.delivery = null
    state.workshop = state.workshopNotice = null
    state.financeBack = state.financeNotice = null
    syncTruck()
    state.overhead = false
    state.started = true
    state.ticketUntil = 0
    camHeading = p.a
    head = headPitch = orbit = tilt = signalAngle = state.until = 0
    lag = 4.3
    navTimer = 0
    state.nav = directions()
    pausedFrame = false
    if (unroadworthy(p)) return compulsoryRecovery()
    if (newGame) return openBoard(job.from, true)
    if (state.pause === 'title') return pause('')
    pause('menu')
    document.querySelector('.dev-save p').textContent = 'Drive loaded. Press Resume when ready.'
    return
  }
  if (key === 'credit' && state.pause === 'menu') {
    post(job, 'developer', 100000)
    ui.modal('menu')
    return
  }
  if (key === 'inspect' && state.pause === 'map') {
    const { yard, view } = choice
    return openBoard(yard, false, view)
  }
  if (state.pause === 'jobs') {
    const board = state.board
    if (board.mapView && ['escape', 'm', 'k'].includes(key)) {
      state.returnView = board.mapView
      state.board = null
      return pause('map')
    }
    if (key === 'navigate' && board.mapView && job.free) {
      job.target = board.from
      return finishBoard()
    }
    if (board.preview) return
    const note = document.getElementById('board-note')
    if (key.startsWith('book-')) {
      if (!job.accept(p, state.board, Number(key.slice(5)))) {
        note.textContent = 'Move clear of the trailer bay, then press K to try again.'
        return
      }
      finishBoard()
      report('air', (job.deadline ? 'Express booked • ' : 'Booked • ') + job.to.name)
    } else if (key === 'empty') {
      if (p.trailer?.coupled) {
        const error = couple(p, job)
        if (error || p.trailer.coupled) {
          note.textContent = error || 'Release your trailer first.'
          return
        }
      }
      if (job.leave(p)) {
        finishBoard()
        report('air', 'Driving empty • M to find another depot')
      }
    } else if (['escape', 'k', 'm'].includes(key)) {
      if (state.board.initial) return action('empty')
      state.receipt = null
      state.board = null
      pause('')
    }
    return
  }
  if (
    (key === 'k' || (key === 'e' && job.free && !pumpAt(p) && p.fuel)) &&
    ['', 'menu', 'map'].includes(state.pause)
  ) {
    if (job.deadline) return report('', 'Express booked • Finish delivery first')
    if (job.loaded || job.wait || p.filling) return report('', 'Finish your current task first')
    const from = job.free ? job.yardAt(p) : job.from
    if (!from) return pause('map')
    if (job.free && Math.abs(p.v) > 0.45) return report('', 'Stop in the yard to view jobs')
    return openBoard(from)
  }
  if (key === 'waypoint' && job.free && state.pause === 'map') {
    job.target = choice === '' ? null : yards[Number(choice)]
    state.stop = null
    state.nav = directions()
    ui.modal('map')
    return
  }
  if (key === 'garage-route' && state.pause === 'map') {
    const garage = garageFor(yards[Number(choice)])
    if (!garage) return
    state.stop = garage
    state.nav = directions()
    ui.modal('map')
    return
  }
  if (key === 'depot' && state.pause === 'menu') {
    if (!job.startAt(p, yards[choice])) return
    state.stop = null
    camHeading = p.a
    head = headPitch = orbit = tilt = signalAngle = state.until = 0
    lag = 4.3
    state.nav = directions()
    navTimer = 0
    pause('')
    return
  }
  if (key === 'dealer' && state.pause === 'menu') return pause('dealer')
  if (state.pause === 'dealer') {
    if (['escape', 'menu'].includes(key)) return pause('menu')
    if (key === 'buy' && fleet[choice]) {
      const larger = { ...p, d: 4.1 + fleet[choice].extension / 2 }
      if (
        (!job.free && fleet[choice].artic && overlaps(larger, parked(job.from))) ||
        [...ai.cars, ...ai.people].some((b) => overlaps(larger, b)) ||
        world.obstaclesAt(p.x, p.z).some((b) => collide(larger, b))
      ) {
        document.querySelector('#deal-status').textContent =
          'Move clear of the pickup bay and other vehicles before trading.'
        return
      }
      if (trade(job, p, choice)) {
        syncTruck()
        sound.play('paid')
        pause('menu')
      }
    }
    return
  }
  if (key === 'i' && ['', 'menu', 'map'].includes(state.pause)) {
    if (job.wait || p.filling) return report('', 'Finish the current task first')
    const garage = garageAt(p, yards)
    if (garage) {
      if (Math.abs(p.v) > 0.05) return report('', 'Stop in the blue service bay')
      p.park = true
      state.workshop = { garage }
      state.workshopNotice = null
      return pause('workshop')
    }
    state.stop = state.stop?.garage ? null : nearestGarage(p, yards)?.garage || null
    state.nav = directions()
    navTimer = 0
    pause('')
    return report(
      '',
      state.stop ? 'HGV service • ' + state.stop.depot.name + ' • I to cancel' : 'Route resumed',
    )
  }
  if (key === 'conditions') {
    head = headPitch = 0
    pause('conditions')
    return
  }
  if (key.startsWith('set-')) {
    const [, setting, value] = key.split('-')
    if (setting === 'time') {
      weather.offset = (weather.offset + 1440 + Number(value) - weather.minutes) % 1440
    } else if (setting === 'traffic') {
      control.set(value, p)
      state.nav = directions()
      navTimer = 0
    } else weather[setting] = value
    state.until = 0
    weather.advance(0)
    pause('')
    return
  }
  if (key === 'escape' || key === 'menu') {
    pause(state.pause && key !== 'menu' ? '' : 'menu')
    return
  }
  if (key === 'm') {
    pause(state.pause === 'map' ? '' : 'map')
    return
  }
  if (key === 'r' && !job.wait) {
    const found = recover()
    camHeading = p.a
    navTimer = 0
    pause('')
    let notice = found ? 'Recovered to a clear lane' : 'No clear lane available'
    if (found && job.career) {
      const charge = recoveryCharge(job.earnings)
      job.career.recoveries++
      if (charge) {
        post(job, 'recovery', -charge)
        notice += ' • −' + money(charge)
      }
    }
    report('air', notice)
    return
  }
  if (state.pause) return
  keys.add(key)
  switch (key) {
    case 'n':
      state.stop = state.stop && !state.stop.garage ? null : nearestPump(p)
      state.nav = directions()
      report('', state.stop ? 'Diesel stop • ' + state.stop.r.name + ' • N to cancel' : 'Route resumed')
      break
    case 'p':
      refuel(p, job, report)
      if (p.filling) {
        state.stop = null
        navTimer = 0
      }
      break
    case 'q':
      head = headPitch = 0
      break
    case 'c':
      state.overhead = false
      state.cab = !state.cab
      head = headPitch = orbit = tilt = 0
      break
    case 'u': {
      if (job.free) {
        report('', 'Choose a job at a depot before coupling')
        break
      }
      const error = couple(p, job)
      if (error) report('', error)
      break
    }
    case 'y':
      if (p.trailer) {
        state.cab = false
        state.overhead = !state.overhead
      }
      break
    case 'e':
      if (pumpAt(p) || !p.fuel) {
        action('p')
        break
      }
      if (!job.interact(p))
        report('', guide(p, job) || 'Stop inside the marked bay to ' + (job.loaded ? 'unload' : 'load'))
      break
    case 'z':
    case 'x': {
      const dir = key === 'z' ? -1 : 1
      p.indicator = p.indicator === dir ? 0 : dir
      signalAngle = 0
      break
    }
    case 't':
      weather.skip()
      advanceDay(job, weather.dayNumber)
      break
    case 'g':
      weather.nextWeather()
      report('', 'Weather • ' + weather.mode)
      break
    case 'j':
      weather.nextWiper()
      report('', 'Wipers • ' + weather.wiper)
      break
    case 'l':
      weather.nextLights()
      report('', 'Headlights • ' + weather.lights)
      break
    case 'v':
      sound.muted = !sound.muted
      break
    case 'h':
      sound.pressHorn(job.tier)
      ai.honk(p)
      break
    case 'b':
      if (!job.wait && !p.filling) {
        p.park = !p.park
        sound.play('air')
      }
      break
    case 'f':
      p.cruise = p.cruise || p.v < 2 ? 0 : p.v
      if (!p.cruise) report('', p.v < 2 ? 'Accelerate to set cruise speed' : 'Cruise off')
      break
  }
}
window.addEventListener('keydown', (e) => {
  if (state.pause === 'title') {
    if (e.key === 'Escape' && !e.repeat) title.back()
    return
  }
  if (['SELECT', 'INPUT'].includes(e.target.tagName) && e.key !== 'Escape') return
  if (e.ctrlKey || e.altKey || e.metaKey) return
  const k = e.key.toLowerCase()
  if (k === ' ' || k.startsWith('arrow')) e.preventDefault()
  if (!e.repeat) action(k)
})
window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase()
  keys.delete(key)
  if (key === 'h') sound.releaseHorn()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !state.pause) pause('menu')
})
window.addEventListener('blur', () => {
  sound.releaseHorn(true)
  keys.clear()
  if (!state.pause && p.metres > 0.1) pause('menu')
})
function cameraView(dt, sin, cos) {
  if (state.cab) {
    orbit = T.MathUtils.damp(orbit, head, 13, dt)
    tilt = T.MathUtils.damp(tilt, headPitch, 13, dt)
  } else if (!dragging) {
    orbit = T.MathUtils.damp(orbit, 0, 5, dt)
    tilt = T.MathUtils.damp(tilt, 0, 5, dt)
  }
  camHeading += wrap(p.a - camHeading) * (1 - Math.exp(-dt * 6.5))
  const desired = state.cab ? 66 : 54 + Math.min(5, Math.abs(p.v) * 0.24)
  camera.fov = Math.max(
    desired,
    (2 * Math.atan((Math.tan((desired * Math.PI) / 360) * 0.96) / camera.aspect) * 180) / Math.PI,
  )
  camera.updateProjectionMatrix()
  if (state.cab) {
    const yaw = orbit - 0.052,
      pitch = -0.184 + Math.min(1, Math.abs(orbit)) * 0.103 + tilt + p.acc * 0.001
    camera.fov = Math.min(96, Math.max(69, (Math.atan(1.18 / camera.aspect) * 360) / Math.PI))
    camera.updateProjectionMatrix()
    const f = 3.21 + spec(job).extension / 2 + 0.045 * (1 - Math.cos(yaw)),
      l = 0.619 + 0.082 * Math.sin(yaw)
    // Share one vertical offset between the road view and the cab interior.
    const bobCycleMetres = 7.4
    state.cabBob = Math.sin((2 * Math.PI * p.metres) / bobCycleMetres) * 0.006
    camera.position
      .set(l, 2.49 + state.cabBob, -f)
      .applyQuaternion(lorry.root.quaternion)
      .add(lorry.root.position)
    camera.rotation.set(pitch, -yaw, p.steer * 0.005, 'YXZ')
    camera.quaternion.premultiply(lorry.root.quaternion)
    state.yaw = yaw
    state.pitch = pitch
  } else {
    const ca = camHeading + orbit - 0.31 / (1 + Math.abs(p.v) * 0.17)
    const high = !dragging && (p.v < 0 || yards.some((y) => y.inside(p.x, p.z, 3)))
    lag = T.MathUtils.damp(lag, high ? (p.v < -0.1 ? 6.3 : 4.3) : 0, 4, dt)
    // Rise above the warehouse roof as the back of the trailer approaches it.
    const shunting = p.trailer?.coupled ? clamp(lag / 4.3, 0, 1) : 0
    const range = p.trailer?.coupled ? 21 - 7 * shunting : 12.65 + spec(job).extension * 0.7
    camera.position.set(
      p.x - Math.sin(ca) * range,
      5.88 + tilt + lag + (p.trailer?.coupled ? 3 + 8 * shunting : 0),
      p.z + Math.cos(ca) * range,
    )
    camera.position.y += world.terrain.height(camera.position.x, camera.position.z) + (p.lift ?? 0)
    // Keep the chase camera below a passing soffit.
    for (const r of localRoads(camera.position.x, camera.position.z, 8)) {
      if (!r.profile) continue
      for (const e of r.parts) {
        const dx = camera.position.x - e.x,
          dz = camera.position.z - e.z
        const k = Math.max(0, Math.min(e.len, dx * e.dx + dz * e.dz))
        if (Math.hypot(dx - k * e.dx, dz - k * e.dz) > r.w + 5) continue
        const lift = liftAt(r, e.s + k)
        if (lift > p.lift + 4)
          camera.position.y = Math.min(
            camera.position.y,
            world.terrain.height(camera.position.x, camera.position.z) + lift - 1.25,
          )
      }
    }
    const ahead = (p.trailer?.coupled ? -3 : 2.15) - lag * 0.75
    camera.lookAt(p.x + sin * ahead, p.elevation + 2.66 - lag * 0.04, p.z - cos * ahead)
  }
  if (state.overhead && p.trailer && !state.cab) {
    const t = p.trailer
    const nearby = Math.hypot(t.x - p.x, t.z - p.z) < 24
    const a = nearby ? t.a : p.a
    const x = nearby ? (p.x + t.x) / 2 - 3.8 * Math.sin(a) : p.x
    const z = nearby ? (p.z + t.z) / 2 + 3.8 * Math.cos(a) : p.z
    camera.position.set(x, p.elevation + 32, z)
    camera.rotation.set(-Math.PI / 2, -a, 0, 'YXZ')
  }
  dome.position.copy(camera.position)
}
function draw(dt) {
  const sin = Math.sin(p.a),
    cos = Math.cos(p.a)
  const pose = world.terrain.vehiclePose(p)
  p.grade = pose.grade
  p.elevation = pose.y
  p.lights = weather.headlights
  ai.sync(p, weather)
  railView(ai.time(), p, state.cab, (state.cab ? p.a : camHeading) + orbit)
  world.signals(ai.time())
  rain.update(weather, p)
  walkers.sync(p, job.clock)

  sun.target.position.set(p.x + sin * 16, pose.y, p.z - cos * 16)

  const bump = suspension(p)
  lorry.root.position.set(p.x, pose.y + 0.015 + bump.y, p.z)
  lorry.root.rotation.set(pose.pitch + bump.pitch, -p.a, pose.roll + bump.roll, 'YXZ')
  lorry.update(
    dt,
    p.v,
    p.sideLoad / 3,
    p.acc,
    p.brake,
    p.blink,
    p.lights,
    weather.sweep,
    wheelAngle(p.steer, Math.abs(p.v)),
  )
  const t = p.trailer
  if (t && !trailerMesh) {
    trailerMesh = semiTrailer()
    streets.attach(trailerMesh.root)
    scene.add(trailerMesh.root)
  }
  if (trailerMesh) {
    const root = trailerMesh.root
    root.visible = !!t && Math.hypot(t.x - p.x, t.z - p.z) < 200
    if (root.visible) {
      const surface = world.terrain.vehiclePose(t, 5.35, 3.55)
      // Support the box at the fifth wheel and at its own tri-axle bogie.
      const front = t.coupled
        ? pose.y + bump.y - 1.25 * (pose.grade + bump.pitch)
        : surface.y + 5.35 * surface.grade
      const back = surface.y - 3.55 * surface.grade + (t.coupled ? bump.rear : 0)
      const grade = (front - back) / 8.9
      root.position.set(t.x, back + 3.55 * grade + 0.015, t.z)
      root.rotation.set(Math.atan(grade), -t.a, surface.roll + (t.coupled ? bump.lean : 0), 'YXZ')
      trailerMesh.update(t, p)
    }
  }
  const y = job.target ?? job.from,
    [bx, bz] = t ? y.pt(0, 24) : y.bay,
    d = Math.hypot(bx - p.x, bz - p.z)
  corners.visible = zone.visible = !job.free && d < 210
  const pad = d < 210 ? world.terrain.height(bx, bz) : 0
  corners.scale.set(t ? 4.6 / 18 : 1, 1, t ? 15.6 / 8 : 1)
  zone.scale.set(t ? 4.6 / 18 : 1, t ? 15.6 / 8 : 1, 1)
  corners.position.set(bx, pad + 0.085, bz)
  corners.rotation.y = -y.a + Math.PI / 2
  zone.position.set(bx, pad + 0.059, bz)
  zone.rotation.set(-Math.PI / 2, corners.rotation.y, 0, 'YXZ')
  zone.material.opacity = 0.29 + 0.08 * Math.sin(job.clock * 3)
  zone.material.color.set(job.inBay || (t && job.loaded && dock(t, y).ready) ? 0x46ec99 : 0xffc42c)
  const scale = clamp(d * 0.059, 1.5, 9)
  marker.position.set(bx, pad + 3.4 + 0.13 * Math.sin(job.clock * 2.7) + scale * 0.57, bz)
  marker.scale.set(scale, scale * 1.125, 1)
  marker.visible = !job.free && d < 185 && d > 10 && !job.inBay
  cameraView(dt, sin, cos)
  for (const child of lorry.root.children) if (child.isGroup || child.isMesh) child.visible = !state.cab
  skyLight.update(state, camera, ai.cars)
  skyLight.reflect(renderer, camera, state, [marker, zone, corners, rain.lines])
  renderer.render(scene, camera)
  skyLight.finish()
  if (state.cab) {
    for (const child of lorry.root.children) child.visible = true
    cabin.render(renderer, scene, state, state.yaw, state.pitch)
  }
  ui.render()
}
let prev = performance.now(),
  pausedFrame = false
function frame(now) {
  if (state.pause === 'title') {
    prev = now
    requestAnimationFrame(frame)
    return
  }
  const realSeconds = Math.max(0, (now - prev) / 1000)
  const dt = Math.min(realSeconds, 0.12)
  prev = now
  const ready = world.update(p.x, p.z)

  loading.hidden = ready || !!state.pause
  if (!ready) {
    progress.value = world.stream.progress
    loading.querySelector('span').textContent = world.stream.failed
      ? 'Retrying map download…'
      : 'Loading Roads...'
    requestAnimationFrame(frame)
    return
  }
  if (!state.pause) {
    const surface = matchRoad(p.x, p.z, p.a, p.lift)
    const open = surface.r.motor || (!surface.outside && locality(p.x, p.z) === 'Warwickshire')
    weather.advance(realSeconds, open ? ROAD_RATE : TOWN_RATE)
    advanceDay(job, weather.dayNumber)
    const revision = control.revision
    control.advance(realSeconds, p, weather)
    if (revision !== control.revision) navTimer = 0
    weather.wipe(dt)
    if (weather.swish && state.cab) sound.play('swish')
    const target = job.target
    for (let left = dt; left > 0; left -= 1 / 60) {
      const step = Math.min(left, 1 / 60),
        a = p.a
      job.update(step, p)
      if (state.delivery) {
        state.deliveryStarted = null
        state.deliverySettled = false
        pause('delivery')
        break
      }
      drive(step, p, keys, job, world, ai, report, weather)
      if (unroadworthy(p)) {
        compulsoryRecovery()
        break
      }
      if (job.failed) {
        pause('failed')
        break
      }
      walkers.update(step, p, ai.cars)
      const impatient = ai.update(step, p, ai.people, weather, world)
      if (impatient) sound.trafficHorn(impatient, p, state.cab)
      if (p.indicator) {
        signalAngle += wrap(p.a - a) * p.indicator
        if (signalAngle > 0.56 && Math.abs(p.steer) < 0.13) p.indicator = 0
      }
    }
    if ((navTimer -= dt) <= 0 || job.target !== target) {
      state.nav = directions()
      navTimer = 0.12
    }
    sound.update(
      p,
      state.cab,
      !!state.pause,
      weather,
      ai.cars,
      job.tier,
      (state.cab ? p.a : camHeading) + orbit,
    )
    draw(dt)
  } else if (!pausedFrame) draw(0)
  pausedFrame = !!state.pause
  requestAnimationFrame(frame)
}
const fresh = snapshot(state)
const title = titleMenu(state, action, bind)
pause('title')
requestAnimationFrame(frame)
