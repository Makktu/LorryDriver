import test from 'node:test'
import assert from 'node:assert/strict'
import { barrierBatch, barrierEdge, barrierSpans, clearBarrier } from '../src/barriers.js'
import { graph, roads, liftAt } from '../src/map.js'

test('bridge walls share a cross section at map splits, including reversed ways and short links', () => {
  let joins = 0
  for (const [node, arms] of Object.entries(graph)) {
    if (arms.length !== 2) continue
    const [[, r], [, other]] = arms
    if (!r.profile || !other.profile || r === other || Math.abs(r.w - other.w) > 1.5) continue
    for (const side of [-1, 1]) {
      const ends = arms.map(([, road], i) => {
        const end = road.to === node
        return barrierEdge(road, end === (i === 0) ? side : -side, 1.87, (_, __, s) => liftAt(road, s))(
          end ? road.len : 0,
        )
      })
      const [a, b] = ends
      assert(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-5, node)
      joins++
    }
  }
  assert(joins > 300)
})

test('diagonal and graded rails share vertices through bends and across tile boundaries', () => {
  const road = roads[7031]
  const edge = barrierEdge(road, 1, 1.87, (x, z, s) => s * 0.07)
  const spans = (owns) => [...barrierSpans(road, 3, owns, edge, () => true)]
  const all = spans(() => true)
  const west = spans((x) => x < 7995),
    east = spans((x) => x >= 7995)
  assert.deepEqual(east.at(-1).b, west[0].a)
  const batch = barrierBatch()
  const beam = batch.beam(0.47, -0.05, 0.53, 0xb0ada4)
  for (const [index, { a, b, x, z, yaw, length }] of all.entries()) {
    if (index) assert.equal(all[index - 1].b, a)
    assert(
      Math.hypot(x + (length / 2) * Math.sin(yaw) - b.x, z + (length / 2) * Math.cos(yaw) - b.z) < 1e-6,
    )
    beam(a, b)
  }
  const geometry = batch.finish()
  // Four faces per span plus two end caps for the entire run.
  assert.equal(geometry.index.count, (4 * all.length + 2) * 6)
  const p = geometry.attributes.position
  for (const [i, { a }] of all.entries()) {
    const j = i * 8
    assert(Math.hypot(p.getX(j) - a.x + 0.235 * a.nx, p.getZ(j) - a.z + 0.235 * a.nz) < 0.002)
    assert(Math.abs(p.getY(j) - a.y + 0.05) < 0.001)
  }
  geometry.dispose()
})

test('Festival Island forks keep the opposite parapet intact', () => {
  const r = roads[5997]
  const clear = (side) => {
    const p = barrierEdge(r, side, 1.87, () => 0)(12)
    return clearBarrier(r, p.x, p.z, liftAt(r, 12))
  }
  assert(clear(1))
  assert(!clear(-1))
})
