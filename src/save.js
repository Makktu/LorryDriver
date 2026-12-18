import { premium } from './express.js'
import { clearance, dock } from './artic.js'
import { fleet } from './fleet.js'
import { offences, maxLoans, statementRows } from './career.js'
import { matchRoad, makeYards, width, height, district } from './map.js'
import { start, Dispatch } from './sim.js'
import { stations, pumpAt } from './fuel.js'
import { garageFor } from './maintenance.js'
import { crossings, lines } from './railway.js'
import { Climate, lampModes, wipeModes, weatherModes, ROAD_RATE, TOWN_RATE } from './climate.js'
import { controlModes } from './control.js'

export const slot = 'westway.dev.save.v1'
export const maxSize = 128 * 1024
const truckDefaults = {
  ...start(),
  lift: 0,
  strain: 0,
  lowRange: false,
  unstable: false,
  fillStart: 0,
  fillCost: 0,
}
const climateDefaults = {
  elapsed: 0,
  offset: 0,
  gameSeconds: 0,
  rate: ROAD_RATE,
  wet: 0,
  phase: 0,
  sweep: 0,
  interval: 0,
}
const fields = (obj, defaults) =>
  Object.fromEntries(Object.entries(defaults).map(([k, v]) => [k, obj[k] ?? v]))

// Only portable values travel between builds. Road references, callbacks and
// meshes are reconstructed using the installed map.
export function snapshot({ p, job, yards, weather, control, cab, sound, stop, ai }) {
  return JSON.stringify(
    {
      format: 'Westway',
      version: 1,
      railDecks: true,
      savedAt: new Date().toISOString(),
      truck: fields(p, truckDefaults),
      trailer: p.trailer ?? null,
      cab,
      muted: sound.muted,
      station: stop && !stop.garage ? stations.indexOf(stop) : null,
      workshop: stop?.garage ? stop.depot.i : null,
      depots: yards.map((y) => y.name),
      job: {
        from: job.from.i,
        offers: job.offers.map((y) => y.i),
        offer: job.offer,
        offset: job.offset,
        free: job.free,
        waypoint: job.free && job.target ? job.target.i : null,
        loaded: job.loaded,
        damage: job.damage,
        wait: job.wait,
        clock: job.clock,
        deadline: job.deadline,
        claimed: job.claimed,
        bookings: job.bookings,
        count: job.count,
        earnings: job.earnings,
        career: job.career,
        tier: job.tier,
        charged: job.charged,
        fineUntil: job.fineUntil,
      },
      weather: {
        ...fields(weather, climateDefaults),
        mode: weather.mode,
        wiper: weather.wiper,
        lights: weather.lights,
      },
      motorway: {
        time: control.time,
        mode: control.mode,
        adverse: !!control.adverse,
        sites: control.sites.map(({ r, start, next }) => {
          const e = r.control
          return {
            id: r.id,
            start,
            next,
            event: e
              ? { type: e.type, lane: e.lane, until: Number.isFinite(e.until) ? e.until : null }
              : null,
          }
        }),
      },
      traffic: {
        time: ai.time(),
        delays: lines.map((l) => l.delay),
        gates: crossings.map(({ warning, down }) => ({ warning, down })),
      },
    },
    null,
    2,
  )
}
function check(ok) {
  if (!ok) throw new Error('Invalid or incompatible Westway save')
}
function number(n, min = 0, max = 1e10) {
  check(Number.isFinite(n) && n >= min && n <= max)
  return n
}
function index(i, items) {
  check(Number.isInteger(i) && i >= 0 && i < items.length)
  return items[i]
}
function list(value, n) {
  check(Array.isArray(value) && value.length === n)
  return value
}
function bool(v) {
  check(typeof v === 'boolean')
  return v
}
function readFields(source, defaults) {
  return Object.fromEntries(
    Object.entries(defaults).map(([k, v]) => [
      k,
      typeof v === 'boolean' ? bool(source[k]) : number(source[k], -1e10),
    ]),
  )
}

function readBank(c, career) {
  for (const key of [
    'loanBorrowed',
    'loanPrincipal',
    'loanInterest',
    'overdraftInterest',
    'developer',
  ]) {
    check(c[key] === undefined || (Number.isSafeInteger(c[key]) && c[key] >= 0))
    career[key] = c[key] ?? 0
  }
  if (c.loans !== undefined) {
    check(Array.isArray(c.loans) && c.loans.length <= maxLoans)
    career.loans = c.loans.map((source) => {
      const loan = {}
      for (const key of [
        'id',
        'amount',
        'remaining',
        'term',
        'rate',
        'instalment',
        'openedDay',
        'paidDays',
      ]) {
        check(Number.isSafeInteger(source?.[key]))
        loan[key] = source[key]
      }
      check(loan.id > 0 && loan.amount > 0 && loan.amount <= 150000)
      check(loan.remaining > 0 && loan.remaining <= loan.amount)
      check(loan.term > 0 && loan.term <= 365 && loan.rate > 0 && loan.rate <= 500)
      check(loan.instalment > 0 && loan.instalment <= loan.amount * 1.05 + 1)
      check(loan.openedDay > 0 && loan.openedDay <= career.day)
      check(
        loan.paidDays >= 0 && loan.paidDays < loan.term && loan.paidDays === career.day - loan.openedDay,
      )
      return loan
    })
    check(new Set(career.loans.map((loan) => loan.id)).size === career.loans.length)
  }
  career.loanSequence = c.loanSequence ?? 1
  check(Number.isSafeInteger(career.loanSequence) && career.loanSequence > 0)
  check(career.loans.every((loan) => loan.id < career.loanSequence))
  check(
    career.loanBorrowed - career.loanPrincipal ===
      career.loans.reduce((sum, loan) => sum + loan.remaining, 0),
  )
  if (c.daily !== undefined) {
    check(c.daily && typeof c.daily === 'object' && !Array.isArray(c.daily))
    const keys = new Set(statementRows.map(([key]) => key))
    for (const [key, amount] of Object.entries(c.daily)) {
      check(keys.has(key) && Number.isSafeInteger(amount))
      career.daily[key] = amount
    }
  }
  if (c.history !== undefined) {
    check(Array.isArray(c.history) && c.history.length <= 14)
    let previous = 0
    career.history = c.history.map((entry) => {
      check(Number.isSafeInteger(entry?.day) && entry.day > previous && entry.day < career.day)
      check(Number.isSafeInteger(entry.opening) && Number.isSafeInteger(entry.closing))
      previous = entry.day
      return { day: entry.day, opening: entry.opening, closing: entry.closing }
    })
  }
}

// Finish validation and re-create the dispatch board before touching live state.
export function decode(text, state) {
  check(typeof text === 'string' && text.length <= maxSize)
  const s = JSON.parse(text)
  check(
    s?.format === 'Westway' &&
      s.version === 1 &&
      typeof s.savedAt === 'string' &&
      Number.isFinite(Date.parse(s.savedAt)),
  )
  const p = readFields(
    { ...s.truck, vehicleDamage: s.truck?.vehicleDamage ?? 0, serviceKm: s.truck?.serviceKm ?? 0 },
    truckDefaults,
  )
  number(p.x, 0, width)
  number(p.z, 0, height)
  check(
    Object.hasOwn(
      district.manifest,
      Math.floor(p.x / district.pack.size) + ',' + Math.floor(p.z / district.pack.size),
    ),
  )
  number(p.fuel, 0, 100)
  number(p.vehicleDamage, 0, 100)
  number(p.serviceKm)
  number(p.v, -5, 30)
  number(p.cruise, 0, 30)
  number(p.rpm, 0, 3000)
  number(p.steer, -1, 1)
  number(p.metres)
  number(p.lift, -50, 100)
  number(p.a, -10, 10)
  number(p.fillCost, 0, 155)
  number(p.fillStart, 0, 100)
  check(!p.filling || (p.park && p.v === 0 && p.fillStart <= p.fuel && pumpAt(p)))
  let stop = s.station === null ? null : index(s.station, stations)
  const layout = list(s.depots, state.yards.length)
  const yards = makeYards(undefined, layout)
  check(yards.every((y, i) => y.name === layout[i]))
  if (s.workshop != null) {
    check(!stop)
    stop = garageFor(index(s.workshop, yards))
    check(stop)
  }
  const j = s.job,
    from = index(j.from, yards)
  check(
    Array.isArray(j.offers) &&
      j.offers.length >= 1 &&
      (j.offers.length <= 5 || j.offers.length === yards.length - 1),
  )
  let offers = j.offers.map((i) => index(i, yards))
  check(new Set([from, ...offers]).size === offers.length + 1)
  index(j.offer, offers)
  let offer = j.offer,
    offset = j.offset ?? 0
  check(Number.isInteger(offset) && offset >= 0 && offset < yards.length)
  // Old saves listed every possible destination. Keep the booked cargo and quote.
  if (offers.length > 5) {
    offset = offer
    offers = [offers[offer], ...offers.filter((_, i) => i !== offer).slice(0, 4)]
    offer = 0
  }
  check(Number.isSafeInteger(j.count) && Number.isSafeInteger(j.earnings))
  const job = new Dispatch(yards, state.job.report, () => 0)
  job.random = state.job.random
  Object.assign(job, {
    offers,
    offer,
    offset,
    count: number(j.count),
    clock: number(j.clock),
    earnings: j.earnings,
  })
  // Earlier v1 saves have only a balance and completed job count.
  job.career.opening = j.earnings
  if (j.career !== undefined) {
    const c = j.career
    for (const key of ['opening', 'day', 'income', 'fuel', 'penalties', 'fines', 'tickets']) {
      check(Number.isSafeInteger(c[key]) && (key === 'opening' || c[key] >= 0))
      job.career[key] = c[key]
    }
    // Recovery charges arrived later; older saves have none.
    for (const key of ['recovery', 'recoveries', 'maintenance']) {
      check(c[key] === undefined || (Number.isSafeInteger(c[key]) && c[key] >= 0))
      job.career[key] = c[key] ?? 0
    }
    check(c.day >= 1)
    readBank(c, job.career)
    if (c.last) {
      const { kind, amount, day } = c.last
      check(typeof kind === 'string' && Object.hasOwn(offences, kind))
      job.career.last = { kind, amount: number(amount, 1), day: number(day, 1, c.day) }
    }
    check([null, 'speed', 'wrongWay'].includes(j.charged))
    job.charged = j.charged
    for (const key of Object.keys(offences))
      if (j.fineUntil?.[key] != null) job.fineUntil[key] = number(j.fineUntil[key], 0, job.clock + 11)
  }
  if (j.tier !== undefined && j.career !== undefined) {
    index(j.tier, fleet)
    job.tier = j.tier
    job.career.vehicles = number(j.career.vehicles)
  }
  p.d = 4.1 + fleet[job.tier].extension / 2
  job.select(from)
  for (const [key, until] of Object.entries(j.claimed ?? {})) {
    index(Number(key), yards)
    job.claimed[Number(key)] = number(until, 0, job.clock + 900)
  }
  // Live weather and diversions at booking may differ at restore. Preserve
  // the original clocks, including legacy contracts, without recalculating.
  const latest = job.clock + 4 * 3600
  for (const [key, until] of Object.entries(j.bookings ?? {})) {
    index(Number(key), yards)
    check(job.claimed[Number(key)] != null)
    job.bookings[Number(key)] = number(until, 0, latest)
  }
  if (j.deadline) {
    check(!j.free)
    job.deadline = number(j.deadline, job.clock, latest)
    job.pay = premium(job.pay)
  }
  if (bool(j.loaded)) Object.assign(job, { loaded: true, stage: 'delivery', target: job.to })
  p.trailer = null
  const free = j.free === undefined ? false : bool(j.free)
  if (fleet[job.tier].artic && (!free || s.trailer)) {
    const b = s.trailer
    check(b && typeof b === 'object')
    const t = (p.trailer = {
      x: number(b.x, 0, width),
      z: number(b.z, 0, height),
      a: number(b.a, -Math.PI, Math.PI),
      v: number(b.v, -35, 35),
      coupled: bool(b.coupled),
      lift: number(b.lift, -50, 100),
      d: 6.8,
      w: 1.28,
    })
    const { distance, bend } = clearance(p, t)
    check(t.coupled ? distance < 0.001 && Math.abs(bend) <= 1.351 : dock(t, job.target).ready)
  } else check(!s.trailer)
  // Old saves on a formerly flat track intersection belong on the new road.
  if (!s.railDecks)
    for (const body of [p, p.trailer]) {
      if (!body) continue
      const road = matchRoad(body.x, body.z, body.a)
      if (!road.outside && road.r.railRamp) body.lift = road.lift
    }
  if (free) {
    check(!j.loaded && !j.wait && job.leave(p))
    if (j.waypoint != null) job.target = index(j.waypoint, yards)
  }
  job.damage = number(j.damage, 0, 75)
  job.update(0, p)
  job.wait = number(j.wait, 0, 2.4)
  check(!job.wait || (job.inBay && p.park && !p.filling))
  const w = s.weather
  check(weatherModes.includes(w.mode) && lampModes.includes(w.lights) && wipeModes.includes(w.wiper))
  const weather = Object.assign(new Climate(), readFields(w, climateDefaults), {
    mode: w.mode,
    lights: w.lights,
    wiper: w.wiper,
  })
  number(w.wet, 0, 1)
  number(w.phase, 0, 1)
  number(w.gameSeconds, 0, 86400)
  number(w.offset, 0, 1440)
  number(w.elapsed)
  check([TOWN_RATE, ROAD_RATE].includes(w.rate))
  weather.dayNumber = job.career.day
  weather.advance(0)
  const m = s.motorway
  check(controlModes.includes(m.mode))
  number(m.time)
  bool(m.adverse)
  list(m.sites, state.control.sites.length).forEach(({ id, start, next, event }, i) => {
    const site = state.control.sites[i]
    check(site.r.id === id && site.centres.includes(start))
    number(next)
    if (event !== null) {
      check(['Roadworks', 'Incident'].includes(event.type) && [0, site.r.lanes - 1].includes(event.lane))
      if (event.until !== null) number(event.until)
    }
  })
  const t = s.traffic
  number(t.time)
  list(t.delays, lines.length).forEach((v) => number(v))
  list(t.gates, crossings.length).forEach((g) => {
    number(g.warning)
    number(g.down, 0, 1)
  })
  return { p, job, yards, weather, stop, cab: bool(s.cab), muted: bool(s.muted), m, t }
}

export function restore(state, save) {
  const { p, job, yards, weather, sound, control, world, ai } = state
  const { m, t } = save
  yards.splice(0, yards.length, ...save.yards)
  Object.assign(job, save.job, { yards, failed: false, penalty: 0 })
  Object.assign(p, save.p, { lastLight: null, signal: null, motorWarning: null, posted: null })
  Object.assign(weather, save.weather)
  state.cab = save.cab
  sound.muted = save.muted
  state.stop = save.stop
  Object.assign(control, { time: m.time, mode: m.mode, adverse: m.adverse })
  control.revision++
  m.sites.forEach(({ start, next, event }, i) => {
    const site = control.sites[i]
    Object.assign(site, { start, next })
    delete site.r.control
    if (event) control.install(site.r, start, event.type, event.lane, event.until ?? Infinity)
  })
  lines.forEach((line, i) => (line.delay = t.delays[i]))
  t.gates.forEach(({ warning, down }, i) =>
    Object.assign(crossings[i], { warning, down, closed: warning > 0 || down > 0 }),
  )
  ai.reset(t.time)
  world.reloadYards()
}
