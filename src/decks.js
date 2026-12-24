import { roads, graph, liftAt, nearby, along } from './map.js'

// Every strip, junction cap and fascia overlapping a ramp must sample
// the same surface. A small spatial index keeps this out of ordinary streets.
const patches = new Map()
export const deckRoads = new Set()
for (const r of roads)
  if (r.profile) {
    deckRoads.add(r)
    for (const id of [r.from, r.to]) for (const [, other] of graph[id]) deckRoads.add(other)
  }
// The import can stop a side street at the kerb without a graph link.
// Share the surface with these low, touching ends as well.
for (const r of roads) {
  if (deckRoads.has(r)) continue
  for (const id of [r.from, r.to]) {
    if (graph[id].length !== 1) continue
    const [x, z] = id === r.from ? r.points[0] : r.points.at(-1)
    const o = nearby(x, z, r)
    if (o.r?.profile && o.d < r.w + o.r.w + 1 && liftAt(o.r, o.s) < 1.5) deckRoads.add(r)
  }
}
for (const r of deckRoads)
  for (const e of r.parts) {
    const pad = r.w + 7,
      x = e.x + e.dx * e.len,
      z = e.z + e.dz * e.len
    for (let i = Math.floor((Math.min(x, e.x) - pad) / 16); i * 16 <= Math.max(x, e.x) + pad; i++)
      for (let j = Math.floor((Math.min(z, e.z) - pad) / 16); j * 16 <= Math.max(z, e.z) + pad; j++) {
        const key = i * 100000 + j
        if (!patches.has(key)) patches.set(key, [])
        patches.get(key).push(e)
      }
  }

export function deckLift(x, z, reference, resolved = false) {
  const edges = patches.get(Math.floor(x / 16) * 100000 + Math.floor(z / 16))
  if (!edges) return reference
  let closest = Infinity,
    anchor = reference,
    stacked = false
  let sum = 0,
    total = 0
  for (const e of edges) {
    const u = x - e.x,
      v = z - e.z
    const alongPart = u * e.dx + v * e.dz
    const k = Math.min(e.len, Math.max(0, alongPart))
    const d2 = (u - k * e.dx) ** 2 + (v - k * e.dz) ** 2
    const radius2 = (e.r.w + 7) ** 2
    if (d2 >= radius2) continue
    // Clamping the height at every polyline vertex flattens the end of
    // each strip. Continue the longitudinal grade through its overlap.
    const s = e.s + alongPart
    let h = liftAt(e.r, s)
    if (s < 0 || s > e.r.len) {
      const end = s < 0 ? 0 : e.r.len
      const step = Math.min(5, e.r.len) * (s < 0 ? 1 : -1)
      h = Math.max(0, h + ((s - end) * (liftAt(e.r, end + step) - h)) / step)
    }
    // Never weld an underpass to the deck above it.
    const separation = Math.abs(h - reference)
    if (separation > 2.5) stacked = true
    else if (d2 < closest) {
      closest = d2
      anchor = h
    }
    if (separation >= 3.8) continue
    const fade = Math.min(1, (3.8 - separation) / 1.3)
    const weight = (fade * fade * (3 - 2 * fade) * (1 - d2 / radius2) ** 2) / (9 + d2)
    sum += weight * h
    total += weight
  }
  // At a merge above a third road both arms must reject the same
  // lower layer. Use the closest compatible centreline for that decision.
  if (stacked && !resolved && anchor !== reference) return deckLift(x, z, anchor, true)
  return total ? sum / total : reference
}

// A separate road running beside a climbing ramp can occupy its nominal
// 2.35 m pavement. Pull the overhang back towards the ramp in that case.
// Keep the same cross-section for the pavement, its fascia and underside.
export function deckPoint(r, s, x, z) {
  const h = liftAt(r, s)
  if (r.profile && h < 6) {
    const [cx, cz] = along(r, s)
    const dx = x - cx,
      dz = z - cz
    const length = Math.hypot(dx, dz)
    const inner = Math.max(1.6, r.w - 1)
    if (length > inner) {
      const road = nearby(x, z, r)
      if (road.r && !deckRoads.has(road.r) && road.d < road.r.w + 0.4) {
        const retreat = Math.min(length - inner, (road.r.w + 0.4 - road.d) * 1.25) * Math.min(1, 6 - h)
        x -= (dx * retreat) / length
        z -= (dz * retreat) / length
      }
    }
  }
  return [x, z, deckLift(x, z, h)]
}
