import test from 'node:test'
import assert from 'node:assert/strict'
import { crossings, service, gateBlocks, sampleRail, updateCrossings } from '../src/railway.js'
import { start, drive } from '../src/sim.js'
import { stations, fuelStep, pumpAt, refuel, fuelColour, litres } from '../src/fuel.js'
import { createTraffic } from '../src/traffic.js'
import { journey } from '../src/flow.js'
import { rng } from '../src/art.js'
import { along } from '../src/map.js'

const away = { x: 0, z: 0, a: 0, v: 0 }
test('all road barriers have a service on each mapped through track', () => {
  assert.deepEqual(crossings.map((c) => c.r.name).sort(), [
    'Blackhorse Road',
    'Coundon Road',
    'Wheelwright Lane',
  ])
  for (const c of crossings) {
    assert.equal(c.tracks.length, c.r.name === 'Wheelwright Lane' ? 1 : 2)
    assert(!c.r.controls.some((e) => e.kind === 'signal' && Math.abs(e.s - c.s) < 17))
    const { line, pos } = c.tracks[0]
    const train = service(line, 23, pos)
    const [x, z] = sampleRail(line, train.front)
    assert(Math.hypot(x - c.x, z - c.z) < 3)
    assert.equal(service(line, 24, pos).front - train.front, line.speed)
    if (!line.freight) assert.notEqual(train.freight, service(line, 23 + line.period, pos).freight)
    else assert(train.freight)
  }
})
test('a car queues behind the barrier, waits for the tail and drives away', () => {
  const c = crossings.find((c) => c.r.name === 'Blackhorse Road')
  const ai = createTraffic(),
    car = ai.cars[0]
  ai.cars.splice(1)
  const step = (t) => {
    for (let i = 0; i < t * 60; i++) ai.update(1 / 60, away)
  }
  car.idle = true
  step(10)
  assert(c.closed && c.down === 0)
  const lane = journey(c.r, c.s - 45, false, rng(17))
  Object.assign(car, lane.sample(0), {
    lane,
    s: 0,
    v: 8,
    rules: { stop: Infinity, cap: 8 },
    idle: false,
    length: lane.length,
  })
  step(14)
  assert.equal(c.down, 1)
  assert(car.s > 24 && car.s + car.d < 35 && car.v === 0)
  const before = along(c.r, c.s - 12.4),
    after = along(c.r, c.s - 11.9)
  assert(gateBlocks(after[0], after[1], before[0], before[1]))
  assert(!gateBlocks(c.x, c.z, c.x, c.z))
  step(5)
  assert.equal(car.v, 0)
  step(10)
  assert(!c.closed && car.s > 45)
})
test('a stranded lorry holds the approaching train until clear', () => {
  const c = crossings[0],
    { line, pos } = c.tracks[0]
  for (let i = 0; i < 26 * 60; i++) updateCrossings(i / 60, 1 / 60, c, [])
  assert(service(line, 26, pos).front < pos - 20)
  for (let i = 26 * 60; i < 34 * 60; i++) updateCrossings(i / 60, 1 / 60, away, [])
  assert(service(line, 34, pos).front > pos)
})
test('forecourts are off the carriageway and the pump bills only dispensed fuel', () => {
  assert(stations.length >= 70)
  for (const site of stations) {
    assert.equal(pumpAt({ x: site.x, z: site.z }), undefined)
    const [x, z] = site.bay
    assert.equal(pumpAt({ x, z }), site)
  }
  const [x, z] = stations[0].bay
  const p = { ...start(), x, z, fuel: 8, v: 3 },
    job = { earnings: 0 },
    noop = () => {}
  refuel(p, job, noop)
  assert(!p.filling)
  p.v = 0
  refuel(p, job, noop)
  assert(p.park && p.filling)
  fuelStep(p, job, 2, noop)
  assert.equal(p.fuel, 28)
  assert.equal(job.earnings, -31)
  refuel(p, job, noop)
  assert(!p.filling)
  refuel(p, job, noop)
  fuelStep(p, job, 8, noop)
  assert.equal(p.fuel, 100)
  assert.equal(job.earnings, -143)
  assert(!p.filling)
  assert.equal(litres(99.999), '100 L')
})
test('low and critical colours, load and gradient consumption, empty tank and recovery', () => {
  assert.notEqual(fuelColour(26, 0), fuelColour(25, 0))
  assert.notEqual(fuelColour(10, 0), fuelColour(10, 0.7))
  const p = { ...start(), v: 15, engineLoad: 0.85 },
    q = { ...p, grade: 0.06 },
    noop = () => {}
  fuelStep(p, {}, 10, noop)
  fuelStep(q, { loaded: true, weight: 9 }, 10, noop)
  assert(q.fuel < p.fuel)
  const job = { clock: 0, yards: [], earnings: 0 }
  Object.assign(p, { v: 0, fuel: 0, cruise: 12 })
  for (const key of ['s', 'w'])
    for (let i = 0; i < 90; i++)
      drive(1 / 60, p, new Set([key]), job, { solids: [] }, { cars: [] }, noop)
  assert.equal(p.v, 0)
  assert.equal(p.cruise, 0)
  refuel(p, job, noop)
  assert.equal(p.fuel, 15)
  assert.equal(job.earnings, -80)
})
