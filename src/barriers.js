import * as T from 'three'
import { along, graph, roadEdgesAt, liftAt } from './map.js'

// Look through simple map splits, but never round a corner onto a side road.
function continuation(r, end) {
  const node = end ? r.to : r.from
  const arms = graph[node]
  // At a fork match the two most nearly collinear arms symmetrically.
  // The other arm cuts an opening only on the side it actually joins.
  let best = arms.length === 2 ? 0 : 0.85,
    next
  for (let i = 0; i < arms.length; i++)
    for (let j = 0; j < i; j++) {
      const a = arms[i][1],
        b = arms[j][1]
      if (a === b || Math.abs(a.w - b.w) > 1.5) continue
      const e = a.from === node ? a.parts[0] : a.parts.at(-1)
      const f = b.from === node ? b.parts[0] : b.parts.at(-1)
      const score = (e.dx * f.dx + e.dz * f.dz) * ((a.from === node) === (b.from === node) ? -1 : 1)
      if (score > best) {
        best = score
        next = a === r ? b : b === r ? a : undefined
      }
    }
  return next
}

// Test the occupied road strips, including a side road hidden behind
// a closer through road. Do not project them indefinitely past a fork.
export function clearBarrier(r, x, z, h) {
  for (const e of roadEdgesAt(x, z)) {
    const u = x - e.x,
      v = z - e.z
    const d = Math.min(e.len, Math.max(0, u * e.dx + v * e.dz))
    if ((u - d * e.dx) ** 2 + (v - d * e.dz) ** 2 > (e.r.w + (r === e.r ? 0.35 : 1)) ** 2) continue
    if (Math.abs(liftAt(e.r, e.s + d) - h) < 2.5) return false
  }
  return true
}

// Use a chord through the bend for the cross section. At either end of
// a split, both ways sample the same two points and share the same width.
export function barrierEdge(r, side, inset, level) {
  const before = continuation(r, false),
    after = continuation(r, true)
  // A mapped section can be shorter than the smoothing window.
  // Walk through it so the sections on either side see the same chord.
  function centre(s, road = r, depth = 0) {
    if (depth < 6 && (s < 0 || s > road.len)) {
      const end = s > road.len
      const other = road === r ? (end ? after : before) : continuation(road, end)
      if (other) {
        const distance = end ? s - road.len : -s
        return centre(
          other.from === (end ? road.to : road.from) ? distance : other.len - distance,
          other,
          depth + 1,
        )
      }
    }
    return along(road, s)
  }
  return (s) => {
    const [x, z, a] = along(r, s)
    const [x1, z1] = centre(s - 4),
      [x2, z2] = centre(s + 4)
    const len = Math.hypot(x2 - x1, z2 - z1)
    const nx = len > 1 ? (z1 - z2) / len : Math.cos(a)
    const nz = len > 1 ? (x2 - x1) / len : Math.sin(a)
    const taper = Math.min(7, r.len / 2)
    let w = r.w
    if (before && s < taper) w += (before.w - r.w) * 0.5 * (1 - s / taper)
    if (after && r.len - s < taper) w += (after.w - r.w) * 0.5 * (1 - (r.len - s) / taper)
    const u = side * (w + inset),
      px = x + nx * u,
      pz = z + nz * u
    return { x: px, z: pz, y: level(px, pz, s), nx, nz }
  }
}

// Each span belongs to its midpoint tile. Its ends are computed at the
// same chainages in both tiles, even if they stream in at different times.
export function* barrierSpans(r, spacing, owns, edge, clear) {
  const n = Math.max(1, Math.round(r.len / spacing))
  let last
  for (let i = 0; i < n; i++) {
    const s = ((i + 0.5) * r.len) / n
    const [x, z] = along(r, s)
    if (!owns(x, z) || !clear(s, x, z)) {
      last = undefined
      continue
    }
    const a = last ?? edge((i * r.len) / n),
      b = edge(i + 1 === n ? r.len : ((i + 1) * r.len) / n)
    // A bend tighter than the offset can fold an inner edge back
    // across the carriageway. End the run there instead of inverting it.
    const dx = b.x - a.x,
      dz = b.z - a.z
    if (dx * a.nz - dz * a.nx <= 0 || dx * b.nz - dz * b.nx <= 0) {
      last = undefined
      continue
    }
    last = b
    yield {
      a,
      b,
      x: (a.x + b.x) / 2,
      z: (a.z + b.z) / 2,
      y: (a.y + b.y) / 2,
      yaw: Math.atan2(dx, dz),
      length: Math.hypot(dx, dz),
    }
  }
}

// Sweep a rectangular section along shared edges. The vertical corners
// stay plumb on hills, without protruding box ends on the inside of bends.
export function barrierBatch() {
  const pos = [],
    rgb = [],
    indices = [],
    ends = [],
    colour = new T.Color()
  function beam(width, base, top, tint) {
    const half = width / 2
    const [r, g, b] = colour.set(tint).toArray()
    let previous, start, endCap
    function ring(p, copies = 2) {
      const index = pos.length / 3
      for (const [u, h] of [
        [-half, base],
        [half, base],
        [half, top],
        [-half, top],
      ]) {
        // Split normals at the four sharp corners, not at longitudinal joins.
        for (let copy = 0; copy < copies; copy++) {
          pos.push(p.x + p.nx * u, p.y + h, p.z + p.nz * u)
          rgb.push(r, g, b)
        }
      }
      return index
    }
    return (a, b) => {
      const i = previous === a ? start : ring(a)
      const j = ring(b)
      if (previous !== a) {
        ends.push([a, false, ring])
        endCap = [b, true, ring]
        ends.push(endCap)
      } else endCap[0] = b
      for (let k = 0; k < 8; k += 2) {
        const l = (k + 3) % 8
        indices.push(i + k, j + k, j + l, i + k, j + l, i + l)
      }
      previous = b
      start = j
    }
  }
  function finish() {
    if (!indices.length) return
    for (const [p, reverse, ring] of ends) {
      const i = ring(p, 1)
      if (reverse) indices.push(i, i + 2, i + 1, i, i + 3, i + 2)
      else indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    return geometry
  }
  return { beam, finish }
}
