import test from 'node:test'
import assert from 'node:assert/strict'
import { indexKerb, kerbTravel, kerbStep, suspension } from '../src/kerbs.js'
import { fleet } from '../src/fleet.js'
import { aligned } from '../src/artic.js'
import { drive, start, Dispatch } from '../src/sim.js'
import { makeYards } from '../src/map.js'
import { cargoImpactDamage } from '../src/maintenance.js'

const dt = 1 / 60
function edge(z = 0, left = -6, right = 6, h = 0) {
  const kerbs = new Map()
  indexKerb(kerbs, { x: left, z, nx: 0, nz: -1 }, { x: right, z }, h)
  return (...args) => kerbTravel([{ kerbs }], ...args)
}

test('wheel sweeps only hit visible kerbs on the same deck, including at tile seams', () => {
  const travel = edge(8, -1, 1)
  assert.equal(travel(0, 8.2, 0, -0.4, 0), 0.4)
  assert.equal(travel(0, 7.8, 0, 0.4, 0), -0.4)
  assert.equal(travel(0, 8.2, 0, -0.4, 5), 0)
  assert.equal(travel(1.5, 8.2, 0, -0.4, 0), 0)
  assert.equal(travel(0, 8.2, 1, 0, 0), 0)
})

test('approach angle and speed control heave, pitch, roll and momentum in either direction', () => {
  function hit(speed, angle = 0, travel = edge()) {
    const u = Math.sin(angle) * speed * dt,
      v = -Math.cos(angle) * speed * dt
    const p = { x: u / 2, z: 2.78 * Math.cos(angle) + v / 2, a: angle, v: speed }
    kerbStep(dt, p, [p.x - u, p.z - v, p.a], null, fleet[0], travel)
    return { ...suspension(p), loss: Math.abs(speed) - Math.abs(p.v) }
  }
  const fast = hit(15),
    slow = hit(2),
    off = hit(-8),
    one = hit(15, 0, edge(0, 0, 4))
  const glance = hit(15, 1.3, edge(-1.032 * Math.sin(1.3)))
  assert.ok(fast.y > slow.y && slow.y > 0 && off.y < 0)
  assert.ok(fast.pitch > 0 && off.pitch < 0)
  assert.ok(fast.loss > slow.loss && slow.loss > 0 && off.loss > 0)
  assert.ok(one.roll > 0 && fast.roll === 0)
  assert.ok(glance.y > 0 && glance.y < one.y)
})

test('a trailer axle sends a smaller kick through the hitch and settles without further inputs', () => {
  const p = { x: 0, z: -10, a: 0, v: 6 }
  p.trailer = aligned(p)
  const old = [0, -9.9, 0],
    before = aligned({ ...p, z: -9.9 })
  const travel = edge(p.trailer.z + 2.17 + 0.05)
  kerbStep(dt, p, old, before, fleet[3], travel)
  const s = suspension(p)
  assert.ok(s.rear > s.y && s.y > 0 && s.pitch < 0)
  for (let i = 0; i < 90; i++) kerbStep(dt, p, [0, -10, 0], p.trailer, fleet[3], travel)
  assert.ok(Math.abs(s.y) + Math.abs(s.rear) < 0.00001)
})

test('a loaded lorry mounts and reverses over a kerb without damage or stopping', () => {
  const p = { ...start(), a: 0, v: 10 }
  const job = new Dispatch(
    makeYards(() => 0.4),
    () => {},
    () => 0.4,
  )
  job.loaded = true
  const world = { solids: [], kerbTravel: edge(p.z - 2.83, p.x - 6, p.x + 6) }
  const tick = () => drive(dt, p, new Set(), job, world, { cars: [] }, () => {})
  tick()
  assert.ok(p.v > 9 && p.v < 9.95 && suspension(p).y > 0)
  p.v = 0
  for (let i = 0; i < 90; i++) tick()
  p.v = -4
  for (let i = 0; i < 3; i++) tick()
  assert.ok(p.v < 0 && suspension(p).y < 0)
  assert.equal(job.damage, 0)
  assert.equal(p.vehicleDamage, 0)
})

test('cargo restraints absorb small hits and cap severe damage separately from truck damage', () => {
  assert.deepEqual([0, 5, 12, 18, 30, 40, 56, 112].map(cargoImpactDamage), [0, 0, 0, 1, 4, 9, 21, 25])
})
