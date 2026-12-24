import { test } from 'node:test'
import assert from 'node:assert/strict'
import { roads, graph } from '../src/map.js'
import { journey } from '../src/flow.js'
import { trafficRules } from '../src/rules.js'
import { createTraffic, overlaps, sizes } from '../src/traffic.js'
import { stressRoundabouts } from '../scripts/roundabouts.js'
const away = { x: -1000, z: -1000, v: 0, a: 0 }

// A stopped queue of seven cars, 2.48 m between bumpers. Time the front
// crossing the junction itself, not just starting to roll at the line.
for (const [i, seconds] of [
  [263, 17],
  [16, 14],
  [48, 19],
  [271, 19.5],
  [5633, 19.5],
]) {
  const r = roads[i]
  test(r.name + ' discharges a queue through one clear gap', () => {
    const light = r.controls.find((e) => e.kind === 'signal' && !e.crossing)
    const rev = light?.rev ?? false
    const ai = createTraffic()
    ai.reset(light ? (48 - light.offset - light.axis * 24 + 48) % 48 : 0)
    const cars = ai.cars
    cars.length = 7
    const [w, d, max] = sizes.car
    const queue = cars.map((c, j) => {
      const distance = (light ? (rev ? light.s : r.len - light.s) : 10) + 3 + j * 6.8
      const lane = journey(r, rev ? distance : r.len - distance, rev, () => 0.4)
      Object.assign(c, lane.sample(0), {
        lane,
        length: lane.length,
        s: 0,
        v: 0,
        w,
        d,
        type: 'car',
        max,
        idle: false,
        node: null,
        arrival: ai.time(),
      })
      return { c, distance }
    })
    for (let step = 0; step < seconds * 20; step++) {
      ai.update(0.05, away)
      for (const [k, c] of cars.entries()) assert(!cars.slice(k + 1).some((b) => overlaps(c, b)))
      for (const { c, distance } of queue)
        if (c.s > distance + 26 && !c.idle) {
          c.idle = true
          cars.splice(cars.indexOf(c), 1)
        }
    }
    assert(queue.every(({ c, distance }) => c.s > distance - d))
  })
}

test('a moving tail opens the gap early, a second vehicle from the right closes it again', () => {
  const road = roads[263],
    lane = journey(road, road.len - 40, false, () => 0.7)
  const pass = lane.roundAt(0, 60)
  const c = { s: pass.entry - pass.setback - 2.8, d: 2, lane, v: 0, near: [] }
  const before = graph[pass.first.from].find(([, o]) => o.circle && o.to === pass.first.from)[1]
  function approaching(distance, speed) {
    const lane = journey(before, Math.max(0, before.len - distance), false, () => 0.6)
    return { ...lane.sample(0), lane, s: 0, d: 2, v: speed }
  }
  const tail = approaching(1, 6)
  c.near = [tail]
  assert.equal(trafficRules(c, away, 0, 1).stop, Infinity)
  tail.v = 0
  assert(trafficRules(c, away, 0, 1).stop < 1)
  tail.v = 6
  c.near.push(approaching(7, 6))
  assert(trafficRules(c, away, 0, 1).stop < 1)
})

test('tight merges, red queues on the ring and consecutive give-way lines drain', () => {
  for (const [seed, ids] of [
    [675, [1490, 6107, 16119, 17884, 30728, 42170, 28878]],
    [1983, [257, 26490]],
    [2026, [7338, 5209, 26490]],
  ]) {
    const result = stressRoundabouts(ids, seed)
    assert.equal(result.roundabouts + result.minis, ids.length)
    assert.equal(result.failed, 0)
    assert.equal(result.crashes, 0)
  }
})
