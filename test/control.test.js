import { driveTime, duration, margin, handlingTime } from '../src/journey.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { control, roads, along, makeYards, route, liftAt } from '../src/map.js'
import { restriction, MotorwayControl, delay } from '../src/control.js'
import { laneOffset } from '../src/motorways.js'
import { drive, start, resetTruck, Dispatch } from '../src/sim.js'
import { trafficRules, mph } from '../src/rules.js'
import { createTraffic } from '../src/traffic.js'
import { journey } from '../src/flow.js'
import { rng } from '../src/art.js'

const r = roads.find((r) => r.from === '337654' && r.mainline)
const yards = makeYards(() => 0)
const away = { x: 0, z: 0, a: 0, v: 0 }
function setup(mode = 'Roadworks') {
  control.random = () => 0.25
  control.set(mode)
  return r.control
}
test('automatic incidents avoid the player, expire and recur in driving time', () => {
  const road = { len: 3000, mainline: true, lanes: 3, ref: 'M6' }
  const system = new MotorwayControl(
    [road],
    (_, s) => [s, 0],
    () => 0.8,
  )
  system.set('Auto', { x: 500, z: 0 })
  const event = road.control
  assert(event.start > 1550 && event.type === 'Incident' && event.lane === 2)
  system.advance(event.until)
  assert.equal(road.control, undefined)
  system.advance(200)
  assert(road.control && road.control !== event)
  system.set('Clear')
  assert.equal(system.active.length, 0)
})
test('speed steps, red X and weather restrictions apply only on the affected carriageway', () => {
  const e = setup()
  assert.equal(restriction(r, e.warning - 1), null)
  assert.equal(restriction(r, e.warning).limit, 60)
  assert.equal(restriction(r, e.warning).closed, -1)
  assert.equal(restriction(r, e.start).closed, 0)
  assert.equal(restriction(r, e.start).limit, 50)
  assert.equal(restriction(r, e.end), null)
  control.advance(0.1, away, { fog: 1 })
  assert.equal(e.limit, 40)
  control.advance(0.1, away, { fog: 0 })
  assert.equal(e.limit, 50)
  assert(delay(r, e.end + 1, r.len) === 0)
  const s = e.start + 42,
    [x, z, a] = along(r, s, laneOffset(r))
  const p = { ...start(), x, z, a, lift: liftAt(r, s) }
  drive(0.01, p, new Set(), { yards }, { solids: [] }, { cars: [] }, () => {})
  assert.match(p.motorWarning, /RED X/)
  assert.equal(p.limit, 50)
  assert(resetTruck(p, []))
  assert(Math.hypot(p.x - x, p.z - z) > 3.5)
  control.set('Clear')
  assert.equal(restriction(r, s), null)
})
test('live routing can divert and restore an M6 haul without changing its quote', () => {
  control.set('Clear')
  const job = new Dispatch(
    yards,
    () => {},
    () => 0.1,
  )
  const p = start()
  const depot = yards.find((y) => y.name === 'Binley Exchange')
  assert(job.leave(p))
  ;[p.x, p.z] = depot.bay
  const board = job.board(depot)
  const card = board.cards.find((c) => c.to.name === 'Rugby · Brownsover')
  assert(job.accept(p, board, card.index))
  const pay = job.pay
  const plan = () => route(...job.from.bay, job.to)
  assert.deepEqual(plan().motorways, ['M6'])
  const clearSeconds = driveTime(plan().timing)
  setup()
  assert(driveTime(plan().timing) > clearSeconds)
  assert.equal(plan().disruption.event.type, 'Roadworks')
  setup('Incident')
  assert.deepEqual(plan().motorways, [])
  const diverted = job.board(depot).cards.find((c) => c.to === job.to)
  assert.deepEqual(diverted.via, [])
  assert.equal(diverted.pay, card.pay)
  assert.notEqual(driveTime(diverted.timing), driveTime(card.timing))
  control.set('Clear')
  assert.equal(job.pay, pay)
  assert.deepEqual(plan().motorways, ['M6'])
})
test('traffic approaches the X at reduced speed, uses an open lane then returns left', () => {
  const e = setup('Incident')
  const ai = createTraffic(),
    c = ai.cars[0],
    lane = journey(r, e.warning - 120, false, rng(9))
  ai.cars.splice(1)
  Object.assign(c, lane.sample(0), { v: 28, type: 'car', desired: 30, s: 0, lane, length: lane.length })
  let passed = false
  for (let i = 0; i < 2200; i++) {
    ai.update(1 / 30, away)
    const s = c.s + e.warning - 120
    if (s > e.start && s < e.end) {
      assert(c.v <= 40 * mph + 0.01)
      assert(lane.position(c.s) > 0.95)
      passed = true
    }
  }
  assert(passed && lane.position(c.s) === 0)
  const inside = journey(r, e.start + 40, false, rng(1))
  assert.equal(inside.position(0), 1)
})
test('a blocked merge stops upstream with room to resume once the gap opens', () => {
  const e = setup(),
    lane = journey(r, e.start - 210, false, rng(7))
  const c = { s: 0, v: 20, a: 0, x: 0, z: 0, d: 3, lane, type: 'lorry', desired: 25 }
  const beside = { ...c, x: 3.65 }
  lane.planLane(c, [beside])
  const stop = trafficRules(c, away, 0, 1).stop
  assert(stop > 0 && stop < 160)
  c.s = stop
  c.v = 0
  lane.planLane(c, [])
  assert.equal(lane.position(c.s + 65), 1)
  assert(trafficRules(c, away, 0, 1).stop > 0)
})

test('journey times include stops, respond to weather and weight and reach zero at the depot', () => {
  const yard = yards[0]
  const trip = route(...yards[6].bay, yard)
  assert(trip.timing.moving > 0 && trip.timing.waiting > 0)
  const dry = driveTime(trip.timing)
  assert(dry > trip.timing.moving)
  assert(driveTime(trip.timing, { rain: 1 }) > dry)
  assert(driveTime(trip.timing, { fog: 1 }) > dry)
  assert(driveTime(trip.timing, {}, 15, true) > dry)
  assert.equal(driveTime(route(...yard.bay, yard).timing), 0)
  assert.equal(duration(63), '1m 03s')
  assert.equal(margin(-15), '15s short')
  assert.equal(margin(30), '30s spare')
  assert(handlingTime(true) > handlingTime(false))
})
test('express time follows the legal-speed forecast and reserves time for both artic manoeuvres', () => {
  const job = new Dispatch(yards, () => {})
  for (const tier of [0, 3, 4]) {
    job.tier = tier
    const dry = job.board(yards[1], {}).cards.find((c) => c.until)
    const fog = job.board(yards[1], { fog: 1 }).cards.find((c) => c.until)
    assert(fog.seconds > dry.seconds)
    const driving = driveTime(fog.timing, { fog: 1 }, fog.weight, tier > 0)
    const handling = tier > 0 ? 75 + 120 : 30
    assert.equal(fog.seconds, driving + handling + Math.max(45, Math.ceil(driving * 0.12)))
    assert.equal(handlingTime(tier > 0, true), tier > 0 ? 120 : 15)
  }
})
