import test from 'node:test'
import assert from 'node:assert/strict'
import { green, origin, roads, totalMetres, makeYards, along, nearest, graph, P } from '../src/map.js'
import { footprintIndex, wooded } from '../src/buildings.js'

import { buildings } from '../scripts/fixtures.mjs'
const { built } = footprintIndex(buildings)
test('St James Lane retains its grid position and uncompressed geodesic lengths', () => {
  // Independent WGS84 geodesic sums from the source latitudes and longitudes.
  for (const [id, length] of [
    [43184426, 269.491],
    [41966649, 274.274],
  ]) {
    const sections = roads.filter((r) => r.id === id)
    assert(Math.abs(sections.reduce((a, r) => a + r.len, 0) - length) < 0.2)
  }
  assert(Math.abs(origin[0] + P.rem[0] - 436984.1) < 1)
  assert(Math.abs(origin[1] - P.rem[1] - 276688.52) < 1)
  assert(totalMetres > 1049000 && totalMetres < 1050000)
  assert(new Set(roads.map((r) => r.name)).size >= 65)
  for (const r of roads) {
    assert.deepEqual(r.points[0], P[r.from])
    assert.deepEqual(r.points.at(-1), P[r.to])
    assert(graph[r.from].some(([to, road]) => to === r.to && road === r))
    assert(r.len > 0 && r.parts.every((e) => Number.isFinite(e.a) && e.len > 0))
  }
})

test('mapped landmarks and the wood have usable outlines', () => {
  assert(buildings.length >= 3000)
  assert(green.some(([name, wood]) => wood && name === 'Willenhall Wood'))
  const academy = buildings.find(([id]) => id === 154352220)
  assert.equal(academy[1], 'school')
  assert.equal(academy[2], 2)
  assert(built(10824, 9165))
  for (const [, , , , ring] of buildings) assert(ring.length >= 3)
})

test('all 38 yard sites clear the buildings, woodland and each other', () => {
  const sites = new Map()
  for (let i = 0; i < 10; i++) for (const y of makeYards(() => i / 10)) sites.set(y.name, y)
  assert.equal(sites.size, 38)
  for (const y of sites.values()) {
    assert.deepEqual(along(y.r, y.s).slice(0, 2), [y.x, y.z])
    assert.equal(nearest(...y.bay).r, y.r)
    for (let u = -y.span; u <= y.span; u++)
      for (let v = 4; v <= y.depth; v++) {
        const p = y.pt(u, v)
        assert(!built(...p), y.name)
        assert(!wooded(...p), y.name)
        for (const other of sites.values()) if (other !== y) assert(!other.inside(...p), y.name)
      }
  }
})
