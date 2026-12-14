import { landmark, decorate, facade } from './landmarks.js'
import * as T from 'three'
import { structures, localGreen, nearby } from './map.js'
import { wallTex, signTex, panel, rng } from './art.js'

// Spatial buckets keep tree and lamp placement out of mapped footprints.
function contains(ring, x, z) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j]
    if (b > z !== d > z && x < a + ((c - a) * (z - b)) / (d - b)) inside = !inside
  }
  return inside
}
export function footprintIndex(buildings, tile) {
  const index = new Map(),
    shared = new Set(),
    seams = new Set()
  const key = (x, z) => Math.floor(x / 20) * 1000 + Math.floor(z / 20)
  for (const [, , , , ring] of buildings) {
    const xx = ring.map((p) => p[0]),
      zz = ring.map((p) => p[1])
    if (
      tile &&
      (Math.max(...xx) < tile.x - 15 ||
        Math.min(...xx) > tile.x + 265 ||
        Math.max(...zz) < tile.z - 15 ||
        Math.min(...zz) > tile.z + 265)
    )
      continue
    for (let x = Math.min(...xx) - 5; x <= Math.max(...xx) + 25; x += 20)
      for (let z = Math.min(...zz) - 5; z <= Math.max(...zz) + 25; z += 20) {
        const k = key(x, z)
        if (!index.has(k)) index.set(k, [])
        index.get(k).push(ring)
      }
    ring.forEach((p, i) => {
      const id = [p, ring[(i + 1) % ring.length]].sort().join('/')
      if (seams.has(id)) shared.add(id)
      seams.add(id)
    })
  }
  function built(x, z, pad = 0) {
    for (const ring of index.get(key(x, z)) || []) {
      if (contains(ring, x, z)) return true
      if (!pad) continue
      for (let i = 0; i < ring.length; i++) {
        const [a, b] = ring[i],
          [c, d] = ring[(i + 1) % ring.length],
          dx = c - a,
          dz = d - b
        const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)))
        if ((x - a - t * dx) ** 2 + (z - b - t * dz) ** 2 < pad * pad) return true
      }
    }
    return false
  }
  return { built, shared }
}

export const wooded = (x, z) =>
  localGreen(x, z).some(([, forest, ring]) => forest && contains(ring, x, z))

// Cut roof triangles at the ridge, retaining concave outline corners and extensions.
function half(points, depth, side) {
  const out = []
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      q = points[(i + 1) % points.length],
      a = depth(p) * side,
      b = depth(q) * side
    if (a >= 0) out.push(p)
    if (a * b < 0) out.push(p.map((v, k) => v + ((q[k] - v) * a) / (a - b)))
  }
  return out
}
export function* town(
  scene,
  cells,
  frame,
  solid,
  inYard,
  terrain,
  buildings,
  { built, shared },
  { brick, tile },
) {
  const batches = new Map()
  function batch(x, z, mat) {
    const k = Math.floor(x / 110) + ',' + Math.floor(z / 110) + ',' + mat.id
    if (!batches.has(k)) batches.set(k, { mat, pos: [], colour: [], uv: [] })
    return batches.get(k)
  }
  const tint = new T.Color()
  function triangle(m, col, ...vertices) {
    tint.set(col)
    for (const [x, y, z, u, v] of vertices) {
      m.pos.push(x, y, z)
      m.colour.push(tint.r, tint.g, tint.b)
      m.uv.push(u, v)
    }
  }
  const clays = [0xb86548, 0xc17453, 0xb45f49, 0xd08c6d, 0xd5a47f, 0xefdebc]
  const slates = [0x514951, 0x665149, 0x765247, 0x4e5259]
  const doors = [0x324857, 0x853935, 0x2b5c52, 0xf9f5ed, 0x272a38]
  let count = 0
  for (const [id, type, levels, name, ring] of buildings) {
    if (++count % 16 === 0) yield
    const rand = rng(id),
      pick = (a) => a[Math.floor(rand() * a.length)]
    const x = ring.reduce((a, p) => a + p[0], 0) / ring.length,
      z = ring.reduce((a, p) => a + p[1], 0) / ring.length
    const datum = terrain.height(x, z)
    const foundation = Math.min(datum, ...ring.map(([u, v]) => terrain.height(u, v))) - 0.38
    const street = nearby(x, z)
    street.p ??= [x, z]
    const wall = batch(x, z, brick),
      roof = batch(x, z, tile)
    const loop = ring.map((p) => new T.Vector2(...p))
    if (!T.ShapeUtils.isClockWise(loop)) loop.reverse()
    const pts = loop.map((v) => v.toArray())
    const faces = pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length],
        dx = q[0] - p[0],
        dz = q[1] - p[1],
        w = Math.hypot(dx, dz)
      const a = -Math.atan2(dz, dx),
        cx = (q[0] + p[0]) / 2,
        cz = (q[1] + p[1]) / 2
      const party = shared.has([p, q].sort().join('/'))
      const score = (street.p[0] - cx) * Math.sin(a) + (street.p[1] - cz) * Math.cos(a)
      return { p, q, a, w, cx, cz, party, score: score - Math.max(0, 4 - w) * 10 - (party ? 100 : 0) }
    })
    const front = faces.reduce((a, b) => (b.score > a.score ? b : a))
    const nx = Math.sin(front.a),
      nz = Math.cos(front.a)
    const distances = pts.map(([u, v]) => u * nx + v * nz)
    const mid = (Math.min(...distances) + Math.max(...distances)) / 2
    const span = Math.max(...distances) - mid
    const depth = ([u, v]) => u * nx + v * nz - mid
    const garage = ['garages', 'garage', 'service', 'shed'].includes(type)
    const home = ['house', 'residential'].includes(type)
    const floors = levels || (garage ? 1 : home ? 2 : type === 'apartments' ? 3 : 1)
    const raised = structures.passages[id]
    const base = raised
      ? Math.max(5.3, Math.max(...ring.map(([u, v]) => terrain.height(u, v))) - datum + 5.1)
      : 0
    // Retain support walls on both sides of the actual passage. The upper
    // storeys span it, while ground-level collision follows the cut outline.
    if (raised) {
      // Narrow gatehouses sometimes sit completely within the road buffer.
      if (!raised.length && street.r) {
        const { box, pt } = frame(...street.p, -street.e.a, datum)
        const w = street.r.w + 1
        box(0, base - 0.12, 0, 2 * w + 0.55, 0.3, 1.2, 0xbebbb0)
        for (const sign of [-1, 1]) {
          const low = foundation - datum
          box(sign * w, (base + low) / 2, 0, 0.45, base - low, 0.75, 0xbebbb0)
          solid(...pt(sign * w, 0), 0.45, 0.75, -street.e.a)
        }
      }
      for (const part of raised)
        for (let i = 0; i < part.length; i++) {
          const [a, b] = part[i],
            [c, d] = part[(i + 1) % part.length]
          const width = Math.hypot(c - a, d - b),
            rot = -Math.atan2(d - b, c - a)
          const cx = (a + c) / 2,
            cz = (b + d) / 2
          const { box } = frame(cx, cz, rot, datum)
          const low = foundation - datum
          box(0, (base + low) / 2, 0, width, base - low, 0.22, 0x9a8472, 'brick')
          box(0, base - 0.23, 0, width, 0.44, 0.36, 0xd1c6b6)
          solid(cx, cz, width, 0.22, rot)
        }
    }
    const feature = landmark(id, type)
    const open = id === -11528001 || id === -1832945
    const h =
      feature?.[0] ??
      Math.max(
        raised ? (type === 'roof' ? base + 0.35 : base + 3.1) : 0.28,
        garage ? 2.55 : home ? floors * 2.8 + 0.14 : Math.max(4.4, floors * 3.35),
      )
    const pitch = !raised && home && span < 8 ? Math.min(0.48, 2.5 / span) : 0
    const top = (p) => h + pitch * (span - Math.abs(depth(p)))
    const colour = feature?.[1] ?? (garage ? 0xb19078 : pick(clays)),
      cap = garage ? 0x54585b : pick(slates)
    if (feature) decorate(frame, id, x, z, front, datum, h, colour)
    const triangles = open ? [] : T.ShapeUtils.triangulateShape(loop, [])
    const roofPoint = (p) => [p[0], datum + top(p), p[1], (p[0] * nz - p[1] * nx) / 5, depth(p) / 3]
    for (const tri of triangles) {
      const poly = tri.map((i) => pts[i])
      if (raised) triangle(roof, 0x918a81, ...poly.map(([a, b]) => [a, datum + base, b, a / 5, b / 5]))
      for (const part of pitch ? [half(poly, depth, -1), half(poly, depth, 1)] : [poly]) {
        for (let i = 2; i < part.length; i++)
          triangle(roof, cap, roofPoint(part[0]), roofPoint(part[i - 1]), roofPoint(part[i]))
      }
    }
    for (const f of faces) {
      const { p, q, a, w, cx, cz } = f
      if (id === -1832945) {
        // Loft roof and stands from each outer edge to a shared inner bowl.
        const rim = ([u, v], scale, y) => [
          8376 + (u - 8376) * scale,
          datum + y,
          2270 + (v - 2270) * scale,
          u / 6,
          v / 6,
        ]
        const strip = (outer, inner, y0, y1, tint) => {
          const a = rim(p, outer, y0),
            b = rim(q, outer, y0),
            c = rim(q, inner, y1),
            d = rim(p, inner, y1)
          triangle(roof, tint, a, b, c)
          triangle(roof, tint, a, c, d)
        }
        strip(1, 0.63, h, h + 1.5, 0xe1eced)
        strip(0.63, 0.63, h + 1.5, h, 0x398cc9)
        for (let i = 0; i < 10; i++)
          strip(
            0.8 - i * 0.035,
            0.765 - i * 0.035,
            18 - i * 1.7,
            16.3 - i * 1.7,
            i % 3 ? 0x377faa : 0x98c9de,
          )
      }
      if (feature && w > 0.7) facade(frame(cx, cz, a, datum).box, id, w, h, colour)
      if (!raised) solid(cx, cz, w, 0.15, a)
      if (id === -11528001 && w > 2) {
        const { box } = frame(cx, cz, a, datum)
        box(0, 1, 0, w, 2, 0.75, colour)
        box(0, h - 1, 0, w, 2, 0.75, colour)
        continue
      }
      const ridge = depth(p) * depth(q) < 0 && pitch ? depth(p) / (depth(p) - depth(q)) : 0
      const breaks = ridge ? [0, ridge, 1] : [0, 1]
      function vertex(t, up) {
        const v = p.map((x, i) => x + t * (q[i] - x)),
          y = up ? datum + top(v) : raised ? datum + base : foundation
        return [v[0], y, v[1], (t * w) / 6, y / 2.8]
      }
      for (let j = 1; j < breaks.length; j++) {
        const l = breaks[j - 1],
          r = breaks[j]
        triangle(wall, colour, vertex(l, 0), vertex(r, 0), vertex(r, 1))
        triangle(wall, colour, vertex(l, 0), vertex(r, 1), vertex(l, 1))
      }
      if (raised && type !== 'roof' && w > 2.4) {
        const { box } = frame(cx, cz, a, datum)
        const n = Math.max(1, Math.floor(w / 3.2))
        for (let j = 0; j < n; j++)
          for (let y = base + 1.5; y < h - 0.7; y += 3.2)
            box(w * ((j + 0.5) / n - 0.5), y, 0.13, 2, 1.4, 0.12, 0x708997, 'glass')
      }
      if (feature || f.party || w < 2.4 || raised) continue
      const { box, pt } = frame(cx, cz, a, datum)
      if (garage) {
        const n = Math.max(1, Math.floor(w / 2.7))
        if (f === front)
          for (let i = 0; i < n; i++)
            box(w * ((i + 0.5) / n - 0.5), 1.05, 0.04, Math.min(2.6, w / n - 0.3), 2.08, 0.08, 0x60686d)
        box(0, h, 0.04, w, 0.2, 0.2, 0x43494d)
        continue
      }
      if (home && Math.abs(Math.cos(a - front.a)) < 0.8) continue
      box(0, h - 0.09, 0.06, w, 0.18, 0.24, 0xe6dac6)
      box(0, h + 0.02, 0.15, w, 0.135, 0.18, 0x393837)
      const n = Math.max(1, Math.round(w / 3))
      for (let i = 0; i < n; i++) {
        const u = w * ((i + 0.5) / n - 0.5),
          b = Math.min((w / n) * 0.68, home ? 2 : 2.45)
        for (let level = 0; level < floors; level++) {
          const y = (h / floors) * (level + 0.54)
          if (!level && f === front && i === 0) {
            box(u, 1.14, 0.08, 1.32, 2.28, 0.14, 0xe7dfd2)
            box(u, 1.08, 0.17, 1.12, 2.15, 0.08, pick(doors))
            box(u, 1.63, 0.22, 0.76, 0.68, 0.04, 0x344957)
            box(u, 0.79, 0.23, 0.36, 0.08, 0.06, 0xc99b57)
            box(u, 2.42, 0.36, 1.85, 0.16, 0.91, cap, 'box', 0.15)
            const d = Math.min(6, street.d - (street.r?.w ?? 3) - span - 1.8)
            if (d > 1 && front.score > 0) box(u, 0.01, d / 2, 1.45, 0.045, d, 0xc5bfb0, 'path')
          } else {
            box(u, y, 0.07, b + 0.16, 1.43, 0.12, 0xf5f0e4)
            box(u, y, 0.15, b, 1.25, 0.06, 0x80909d, rand() < 0.37 ? 'litWindow' : 'glass')
            box(u, y + 0.29, 0.195, b, 0.054, 0.05, 0xece6df)
            box(u, y, 0.2, 0.067, 1.29, 0.05, 0xeeeae5)
            box(u, y - 0.74, 0.135, b + 0.27, 0.095, 0.31, 0xede5d9)
          }
        }
      }
      if (f !== front) continue
      if (name && w > 4.5) {
        const [px, pz] = pt(0, 0.29)
        panel(
          scene,
          signTex(name.toUpperCase(), '#18384a', '#f8edda', 864),
          px,
          datum + Math.min(h - 0.7, 3.28),
          pz,
          Math.min(w - 0.4, 10),
          0.95,
          a,
        )
      }
      if (home) {
        box(-w * 0.46, h / 2, 0.125, 0.089, h, 0.11, 0x474244)
        if (pitch && w > 4 && rand() < 0.68) {
          const y = h + span * pitch
          box(w * 0.37, y + 0.32, -span, 0.78, 1.55, 0.85, colour, 'brick')
          box(w * 0.37, y + 1.08, -span, 0.84, 0.14, 0.92, 0xd4baa3)
          for (const k of [-1, 1])
            box(w * 0.37 + k * 0.2, y + 1.32, -span, 0.21, 0.36, 0.21, 0x8e4a36, 'round')
        }
        const d = Math.min(6, front.score - (street.r?.w ?? 3) - 2.8)
        const [u, v] = pt(w * 0.14, d)
        if (
          d > 2 &&
          w > 4 &&
          w < 12 &&
          !inYard(u, v, 3) &&
          !built(u, v, 1) &&
          nearby(u, v).d > (street.r?.w ?? 3) + 2.65
        ) {
          const boundary = frame(u, v, a).box
          boundary(0, 0.36, 0, w * 0.59, 0.84, 0.36, colour, 'brick')
          boundary(0, 0.82, 0, w * 0.61, 0.1, 0.42, 0xddd1bd)
          solid(u, v, w * 0.59, 0.36, a)
          if (rand() < 0.6)
            boundary(0, 1, -0.32, w * 0.55, 0.85, 0.72, pick([0x496433, 0x596a32, 0x4b673e]), 'hedge')
        }
      }
    }
  }
  for (const { mat, pos, colour, uv } of batches.values()) {
    const g = new T.BufferGeometry()
    for (const [name, values, k] of [
      ['position', pos, 3],
      ['color', colour, 3],
      ['uv', uv, 2],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(values, k))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const m = new T.Mesh(g, mat)
    m.boundingSphere = g.boundingSphere
    m.castShadow = m.receiveShadow = true
    cells.push(m)
    scene.add(m)
  }
}
