import test from 'node:test'
import assert from 'node:assert/strict'
import { deckPoint, deckLift, deckRoads } from '../src/decks.js'
import { roads, nearby, liftAt, along, structures } from '../src/map.js'

test('Deck fascias stay under adjoining asphalt at ramp edges and rounded ends', () => {
  let checked = 0,
    tollbar = 0
  for (const [i, r] of roads.entries()) {
    if (!r.profile) continue
    function check(s, u, v) {
      const [x, z, y] = deckPoint(r, s, u, v)
      const o = nearby(x, z, r)
      if (!o.r || o.d > o.r.w) return
      const other = liftAt(o.r, o.s)
      if (Math.abs(liftAt(r, s) - other) > 2.5) return
      const asphalt = deckRoads.has(o.r) ? deckLift(x, z, other) : other
      assert(y - 0.06 < asphalt, 'Exposed fascia on road ' + i + ' at ' + s + ' m above ' + o.r.name)
      checked++
      if (r.name === 'Tollbar End' || o.r.name === 'Tollbar End') tollbar++
    }
    const w = r.w + 2.35
    for (const e of r.parts) {
      const count = Math.ceil(e.len)
      for (let j = 0; j <= count; j++) {
        const d = (e.len * j) / count
        for (const side of [-1, 1])
          check(e.s + d, e.x + e.dx * d - e.dz * side * w, e.z + e.dz * d + e.dx * side * w)
      }
    }
    for (const [j, [x, z]] of r.points.entries()) {
      const s = r.parts[j]?.s ?? r.len
      if (liftAt(r, s) < 0.05) continue
      for (let i = 0; i < 32; i++)
        check(s, x + w * Math.cos((i * Math.PI) / 16), z + w * Math.sin((i * Math.PI) / 16))
    }
  }
  assert(checked > 50000 && tollbar > 100)
})
test('Surface blending preserves separate decks at every mapped overpass', () => {
  for (const [i, s, j, t] of structures.crossings) {
    const [x, z] = along(roads[i], s)
    assert(deckLift(x, z, liftAt(roads[i], s)) - deckLift(x, z, liftAt(roads[j], t)) > 6.4)
  }
})
