import { makeYards, width, height, district } from './map.js'
import { start, Dispatch } from './sim.js'
import { stations, pumpAt } from './fuel.js'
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
      savedAt: new Date().toISOString(),
      truck: fields(p, truckDefaults),
      cab,
      muted: sound.muted,
      station: stop ? stations.indexOf(stop) : null,
      depots: yards.map((y) => y.name),
      job: {
        from: job.from.i,
        offers: job.offers.map((y) => y.i),
        offer: job.offer,
        loaded: job.loaded,
        damage: job.damage,
        wait: job.wait,
        clock: job.clock,
        count: job.count,
        earnings: job.earnings,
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
  const p = readFields(s.truck, truckDefaults)
  number(p.x, 0, width)
  number(p.z, 0, height)
  check(
    Object.hasOwn(
      district.manifest,
      Math.floor(p.x / district.pack.size) + ',' + Math.floor(p.z / district.pack.size),
    ),
  )
  number(p.fuel, 0, 100)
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
  const stop = s.station === null ? null : index(s.station, stations)
  const layout = list(s.depots, state.yards.length)
  const yards = makeYards(undefined, layout)
  check(yards.every((y, i) => y.name === layout[i]))
  const j = s.job,
    from = index(j.from, yards)
  const offers = list(j.offers, yards.length - 1).map((i) => index(i, yards))
  check(new Set([from, ...offers]).size === yards.length)
  index(j.offer, offers)
  check(Number.isSafeInteger(j.count) && Number.isSafeInteger(j.earnings))
  const job = new Dispatch(yards, state.job.report, () => 0)
  job.random = state.job.random
  Object.assign(job, {
    offers,
    offer: j.offer,
    count: number(j.count),
    clock: number(j.clock),
    earnings: j.earnings,
  })
  job.select(from)
  if (bool(j.loaded)) Object.assign(job, { loaded: true, stage: 'delivery', target: job.to })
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
