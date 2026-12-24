import test from 'node:test'
import assert from 'node:assert/strict'
import { createTraffic } from '../src/traffic.js'

function queue(random = () => 0) {
  const ai = createTraffic(undefined, random)
  ai.cars.length = 1
  const [c] = ai.cars
  const p = { x: 0, z: 6.35, d: 4.1, a: 0, v: 0 }
  const lane = { nodes: [], events: [], length: 1e9, sample: (s) => ({ x: 0, z: -s, a: 0 }) }
  Object.assign(c, lane.sample(0), { lane, length: lane.length, s: 0, d: 2, w: 1, v: 0 })
  function run(steps, people = []) {
    const toots = []
    for (let i = 0; i < steps; i++) {
      const driver = ai.update(0.05, p, people)
      if (driver) toots.push(driver)
    }
    return toots
  }
  return { ai, c, p, run }
}
test('a short toot can prompt a driver stuck on the rear clearance margin', () => {
  const { ai, c, p, run } = queue()
  run(20)
  assert.equal(c.s, 0)
  ai.honk(p)
  run(4)
  assert.equal(c.s, 0)
  run(24)
  assert.ok(c.s > 0.5)
})
test('a stubborn driver ignores repeated toots until they have moved on', () => {
  let draws = 0
  const { ai, c, p, run } = queue(() => (draws++ === 0 ? 0.95 : 0))
  for (let i = 0; i < 10; i++) {
    ai.honk(p)
    run(10)
  }
  assert.equal(draws, 1)
  assert.equal(c.s, 0)
  p.z += 6
  run(60)
  assert.ok(c.s > 3)
  assert.ok(!c.horn)
})
test('a toot cannot override red lights or pedestrians', () => {
  for (const red of [true, false]) {
    const { ai, c, p, run } = queue()
    if (red) c.lane.events.push({ kind: 'signal', t: 2.2, axis: 0, offset: 25 })
    ai.honk(p)
    run(60, red ? [] : [{ walker: true, x: 0, z: -2.8, a: 0, v: 0, w: 0.3, d: 0.3 }])
    assert.equal(c.s, 0)
  }
})
test('moving, oncoming, adjacent, distant and grade-separated drivers ignore a toot', () => {
  for (const pose of [{ v: 4 }, { a: Math.PI }, { x: 3 }, { z: -40 }, { lift: 6 }]) {
    const { ai, c, p } = queue()
    Object.assign(c, pose)
    ai.honk(p)
    assert.ok(!c.horn)
  }
})

test('patience starts on green, with only one complaint during a long stop', () => {
  const { p, c, run } = queue()
  p.z = -7.5
  c.lane.events.push({ kind: 'signal', t: 13, axis: 0, offset: 38 })
  assert.equal(run(240).length, 0)
  assert.deepEqual(run(500), [c])
})
test('patient drivers and those behind a blocked exit keep quiet', () => {
  const patient = queue(() => 0.9)
  patient.p.z = -7.5
  assert.equal(patient.run(300).length, 0)
  const { p, c, run } = queue()
  p.z = -7.5
  assert.equal(run(250, [{ walker: true, x: 0, z: -15, w: 0.3, d: 0.3, v: 0, a: 0 }]).length, 0)
  assert.equal(run(30).length, 0)
  assert.deepEqual(run(60), [c])
})
test('the driver behind a coupled trailer can toot, then cancels if the lorry moves', () => {
  const { p, c, run } = queue()
  p.z = -18
  p.d = 3
  p.trailer = { x: 0, z: -10, v: 0, a: 0, w: 1.28, d: 6.8, coupled: true }
  assert.equal(run(40).length, 0)
  p.v = 1
  assert.equal(run(80).length, 0)
  p.v = 0
  assert.deepEqual(run(80), [c])
})

// A stopped pair, too close for the normal planning margin but with no
// actual overlap. Hold off automatic negotiation to isolate the horn.
function npcQueue(random) {
  const q = queue(random)
  const { c, p, ai } = q
  p.x = 20
  c.retry = 100
  const rear = {
    ...c,
    id: 100,
    z: 4.25,
    retry: 100,
    lane: { ...c.lane, sample: (s) => ({ x: 0, z: 4.25 - s, a: 0 }) },
  }
  ai.cars.push(rear)
  return { ...q, rear }
}

test('a following NPC can prompt a hesitant leader and get both moving', () => {
  const { c, rear, run } = npcQueue(() => 0)
  assert.equal(run(55).length, 0)
  const toots = run(65)
  assert.equal(toots.length, 1)
  assert.equal(toots[0], rear)
  assert.ok(c.s > 2 && rear.s > 0)
})
test('an NPC can ignore another driver without repeated complaints', () => {
  const draws = [0, 0, 0.99]
  const { c, run } = npcQueue(() => draws.shift() ?? 0)
  assert.equal(run(500).length, 1)
  assert.equal(c.s, 0)
  assert.equal(c.horn.at, Infinity)
})
test('the rear NPC stays quiet at red and when the player blocks the exit', () => {
  const { c, p, run } = npcQueue(() => 0)
  c.lane.events.push({ kind: 'signal', t: 2.5, offset: 25, axis: 0 })
  assert.equal(run(120).length, 0)
  c.lane.events.length = 0
  p.x = 0
  p.z = -9
  const complaints = run(120)
  assert.equal(complaints.length, 1)
  assert.equal(complaints[0], c)
  assert.ok(!c.horn)
  p.x = 20
  assert.equal(run(220).length, 1)
})
