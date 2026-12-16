import test from 'node:test'
import assert from 'node:assert/strict'
import { roads, along, makeYards } from '../src/map.js'
import { signalState, trafficRules, truckLimit, mph } from '../src/rules.js'
import { createTraffic } from '../src/traffic.js'
import { journey } from '../src/flow.js'
import { start, drive } from '../src/sim.js'
import { rng } from '../src/art.js'

test('all roads have limits and UK phases never release both crossing approaches', () => {
  for (const r of roads)
    for (const limit of r.limits) assert([5, 10, 15, 20, 30, 40, 50, 60, 70].includes(limit))
  const c = { offset: 0, axis: 0 }
  assert.deepEqual(
    [0, 17, 20, 46, 48].map((t) => signalState(c, t)),
    ['green', 'amber', 'red', 'ready', 'green'],
  )
  for (let t = 0; t < 48; t++)
    if (signalState(c, t) === 'green') assert.equal(signalState({ ...c, axis: 1 }, t), 'red')
  assert.equal(
    truckLimit(
      roads.find((r) => r.limits[0] === 70 && r.oneway),
      false,
    ),
    60,
  )
})
test('traffic stops before the Binley Road line, waits on red and amber and then moves off', () => {
  const ai = createTraffic(),
    c = ai.cars[0],
    r = roads.find((r) => r.from === '164835811' && r.to === '26095029')
  const line = r.controls.find((e) => e.kind === 'signal' && !e.rev)
  const lane = journey(r, line.s - 37, false, rng(63))
  ai.cars.splice(1)
  Object.assign(c, lane.sample(0), { lane, length: lane.length, s: 0, v: 10 })
  function advance(seconds) {
    for (let i = 0; i < seconds * 60; i++) ai.update(1 / 60, { x: 0, z: 0, a: 0, v: 0 })
  }
  advance(10)
  assert(c.s > 29 && c.s + c.d < 37 && c.v === 0)
  advance(11)
  assert.equal(c.v, 0)
  advance(5)
  assert(c.s > 37)
})
test('roundabout entries give way to the right without reacting to a different deck', () => {
  const e = roads.flatMap((r) => r.controls).find((e) => e.circle && e.kind === 'give_way')
  const [x, z, a] = along(e.r, e.s)
  const angle = a + (e.rev ? Math.PI : 0)
  const p = { x: x + 10 * Math.cos(angle), z: z + 10 * Math.sin(angle), a: angle - Math.PI / 2, v: 6 }
  const c = { s: 0, d: 2, lane: { events: [{ ...e, t: 13 }], length: 1e9 }, near: [] }
  assert(trafficRules(c, p, 0, 1).stop < 11)
  p.lift = 7
  assert.equal(trafficRules(c, p, 0, 1).stop, Infinity)
})
test('AI brakes ahead of a 20 zone and respects it on entry', () => {
  const r = roads.find((r) => r.limits[0] === 20)
  const c = {
    s: 0,
    d: 2,
    lane: { events: [{ r, kind: 'limit', rev: false, t: 8 }], length: 1e9 },
    near: [],
  }
  assert(trafficRules(c, {}, 0, 1).cap < 11)
  c.s = 8
  assert.equal(trafficRules(c, {}, 0, 1).cap, 20 * mph)
})
test('keyboard lock builds gradually and sustained high-speed cornering shifts cargo', () => {
  const p = { ...start(), v: 21 },
    job = { yards: makeYards(), loaded: true, weight: 9.7, damage: 0, clock: 0 }
  const step = () => drive(1 / 60, p, new Set(['d']), job, { solids: [] }, { cars: [] }, () => {})
  for (let i = 0; i < 10; i++) step()
  assert(p.steer < 0.08)
  for (let i = 0; i < 92; i++) step()
  assert(job.damage > 0 && p.v < 19)
})

test('Kenpas and St James signals protect entrances, never exits or median links', () => {
  for (const [entries, exits] of [
    [
      [5634, 12562, 12561, 13350],
      [255, 12765, 13348, 13349, 13351, 7016],
    ],
    [[5344, 11562, 11462], []],
  ]) {
    const signals = (i) => roads[i].controls.filter((c) => c.kind === 'signal')
    const heads = entries.map((i) => {
      const controls = signals(i)
      assert.equal(controls.length, 1, roads[i].name)
      const head = controls[0]
      assert(head.nodes.has(head.rev ? head.r.from : head.r.to))
      assert(head.gap >= 8)
      return head
    })
    assert.equal(new Set(heads.map((c) => c.offset)).size, 1)
    assert.equal(heads[0].axis, heads[1].axis)
    assert.notEqual(heads[0].axis, heads[2].axis)
    for (const i of exits) assert.equal(signals(i).length, 0)
  }
})
test('green approach waits for exit space and releases when the queue moves', () => {
  const r = roads[5634],
    head = r.controls.find((c) => c.kind === 'signal')
  const lane = journey(r, head.s - 10, false, rng(12))
  const e = lane.events.find((e) => e.kind === 'signal')
  const t = (48 - e.offset - 24 * e.axis + 96) % 48
  const node = lane.nodes.findLast((n) => e.nodes.has(n.id))
  const tail = { ...lane.sample(node.t + 8), d: 2.5, v: 0 }
  const c = { lane, s: 0, length: lane.length, d: 2.5, v: 1, near: [tail] }
  assert(trafficRules(c, {}, t, 1).stop < 10)
  tail.v = 5
  assert.equal(trafficRules(c, {}, t, 1).stop, Infinity)
})
