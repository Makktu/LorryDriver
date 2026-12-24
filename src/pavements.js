import { roadEdgesAt, liftAt, graph, wrap } from './map.js'
import { freeOfPosts } from './roadside.js'

// Clip a kerb line against the asphalt strips and their circular end caps.
// Keep the two ends of each exposed run, even on the far side of a T.
function exposed(e, side, near) {
  const nx = -e.dz * side,
    nz = e.dx * side
  const x = e.x + nx * e.r.w,
    z = e.z + nz * e.r.w
  const cuts = []
  function cut(a, b, o) {
    a = Math.max(0, a)
    b = Math.min(e.len, b)
    if (b - a < 1e-5) return
    const t = (a + b) / 2
    const k = Math.min(o.len, Math.max(0, (x + t * e.dx - o.x) * o.dx + (z + t * e.dz - o.z) * o.dz))
    if (Math.abs(liftAt(e.r, e.s + t) - liftAt(o.r, o.s + k)) < 3.8) cuts.push([a, b])
  }
  for (const o of near) {
    if (o === e) continue
    const u = o.x - x,
      v = o.z - z,
      w = o.r.w
    const l = u * nx + v * nz,
      dl = o.dx * nx + o.dz * nz
    if (Math.min(l, l + dl * o.len) >= w - 1e-7 || Math.max(l, l + dl * o.len) <= -w + 1e-7) continue
    const d = u * e.dx + v * e.dz,
      dd = o.dx * e.dx + o.dz * e.dz
    if (Math.max(d, d + dd * o.len) < -w || Math.min(d, d + dd * o.len) > e.len + w) continue
    for (const k of [0, o.len]) {
      const h = w * w - (l + k * dl) ** 2
      if (h > 1e-8) cut(d + k * dd - Math.sqrt(h), d + k * dd + Math.sqrt(h), o)
    }
    let a = 0,
      b = e.len
    // Project the run onto the other strip's tangent and normal.
    const t = d * dd + l * dl
    if (Math.abs(dd) > 1e-8) {
      const p = t / dd,
        q = (t + o.len) / dd
      a = Math.max(a, Math.min(p, q))
      b = Math.min(b, Math.max(p, q))
    } else if (t > 0 || t < -o.len) continue
    if (Math.abs(dl) > 1e-8) {
      const m = d - (l * dd) / dl,
        f = w / Math.abs(dl)
      a = Math.max(a, m - f)
      b = Math.min(b, m + f)
    }
    cut(a, b, o)
  }
  cuts.sort((a, b) => a[0] - b[0])
  const runs = []
  let start = 0
  for (const [a, b] of [...cuts, [e.len, e.len]]) {
    if (a - start > 0.01) runs.push({ e, x, z, nx, nz, start, end: a })
    start = Math.max(start, b)
  }
  return runs
}

function neighbours(e) {
  const set = new Set()
  for (let i = 0, n = Math.ceil(e.len / 70); i < n; i++) {
    const t = ((i + 0.5) * e.len) / n
    for (const o of roadEdgesAt(e.x + e.dx * t, e.z + e.dz * t)) set.add(o)
  }
  return set
}

function corner(a, b, x, z, h) {
  const dot = a.nx * b.nx + a.nz * b.nz
  if (dot > 0.999999995 || dot < -0.9999) return
  const angle = Math.acos(dot),
    tan = Math.tan(angle / 2)
  // The two normals point into the same pavement on an inside corner.
  if ((a.e.dx * b.nx + a.e.dz * b.nz) * a.dir < 0 || (b.e.dx * a.nx + b.e.dz * a.nz) * b.dir < 0) return
  // Narrow islands need a tighter return. Keep the swept area clear of
  // signal heads and signposts, even when one sits near the old tip.
  const through = a.e.r === b.e.r || a.e.r.name === b.e.r.name
  // Ordinary bends need a much longer tangent than a junction return.
  // Limit the displacement from the original road to keep its alignment.
  const reach =
    through && angle < 0.65 ? Math.min(5, 0.18 / Math.tan(angle / 4)) : Math.min(3.6 * tan, 5)
  let length = Math.min(reach, a.room * 0.48, b.room * 0.48)
  const scale = Math.hypot(a.nx + b.nx, a.nz + b.nz)
  const ux = (a.nx + b.nx) / scale,
    uz = (a.nz + b.nz) / scale
  const ratio = Math.tan(angle / 4)
  // At each depth the circular segment is bounded by its two tangents.
  for (let d = 0; d < length * ratio; d += 0.2) {
    if (!freeOfPosts(x + d * ux, z + d * uz, h, 0.55 + d / tan)) {
      length = Math.min(length, d / ratio)
      break
    }
  }
  if (length < 0.015) return
  const radius = length / tan
  if (radius < 0.025) return
  // Taper both straight sections into a narrow island nose so the back
  // of the kerb cannot fold over the centre of its own arc.
  const width = Math.min(0.22, radius * 0.9)
  const cx = x + ((a.nx + b.nx) * radius) / (1 + dot),
    cz = z + ((a.nz + b.nz) * radius) / (1 + dot)
  const from = Math.atan2(a.nz, a.nx),
    turn = wrap(Math.atan2(b.nz, b.nx) - from)
  const points = []
  for (let i = 0, n = Math.max(3, Math.ceil(angle / 0.1), Math.ceil((length * 2) / 1.2)); i <= n; i++) {
    const u = from + (turn * i) / n,
      nx = Math.cos(u),
      nz = Math.sin(u)
    const px = cx - radius * nx,
      pz = cz - radius * nz
    if (!freeOfPosts(px, pz, h, 0.46)) return
    points.push({ x: px, z: pz, nx, nz, width })
  }
  for (const p of [a, b]) {
    p.run[p.dir === 1 ? 'start' : 'end'] += length * p.dir
    if (width < 0.22) p.run[p.dir === 1 ? 'startWidth' : 'endWidth'] = width
  }
  return { x, z, h, points, radius, ux, uz, yellow: yellow(a.e) && yellow(b.e) }
}

const yellow = (e) => e.r.name === 'St James Lane'

// An outside join used to be a short segment of the road end disc. Extend
// its radius along both tangents, retaining the disc at clipped junctions.
function roundOutside(b, tips) {
  const { turn, from, radius, x, z } = b
  const angle = Math.abs(turn)
  const first = tips
    .get(b.first)
    ?.find((p) => p.dir === b.startDir && p.nx * Math.cos(from) + p.nz * Math.sin(from) > 0.99999)
  const last = tips
    .get(b.last)
    ?.find(
      (p) => p.dir === b.endDir && p.nx * Math.cos(from + turn) + p.nz * Math.sin(from + turn) > 0.99999,
    )
  // At a T or fork, only the uninterrupted outside edge has both
  // exposed tangents. Never bridge an open entrance on the other side.
  if (b.junction && (!first || !last || first.used || last.used)) return false
  if (first) first.used = true
  if (last) last.used = true
  let trim = 0
  if (first && last && angle < 0.65) {
    // Keep the old asphalt edge underneath the 22 cm kerb top.
    trim = Math.min(5, 0.17 / Math.tan(angle / 4), first.room * 0.48, last.room * 0.48)
    for (const p of [first, last]) p.run[p.dir === 1 ? 'start' : 'end'] += trim * p.dir
  }
  const extra = trim / Math.tan(angle / 2)
  const shift = extra / Math.cos(angle / 2)
  const cx = x - shift * Math.cos(from + turn / 2),
    cz = z - shift * Math.sin(from + turn / 2)
  const n = Math.max(2, Math.ceil(angle / 0.1), Math.ceil(((radius + extra) * angle) / 1.2))
  b.points = []
  for (let i = 0; i <= n; i++) {
    const a = from + (turn * i) / n,
      nx = Math.cos(a),
      nz = Math.sin(a)
    b.points.push({ x: cx + (radius + extra) * nx, z: cz + (radius + extra) * nz, nx, nz })
  }
  b.yellow = yellow(b.first) && yellow(b.last)
  b.trim = trim
  return true
}

export function pavementPlan(roads, tile, country) {
  const runs = [],
    corners = [],
    tips = new Map(),
    ends = new Map(),
    bends = []
  const paved = (r) => !r.motor && (!country || r.profile || r.ring)
  const margin = tile.cx - tile.x + 24
  for (const r of [...roads].sort((a, b) => a.index - b.index)) {
    if (!paved(r)) continue
    for (const [i, e] of r.parts.entries()) {
      if (
        Math.abs(e.x + (e.dx * e.len) / 2 - tile.cx) > margin + (Math.abs(e.dx) * e.len) / 2 ||
        Math.abs(e.z + (e.dz * e.len) / 2 - tile.cz) > margin + (Math.abs(e.dz) * e.len) / 2
      )
        continue
      const near = neighbours(e)
      for (const side of [-1, 1])
        for (const run of exposed(e, side, near)) {
          run.yellow = yellow(e)
          runs.push(run)
          const room = run.end - run.start
          for (const dir of [-1, 1]) {
            const t = dir === 1 ? run.start : run.end
            const x = run.x + e.dx * t,
              z = run.z + e.dz * t,
              h = liftAt(r, e.s + t)
            const key = Math.round(x * 1000) + ',' + Math.round(z * 1000)
            const a = { run, dir, e, nx: run.nx, nz: run.nz, room, h }
            if (t === (dir === 1 ? 0 : e.len)) {
              if (!tips.has(e)) tips.set(e, [])
              tips.get(e).push(a)
            }
            const b = ends.get(key)
            if (!b) ends.set(key, a)
            else if (Math.abs(h - b.h) < 1) {
              const arc = corner(a, b, x, z, h)
              if (arc) corners.push(arc)
              ends.delete(key)
            }
          }
        }
      // Traverse each pair once, regardless of the stored direction of
      // either way. A through road may be split at every minor side road.
      function outside(next, startDir, endDir, junction = false) {
        const start = e.a + (startDir === 1 ? Math.PI : 0)
        const turn = wrap(next.a + (endDir === -1 ? Math.PI : 0) - start)
        if (Math.abs(turn) < 0.0001 || (junction && Math.abs(turn) > 0.95)) return
        const t = startDir === 1 ? 0 : e.len
        bends.push({
          first: e,
          last: next,
          startDir,
          endDir,
          junction,
          x: e.x + e.dx * t,
          z: e.z + e.dz * t,
          h: liftAt(r, e.s + t),
          radius: r.w,
          from: start + (turn > 0 ? Math.PI : 0),
          turn,
        })
      }
      function connect(node, dir) {
        for (const [, other] of graph[node]) {
          if (other.index <= r.index || !paved(other) || other.w !== r.w) continue
          const forward = other.from === node
          outside(
            forward ? other.parts[0] : other.parts.at(-1),
            dir,
            forward ? 1 : -1,
            graph[node].length > 2,
          )
        }
      }
      if (i === 0) connect(r.from, 1)
      if (i + 1 < r.parts.length) outside(r.parts[i + 1], -1, 1)
      else connect(r.to, -1)
    }
  }
  return { runs, corners, bends: bends.filter((b) => roundOutside(b, tips)) }
}
