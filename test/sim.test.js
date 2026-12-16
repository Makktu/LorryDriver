import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeYards, route, nearest, graph, shortest, wrap, distance } from '../src/map.js'
import { start, drive, Dispatch, resetTruck } from '../src/sim.js'

const yards = makeYards(() => 0),
  noop = () => {}
function fixture() {
  const p = start(),
    job = new Dispatch(yards, noop, () => 0.2)
  function step(n, letters = '') {
    const keys = new Set(letters)
    for (let i = 0; i < n; i++) {
      job.update(1 / 60, p)
      drive(1 / 60, p, keys, job, { solids: [] }, { cars: [] }, noop)
    }
  }
  return { p, job, step }
}
test('Every road is connected and all alternative yard pairs have a route', () => {
  const sites = new Map()
  for (let i = 0; i < 10; i++) for (const y of makeYards(() => i / 10)) sites.set(y.name, y)
  assert.equal(sites.size, 60)
  for (const reverse of [false, true]) {
    const seen = new Set(['start'])
    for (const k of seen)
      for (const [next, r] of graph[k]) if (!r.oneway || (reverse ? r.to : r.from) === k) seen.add(next)
    assert.equal(seen.size, Object.keys(graph).length)
  }
  for (const b of sites.values()) {
    assert.equal(nearest(...b.bay).r, b.r)
    assert.equal(nearest(...b.bay).d.toFixed(1), '22.0')
    for (const a of sites.values())
      if (a !== b) {
        const nav = route(...a.bay, b)
        assert(nav.dist >= distance(a.bay, b.bay) - 0.01)
        assert.deepEqual(nav.line.at(-1), b.bay)
      }
  }
})
test('Spawn and recovery are on the left in both directions', () => {
  const p = start(),
    r = nearest(p.x, p.z)
  assert(r.side < 0)
  for (const sign of [-1, 1]) {
    p.x = yards[0].pt(0, 18 * sign)[0]
    p.z = yards[0].pt(0, 18 * sign)[1]
    resetTruck(p, [])
    const n = nearest(p.x, p.z)
    assert(n.side * Math.cos(wrap(n.e.a - p.a)) < 0)
  }
})
test('Drive continuously to collection, brake and load, deliver and take another contract', () => {
  const { p, job, step } = fixture()
  const old = job.to
  assert(job.accept(p, job.board(job.from), 0))
  assert.notEqual(old, job.to)
  assert(!job.interact(p))
  step(531, 'w')
  step(72, ' ')
  step(30)
  step(125, 'a')
  step(167)
  assert(!job.interact(p))
  step(54, ' ')
  assert(job.inBay)
  assert(job.interact(p))
  assert(!job.interact(p))
  const before = [p.x, p.z]
  step(120, 'w')
  assert.deepEqual([p.x, p.z], before)
  step(30)
  assert(job.loaded)
  assert.equal(job.target, job.to)
  const target = job.to
  assert(!job.accept(p, job.board(job.from), 1))
  assert.equal(job.to, target)
  ;[p.x, p.z] = target.bay
  step(2)
  const pay = job.pay
  job.damage = 10
  assert(job.interact(p))
  step(150)
  assert.equal(job.count, 1)
  assert.equal(job.earnings, Math.round(pay * 0.9))
  assert.equal(job.from, target)
  assert(job.free && !job.target && !job.to)
  assert(job.accept(p, job.board(target), 0))
  assert(!job.loaded)
})
test('Weight changes acceleration, reverse has a delay and the parking brake holds', () => {
  const empty = fixture(),
    heavy = fixture()
  heavy.job.loaded = true
  empty.step(180, 'w')
  heavy.step(180, 'w')
  assert(heavy.p.v < empty.p.v)
  empty.step(100, ' ')
  assert.equal(empty.p.v, 0)
  empty.step(10, 's')
  assert.equal(empty.p.v, 0)
  empty.step(50, 's')
  assert(empty.p.v < 0)
  empty.p.park = true
  empty.step(60, 'w')
  assert.equal(empty.p.v, 0)
})

test('yards have stable, distinct shortlists and book the exact advertised route and pay', () => {
  const { job, p } = fixture()
  const sizes = new Set()
  for (const y of yards) {
    const offers = job.destinations(y)
    sizes.add(offers.length)
    assert.deepEqual(offers, job.destinations(y))
    assert.equal(new Set([y, ...offers]).size, offers.length + 1)
  }
  assert.deepEqual(sizes, new Set([1, 2, 3, 4, 5]))
  const board = job.board(job.from)
  const { cards } = board
  assert.equal(cards.length, 5)
  assert(cards.some((c) => c.via.includes('M69')))
  assert(cards[0].metres < 5000 && cards.at(-1).metres >= 14000)
  assert(cards.some((c) => c.metres >= 5000 && c.metres < 14000))
  assert(cards[0].pay < cards.at(-1).pay)
  for (const [i, c] of cards.entries()) {
    if (i) assert(cards[i - 1].metres <= c.metres)
    assert(job.accept(p, board, c.index))
    for (const key of ['to', 'pay', 'weight', 'cargo', 'metres']) assert.equal(job[key], c[key])
  }
  job.loaded = true
  assert(!job.accept(p, board, 0))
  assert(!job.leave(p))
})
test('Developer starts reset the active contract and face the road at every depot', () => {
  const { job, p } = fixture()
  job.earnings = 350
  p.metres = 123
  for (const yard of yards) {
    Object.assign(p, { v: 12, lift: 7, cruise: 17 })
    assert(job.startAt(p, yard))
    assert.equal(job.target, yard)
    assert.equal(job.from, yard)
    assert.equal(job.to.town, yard.town)
    assert.notEqual(job.to, yard)
    assert.equal(job.earnings, 350)
    assert.equal(p.metres, 123)
    assert.equal(p.lift, 0)
    assert.equal(p.cruise, 0)
    assert.equal(p.v, 0)
    assert(p.park && job.inBay && !job.loaded)
    assert(Math.abs(yard.local(p.x + Math.sin(p.a) * 22, p.z - Math.cos(p.a) * 22)[1]) < 1e-6)
    assert(job.interact(p))
    job.update(3, p)
    assert(job.loaded && !p.park && job.target === job.to)
  }
})
