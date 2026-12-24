import { pathToFileURL } from 'node:url'
import { roads, graph } from '../src/map.js'
import { journey } from '../src/flow.js'
import { createTraffic, overlaps } from '../src/traffic.js'
import { rng } from '../src/art.js'
// Seed up to three vehicles on every usable approach, then step the
// production AI until the last rear clears the exit or 200 seconds pass.
// Run with SEED=1983 node scripts/roundabouts.js for a different mix.
const islands = new Map()
for (const r of roads)
  for (const id of r.minis ?? []) {
    if (!islands.has(id)) islands.set(id, [])
    islands.get(id).push([r, r.from === id])
  }
for (const r of roads)
  if (r.circle) {
    if (!islands.has(r.island)) islands.set(r.island, [])
    for (const [, o] of graph[r.from])
      if (!o.circle && (!o.oneway || o.to === r.from)) islands.get(r.island).push([o, o.from === r.from])
  }
export function stressRoundabouts(ids = [], seed = 675) {
  const ai = createTraffic(),
    all = ai.cars.slice()
  let roundabouts = 0,
    minis = 0,
    failed = 0,
    crashes = 0,
    drivers = 0
  const away = { x: 0, z: 0, a: 0, v: 0 }

  for (const [island, entries] of islands) {
    const mini = typeof island !== 'object'
    const ix = mini ? roads.indexOf(entries[0][0]) : roads.findIndex((r) => r.island === island),
      random = rng(seed + ix)
    if (ids.length && !ids.includes(ix)) continue
    const cars = ai.cars
    cars.splice(0, cars.length, ...all)
    ai.reset(0)
    cars.length = 0
    const runs = []
    for (const [r, rev] of entries) {
      if (r.len < 12) continue
      for (let d = Math.min(r.len - 2, 18); d < Math.min(57, r.len - 1); d += 16) {
        const c = all[cars.length],
          lane = journey(r, rev ? d : r.len - d, rev, random),
          q = lane.sample(0)
        const pass = mini ? { island, exit: d + 6 } : lane.roundAt(0, 60)
        if (
          !pass ||
          pass.island !== island ||
          cars.some((b) => overlaps({ ...q, w: c.w, d: c.d }, b, 1))
        )
          continue
        Object.assign(c, q, {
          lane,
          s: 0,
          length: lane.length,
          v: 3,
          node: null,
          arrival: 0,
          idle: false,
          stoppedAt: null,
        })
        cars.push(c)
        runs.push({ c, pass })
      }
    }
    if (cars.length < 2) continue
    if (mini) minis++
    else roundabouts++
    drivers += cars.length
    for (let step = 0; step < 4000 && cars.length; step++) {
      ai.update(0.05, away)
      for (const [i, c] of cars.entries()) if (cars.slice(i + 1).some((b) => overlaps(c, b))) crashes++
      for (const { c, pass } of runs)
        if (!c.idle && c.s > pass.exit + 9) {
          c.idle = true
          c.x = -10000
          cars.splice(cars.indexOf(c), 1)
        }
    }
    if (cars.length) {
      failed++
      console.error(
        'Road',
        ix,
        'remaining vehicles',
        cars.map((c) => ({ id: c.id, s: c.s, speed: c.v })),
      )
    }
  }
  return { roundabouts, minis, failed, drivers, crashes }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = stressRoundabouts(process.argv.slice(2).map(Number), Number(process.env.SEED || 675))
  console.log(result)
  if (result.failed || result.crashes || !result.drivers) process.exitCode = 1
}
