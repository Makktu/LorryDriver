import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createTraffic, overlaps, sizes } from '../src/traffic.js'
import { makeWalkers } from '../src/people.js'
import { makeYards, nearest, wrap, along, opening } from '../src/map.js'
import { start, Dispatch, drive } from '../src/sim.js'
const empty = () => {}
test('Traffic passes a parked lorry on the left, queues behind it and never overlaps', () => {
  const traffic = createTraffic(),
    p = start(),
    walk = makeWalkers(makeYards(() => 0))
  assert.deepEqual(new Set(traffic.cars.map((c) => c.type)), new Set(Object.keys(sizes)))
  let stopped = false,
    passed = false,
    crossing = false
  for (let i = 0; i < 1800; i++) {
    walk.update(1 / 30, p, traffic.cars)
    traffic.update(1 / 30, p, walk.people)
    if (walk.people.some((b) => b.crossing && Math.abs(b.u) < 1)) crossing = true
    for (const c of traffic.cars) {
      assert(!overlaps(c, p), 'AI made contact with player')
      if (Math.hypot(c.x - p.x, c.z - p.z) > 14) continue
      const n = nearest(c.x, c.z)
      if (c.v < 0.1 && Math.abs(wrap(c.a - p.a)) < 0.5) stopped = true
      if (c.v > 3 && Math.abs(wrap(c.a - p.a)) > 2.9 && n.side > 0) passed = true
    }
  }
  assert(stopped && passed && crossing)
})
test('Vehicle yields when the player blocks a turn, then continues once it clears', () => {
  const ai = createTraffic(),
    c = ai.cars[0]
  ai.cars.splice(1)
  const turn = c.lane.nodes.find((n) => n.id === 'rem')
  c.s = turn.t - 27
  Object.assign(c, c.lane.sample(c.s))
  c.v = 10
  const p = { ...c.lane.sample(turn.t + 3), v: 0 }
  for (let i = 0; i < 240; i++) {
    ai.update(1 / 60, p)
    assert(!overlaps(c, p))
  }
  assert.equal(c.v, 0)
  assert(c.s < turn.t)
  p.x += 100
  for (let i = 0; i < 420; i++) ai.update(1 / 60, p)
  assert(c.s > turn.t + 5)
})
test('Live crossing and moving queue keep clear of one another', () => {
  const ai = createTraffic(),
    p = { x: 0, z: 0, a: 0, v: 0 },
    walk = makeWalkers(makeYards(() => 0.2))
  for (let i = 0; i < 1500; i++) {
    walk.update(1 / 30, p, ai.cars)
    ai.update(1 / 30, p, walk.people)
    if (i % 5 === 0)
      for (const c of ai.cars) {
        assert(!c.near.some((b) => overlaps(c, b)))
        assert(!walk.people.some((b) => overlaps(c, b)))
      }
  }
  assert(ai.cars.filter((c) => c.v > 1).length > ai.cars.length * 0.5)
})
test('A pedestrian collision cancels collection or delivery, charges once and requires a fresh job', () => {
  for (const loaded of [false, true]) {
    const p = { ...start(), a: 0, v: 3 },
      job = new Dispatch(
        makeYards(() => 0),
        empty,
      )
    const ai = { cars: [], people: [{ x: p.x, z: p.z - 4.33, a: 1, w: 0.27, d: 0.21 }] }
    job.loaded = loaded
    job.earnings = 160
    for (let i = 0; i < 5; i++) drive(1 / 60, p, new Set(['w']), job, { solids: [] }, ai, empty)
    assert(job.failed)
    assert.equal(p.v, 0)
    assert.equal(job.earnings, -90)
    assert(!job.loaded)
    assert(!job.interact(p))
    assert.equal(job.count, 0)
    const from = job.from
    job.restart()
    assert(!job.failed)
    assert.notEqual(job.from, from)
    assert.equal(job.earnings, -90)
  }
})

test('Remembrance Road bike and St James Lane police car clear the turn with a distant player', () => {
  const traffic = createTraffic()
  const [car, bike] = ['car', 'bike'].map((type) =>
    traffic.cars.find(
      (c) =>
        c.type === type &&
        (type === 'bike' ? true : c.police) &&
        c.lane.nodes.some(
          (n) => n.id === 'rem' && (type === 'bike' ? n.turn > 1 : Math.abs(n.turn) < 0.1),
        ),
    ),
  )
  traffic.cars.splice(0, traffic.cars.length, car, bike)
  const [x, z, a] = along(opening, opening.len - 27, -2)
  for (const [dc, db] of [
    [32, 18],
    [24, 14],
    [18, 11],
    [13, 7],
    [10, 7],
    [7, 5],
  ]) {
    traffic.reset(0)
    const p = { x, z, a, v: 0 }
    for (const c of traffic.cars) {
      const turn = c.lane.nodes.find((n) => n.id === 'rem')
      const s = (turn.t - (c === car ? dc : db) + c.length) % c.length
      Object.assign(c, c.lane.sample(s), { s, v: c === car ? 9 : 5, idle: false, node: null })
    }
    for (let step = 0; step < 240; step++) {
      if (step === 120) p.x += 150
      traffic.update(0.05, p)
      assert(!overlaps(car, bike))
      assert(!overlaps(car, p) && !overlaps(bike, p))
    }
    for (const c of traffic.cars) {
      const turn = c.lane.nodes.find((n) => n.id === 'rem')
      const passed = (c.s - turn.t + c.length) % c.length
      assert(passed > 10 && passed < 200, c.type + ' blocked at ' + dc + '/' + db)
    }
  }
})
