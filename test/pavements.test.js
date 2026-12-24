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
  // Identify turns by heading change. The shallow bend opposite the
  // entrance now has as many samples as one of the junction returns.
  const turns = corners.filter((c) => {
    const first = c.points[0],
      last = c.points.at(-1)
    return Math.hypot(c.x - x, c.z - z) < 7 && first.nx * last.nx + first.nz * last.nz < 0.9
  })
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
    const { runs, corners, bends } = pavementPlan(near, tile, false)
    for (const b of bends) {
      if (!b.trim || home(b.x, b.z) !== id) continue
      // The old outside road edge remains under the 22 cm kerb.
      for (const p of b.points) assert.ok(clearKerb(p.x, p.z, b.h, -0.18))
    }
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

test('St James Lane paint and tyre contacts share both sweeps and the far kerb of a T', () => {
  const id = home(...roads[5430].points[1])
  const { near, tile } = area(id)
  const { runs, bends, corners } = pavementPlan(near, tile, false)
  const outside = bends.filter((b) => b.first.r === roads[5430])
  assert.equal(outside.length, 3)
  assert.ok(outside.some((b) => b.junction && b.last.r === roads[5431]))
  const inside = corners.filter((c) => c.yellow && Math.hypot(c.x - 11220.8, c.z - 20220.52) < 6)
  assert.equal(inside.length, 1)
  const materials = { edge: {}, road: {}, foot: {}, wear: {}, grassMat: {}, yellowPaint: {} }
  const ground = [],
    kerbs = new Map()
  for (const _ of surfaces(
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
  ))
    void _
  const mesh = ground.find((m) => m.material === materials.yellowPaint)
  const pos = mesh.geometry.attributes.position
  const dist = (i, j) => Math.hypot(pos.getX(i) - pos.getX(j), pos.getZ(i) - pos.getZ(j))
  for (let i = 0; i < pos.count; i += 4) {
    assert.ok(Math.abs(dist(i, i + 1) - 0.09) < 0.003)
    assert.ok(Math.abs(dist(i + 1, i + 2) - 0.1) < 0.003)
    assert.ok(Math.abs(dist(i + 2, i + 3) - 0.09) < 0.003)
  }
  for (const b of [...outside, ...inside]) {
    assert.ok(b.points.length >= 6)
    for (const p of [b.points[0], b.points.at(-1)]) {
      assert.ok(
        runs.some(
          (r) =>
            r.yellow &&
            [r.start, r.end].some(
              (t) =>
                Math.hypot(r.x + t * r.e.dx - p.x, r.z + t * r.e.dz - p.z) < 0.001 &&
                r.nx * p.nx + r.nz * p.nz > 0.99999,
            ),
        ),
      )
      // Arc and straight have coincident cross sections, including both painted lines.
      let matches = 0
      for (let i = 0; i < pos.count; i += 4)
        if (Math.hypot(pos.getX(i) - p.x + 0.315 * p.nx, pos.getZ(i) - p.z + 0.315 * p.nz) < 0.002)
          matches++
      assert.equal(matches, 2)
    }
    const p = b.points[2],
      q = b.points[3]
    const x = (p.x + q.x) / 2,
      z = (p.z + q.z) / 2
    assert.ok(kerbTravel([{ kerbs }], x - p.nx * 0.1, z - p.nz * 0.1, p.nx * 0.2, p.nz * 0.2, 0) > 0.19)
  }
})
