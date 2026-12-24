import data from './rail-levels.json' with { type: 'json' }
import { lines } from './railway.js'

// Engineered track levels from scripts/rail-levels.js, sampled every few
// metres along each service line. A coarse grid finds the nearby lines.
const cell = 24,
  reach = 14
const index = new Map()
lines.forEach((line, id) => {
  if (!data.levels[id]) return
  for (const part of line.parts) {
    const x2 = part.x + part.dx * part.len,
      z2 = part.z + part.dz * part.len
    for (
      let i = Math.floor((Math.min(part.x, x2) - reach) / cell);
      i * cell <= Math.max(part.x, x2) + reach;
      i++
    )
      for (
        let j = Math.floor((Math.min(part.z, z2) - reach) / cell);
        j * cell <= Math.max(part.z, z2) + reach;
        j++
      ) {
        const key = i * 100000 + j
        if (!index.has(key)) index.set(key, [])
        index.get(key).push([id, part])
      }
  }
})

// Each bogie stays on its own line even at switches and streaming seams.
export function railHeight(line, s) {
  const levels = data.levels[line.id]
  const u = Math.max(0, Math.min(levels.length - 1, s / data.step))
  const k = Math.min(levels.length - 2, Math.floor(u))
  return (levels[k] + (levels[k + 1] - levels[k]) * (u - k)) / 100
}

// Level, distance from the line and whether the line is on a bridge there.
export function railLevel(x, z) {
  const parts = index.get(Math.floor(x / cell) * 100000 + Math.floor(z / cell))
  if (!parts) return null
  let best = null
  for (const [id, { x: a, z: b, dx, dz, len, s }] of parts) {
    const t = Math.max(0, Math.min(len, (x - a) * dx + (z - b) * dz))
    const d = Math.hypot(a + dx * t - x, b + dz * t - z)
    if (d > reach || (best && d >= best.d)) continue
    best = { id, s: s + t, d }
  }
  if (!best) return null
  const y = railHeight(lines[best.id], best.s)
  const at = Math.round(best.s / data.step)
  const bridge = data.decks[best.id].some(([a, b]) => at >= a && at <= b)
  return { y, d: best.d, bridge }
}

// Let the ground fall away into a cutting, and open a way through the fill
// beneath a road bridge. Flat across a double track, then 1:1 side slopes.
export function railCut(x, z) {
  const l = railLevel(x, z)
  return l ? l.y - 0.3 + Math.max(0, l.d - 5) : Infinity
}
