import { foulsCrossing, gateBlocks } from './railway.js'
import { fuelStep } from './fuel.js'
import { restriction } from './control.js'
import { laneOffset } from './motorways.js'
import { mph, truckLimit, signalState } from './rules.js'
import { overlaps } from './traffic.js'
import { spawn, width, height, along, liftAt, matchRoad, nearest, distance, wrap, route } from './map.js'
const clamp = (v, l, h) => Math.max(l, Math.min(h, v))
const toward = (v, t, d) => v + clamp(t - v, -d, d)
export function start() {
  const [x, z, a] = spawn
  return {
    x,
    z,
    a,
    v: 0,
    grade: 0,
    elevation: 0,
    engineLoad: 0,
    steer: 0,
    steerRate: 0,
    sideLoad: 0,
    limit: 30,
    acc: 0,
    gripLimited: false,
    brake: false,
    park: false,
    cruise: 0,
    rev: 0,
    gear: 1,
    rpm: 620,
    lights: false,
    indicator: 0,
    blink: 0,
    metres: 0,
    fuel: 100,
    filling: false,
  }
}
const items = [
  ['Palletised goods', 6.4],
  ['Timber packs', 8.2],
  ['Fresh produce', 4.5],
  ['Machine parts', 9.7],
  ['Parcel cages', 2.8],
  ['Ceramic tiles', 7.6],
]
const fullPayload = Math.max(...items.map(([, tonnes]) => tonnes))
export class Dispatch {
  constructor(yards, report, random = Math.random) {
    Object.assign(this, { yards, report, random, earnings: 0, count: 0, clock: 0 })
    this.assign(yards[0])
  }
  assign(from, preferred) {
    // Round-robin towns so Coventry's larger yard pool never crowds out
    // regional offers. Keep a shorter alternative available on each board.
    const pools = new Map()
    const take = (a) => a.splice(Math.floor(this.random() * a.length), 1)[0]
    for (const yard of this.yards) {
      if (yard === from) continue
      if (!pools.has(yard.town)) pools.set(yard.town, [])
      pools.get(yard.town).push(yard)
    }
    const local = pools.get(from.town) ?? []
    pools.delete(from.town)
    this.offer = 0
    this.offers = []
    const opening = from === this.yards[0]
    const localFirst = !opening && this.random() < 0.2
    if (localFirst && local.length) this.offers.push(take(local))
    while (pools.size) {
      const towns = [...pools.keys()]
      while (towns.length) {
        const town = take(towns),
          pool = pools.get(town)
        this.offers.push(take(pool))
        if (!pool.length) pools.delete(town)
        if (this.offers.length === 1 && local.length) {
          const city = opening ? local.findIndex((y) => y.name === 'Corporation Street Stores') : -1
          this.offers.push(city < 0 ? take(local) : local.splice(city, 1)[0])
        }
      }
      if (local.length) this.offers.push(take(local))
    }
    while (local.length) this.offers.push(take(local))
    if (preferred) this.offer = this.offers.indexOf(preferred)
    this.select(from)
  }
  startAt(p, yard) {
    if (this.failed || !this.yards.includes(yard)) return false
    const local = this.yards.filter((y) => y !== yard && y.town === yard.town)
    local.sort((a, b) => distance(yard.bay, a.bay) - distance(yard.bay, b.bay))
    this.assign(yard, local[0])
    // Keep the session totals and fuel. Face the road with the brake set until loading.
    Object.assign(p, start(), {
      x: yard.bay[0],
      z: yard.bay[1],
      a: wrap(yard.a - (yard.side * Math.PI) / 2),
      metres: p.metres,
      fuel: p.fuel,
      park: true,
      lift: 0,
      strain: 0,
      lowRange: false,
      unstable: false,
      motorWarning: null,
      signal: null,
      lastLight: null,
    })
    this.update(0, p)
    return true
  }
  fail(p) {
    if (this.failed) return
    this.penalty = 250
    this.earnings -= this.penalty
    this.loaded = false
    this.wait = 0
    this.failed = true
    this.stage = 'cancelled'
    p.v = p.cruise = p.acc = 0
    p.gripLimited = false
    p.park = true
    this.report('bump')
  }
  restart() {
    if (!this.failed) return
    this.failed = false
    this.assign(this.to)
  }
  next(town) {
    if (this.failed || this.loaded || this.wait) return
    // Featured runs use ordinary depots and the same route planner.
    // The driver travels to the collection yard, with no teleport.
    if (town === 'M6' || town === 'M69') {
      const [from, to] =
        town === 'M6'
          ? ['Binley Exchange', 'Rugby · Brownsover']
          : ['St James Freight', 'Hinckley · Rugby Rd']
      const depot = (name) => this.yards.find((y) => y.name === name)
      if (depot(from) && depot(to)) this.assign(depot(from), depot(to))
      return
    }
    for (let i = 1; i <= this.offers.length; i++) {
      const index = (this.offer + i) % this.offers.length
      if (!town || this.offers[index].town === town) {
        this.offer = index
        break
      }
    }
    this.select(this.from)
  }
  select(from) {
    const to = this.offers[this.offer]
    const [cargo, weight] = items[(this.count + this.offer) % items.length]
    const planned = route(from.x, from.z, to, undefined, undefined, false)
    this.via = planned.motorways
    const metres = planned.dist + 22
    Object.assign(this, {
      from,
      to,
      metres,
      cargo,
      weight,
      pay: Math.round(70 + metres * 0.19 + weight * 7),
      loaded: false,
      wait: 0,
      damage: 0,
      inBay: false,
      stage: 'pickup',
      target: from,
    })
  }
  interact(p) {
    if (this.failed || !this.inBay || this.wait || Math.abs(p.v) > 0.45) return false
    this.wait = 2.4
    p.v = p.acc = p.cruise = 0
    p.park = true
    this.report('handling')
    return true
  }
  update(dt, p) {
    if (this.failed) return
    this.clock += dt
    const [u, v] = this.target.local(p.x, p.z)
    this.inBay = Math.abs(u) < 9.1 && Math.abs(v - 22) < 4.6
    if (!this.wait) return
    this.wait = Math.max(0, this.wait - dt)
    if (this.wait) return
    p.park = false
    if (!this.loaded) {
      this.loaded = true
      this.stage = 'delivery'
      this.target = this.to
      this.report('loaded', 'Loaded • Deliver to ' + this.to.name)
    } else {
      const amount = Math.round(this.pay * (1 - this.damage / 100))
      this.count++
      this.earnings += amount
      const last = this.to
      this.assign(last)
      this.report('paid', 'Delivered  +£' + amount + '   •   New load ready here')
    }
    this.inBay = false
  }
}
export function resetTruck(p, traffic, world) {
  const { r, s, side } = matchRoad(p.x, p.z, p.a, p.lift)
  const rev = !r.oneway && side > 0
  for (const offset of [0, 12, -12, 24, -24, 36, -36, 48, -48]) {
    const slot = clamp(s + offset, Math.min(5, r.len / 2), Math.max(r.len / 2, r.len - 5))
    const [x, z, a] = along(
      r,
      slot,
      r.motor
        ? laneOffset(r, restriction(r, slot)?.closed === 0 ? 1 : 0)
        : r.oneway
          ? r.ring
            ? r.w * 0.46
            : 0
          : r.w * (rev ? 0.5 : -0.5),
    )
    if (foulsCrossing({ x, z }, 5)) continue
    const lift = liftAt(r, slot)
    if (traffic.some((b) => overlaps({ x, z, a, lift }, b, 0.65))) continue
    if (world?.obstaclesAt(x, z).some((b) => collide({ x, z, a, lift }, b))) continue
    Object.assign(p, {
      x,
      z,
      lift,
      a: a + (rev ? Math.PI : 0),
      v: 0,
      steer: 0,
      steerRate: 0,
      sideLoad: 0,
      strain: 0,
      cruise: 0,
      park: false,
      acc: 0,
      gripLimited: false,
    })
    return true
  }
  return false
}
export function collide(p, b) {
  if (b.pier && p.lift > 0.5) return false
  if (Math.abs((p.lift ?? 0) - (b.lift ?? 0)) > 3.8) return false
  const dx = p.x - b.x,
    dz = p.z - b.z
  if (dx * dx + dz * dz > (b.r + 4.22) ** 2) return false
  const s = Math.sin(p.a),
    c = Math.cos(p.a)
  for (const l of [-2.91, -1.46, 0, 1.46, 2.91]) {
    const x = dx + l * s,
      z = dz - l * c
    const u = Math.max(0, Math.abs(x * b.c - z * b.s) - b.w),
      v = Math.max(0, Math.abs(x * b.s + z * b.c) - b.d)
    if (u * u + v * v < 1.27) return true
  }
  return false
}
// Blend the existing dry response with the forces available on saturated tarmac.
// Curvature is in 1/m. All three acceleration limits are in m/s².
function tyreResponse(speed, steer, weight, wet, braking, throttle) {
  const curve = Math.tan(steer * (0.72 / (1 + speed ** 2 * 0.0075))) / 5.24
  const brakes = 8 / (1 + weight * 0.022)
  // Net wheel power in W, with an 8.3 t tare and a low-speed torque limit.
  const mass = 8300 + 1000 * weight
  const engine = Math.min(
    (2.68 - speed * 0.085) / (1 + weight * 0.051),
    180000 / (mass * Math.max(1, speed)),
  )

  const load = clamp(weight / fullPayload, 0, 1)
  const maxGrip = brakes * (1 - wet * (0.38 + 0.12 * load))
  const corner = speed * speed * Math.abs(curve)
  // Reserve some lateral force under hard braking. The remaining grip determines
  // how tightly the lorry can turn without running wide.
  const lateralLimit = (5.7 - 1.55 * load) * (1 - 0.4 * wet)
  const reserve = Math.min(corner, 0.55 * lateralLimit)
  const brakeForce = braking * maxGrip * Math.sqrt(1 - (reserve / lateralLimit) ** 2)
  const longitudinal = braking ? brakeForce : throttle ? engine : 0
  const available = lateralLimit * Math.sqrt(Math.max(0.07, 1 - (longitudinal / maxGrip) ** 2))
  const slip = Math.max(0, corner - available)
  const actual = Math.min(available, corner)
  return {
    curve: curve * (corner ? actual / corner : 1),
    decel: brakeForce,
    accel: engine * (1 - 0.1 * wet),
    lateral: actual * Math.sign(steer),
    demand: corner,
    scrub: Math.min(4, slip * 0.36 + actual * actual * 0.021),
    limited: speed > 3 && (slip > 0.15 || (braking === 1 && wet > 0.4)),
  }
}
export function drive(dt, p, keys, job, world, ai, report, weather) {
  if (job.failed) return
  const forward = keys.has('w') || keys.has('arrowup'),
    back = keys.has('s') || keys.has('arrowdown')
  const steering =
    Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'))
  const speed = Math.abs(p.v),
    was = p.v,
    prevGear = p.gear
  const road = matchRoad(p.x, p.z, p.a, p.lift),
    rev = !road.r.oneway && Math.cos(p.a - road.e.a) < 0,
    off = road.d > road.r.w + 2.4 && !job.yards.some((y) => y.inside(p.x, p.z))
  if (!off) {
    p.limit = truckLimit(road.r, rev)
    p.posted = road.r.limits[+rev]
    const control = restriction(road.r, road.s)
    if (control) {
      p.posted = Math.min(p.posted, control.limit)
      p.limit = Math.min(p.limit, p.posted)
    }
  }
  p.motorWarning = null
  if (road.r.motor && !off) {
    const index = Math.round((road.side - laneOffset(road.r)) / 3.65)
    if (Math.cos(p.a - road.e.a) < 0) p.motorWarning = 'Wrong way • Stop and recover'
    else if (road.r.control && road.s >= road.r.control.warning - 250 && road.s < road.r.control.end) {
      const e = road.r.control
      const gap = e.start - road.s
      if (index === e.lane)
        p.motorWarning =
          (gap <= 0
            ? 'RED X • Lane closed'
            : e.type + ' • Lane ' + (index + 1) + ' closes in ' + Math.ceil(gap / 10) * 10 + ' m') +
          ' • Move ' +
          (index === 0 ? 'right' : 'left') +
          ' when clear'
      else if (speed > p.limit * mph + 0.2) p.motorWarning = 'Above ' + p.limit + ' mph limit'
      else p.motorWarning = e.type + ' • Lane ' + (e.lane + 1) + (gap > 0 ? ' closes ahead' : ' closed')
    } else if (road.r.mainline && road.r.lanes >= 3 && index >= road.r.lanes - 1)
      p.motorWarning = 'Lorry restricted • Move left when clear'
    else if (road.r.merge && road.r.len - road.s < 180)
      p.motorWarning = 'Joining motorway • Give way to traffic'
  }
  p.signal = null
  for (const c of road.r.controls)
    if (c.rev === rev && c.kind === 'signal' && !off) {
      const gap = (c.s - road.s) * (rev ? -1 : 1) - 4.08
      if (gap < -1 || gap > 55) continue
      const light = signalState(c, ai.time?.() ?? job.clock ?? 0)
      p.signal = { light, gap }
      if (
        p.v > 0 &&
        gap >= 0 &&
        gap < p.v * dt &&
        ['red', 'ready'].includes(light) &&
        p.lastLight !== c
      ) {
        p.lastLight = c
        report('bump', 'Red light • Stop behind the line')
      } else if (gap > 8 && p.lastLight === c) p.lastLight = null
      break
    }
  // Keyboard input turns the steering wheel at a finite rate. Initial
  // take-up gives small corrections, then sustained input winds on lock.
  const rate = steering ? 1.04 / (1 + 0.038 * speed) : 1.45
  p.steerRate = toward(p.steerRate ?? 0, steering ? steering * rate : 0, dt * (steering ? 4 : 7))
  p.steer = steering ? clamp(p.steer + p.steerRate * dt, -1, 1) : toward(p.steer, 0, rate * dt)

  const brake = keys.has(' ') || p.park || job.wait > 0
  const weight = job.loaded ? job.weight : 0
  const slowing = (forward && p.v < -0.05) || (back && p.v > 0.05)
  if (!back || p.v > 0.05) p.rev = 0
  else p.rev += dt
  if (brake || back || off) p.cruise = 0
  const gas = p.fuel > 0 && (forward || p.cruise > 0)
  const tyres = tyreResponse(
    speed,
    p.steer,
    weight,
    weather?.wet ?? 0,
    brake ? 1 : slowing ? 0.7 : 0,
    gas && (!p.cruise || p.v < p.cruise),
  )
  p.gripLimited = tyres.limited
  p.sideLoad += (tyres.lateral - p.sideLoad) * (1 - Math.exp(-dt * 4.8))
  p.unstable = speed > 7 && tyres.demand > 4.8 - weight * 0.12
  p.strain = Math.max(0, (p.strain ?? 0) + dt * (p.unstable ? 1 : -2))
  if (p.strain > 0.72) {
    p.strain = 0
    p.cruise = 0
    if (job.loaded) {
      job.damage = Math.min(75, (job.damage ?? 0) + Math.ceil(1 + weight * 0.3))
      report('bump', 'Load shifted • Cargo ' + (100 - job.damage) + '% intact')
    }
  }
  p.brake = !!(brake || slowing)
  const pose = world.terrain?.vehiclePose?.(p) ?? world.terrain?.pose(p.x, p.z, p.a)
  p.grade = pose?.grade ?? 0
  p.elevation = pose?.y ?? 0
  const pitch = Math.atan(p.grade)
  // Resolve gravity along the road. Mass cancels for gravity, but not
  // for the power-limited driveline, engine drag or service brakes.
  const gravity = -9.81 * Math.sin(pitch)
  const reverse = p.fuel > 0 && back && p.rev > 0.34
  // A steep descent can outrun the retarder, especially at maximum payload.
  const cruiseRequest = (p.cruise - p.v) * 3 - gravity
  const demand = gas
    ? p.cruise
      ? clamp(cruiseRequest, 0, tyres.accel)
      : tyres.accel
    : reverse
      ? -Math.min(1.65, tyres.accel)
      : 0
  p.engineLoad = 0
  if (p.brake) {
    p.v = toward(was + gravity * dt, 0, tyres.decel * dt)
  } else if (gas || reverse) {
    p.engineLoad = Math.abs(demand) / Math.max(0.1, tyres.accel)
    if (p.engineLoad > 0) p.engineLoad *= 1 + weight * 0.03 + clamp(-Math.sign(demand) * gravity, 0, 1)
    // Cruise can cut power or use engine braking on a descent.
    const drag = p.cruise ? clamp(-cruiseRequest, 0, 0.55 / (1 + weight * 0.08)) : 0
    p.v = clamp(was + dt * (gravity + demand - drag), -4.5, 56 * mph)
  } else if (was !== 0) {
    const drag = 0.12 + ((0.21 + speed * 0.024) * 8300) / (8300 + weight * 1000)
    const coast = toward(was + gravity * dt, 0, dt * drag)
    // Automatic hill hold once stopped, including the reverse selection delay.
    p.v = was * coast > 0 ? coast : 0
  }
  if (speed > 3) p.v = toward(p.v, 0, tyres.scrub * dt)
  if (off && Math.abs(p.v) > 4) p.v = toward(p.v, 0, dt * 5)
  if (p.v === 0 && was !== 0 && p.brake) report('air')
  p.acc = (p.v - was) / dt
  const old = [p.x, p.z, p.a],
    run = p.v * Math.cos(pitch) * dt,
    da = run * tyres.curve
  // Integrate about the rear axle to preserve the front overhang on tight turns.
  p.x += Math.sin(p.a) * run + 2.5 * (Math.sin(p.a + da) - Math.sin(p.a))
  p.z -= Math.cos(p.a) * run + 2.5 * (Math.cos(p.a + da) - Math.cos(p.a))
  p.a = wrap(p.a + da)
  if (Math.abs(p.v) > 0.001) {
    const next = matchRoad(p.x, p.z, p.a, p.lift ?? 0)
    const hit =
      gateBlocks(p.x, p.z, old[0], old[1]) ||
      ((p.lift ?? 0) > 0.35 && (next.outside || next.d > next.r.w + 0.58)) ||
      (next.d > next.r.w + 2.6 &&
        !job.yards.some((y) => y.inside(p.x, p.z, 4)) &&
        world.submerged?.(p.x, p.z)) ||
      (world.obstaclesAt?.(p.x, p.z) ?? world.solids).some((b) => collide(p, b)) ||
      ai.cars.some((c) => overlaps(p, c))
    if (!hit && ai.people?.some((b) => overlaps(p, b))) {
      job.fail(p)
      return
    }
    if (hit || p.x < 0 || p.x > width || p.z < 0 || p.z > height) {
      ;[p.x, p.z, p.a] = old
      if (speed > 1.4) {
        const loss = Math.min(12, Math.ceil(speed * 0.8))
        if (job.loaded) job.damage = Math.min(75, job.damage + loss)
        report(
          'bump',
          job.loaded ? 'Cargo condition  ' + (100 - job.damage) + '%' : 'Impact • Check your clearance',
        )
      }
      p.v = p.cruise = p.acc = 0
      p.gripLimited = false
    }
  }
  p.metres += Math.abs(p.v) * dt
  fuelStep(p, job, dt, report)
  const climb = clamp((-gravity * weight) / fullPayload, 0, 1) * p.engineLoad
  // Hold a lower gear under load. Hysteresis prevents hunting at a crest.
  p.lowRange = p.v > 6 && climb > (p.lowRange ? 0.38 : 0.68)
  p.gear = p.v < -0.05 ? -1 : 1 + [2.9, 5.2, 8.1, 11.5, 15, 19].filter((x) => p.v > x).length
  if (p.lowRange) p.gear--
  const rpm =
    620 +
    (speed - [0, 0, 2, 4, 6.6, 10, 13.4, 17][Math.max(1, p.gear)]) * (p.gear <= 1 ? 326 : 231) +
    p.engineLoad * 210
  p.rpm = toward(p.rpm, !p.fuel || p.filling ? 0 : Math.min(2580, rpm), dt * 2100)
  if (prevGear !== p.gear && p.gear > 1) report('shift')
  const blink = job.clock % 0.72 < 0.36 ? p.indicator : 0
  if (blink !== p.blink && p.indicator) report('tick')
  p.blink = blink
}
