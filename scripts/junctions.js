import { pathToFileURL } from 'node:url'
import { graph } from '../src/map.js'
import { journey } from '../src/flow.js'
import { createTraffic, overlaps, sizes } from '../src/traffic.js'
import { rng } from '../src/art.js'
export function stressJunctions(ids = [], seed = 0) {
  const ai = createTraffic(),
    cars = ai.cars,
    pool = cars.slice(),
    away = { x: -100000, z: -100000, a: 0, v: 0 }
  // Launch a simultaneous wave from the external arms of the junction
  // and its immediate neighbours. Replay a failure by passing its node ID.
  // SEED varies vehicle types, arrival distances and destinations.
  const targets = new Set(ids)
  const ordinary = (id) =>
    graph[id].length >= 3 && !graph[id].some(([, r]) => r.circle || r.motor || r.minis?.has(id))
  let sites = 0,
    clusters = 0,
    drivers = 0,
    failed = 0,
    contacts = 0,
    skipped = 0
  for (const [index, id] of Object.keys(graph).entries()) {
    if (!ordinary(id) || (targets.size && !targets.has(id))) continue
    const random = rng((index + 1) * 3517 + seed)
    cars.splice(0, cars.length, ...pool)
    ai.reset(0)
    cars.length = 0
    const entries = [
      ...new Set([id, ...graph[id].filter(([n, r]) => r.len < 45 && ordinary(n)).map(([n]) => n)]),
    ]
    const runs = []
    for (const dest of entries)
      for (const [n, r] of graph[dest]) {
        if ((r.oneway && r.to !== dest) || entries.includes(n) || r.len < 10) continue
        const rev = r.from === dest
        const dist = Math.min(r.len - 1, 19 + random() * 11)
        const lane = journey(r, rev ? dist : r.len - dist, rev, random)
        const q = lane.sample(0)
        const type = ['car', 'car', 'van', 'estate', 'bike', 'bus', 'lorry'][Math.floor(random() * 7)]
        const [w, d, max] = sizes[type]
        if (cars.some((b) => overlaps({ ...q, w, d }, b, 1))) continue
        const c = pool[cars.length]
        Object.assign(c, q, {
          type,
          w,
          d,
          max,
          lane,
          length: lane.length,
          v: 4,
          s: 0,
          idle: false,
          node: null,
          stoppedAt: null,
          arrival: 0,
        })
        cars.push(c)
        let exit = dist
        for (const node of lane.nodes)
          if (node.t >= dist - 0.01 && entries.includes(node.id) && node.t < dist + 46) exit = node.t
        runs.push({ c, exit: exit + d + 6 })
      }
    if (cars.length < 2) {
      skipped++
      continue
    }
    sites++
    drivers += cars.length
    if (entries.length > 1) clusters++
    let idle = 0
    for (let step = 0; step < 1100 && cars.length; step++) {
      ai.update(0.1, away)
      for (let i = 0; i < cars.length; i++)
        for (let j = 0; j < i; j++) if (overlaps(cars[i], cars[j])) contacts++
      for (const { c, exit } of runs)
        if (!c.idle && c.s > exit) {
          c.idle = true
          c.x = -10000
          cars.splice(cars.indexOf(c), 1)
        }
      if (cars.some((c) => c.v > 0.1 || (c.move && c.back > 0))) idle = 0
      else if (
        ++idle > 400 &&
        !cars.some((c) =>
          c.lane.events.some(
            (e) => ['signal', 'barrier'].includes(e.kind) && e.t > c.s && e.t - c.s < 50,
          ),
        )
      )
        break
    }
    if (cars.length) {
      failed++
      console.log(
        id,
        entries.length,
        cars.length,
        ...cars.map((c) =>
          [
            c.id,
            c.type,
            c.node?.id,
            c.node?.delta?.toFixed(1),
            c.node?.owner,
            c.rules.stop.toFixed(1),
            c.target.toFixed(1),
          ].join('/'),
        ),
      )
    }
  }
  return { sites, clusters, skipped, drivers, failed, contacts }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = stressJunctions(process.argv.slice(2), Number(process.env.SEED || 0))
  console.error(result)
  if (!result.sites || result.failed || result.contacts) process.exitCode = 1
}
