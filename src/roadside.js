import { along, roadEdgesAt, liftAt, roads } from './map.js'
import './rules.js'

// The asphalt includes round end caps at every vertex. Check the whole
// footprint against every nearby carriageway on the same deck, including
// previous segments of this road on the inside of bends.
export function clearKerb(x, z, h, pad) {
  for (const e of roadEdgesAt(x, z)) {
    const u = x - e.x,
      v = z - e.z
    const k = Math.max(0, Math.min(e.len, u * e.dx + v * e.dz))
    if ((u - k * e.dx) ** 2 + (v - k * e.dz) ** 2 >= (e.r.w + pad) ** 2) continue
    if (Math.abs(liftAt(e.r, e.s + k) - h) < 3.8) return false
  }
  return true
}

// Plan once across tile boundaries. Reserve signal space before any
// lower-priority signs and avoid putting two poles in the same spot.
const cells = new Map()
const key = (i, j) => i * 100000 + j
export function freeOfPosts(x, z, h, radius) {
  const i = Math.floor(x / 4),
    j = Math.floor(z / 4)
  for (let u = i - 1; u <= i + 1; u++)
    for (let v = j - 1; v <= j + 1; v++) {
      const list = cells.get(key(u, v))
      if (list)
        for (const p of list)
          if (Math.abs(h - p.h) < 3.8 && (x - p.x) ** 2 + (z - p.z) ** 2 < radius ** 2) return false
    }
  return true
}
const stops = [0, 0.75, 1.5, -0.75, 2.25, 3, -1.5, 4, -2.25, 5, -3, 6]
const speeds = [0, 1, 2, 3, 4, -1, 5, 6, -2, 8, 10, 12]
// Prefer the nearside pavement, then the opposite kerb. A few divided
// approaches have no island wide enough and need the outer verge.
const widths = [
  [0.8, 1.25, 1.8],
  [2.25, 2.8, 3.4, 4, 5, 6, 7, 8, 9, 10],
]
function place(c) {
  const { r, s, rev, kind } = c,
    dir = rev ? -1 : 1
  const yaw = -along(r, s)[2] + (rev ? Math.PI : 0)
  const h = liftAt(r, s)
  const pad = kind === 'speed' ? 0.52 : 0.65
  for (const widthsAtKerb of widths)
    for (const side of [-1, 1])
      for (const d of kind === 'speed' ? speeds : stops) {
        const t = s + dir * d
        if (t < 0 || t > r.len) continue
        for (const offset of widthsAtKerb) {
          const [x, z] = along(r, t, dir * side * (r.w + offset))
          if (clearKerb(x, z, h, pad) && freeOfPosts(x, z, h, 1.15)) return { x, z, yaw, h }
        }
      }
}
export const posts = new Map()
for (const kind of ['signal', 'stop', 'give_way', 'speed']) {
  for (const r of roads)
    for (const c of r.controls) {
      if (c.kind !== kind || (kind === 'give_way' && !c.circle && !c.mini)) continue
      const p = place(c)
      if (!p) continue
      const k = key(Math.floor(p.x / 4), Math.floor(p.z / 4))
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k).push(p)
      posts.set(c, p)
    }
}

// The face normal points back across the kerb towards the street.
// Check both ends as well as the centre of the 2.73 m plate.
export function streetPlate(r, side) {
  for (const back of [13, 18, 10, 21, 24]) {
    const s = side === 1 ? r.len - back : back
    const [x, z, a] = along(r, s, side * (r.w + 1.96))
    const yaw = -a - (side * Math.PI) / 2,
      h = liftAt(r, s)
    if (!freeOfPosts(x, z, h, 2)) continue
    if ([-1.37, 0, 1.37].every((u) => clearKerb(x + u * Math.cos(yaw), z - u * Math.sin(yaw), h, 0.8)))
      return { x, z, yaw }
  }
}

// Keep the sign over its lanes. Move each foot independently where slip
// roads cut through the nominal verge, extending the crossbeam to meet it.
export function supportOffset(r, s, offset, pad = 0.65) {
  const h = liftAt(r, s)
  for (let i = 0; i <= 30; i++) {
    const u = offset + Math.sign(offset) * i * 0.4
    const [x, z] = along(r, s, u)
    if (clearKerb(x, z, h, pad) && freeOfPosts(x, z, h, pad + 0.55)) return u
  }
  return null
}

// An obstructed side can be cantilevered from the remaining upright.
export function gantrySpan(r, s, span) {
  const left = supportOffset(r, s, -span),
    right = supportOffset(r, s, span)
  const lo = left ?? -span,
    hi = right ?? span
  return { feet: [left, right].filter((u) => u !== null), centre: (lo + hi) / 2, width: hi - lo }
}
