import test from 'node:test'
import assert from 'node:assert/strict'
import { along, roads, roadEdgesAt, liftAt, structures } from '../src/map.js'
import { clearPaint, markings, roadLines } from '../src/markings.js'

function draw(r, add) {
  markings(r, {
    add,
    owns: () => true,
    scene: { add() {} },
    heads: [],
    levelAt: () => 0,
    frame: () => ({ box() {}, pt: () => [0, 0] }),
    signs: { get: () => null },
  })
}
function edge(r, s, side) {
  return clearPaint(r, s, ...along(r, s, side * (r.w - 0.22)), 0.13, 1.85)
}
test('Tollbar End clears the angled entrance but keeps the opposite edge and the intervening lane markings', () => {
  const r = roads[7235]
  assert.equal(r.name, 'Tollbar End')
  assert(!edge(r, 8, -1))
  assert(edge(r, 8, 1))
  assert(edge(r, 25, -1))
  let dashes = 0,
    signals = 0
  draw(r, (_, x, y, z, w, h, d) => {
    if (d === 0.32) signals++
  })
  roadLines(
    r,
    () => true,
    (_, w, solid) => {
      if (w === 0.13 && !solid) dashes++
    },
  )
  assert(dashes > 0)
  assert.equal(signals, 1)
})
test('Kenpas Highway leaves no orphaned edge segments in the central turning area', () => {
  const strips = []
  roadLines(
    roads[13348],
    () => true,
    (points, w, solid) => {
      if (solid) strips.push(points)
    },
  )
  assert.deepEqual(strips, [])
})
test('A road at a different level does not cut a gap in the bridge markings', () => {
  for (const [i, s] of structures.crossings.slice(0, 5)) {
    const r = roads[i]
    assert(clearPaint(r, s, ...along(r, s), 0.13, 1.85))
  }
})
test('Solid road edges keep the mouths of crossing roads open across the map', () => {
  let checked = 0,
    roundabouts = 0
  for (const r of roads) {
    if (!r.ring && r.kind !== 'trunk' && !r.slip) continue
    roadLines(
      r,
      () => true,
      (points, w, solid) => {
        if (!solid) return
        for (const { x, z, nx, nz } of points) {
          checked++
          if (r.circle) roundabouts++
          const dx = nz,
            dz = -nx
          for (const e of roadEdgesAt(x, z)) {
            if (e.r === r || (r.circle && e.r.circle)) continue
            if (Math.abs(dx * e.dx + dz * e.dz) > 0.97) continue
            const u = x - e.x,
              v = z - e.z,
              k = u * e.dx + v * e.dz
            if (k <= 0 || k >= e.len || Math.abs(u * e.dz - v * e.dx) > e.r.w) continue
            // Independently project the actual rendered segment to its road.
            let best = Infinity,
              level = 0
            for (const part of r.parts) {
              const a = x - part.x,
                b = z - part.z,
                t = Math.min(part.len, Math.max(0, a * part.dx + b * part.dz))
              const dist = Math.hypot(a - t * part.dx, b - t * part.dz)
              if (dist < best) {
                best = dist
                level = liftAt(r, part.s + t)
              }
            }
            assert(
              Math.abs(level - liftAt(e.r, e.s + k)) > 2.5,
              r.name + ' crosses ' + e.r.name + ' at ' + x + ', ' + z,
            )
          }
        }
      },
    )
  }
  assert(checked > 100000 && roundabouts > 1000)
})

test('St James Lane centre dashes bend within the painted stroke', () => {
  const r = roads[11463]
  let curved = 0
  roadLines(
    r,
    () => true,
    (points, w) => {
      assert.equal(w, 0.135)
      for (const p of points) assert.ok(Math.abs(Math.hypot(p.nx, p.nz) - 1) < 1e-8)
      const a = points[0],
        b = points.at(-1),
        mid = points[Math.floor(points.length / 2)]
      const chord = Math.hypot(b.x - a.x, b.z - a.z)
      const offset = Math.abs((mid.x - a.x) * (b.z - a.z) - (mid.z - a.z) * (b.x - a.x)) / chord
      if (offset > 0.02) curved++
    },
  )
  assert.ok(curved > 0)
})

test('roundabout lanes share the lap cadence and meet across map splits', () => {
  const starts = new Map(),
    ends = []
  let dashes = 0,
    joined = 0
  for (const r of roads) {
    if (!r.circle) continue
    const period = r.island.length / Math.max(1, Math.round(r.island.length / 5))
    roadLines(
      r,
      () => true,
      (points, w, solid) => {
        if (solid) return
        const a = points[0],
          b = points.at(-1)
        const phase = (r.arc + (a.s + b.s) / 2) / period
        const centre = (Math.floor(phase) + 0.5) * period - r.arc
        assert.ok(Math.abs(a.s - Math.max(0, centre - 0.925)) < 1e-5)
        assert.ok(Math.abs(b.s - Math.min(r.len, centre + 0.925)) < 1e-5)
        if (a.s < 1e-6) {
          if (!starts.has(r.from)) starts.set(r.from, [])
          starts.get(r.from).push(a)
        }
        if (Math.abs(b.s - r.len) < 1e-6) ends.push([r.to, b])
        dashes++
      },
    )
  }
  for (const [node, b] of ends) {
    const next = starts.get(node)
    if (!next) continue
    const a = next.find((p) => Math.hypot(p.x - b.x, p.z - b.z) < 0.001)
    if (!a) continue
    assert.ok(a.nx * b.nx + a.nz * b.nz > 0.9999)
    joined++
  }
  assert.ok(dashes > 1000 && joined > 10)
})

test('all white strips progress along their lanes without folded or stretched triangles', () => {
  let total = 0
  for (const r of roads)
    roadLines(
      r,
      () => true,
      (points, w) => {
        total++
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1],
            b = points[i]
          for (const l of [-w / 2, w / 2]) {
            const dx = b.x - a.x + l * (b.nx - a.nx),
              dz = b.z - a.z + l * (b.nz - a.nz)
            if (!(dx * a.nz - dz * a.nx > 0 && dx * b.nz - dz * b.nx > 0 && dx * dx + dz * dz < 4.5))
              assert.fail('fold on ' + r.index + ' at ' + a.s)
          }
        }
      },
    )
  assert.ok(total > 500000)
})

test('road furniture streams across the entire map, including zebra crossing zigzags', () => {
  let crossings = 0,
    zigzags = 0
  for (const r of roads) {
    const zebras = r.controls.filter((c) => c.kind === 'zebra' && !c.rev)
    let bars = 0,
      approaches = 0
    draw(r, (_, x, y, z, w, h, d, colour, yaw) => {
      if (w === 0.55 && d === 3.5) bars++
      if (w !== 0.11 || d !== 1.73) return
      assert.ok(zebras.length && Number.isFinite(yaw))
      assert.ok(Number.isFinite(x) && Number.isFinite(z))
      approaches++
    })
    if (zebras.length) assert.ok(bars >= zebras.length)
    if (r.index === 0) assert.equal(approaches, 12) // Scarman Road has two unobstructed approaches
    zigzags += approaches
    crossings += zebras.length
  }
  assert.ok(crossings > 0 && zigzags > 0)
})
