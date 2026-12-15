import { heritage } from '../src/heritage.js'
import { landmark, decorate, facade } from '../src/landmarks.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { green, origin, roads, totalMetres, makeYards, along, nearest, graph, P } from '../src/map.js'
import { footprintIndex, wooded } from '../src/buildings.js'

import { buildings, tiles, readTile } from '../scripts/fixtures.mjs'
import { coverAt } from '../src/countryside.js'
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
  assert(totalMetres > 3852000 && totalMetres < 3853000)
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
  assert(built(10824, 20415))
  for (const [, , , , ring] of buildings) assert(ring.length >= 3)
})

test('all 60 yard sites clear the buildings, woodland and each other', () => {
  const sites = new Map()
  for (let i = 0; i < 10; i++) for (const y of makeYards(() => i / 10)) sites.set(y.name, y)
  assert.equal(sites.size, 60)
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

test('regional depots cover all four towns at National Grid scale with A and B connections', () => {
  const yards = makeYards(() => 0)
  for (const [name, e, n] of [
    ['Rugby', 450340, 275214],
    ['Bedworth', 436343, 286951],
    ['Leamington Spa', 431717, 266013],
    ['Nuneaton', 436195, 291791],
  ]) {
    const sites = yards.filter((y) => y.town === name)
    assert.equal(sites.length, 5)
    assert(sites.some((y) => Math.hypot(origin[0] + y.x - e, origin[1] - y.z - n) < 1000))
    assert(sites.every((y) => Math.hypot(origin[0] + y.x - e, origin[1] - y.z - n) < 3000))
  }
  for (const ref of ['A444', 'A46', 'A452', 'A428', 'B4113', 'B4455']) {
    assert(roads.filter((r) => r.ref === ref).reduce((sum, r) => sum + r.len, 0) > 5000, ref)
  }
})

test('Regional landmark pins match streamed walls and towers use finite metre geometry', () => {
  const byId = new Map(buildings.filter(([id]) => heritage.has(id)).map((b) => [b[0], b]))
  assert.equal(byId.size, heritage.size)
  const clocks = new Set()
  for (const [id, [h, c, label, x, z]] of heritage) {
    const [, type, , , ring] = byId.get(id)
    assert.equal(landmark(id, type), heritage.get(id))
    for (const [axis, v] of [
      [0, x],
      [1, z],
    ]) {
      const points = ring.map((p) => p[axis])
      assert(v >= Math.min(...points) - 1 && v <= Math.max(...points) + 1, label)
    }
    let pieces = 0
    const frame = (u, v, a, level) => {
      assert([u, v, a, level].every(Number.isFinite), label)
      assert(Math.hypot(u - x, v - z) < 60, label)
      return {
        box(dx, y, dz, w, height, d, col, shape) {
          assert([dx, y, dz, w, height, d, col].every(Number.isFinite), label)
          assert(Math.min(w, d, height) > 0, label)
          if (shape === 'clock') clocks.add(id)
          pieces++
        },
      }
    }
    decorate(frame, id, x, z, null, 70, h, c)
    assert(pieces > 0, label)
    facade(frame(x, z, 0, 70).box, id, 9, h, c)
  }
  assert(clocks.has(518323971) && clocks.has(364313972))
})

test('regional tiles and route map retain the rural layers', () => {
  const names = new Set(readTile('overview').corridors.map(([, name]) => name))
  for (const name of ['River Avon', 'River Leam', 'Oxford Canal', 'Coventry Canal', 'Chiltern Main Line'])
    assert(names.has(name), name)
  const counts = new Map()
  for (const tile of tiles)
    for (const [kind] of tile.rural ?? []) counts.set(kind, (counts.get(kind) || 0) + 1)
  for (const kind of ['meadow', 'crop', 'hedge', 'farmyard', 'river', 'canal', 'rail'])
    assert(counts.get(kind) > 100, kind)
})

test('field holes remain open and canal banks supersede land cover', () => {
  const square = (a, b) => [[a, a], [a, b], [b, b], [b, a]]
  const data = [
    ['crop', 0, [square(0, 100), square(20, 30)]],
    ['canal', 10, [[50, 0], [50, 100]]],
  ]
  assert.equal(coverAt(data, 25, 25), undefined)
  assert.equal(coverAt(data, 56, 25), 'crop')
  assert.equal(coverAt(data, 56, 25, 2), 'water')
  assert.equal(coverAt(data.reverse(), 50, 25), 'water')
})
