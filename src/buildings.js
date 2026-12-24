import { jamesPlot, jamesBuilding, fascias } from './st-james.js'
import { remembrance, frontage, precinct, terrace, lettering } from './remembrance.js'
import { inscription } from './heritage.js'
import { HAGARD, hagard } from './hagard.js'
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
  const key = (x, z) => Math.floor(x / 20) * 10000 + Math.floor(z / 20)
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
  { brick, tile, stucco },
  cover,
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
    for (const [x, y, z, u, v, shade = 1] of vertices) {
      m.pos.push(x, y, z)
      m.colour.push(tint.r * shade, tint.g * shade, tint.b * shade)
      m.uv.push(u, v)
    }
  }
  const clays = [0xb86548, 0xc17453, 0xb45f49, 0xd08c6d, 0xd5a47f, 0xefdebc]
  const slates = [0x514951, 0x665149, 0x765247, 0x4e5259]
  const doors = [0x324857, 0x853935, 0x2b5c52, 0xf9f5ed, 0x272a38]
  let signs, jamesSigns
  let count = 0
  for (const [id, type, levels, name, ring] of buildings) {
    if (++count % 16 === 0) yield
    const rand = rng(id),
      pick = (a) => a[Math.floor(rand() * a.length)]
    const x = ring.reduce((a, p) => a + p[0], 0) / ring.length,
      z = ring.reduce((a, p) => a + p[1], 0) / ring.length
    // The Pump Rooms extend downhill towards the river. Set the entrance
    // to Parade level and carry the foundation down to the rear gardens.
    const datum = id === 518811133 ? terrain.height(5882, 31465) : terrain.height(x, z)
    const foundation = Math.min(datum, ...ring.map(([u, v]) => terrain.height(u, v))) - 0.38
    const street = nearby(x, z)
    street.p ??= [x, z]
    const regency =
      Math.abs(x - 5800) < 470 &&
      Math.abs(z - 31000) < 680 &&
      ['house', 'residential', 'apartments', 'terrace', 'retail', 'yes'].includes(type) &&
      id % 5 !== 0
    const shop = type === 'retail' || type === 'commercial'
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
    if (id === HAGARD) {
      hagard(faces, loop, terrain, foundation, frame, { batch, triangle, roof: batch(x, z, tile) })
      continue
    }
    const kind = remembrance(id, x, z)
    const james = !kind && jamesPlot(id, type, levels, x, z, faces)
    const wall = batch(
        x,
        z,
        james?.render || regency || id === 231939580 || id === 518811133 ? stucco : brick,
      ),
      roof = batch(x, z, tile)
    const shops = kind === 'parade' || kind === 'heron'
    const front = james
      ? james.front
      : kind
        ? frontage(kind, faces, x, z)
        : faces.reduce((a, b) => (b.score > a.score ? b : a))
    const ridge = james?.kind === 'market' ? front.a + Math.PI / 2 : front.a
    const nx = Math.sin(ridge),
      nz = Math.cos(ridge)
    const distances = pts.map(([u, v]) => u * nx + v * nz)
    const mid = (Math.min(...distances) + Math.max(...distances)) / 2
    const span = Math.max(...distances) - mid
    const depth = ([u, v]) => u * nx + v * nz - mid
    const garage = ['garages', 'garage', 'service', 'shed'].includes(type)
    const home = ['house', 'residential', 'terrace', 'semidetached_house', 'detached'].includes(type)
    const barn =
      ['barn', 'farm_auxiliary', 'cowshed', 'stable', 'sty', 'agricultural'].includes(type) ||
      (['yes', 'industrial', 'warehouse', 'shed'].includes(type) &&
        span > 3 &&
        cover?.(x, z) === 'farmyard')
    const floors =
      levels || (garage ? 1 : regency ? 3 : home || shop ? 2 : type === 'apartments' ? 3 : 1)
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
    const feature = kind || james ? null : landmark(id, type)
    const open = id === -11528001 || id === -1832945
    const h = james
      ? james.h
      : kind === 'hall'
        ? 3.18
        : shops
          ? 4.48
          : kind === 'service'
            ? 2.78
            : kind
              ? 5.62
              : (feature?.[0] ??
                Math.max(
                  raised ? (type === 'roof' ? base + 0.35 : base + 3.1) : 0.28,
                  barn ? 5.1 : garage ? 2.55 : home ? floors * 2.8 + 0.14 : Math.max(4.4, floors * 3.35),
                ))
    const pitch = james
      ? Math.min(james.pitch, 3.25 / span)
      : kind
        ? kind === 'hall'
          ? 0.265
          : kind === 'house' || kind === 'cottages'
            ? Math.min(0.53, 2.35 / span)
            : 0
        : barn && !raised && span > 0
          ? Math.min(0.32, 3.8 / span)
          : !feature && !raised && home && span < 8
            ? Math.min(0.48, 2.5 / span)
            : 0
    const top = (p) => h + pitch * (span - Math.abs(depth(p)))
    const colour = james?.colour
        ? james.colour
        : kind === 'cottages'
          ? 0xb36047
          : kind === 'hall'
            ? 0xb17758
            : shops
              ? 0xe18862
              : kind
                ? pick([0xd8885e, 0xc77f56, 0xce8964, 0xd39971])
                : (feature?.[1] ??
                  (barn
                    ? pick([0xbe7553, 0x859284, 0x938270, 0xad6749])
                    : garage
                      ? 0xb19078
                      : regency
                        ? pick([0xfff7e4, 0xffefda, 0xf6e7d4, 0xede9df])
                        : pick(clays))),
      cap = james
        ? 0x605652
        : kind
          ? 0x645955
          : barn
            ? pick([0x485a4a, 0x8a5a4a, 0x777f84])
            : garage
              ? 0x54585b
              : pick(slates)
    if (feature) {
      decorate(frame, id, x, z, front, datum, h, colour)
      inscription(frame, id, datum, (text, u, y, v, w, a) =>
        panel(scene, signTex(text, '#23373e', '#ffeac1', 896), u, y, v, w, Math.min(0.84, w * 0.16), a),
      )
    }
    if (james) {
      if (!['home', 'old', 'flats', 'bungalow'].includes(james.kind))
        jamesSigns ??= lettering(batch, triangle, x, z, fascias)
      jamesBuilding({ id, ...james, faces, frame, terrain, datum, rand, inYard, sign: jamesSigns })
    }
    if (kind) {
      if (shops || kind === 'clinic' || kind === 'hall') signs ??= lettering(batch, triangle, x, z)
      const site = { id, kind, front, faces, frame, terrain, datum, h, rand, inYard, sign: signs }
      if (shops) precinct(site)
      else terrace(site)
    }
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
          13520 + (v - 13520) * scale,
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
        return [
          v[0],
          y,
          v[1],
          (t * w) / (kind || james ? 3.6 : 6),
          y / (kind || james ? 1.2 : 2.8),
          up ? 1 : 0.59,
        ]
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
      if (james || kind || feature || f.party || w < 2.4 || raised) continue
      const { box, pt } = frame(cx, cz, a, datum)
      if (barn) {
        box(0, h - 0.16, 0.08, w, 0.32, 0.33, 0x39453c)
        for (let j = -w / 2 + 0.25; j < w / 2; j += 3.5) box(j, h / 2, 0.08, 0.16, h, 0.23, 0x4e5650)
        if (f === front && w > 4.5) {
          const d = Math.min(w * 0.8, 7)
          box(0, 2.2, 0.19, d, 4.42, 0.2, 0x2d413d)
          for (const k of [-1, 1])
            box(k * d * 0.245, 2.2, 0.36, d * 0.43, 0.15, 0.1, 0x91937e, 'box', 0, k * 0.69)
          box(0, 2.2, 0.34, 0.13, 4.4, 0.13, 0xbdb297)
        } else if (w > 5) box(0, 3.9, 0.15, w * 0.89, 0.65, 0.12, 0x7e9898, 'glass')
        continue
      }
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
      const retail = shop && f === front && w >= 4 && w < 48
      const fascia = pick([0x215150, 0x803732, 0x273a56, 0x504052, 0x39473a])
      if (retail) {
        box(0, 1.42, 0.12, w - 0.24, 2.54, 0.24, fascia)
        const panes = Math.ceil(w / 2.65)
        for (let j = 0; j < panes; j++) {
          const u = ((j + 0.5) * w) / panes - w / 2
          box(u, 1.43, 0.26, w / panes - 0.28, 1.93, 0.1, 0x82adb8, j % 2 ? 'litWindow' : 'glass')
          box(u, 2.1, 0.33, w / panes - 0.22, 0.075, 0.09, fascia)
        }
        box(0, 2.99, 0.28, w, 0.88, 0.62, fascia)
        box(0, 3.47, 0.34, w, 0.1, 0.82, 0xe7d6b2)
        if (id % 3 === 0) {
          box(0, 2.62, 0.76, w - 0.3, 0.12, 1.18, fascia, 'box', 0.23)
          box(0, 2.43, 1.32, w - 0.3, 0.2, 0.1, fascia)
        }
      }
      if (regency && f === front) {
        box(0, h + 0.26, 0.04, w, 0.53, 0.47, 0xeee4d6)
        box(0, h + 0.54, 0.07, w, 0.14, 0.68, 0xfffaee)
        box(0, 3.04, 0.1, w, 0.22, 0.48, 0xfff4e6)
        if (w >= 4 && w < 25 && floors > 1) {
          box(0, 3.22, 0.42, w, 0.16, 0.95, 0xfff4e6)
          for (const height of [3.4, 4.16]) box(0, height, 0.85, w, 0.07, 0.09, 0x263039)
          const bars = Math.ceil(w / 0.45)
          for (let j = 0; j <= bars; j++)
            box(w * (j / bars - 0.5), 3.75, 0.85, 0.055, 0.9, 0.06, 0x263039)
        }
      }
      const n = Math.max(1, Math.round(w / 3))
      for (let i = 0; i < n; i++) {
        const u = w * ((i + 0.5) / n - 0.5),
          b = Math.min((w / n) * 0.68, home ? 2 : 2.45)
        for (let level = retail ? 1 : 0; level < floors; level++) {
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
        const [px, pz] = pt(0, retail ? 0.62 : 0.29)
        panel(
          scene,
          signTex(name.toUpperCase(), retail ? '#' + fascia.toString(16) : '#18384a', '#f8edda', 864),
          px,
          datum + (retail ? 3 : Math.min(h - 0.7, 3.28)),
          pz,
          Math.min(w - 0.4, 10),
          retail ? 0.77 : 0.95,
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
