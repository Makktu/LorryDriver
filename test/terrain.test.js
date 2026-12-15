import test from 'node:test'
import assert from 'node:assert/strict'
import { Terrain } from '../src/terrain.js'
import { pack, tiles } from '../scripts/fixtures.mjs'
import { edges, origin, roads, along, makeYards } from '../src/map.js'
import { drive, start } from '../src/sim.js'

const terrain = new Terrain(origin, pack)
for (const { corrections: c } of tiles)
  for (let k = 0; k < c.length; k += 2) terrain.corrections.set(c[k], c[k + 1] / 1000)
const sites = new Map()
for (let i = 0; i < 10; i++) for (const y of makeYards(() => i / 10)) sites.set(y.name, y)
const yards = [...sites.values()]
terrain.prepareYards(yards)
const hill = roads.find((r) => r.id === 151621151)
const up = along(hill, 36, -hill.w / 2)
const down = along(hill, 78, hill.w / 2)
down[2] += Math.PI

test('national grid orientation, datum, rebasing and tile replacement', () => {
  assert.equal(terrain.survey(10000, 19790), 67.64)
  assert.equal(terrain.survey(11425, 20920), 78.83)
  const field = new Terrain([origin[0] + 250, origin[1] - 250], { ...pack, tiles: [] })
  const tile = pack.tiles.find(([e, n]) => e === 436500 && n === 276500)
  field.register(tile)
  assert.equal(field.survey(10250, 20040), terrain.survey(10500, 20290))
  field.release(...tile)
  assert.throws(() => field.survey(10250, 20040), /Missing terrain/)
  field.register(tile)
  assert.equal(field.survey(10250, 20040), 77.5)
})

test('height and grade match across each internal tile boundary', () => {
  // Sample close enough to include steep off-road quarry walls.
  const eps = 0.0001
  function seam(sample) {
    const y = sample(0),
      l = sample(-eps),
      r = sample(eps)
    assert(Math.abs(r - l) < 0.0003)
    assert(Math.abs(r + l - 2 * y) / eps < 0.001)
  }
  for (const [e, n] of pack.tiles) {
    const x = e - origin[0],
      z = origin[1] - n
    for (let offset = 7; offset < pack.size; offset += 13) {
      if (terrain.tiles.has(e - pack.size)) seam((d) => terrain.survey(x + d, z - offset))
      if (terrain.tiles.get(e).has(n - pack.size)) seam((d) => terrain.survey(x + offset, z + d))
    }
  }
})

test('every road has continuous coverage and all 60 level pads leave centrelines intact', () => {
  for (const r of roads)
    for (let d = 0; d < r.len; d += 2) {
      const [x, z, a] = along(r, d)
      const y = terrain.height(x, z)
      assert(y > 42 && y < 182)
      assert.equal(y, terrain.roadHeight(x, z))
      assert(
        Math.abs(terrain.pose(x, z, a).grade) < 0.12,
        r.name + ' ' + x + ' ' + z + ' ' + terrain.pose(x, z, a).grade,
      )
    }
  assert.equal(yards.length, 60)
  for (const yard of yards)
    for (const u of [-9, 9])
      for (const v of [18, 26]) {
        assert.equal(terrain.height(...yard.pt(u, v)), terrain.height(...yard.bay))
      }
})

function run(pt, weight, keys, ticks, v = 0, wet = 0, extra = {}) {
  const [x, z, a] = pt,
    p = { ...start(), x, z, a, v, ...extra }
  const input = new Set(keys)
  for (let i = 0; i < ticks; i++)
    drive(
      1 / 60,
      p,
      input,
      { yards, weight, loaded: weight > 0, clock: i / 60 },
      { terrain, solids: [] },
      { cars: [] },
      () => {},
      { wet },
    )
  return p
}

test('Dunsmore Avenue climbing, coasting and automatic downshift under load', () => {
  const empty = run(up, 0, 'w', 240),
    laden = run(up, 9.7, 'w', 240)
  assert(empty.grade > 0.04 && empty.grade < 0.06)
  assert(empty.v > 7.3 && empty.v < 7.5)
  assert(laden.v > 4.5 && laden.v < 4.7)
  assert(
    laden.engineLoad > empty.engineLoad &&
      (100 - laden.fuel) / laden.metres > (100 - empty.fuel) / empty.metres,
  )
  assert(run(up, 9.7, 'w', 1, 12).gear < run(up, 0, 'w', 1, 12).gear)
  assert(run(up, 9.7, '', 60, 8).v < 8)
  assert(run(down, 9.7, '', 60, 8).v > 8)
  assert(run(down, 9.7, '', 60, 8).v > run(down, 0, '', 60, 8).v)
})
test('wet braking from 30 mph, hill hold and reverse on Dunsmore Avenue', () => {
  const stop = (pt, weight) => run(pt, weight, ' ', 360, 30 * 0.44704, 1)
  const uphill = stop(up, 9.7),
    downhill = stop(down, 9.7)
  assert.equal(downhill.v, 0)
  assert(uphill.metres > 23 && uphill.metres < 24)
  assert(downhill.metres > 32 && downhill.metres < 34)
  assert(downhill.metres > stop(down, 0).metres)
  assert.equal(run(down, 9.7, 'w', 180, 0, 1, { park: true }).metres, 0)
  assert.equal(run(up, 9.7, '', 180).v, 0)
  assert(run(up, 9.7, 's', 60).v < run(down, 9.7, 's', 60).v)
})
test('cruise can lose speed uphill and overspeed downhill, then recaptures its target', () => {
  assert(run(up, 9.7, '', 30, 21, 0, { cruise: 21 }).v < 21)
  assert(run(down, 9.7, '', 30, 10, 0, { cruise: 10 }).v > 10)
  assert(run(up, 9.7, '', 30, 11, 0, { cruise: 10 }).v < 11)
})
test('wet, fully laden lorry can pull away up every depot approach', () => {
  for (const y of yards) {
    for (let u = -9; u <= 9; u += 3)
      for (let v = 5; v <= 18; v++) {
        const [x, z] = y.pt(u, v)
        const a = y.a + (y.side * Math.PI) / 2
        const grade = terrain.pose(x, z, a).grade
        assert(Math.abs(grade) < 0.08, y.name)
        const p = run([x, z, a + (grade < 0 ? Math.PI : 0)], 9.7, 'w', 2, 0, 1)
        assert(p.v > 0, y.name)
      }
  }
})
