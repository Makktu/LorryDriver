import { stressRoundabouts } from '../scripts/roundabouts.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { roads, graph, along } from '../src/map.js'
import { journey } from '../src/flow.js'
import { trafficRules } from '../src/rules.js'
import { roundOffset, planCircle, meterMinis, meterEntries } from '../src/roundabouts.js'

const road = roads[263]
const approach = (u) => journey(road, road.len - 40, false, () => u)
const away = { x: -1000, z: -1000, a: 0, v: 0 }
test('Mapped clockwise links have a reachable planned exit within one lap', () => {
  const groups = new Set()
  for (const r of roads)
    if (r.circle) {
      groups.add(r.island)
      assert(Number.isFinite(r.arc))
      const plan = planCircle(r, 0, null, () => 0.7)
      assert(plan && plan.exit <= r.island.length + 0.01)
      assert(!plan.out.circle)
      assert(!plan.out.oneway || plan.last.to === plan.out.from)
    }
  assert(groups.size >= 316)
})
test('Sir Henry Parkes Road traffic takes the planned lane and signals for its chosen exit', () => {
  for (const [u, turn] of [
    [0.1, -1],
    [0.4, 0],
    [0.7, 1],
  ]) {
    const lane = approach(u),
      pass = lane.roundAt(0, 60)
    lane.extend(pass.exit + 5)
    assert.equal(lane.indicator(25), turn)
    assert.equal(Math.sign(roundOffset(pass, road, 29)), turn === 1 ? 1 : -1)
    assert.equal(lane.indicator(pass.previous - 0.1), turn)
    assert.equal(lane.indicator(pass.previous + 0.1), -1)
    assert.equal(lane.indicator(pass.exit + 1), 0)
    assert(lane.events.some((e) => e.kind === 'limit' && e.r === pass.out && e.t === pass.exit))
  }
  const right = approach(0.7).roundAt(0, 60)
  assert(roundOffset(right, { ...road, arrows: ['right|through'] }, 32) < 0)
  assert(roundOffset(right, right.last, right.exit - 0.1) < 0)
})
test('Circulating traffic from the right has priority over an entrant, including the player', () => {
  const lane = approach(0.7),
    pass = lane.roundAt(0, 60)
  const c = { s: 23, d: 2, lane, near: [], v: 3 }
  const before = graph[pass.first.from].find(([, o]) => o.circle && o.to === pass.first.from)[1]
  const b = { lane: journey(before, Math.max(0, before.len - 7), false, () => 0.6), s: 0, d: 2, v: 5 }
  Object.assign(b, b.lane.sample(0))
  c.near = [b]
  assert(trafficRules(c, away, 0, 1).stop < 6)
  c.near = []
  const point = lane.sample(pass.entry),
    a = along(road, road.len)[2]
  const p = {
    x: point.x + 10 * Math.cos(a),
    z: point.z + 10 * Math.sin(a),
    a: a - Math.PI / 2,
    lift: point.lift,
    v: 5,
  }
  assert(trafficRules(c, p, 0, 1).stop < 6)
  p.lift += 8
  assert(trafficRules(c, p, 0, 1).stop > 6)
})
test('Metering admits a single lead vehicle into a shared merge, then releases the next', () => {
  const make = (id) => ({
    id,
    s: 25,
    d: 2,
    v: 2,
    lane: approach(0.4),
    arrival: 1,
    rules: { stop: Infinity, cap: 7 },
  })
  const a = make(1),
    b = make(2)
  meterEntries([b, a], 1)
  assert.equal(a.rules.stop, Infinity)
  assert(b.rules.stop < 4)
  a.s = a.lane.roundAt(a.s, 30).exit + 1
  b.rules = make(2).rules
  meterEntries([a, b], 1)
  assert.equal(b.rules.stop, Infinity)
})
test('Mini-roundabouts favour the right, with a deterministic release when every arm is waiting', () => {
  const make = (id, a) => ({
    id,
    a,
    s: 0,
    d: 2,
    v: 0,
    lane: { nodes: [{ id: 'mini', mini: true, arm: { len: 80 }, t: 14 }] },
    rules: { stop: Infinity, cap: 7 },
  })
  const north = make(0, 0),
    west = make(1, -Math.PI / 2)
  meterMinis([north, west], new Map(), 1, 1)
  assert(north.rules.stop < 1)
  assert.equal(west.rules.stop, Infinity)
  const queue = [0, 1, 2, 3].map((i) => make(i, (i * Math.PI) / 2))
  meterMinis(queue.reverse(), new Map(), 1, 1)
  assert.deepEqual(
    queue.filter((c) => !Number.isFinite(c.rules.stop)).map((c) => c.id),
    [0],
  )
})

test('A queue beyond the first exit holds an entrant until the exit opens', () => {
  const lane = approach(0.1),
    pass = lane.roundAt(0, 60)
  const c = { s: 23, d: 2, lane, near: [], v: 3 }
  const waiting = { ...lane.sample(pass.exit + 8), v: 0, d: 3 }
  c.near = [waiting]
  assert(trafficRules(c, away, 0, 1).stop < 6)
  waiting.v = 4
  assert(trafficRules(c, away, 0, 1).stop > 6)
})

test('A repeating local route sees a mini just beyond the lap boundary', () => {
  const vehicle = (id, s, t, a) => ({
    id,
    a,
    s,
    length: 500,
    d: 2,
    v: 1,
    lane: { nodes: [{ id: 'care', mini: true, arm: { len: 80 }, t }] },
    rules: { cap: 8, stop: Infinity },
  })
  const north = vehicle(0, 490, 4, 0)
  const west = vehicle(1, 100, 114, -Math.PI / 2)
  meterMinis([north, west], new Map(), 10, 1)
  assert(north.rules.stop < 1)
  assert.equal(west.rules.stop, Infinity)
})

test('Long approaches complete the lane change before reaching the queue', () => {
  const r = roads[47391]
  const lane = journey(r, r.len - 72, false, () => 0.7)
  lane.sample(28)
  const pass = lane.roundAt(0, 90)
  assert.equal(pass.turn, 1)
  const line = pass.entry - pass.setback
  const right = roundOffset(pass, r, line)
  assert(right > 0)
  assert.equal(roundOffset(pass, r, line - 9), right)
  assert(roundOffset(pass, r, line - 26) < right)
})
test('Griff, Coventry Road and adjacent roundabout queues clear without touching', () => {
  for (const [seed, ids] of [
    [675, [14356, 47384, 924, 13973]],
    [1983, [3296, 5493]],
    [2026, [14356, 696, 10681]],
  ]) {
    const result = stressRoundabouts(ids, seed)
    assert.equal(result.roundabouts, ids.length)
    assert.equal(result.crashes, 0)
    assert.equal(result.failed, 0)
  }
})
