import { kerbTravel } from '../src/kerbs.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { localRoads, roads } from '../src/map.js'
import { pavementPlan } from '../src/pavements.js'
import { home, size } from '../src/stream.js'
import { clearKerb, freeOfPosts } from '../src/roadside.js'
import { surfaces } from '../src/surfaces.js'

function area(id) {
  const [x, z] = id.split(',').map((v) => v * size),
    cx = x + size / 2,
    cz = z + size / 2
  return { tile: { x, z, cx, cz }, near: localRoads(cx, cz, size / 2 + 16) }
}

test('Central Avenue joins both kerbs to West Avenue with tangent returns and continuous paving', () => {
  const [x, z] = roads[3218].points[0],
    id = home(x, z)
  const { tile, near } = area(id)
  const { runs, corners } = pavementPlan(near, tile, false)
  const turns = corners.filter((c) => Math.hypot(c.x - x, c.z - z) < 7 && c.points.length > 5)
  assert.equal(turns.length, 2)
  for (const c of turns) {
    assert.ok(c.radius > 2.35)
    for (const p of [c.points[0], c.points.at(-1)]) {
      assert.ok(
        runs.some((r) =>
          [r.start, r.end].some(
            (t) =>
              Math.hypot(r.x + t * r.e.dx - p.x, r.z + t * r.e.dz - p.z) < 0.001 &&
              r.nx * p.nx + r.nz * p.nz > 0.9999,
          ),
        ),
      )
    }
  }
  const kerbs = new Map()
  const ground = [],
    materials = { edge: {}, road: {}, foot: {}, wear: {}, grassMat: {} }
  const generate = surfaces(
    { add() {} },
    { height: () => 1 },
    ground,
    [],
    materials,
    [],
    near,
    tile,
    (u, v) => home(u, v) === id,
    false,
    undefined,
    undefined,
    kerbs,
  )
  for (const step of generate) void step
  for (const c of turns) {
    const i = Math.floor(c.points.length / 2),
      a = c.points[i - 1],
      b = c.points[i]
    const x = (a.x + b.x) / 2,
      z = (a.z + b.z) / 2
    const u = a.nx * 0.2,
      v = a.nz * 0.2
    const grid = [{ kerbs }]
    assert.ok(kerbTravel(grid, x - u / 2, z - v / 2, u, v, 0) > 0.19)
    assert.ok(kerbTravel(grid, x + u / 2, z + v / 2, -u, -v, 0) < -0.19)
  }
  const edge = ground.find((m) => m.material === materials.edge).geometry.attributes.position
  assert.ok(edge.array.every(Number.isFinite))
  for (const c of turns)
    for (const p of c.points) {
      assert.ok(
        edge.array.some(
          (v, i) =>
            i % 3 === 0 &&
            Math.abs(v - p.x) < 0.002 &&
            Math.abs(edge.array[i + 1] - 1.085) < 0.001 &&
            Math.abs(edge.array[i + 2] - p.z) < 0.002,
        ),
      )
    }
})

test('kerb curves across the network stay outside traffic lanes and clear signposts', () => {
  const tiles = new Set()
  for (const r of roads) for (const [x, z] of r.points) tiles.add(home(x, z))
  let count = 0
  for (const id of tiles) {
    const { tile, near } = area(id)
    const { runs, corners } = pavementPlan(near, tile, false)
    for (const r of runs) assert.ok(r.end > r.start)
    for (const c of corners) {
      if (home(c.x, c.z) !== id) continue
      count++
      assert.ok(c.radius > c.points[0].width)
      for (const p of c.points) {
        assert.ok(clearKerb(p.x, p.z, c.h, -0.01))
        assert.ok(freeOfPosts(p.x, p.z, c.h, 0.45))
      }
    }
  }
  assert.ok(count > 100000)
})
