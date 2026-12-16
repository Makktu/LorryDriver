import test from 'node:test'
import assert from 'node:assert/strict'
import { roads, graph, matchRoad, makeYards, route, shortest, along, liftAt } from '../src/map.js'
import { chooseLane, laneOffset } from '../src/motorways.js'
import { truckLimit } from '../src/rules.js'
import { journey } from '../src/flow.js'
import { createTraffic, overlaps } from '../src/traffic.js'
import { Dispatch, drive, start, resetTruck } from '../src/sim.js'
import { rng } from '../src/art.js'

const yards = makeYards(() => 0)
const main = roads.find((r) => r.from === '337654' && r.mainline)
const vehicle = (r, s, index = 0) => {
  const [x, z, a] = along(r, s, laneOffset(r, index))
  return { ...start(), x, z, a, lift: liftAt(r, s) }
}
test('motorway sections keep mapped directions, lane widths, exits and upstream countdowns', () => {
  for (const ref of ['M6', 'M69', 'M40', 'M45']) {
    const sections = roads.filter((r) => r.mainline && r.ref === ref)
    assert(sections.length > 0)
    assert(sections.some((r) => r.interchange))
    for (const r of sections) {
      assert(r.oneway)
      assert(r.lanes >= 2 && r.lanes <= 4)
      assert(truckLimit(r, false) <= 60)
      assert(Math.abs(laneOffset(r) + r.w - 2.175) < 1e-6)
      if (graph[r.to].some(([, q]) => q.from === r.to && !q.mainline)) assert(r.interchange)
      if (r.interchange) {
        const markers = sections.flatMap((q) => q.boards ?? []).filter((b) => b.exit === r.interchange)
        assert.equal(markers.length, 6)
      }
    }
  }
  for (const r of roads.filter((r) => r.slip)) {
    assert(r.oneway)
    if (r.merge) assert(!r.controls.some((c) => c.kind === 'give_way'))
  }
})
test('satnav weighs travel time, measures actual distance and announces the correct motorway exit', () => {
  const rugby = yards.find((y) => y.town === 'Rugby'),
    bedworth = yards.find((y) => y.town === 'Bedworth')
  const m6 = route(...rugby.bay, bedworth)
  assert.deepEqual(m6.motorways, ['M6'])
  assert(m6.dist > shortest(rugby.r.to, bedworth.r.from).len + 1000)
  assert.deepEqual(route(...yards[0].bay, yards.at(-1)).motorways, ['M69'])
  assert.deepEqual(
    route(
      ...yards[0].bay,
      yards.find((y) => y.name === 'Corporation Street Stores'),
    ).motorways,
    [],
  )
  const p = vehicle(main, main.len - 450)
  const turn = route(p.x, p.z, yards.at(-1), p.a, p.lift).turn
  assert.match(turn.name, /J1.*A5.*Hinckley/)
  assert(Math.abs(turn.d - 450) < 0.1)
})
test('overtaking checks rear traffic, returns left, prepares for exits and excludes heavy vehicles from the outer lane', () => {
  const c = { type: 'car', v: 23, desired: 30, a: 0, x: 0, z: 0 }
  const slow = { ...c, v: 16, z: -57 }
  assert.equal(chooseLane(c, main, 0, false, [slow]), 1)
  assert.equal(chooseLane(c, main, 0, false, [slow, { ...c, v: 32, x: 3.65, z: 29 }]), 0)
  assert.equal(chooseLane(c, main, 0, true, [slow]), 0)
  assert.equal(chooseLane(c, main, 1, false, []), 0)
  assert.equal(chooseLane(c, main, 1, false, [slow, { ...c, x: -3.65 }]), 2)
  assert.equal(chooseLane({ ...c, type: 'lorry' }, main, 1, false, [slow, { ...c, x: -3.65 }]), 1)
  const lane = journey(main, 1500, false, rng(6))
  lane.planLane({ ...c, s: 0 }, [slow])
  assert.equal(lane.indicator(1), 1)
  assert(lane.position(40) > 0.4 && lane.position(40) < 0.6)
  assert.equal(lane.position(90), 1)
  lane.planLane({ ...c, s: 120 }, [])
  assert.equal(lane.indicator(125), -1)
  assert.equal(lane.position(220), 0)
})
test('a motorway car overtakes a stationary player without contact, then moves back left', () => {
  const ai = createTraffic(),
    c = ai.cars[0]
  ai.cars.splice(1)
  const lane = journey(main, 1200, false, rng(1))
  Object.assign(c, lane.sample(0), { s: 0, type: 'car', desired: 30, v: 24, lane, length: lane.length })
  const p = vehicle(main, 1300)
  let right = 0
  for (let i = 0; i < 600; i++) {
    ai.update(1 / 30, p)
    assert(!overlaps(c, p))
    right = Math.max(right, lane.position(c.s))
  }
  assert(right > 0.98)
  assert(c.s > 250)
  assert.equal(lane.position(c.s), 0)
})
test('player gets an outer lane warning and recovery places the lorry in the left lane', () => {
  const p = vehicle(main, 900, 2)
  drive(1 / 60, p, new Set(), { yards }, { solids: [] }, { cars: [] }, () => {})
  assert.match(p.motorWarning, /Move left/)
  assert.equal(p.limit, 60)
  assert(resetTruck(p, []))
  const left = vehicle(main, 900)
  assert(Math.hypot(p.x - left.x, p.z - left.z) < 0.01)
})

test('M6 joining traffic yields to a parallel mainline vehicle and accelerates into a clear gap', () => {
  const ramp = roads.find((r) => r.merge && r.to === '574180')
  const through = graph[ramp.to].map(([, r]) => r).find((r) => r.mainline && r.to === ramp.to)
  const ai = createTraffic(),
    c = ai.cars[0]
  ai.cars.splice(1)
  const lane = journey(ramp, ramp.len - 166, false, rng(4))
  Object.assign(c, lane.sample(0), { s: 0, v: 21, lane, length: lane.length })
  const p = { ...vehicle(through, through.len - 172), v: 23 }
  ai.update(0.02, p)
  assert(c.target < 17)
  p.x = 0
  p.z = 0
  for (let i = 0; i < 20; i++) ai.update(0.02, p)
  assert(c.target > 19)
  for (let i = 0; i < 300; i++) ai.update(1 / 30, p)
  assert(c.rules.road.mainline)
  assert(c.v > 20)
})

test('mainline drivers stay routed past the exit without snapping to a parallel slip', () => {
  for (const r of roads.filter((r) => r.mainline)) {
    for (let s = 3; s < r.len - 3; s += 4) {
      const p = vehicle(r, s)
      const q = matchRoad(p.x, p.z, p.a, p.lift)
      assert(q.r.mainline && q.r.ref === r.ref, r.from + ' ' + s)
    }
  }
})
test('both featured motorway runs have a real collection and a routed motorway leg', () => {
  const job = new Dispatch(
    yards,
    () => {},
    () => 0.45,
  )
  for (const ref of ['M6', 'M69']) {
    const p = start()
    const depot = yards.find((y) => y.name === (ref === 'M6' ? 'Binley Exchange' : 'St James Freight'))
    assert(job.leave(p))
    ;[p.x, p.z] = depot.bay
    const board = job.board(depot)
    const card = board.cards.find(
      (c) => c.to.name === (ref === 'M6' ? 'Rugby · Brownsover' : 'Hinckley · Rugby Rd'),
    )
    assert(job.accept(p, board, card.index))
    assert.deepEqual(job.via, [ref])
    assert.equal(job.target, job.from)
    assert(job.metres > 17000)
    assert.equal(job.offers[job.offer], job.to)
  }
})
