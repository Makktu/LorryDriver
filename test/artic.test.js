import test from 'node:test'
import assert from 'node:assert/strict'
import { graph, makeYards } from '../src/map.js'
import { createTraffic, overlaps } from '../src/traffic.js'
import { journey } from '../src/flow.js'
import { rng } from '../src/art.js'
import { start, Dispatch, drive } from '../src/sim.js'
import { trade } from '../src/fleet.js'
import { aligned, clearance, couple, dock, follow } from '../src/artic.js'

test('Warwick Street and Lawrence Sheriff Street both feed Dunchurch Road without locking each other out', () => {
  const id = '15828018'
  const ai = createTraffic(),
    rand = rng(1)
  ai.cars.splice(6)
  ai.cars.forEach((c, i) => {
    const name = i % 2 ? 'Warwick Street' : 'Lawrence Sheriff Street'
    const r = graph[id].find(([, r]) => r.name === name)[1],
      d = 18 + Math.floor(i / 2) * 12
    assert.equal(r.to, id)
    const lane = journey(r, r.len - d, false, rand)
    Object.assign(c, lane.sample(0), { s: 0, lane, length: lane.length, v: 4 })
  })
  for (let i = 0; i < 900; i++) {
    ai.update(1 / 20, { x: 0, z: 0, a: 0, v: 0 })
    for (const c of ai.cars) assert(!ai.cars.some((b) => c !== b && overlaps(c, b)))
  }
  ai.cars.forEach((c, i) => assert(c.s > 24 + 12 * Math.floor(i / 2)))
})

test('articulation converges forward and grows in reverse with the kingpin constrained', () => {
  for (const dir of [1, -1]) {
    const p = { x: 0, z: 0, a: 0 }
    let t = aligned(p, 0.3)
    for (let i = 0; i < 120; i++) {
      p.z -= dir * 0.05
      t = follow(p, t, 1 / 60)
      assert(clearance(p, t).distance < 1e-8)
    }
    assert(dir === 1 ? t.a < 0.2 : t.a > 0.5)
  }
})
function setup() {
  const p = start(),
    j = new Dispatch(
      makeYards(() => 0.1),
      () => {},
      () => 0.1,
    )
  j.earnings = 300000
  assert(trade(j, p, 3))
  j.startAt(p, j.yards[0])
  return { p, j }
}
test('couple, load, reverse onto the delivery door, drop, unload and upgrade', () => {
  const { p, j } = setup()
  assert(!j.interact(p))
  couple(p, j)
  assert(!p.trailer.coupled)
  const back = () => {
    p.park = false
    p.v = -1
    for (let i = 0; i < 324; i++) {
      drive(1 / 60, p, new Set(), j, { solids: [] }, { cars: [] }, () => {})
      assert.notEqual(p.v, 0)
      p.v = -1
    }
    p.v = 0
    j.update(0, p)
  }
  back()
  couple(p, j)
  assert(p.trailer.coupled)
  assert(j.interact(p))
  j.update(3, p)
  assert(j.loaded)
  couple(p, j)
  assert(p.trailer.coupled)
  ;[p.x, p.z] = j.to.pt(0, 12)
  p.a = j.to.a - (j.to.side * Math.PI) / 2
  p.trailer = aligned(p)
  assert(!dock(p.trailer, j.to).ready)
  back()
  assert(!j.interact(p))
  assert(dock(p.trailer, j.to).ready)
  assert(!dock({ ...p.trailer, a: p.trailer.a + 0.3 }, j.to).ready)
  couple(p, j)
  assert(!p.trailer.coupled)
  assert(j.interact(p))
  j.update(3, p)
  assert.equal(j.count, 1)
  assert(trade(j, p, 4))
  assert(j.free && !p.trailer?.coupled)
  ;[p.x, p.z] = j.from.pt(0, 12)
  assert(j.accept(p, j.board(j.from), 0))
  assert(j.weight > 25)
})
test('trailer-only impacts stop the tractor and roll back the hitch', () => {
  const { p, j } = setup()
  p.trailer = aligned(p)
  const t = p.trailer,
    old = [p.x, p.z, p.a]
  p.park = false
  p.v = -2
  drive(0.05, p, new Set(), j, { solids: [] }, { cars: [{ ...t, d: 1 }] }, () => {})
  assert.deepEqual([p.x, p.z, p.a], old)
  assert.equal(p.v, 0)
  assert.equal(p.trailer, t)
})
