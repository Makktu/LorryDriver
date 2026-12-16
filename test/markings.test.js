import test from 'node:test'
import assert from 'node:assert/strict'
import { along, roads, roadEdgesAt, liftAt, structures } from '../src/map.js'
import { clearPaint, markings } from '../src/markings.js'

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
    if (w === 0.13 && d === 1.85) dashes++
    if (d === 0.32) signals++
  })
  assert(dashes > 0)
  assert.equal(signals, 1)
})
test('Kenpas Highway leaves no orphaned edge segments in the central turning area', () => {
  const strips = []
  draw(roads[13348], (_, x, y, z, w, h, d) => {
    if (w === 0.13 && d === 1.85) strips.push([x, z])
  })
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
    draw(r, (_, x, y, z, w, h, d, colour, angle) => {
      if (d !== 1.85 || w !== (r.motor ? 0.2 : 0.13)) return
      checked++
      if (r.circle) roundabouts++
      const dx = -Math.sin(angle),
        dz = -Math.cos(angle)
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
    })
  }
  assert(checked > 100000 && roundabouts > 1000)
})
