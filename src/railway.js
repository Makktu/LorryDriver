import data from './services.json' with { type: 'json' }
import { nearby, along, distance } from './map.js'

// Combine the two rails of a double-track crossing into one interlocking.
export const crossings = []
for (const p of data.barriers) {
  const { r, s, d } = nearby(...p)
  if (d > 2) continue
  const existing = crossings.find((c) => c.r === r && Math.abs(c.s - s) < 14)
  if (existing) existing.s = (existing.s + s) / 2
  else crossings.push({ r, s, tracks: [], down: 0, warning: 0, closed: false })
}
for (const c of crossings) {
  const [x, z, a] = along(c.r, c.s)
  Object.assign(c, { x, z, a, dx: Math.sin(a), dz: -Math.cos(a) })
}
export const lines = data.tracks.map((path, id) => {
  const parts = []
  let length = 0
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i - 1],
      len = distance(path[i], path[i - 1])
    if (!len) continue
    const dx = (path[i][0] - x) / len,
      dz = (path[i][1] - z) / len
    parts.push({ x, z, dx, dz, len, s: length })
    length += len
  }
  const line = {
    id,
    length,
    parts,
    delay: 0,
    speed: 19 + (id % 5),
    period: 97 + (id % 7) * 6,
    offset: id * 31,
  }
  for (const c of crossings) {
    let best = 3,
      pos
    for (const { x, z, dx, dz, len, s } of parts) {
      const t = Math.max(0, Math.min(len, (c.x - x) * dx + (c.z - z) * dz))
      const d = Math.hypot(x + t * dx - c.x, z + t * dz - c.z)
      if (d < best) {
        best = d
        pos = t + s
      }
    }
    if (pos === undefined) continue
    // The industrial spur has a freight service only.
    line.freight = c.r.name === 'Wheelwright Lane'
    const lead = c.tracks.length ? 57 : 23
    line.speed = line.freight ? 11 : 18
    line.period = 103
    line.offset = pos / line.speed - lead
    c.tracks.push({ line, pos })
  }
  return line
})
export function sampleRail(line, s) {
  const a = line.parts
  let lo = 0,
    hi = a.length - 1
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (a[m].s + a[m].len < s) lo = m + 1
    else hi = m
  }
  const { x, z, dx, dz, s: start } = a[lo]
  return [x + dx * (s - start), z + dz * (s - start)]
}
// A line has one running speed so consecutive services cannot catch each other.
export function service(line, time, pos) {
  const phase = (time + line.offset - line.delay - pos / line.speed) / line.period
  const n = Math.round(phase)
  const freight = line.freight || Math.abs(n + line.id) % 2 === 1
  return { freight, front: (phase - n) * line.period * line.speed + pos, length: freight ? 144 : 84 }
}
export function foulsCrossing(p, pad = 0) {
  return crossings.some(
    (c) =>
      Math.abs(p.x - c.x) < 23 &&
      Math.abs(p.z - c.z) < 23 &&
      Math.abs((p.x - c.x) * c.dx + (p.z - c.z) * c.dz) < 6.8 + pad &&
      Math.abs((p.x - c.x) * c.dz - (p.z - c.z) * c.dx) < c.r.w + 2 + pad,
  )
}
export function gateBlocks(x, z, oldX, oldZ) {
  for (const c of crossings) {
    if (!c.closed || Math.abs(x - c.x) > 20 || Math.abs(z - c.z) > 20) continue
    const s = (x - c.x) * c.dx + (z - c.z) * c.dz,
      old = (oldX - c.x) * c.dx + (oldZ - c.z) * c.dz
    const across = Math.abs((x - c.x) * c.dz - (z - c.z) * c.dx)
    // Always leave an escape path for a driver already inside the barriers.
    if (across < c.r.w + 1.6 && Math.abs(old) >= 12 && Math.abs(s) < 12) return true
  }
  return false
}
export function updateCrossings(time, dt, p, cars) {
  for (const c of crossings) {
    let close = false
    const inside = (b) =>
      Math.abs(b.x - c.x) < 16 && Math.abs(b.z - c.z) < 16 && foulsCrossing(b, b.d ?? 4.1)
    let occupied
    for (const { line, pos } of c.tracks) {
      const { front, length } = service(line, time, pos)
      const seconds = (pos - front) / line.speed
      if (seconds > 14 || seconds < -length / line.speed - 2) continue
      close = true
      occupied ??= inside(p) || (p.trailer && inside(p.trailer)) || cars.some(inside)
      if (seconds > 0 && seconds <= 1.5 + dt && (occupied || c.down < 1)) line.delay += dt
    }
    c.warning = close ? c.warning + dt : 0
    c.down = Math.min(
      1,
      Math.max(0, c.down + (close ? (c.warning > 4 && !occupied ? dt / 4 : 0) : -dt / 3)),
    )
    c.closed = close || c.down > 0
  }
}
