import { roadLines } from './markings.js'
import { indexKerb } from './kerbs.js'
import { pavementPlan } from './pavements.js'
import { clearKerb } from './roadside.js'
import { driveway, parkingGround } from './precinct-parking.js'
import { deckLift, deckPoint, deckRoads } from './decks.js'
import { forecourts } from './heritage.js'
import * as T from 'three'
import { liftAt, width, height } from './map.js'
import { railCut } from './rail-level.js'
import { fieldShader } from './atmosphere.js'
import { size } from './stream.js'

// Indexed patches use absolute vertices so adjacent batches share a texture
// origin and the reflection pass can project them with the same matrix.
export function surfaceMaterials(grass, stone, asphalt, wearMap, paving) {
  const material = (color, map) => new T.MeshLambertMaterial({ color, map, side: T.DoubleSide })
  const grassMat = material(0x87a65d, grass),
    foot = material(0xb6b2a9, paving)
  const field = fieldShader('map')
  grassMat.onBeforeCompile = (s) => {
    s.fragmentShader =
      field.pars +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 metres=vMapUv*10.;
      ${field.grit}
      diffuseColor.rgb*=grit*tone;
    `,
      )
  }
  const edge = material(0xeee6d6, stone),
    road = material(0x5b5e64, asphalt)
  const concrete = material(0xa4a29b, stone)
  const wear = new T.MeshBasicMaterial({
    map: wearMap,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  })
  wearMap.channel = 1
  return {
    whitePaint: material(0xfff9e5, null),
    yellowPaint: material(0xffcd50, null),
    shoulder: material(0x505559, asphalt),
    grassMat,
    foot,
    edge,
    road,
    concrete,
    wear,
  }
}
export function* surfaces(
  scene,
  terrain,
  ground,
  cells,
  { whitePaint, yellowPaint, shoulder, grassMat, foot, edge, road, concrete, wear },
  yards,
  roads,
  tile,
  owns,
  country,
  parking,
  inYard = () => false,
  kerbs,
) {
  const batches = new Map()
  function batch(x, z, mat, order) {
    const id = order
    if (!batches.has(id)) batches.set(id, { pos: [], uv: [], stripe: [], indices: [], mat, order })
    return batches.get(id)
  }
  const clamp = (x, max) => Math.max(-104, Math.min(max + 104, x))
  function point(b, x, z, lift, u = 0.5) {
    let level = terrain.height(clamp(x, width), clamp(z, height))
    // Only the grass opens for the railway. Road decks stay where they are.
    if (b === grass) level = Math.min(level, railCut(x, z))
    b.pos.push(x, level + lift, z)
    const repeat = b.mat === grassMat ? 10 : b.mat === foot ? 4 : 6
    b.uv.push(x / repeat, z / repeat)
    if (b.mat === road) b.stripe.push(u, 0.5)
  }
  function grid(b, cols, rows, vertex) {
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const k = b.pos.length / 3
        vertex(i / cols, j / rows)
        if (i && j) b.indices.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1)
      }
  }
  const { x, z } = tile
  const grass = batch(x, z, grassMat, -14)
  const div = x < 0 || z < 0 || x >= width || z >= height ? 25 : 100
  for (let j = 0; j <= div; j++) {
    if (j % 12 === 0) yield
    for (let i = 0; i <= div; i++) {
      const k = grass.pos.length / 3
      point(grass, x + (i * size) / div, z + (j * size) / div, -0.12)
      if (i && j) grass.indices.push(k - div - 2, k - 1, k, k - div - 2, k, k - div - 1)
    }
  }
  for (const [u, v, a, w, d] of forecourts) {
    if (!owns(u, v)) continue
    const b = batch(u, v, foot, -12),
      s = Math.sin(a),
      c = Math.cos(a)
    grid(b, Math.ceil(w), Math.ceil(d), (i, j) => {
      const dx = (i - 0.5) * w,
        dz = (j - 0.5) * d
      point(b, u + c * dx + s * dz, v - s * dx + c * dz, -0.077)
    })
  }
  if (parking)
    parkingGround(parking, (pt, left, right, near, far, paved) => {
      const b = batch(...pt(left, near), paved ? foot : shoulder, paved ? -12 : -13)
      grid(b, Math.ceil(right - left), Math.ceil(far - near), (u, v) => {
        point(b, ...pt(left + (right - left) * u, far - (far - near) * v), paved ? -0.051 : -0.019)
      })
    })
  for (const y of yards) {
    const b = batch(y.x, y.z, concrete, -9)
    grid(b, y.span * 2, y.depth - 4, (u, v) =>
      point(b, ...y.pt((2 * u - 1) * y.span, 4 + v * (y.depth - 4)), 0.012),
    )
  }
  function surfacePoint(b, x, z, r, s, lift, u) {
    if (!deckRoads.has(r)) return point(b, x, z, lift, u)
    const [px, pz, h] = deckPoint(r, s, x, z)
    point(b, px, pz, h + lift, u)
  }
  for (const [extra, lift, mat, order] of [
    [2.35, -0.055, foot, -12],
    [0.22, -0.028, edge, -11],
    [0, 0, road, -10],
  ]) {
    for (const r of roads) {
      yield
      const step = r.profile ? 1 : 1.55
      const verge = country && !r.motor && !r.profile && !r.ring
      if ((r.motor || verge) && mat === edge) continue
      const pavement = (x, z) =>
        (r.motor || verge) && mat === foot ? batch(x, z, shoulder, -13) : batch(x, z, mat, order)
      const w = r.w + (verge && mat === foot ? 0.54 : extra)
      for (const { x, z, dx, dz, len, s: start } of r.parts) {
        if (!owns(x + (dx * len) / 2, z + (dz * len) / 2)) continue
        const b = pavement(x, z)
        grid(b, Math.ceil((2 * w) / step), Math.ceil(len / step), (u, v) => {
          const l = (u * 2 - 1) * w,
            s = v * len
          surfacePoint(b, x + dx * s - dz * l, z + dz * s + dx * l, r, start + s, lift, u)
        })
      }
      for (const [i, [x, z]] of r.points.entries()) {
        if (!owns(x, z)) continue
        const s = r.parts[i]?.s ?? r.len
        const b = pavement(x, z)
        // Winding matches the strips. Discs close the gaps on tight bends.
        grid(b, r.profile ? 32 : 18, Math.ceil(w / step), (u, v) => {
          const a = u * 2 * Math.PI
          surfacePoint(b, x + Math.cos(a) * w * v, z + Math.sin(a) * w * v, r, s, lift, 0.24)
        })
      }
    }
  }
  // Batch all longitudinal markings in this tile. Both edges of each
  // ribbon use the same deck and terrain sampling as the road beneath.
  if (whitePaint)
    for (const r of roads) {
      yield
      roadLines(r, owns, (points, w) => {
        const b = batch(x, z, whitePaint, -6)
        for (const [i, p] of points.entries()) {
          const k = b.pos.length / 3
          for (const l of [-w / 2, w / 2]) surfacePoint(b, p.x + p.nx * l, p.z + p.nz * l, r, p.s, 0.033)
          if (i) b.indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
        }
      })
    }
  // One indexed kerb strip per run. Its face, top and back share the
  // same cross sections on slopes, including the tangent points of turns.
  const { runs, corners, bends } = pavementPlan(roads, tile, country)
  let kerb
  const access = (x, z) => inYard(x, z) || (parking && driveway(x, z))
  let previous
  function section(sample, h, join, yellow) {
    const { x, z, nx, nz, width = 0.22 } = sample
    if (join && kerbs) indexKerb(kerbs, previous, sample, h)
    // Two 90 mm ribbons with a 100 mm gap. The same normals drive
    // the raised face, collision edge and both sides of each paint strip.
    if (yellow && yellowPaint) {
      const paint = batch(x, z, yellowPaint, -7)
      const k = paint.pos.length / 3
      for (const offset of [0.315, 0.405, 0.505, 0.595]) {
        const u = x - offset * nx,
          v = z - offset * nz
        point(paint, u, v, deckLift(u, v, h) + 0.018)
      }
      if (join) for (const j of [k, k + 2]) paint.indices.push(j - 4, j - 3, j, j, j - 3, j + 1)
    }
    previous = sample
    kerb ??= batch(x, z, edge, -11)
    const base = kerb.pos.length / 3
    for (const [offset, y] of [
      [0, -0.06],
      [0, 0.085],
      [width, 0.085],
      [width, -0.06],
    ]) {
      const u = x + offset * nx,
        v = z + offset * nz
      point(kerb, u, v, deckLift(u, v, h) + y)
    }
    if (join)
      for (let j = 0; j < 3; j++) {
        const k = base + j
        kerb.indices.push(k - 4, k - 3, k, k, k - 3, k + 1)
      }
  }
  let remaining = 48
  for (const { e, x, z, nx, nz, start, end, startWidth, endWidth, yellow } of runs) {
    let join = false
    if (!--remaining) {
      yield
      remaining = 48
    }
    const count = Math.ceil((end - start) / 1.2)
    for (let i = 0; i < count; i++) {
      const a = start + ((end - start) * i) / count,
        b = start + ((end - start) * (i + 1)) / count
      const u = x + (e.dx * (a + b)) / 2,
        v = z + (e.dz * (a + b)) / 2
      if (!owns(u, v) || access(u + 0.11 * nx, v + 0.11 * nz)) {
        join = false
        continue
      }
      const sample = (t) =>
        section(
          {
            x: x + t * e.dx,
            z: z + t * e.dz,
            nx,
            nz,
            width: t === start ? startWidth : t === end ? endWidth : undefined,
          },
          liftAt(e.r, e.s + t),
          join,
          yellow,
        )
      if (!join) {
        sample(a)
        join = true
      }
      sample(b)
    }
  }
  yield
  for (const { x, z, h, points, radius, ux, uz, yellow } of corners) {
    if (!owns(x, z)) continue
    if (!--remaining) {
      yield
      remaining = 48
    }
    const asphalt = batch(x, z, road, -10)
    const n = points.length - 1
    // Fill the original square corner up to the new arc. The outer edge
    // of the pavement follows a concentric arc back to the existing slabs.
    grid(asphalt, n, 2, (i, j) => {
      // Lap a few centimetres under each straight to hide raster cracks.
      const p = points[Math.round(i * n)],
        u = x + (p.x - x) * j - 0.065 * ux * (1 - j),
        v = z + (p.z - z) * j - 0.065 * uz * (1 - j)
      point(asphalt, u, v, deckLift(u, v, h) + 0.003, 0.02)
    })
    if (radius > 2.35) {
      const paving = batch(x, z, foot, -12)
      grid(paving, n, 2, (i, j) => {
        const p = points[Math.round(i * n)],
          u = p.x + p.nx * j * 2.35,
          v = p.z + p.nz * j * 2.35
        point(paving, u, v, deckLift(u, v, h) - 0.052)
      })
    }
    let join = false
    for (const p of points) {
      if (access(p.x, p.z)) {
        join = false
        continue
      }
      section(p, h, join, yellow)
      join = true
    }
  }
  for (const { x, z, h, points, trim, yellow } of bends) {
    if (!owns(x, z)) continue
    if (!--remaining) {
      yield
      remaining = 48
    }
    let join = false
    for (const p of points) {
      if (access(p.x, p.z) || (!trim && !clearKerb(p.x, p.z, h, -0.015))) {
        join = false
        continue
      }
      section(p, h, join, yellow)
      join = true
    }
  }
  // Continuous underside and fascia, sharing the road's longitudinal samples.
  for (const r of roads) {
    if (!r.profile) continue
    const w = r.w + 2.35
    for (const { x, z, dx, dz, len, s } of r.parts) {
      if (!owns(x + (dx * len) / 2, z + (dz * len) / 2)) continue
      const b = batch(x, z, concrete, -8)
      const n = Math.ceil(len)
      function slab(u, v, lift) {
        const d = v * len
        surfacePoint(b, x + dx * d - dz * u, z + dz * d + dx * u, r, s + d, lift)
      }
      grid(b, Math.ceil((w * 2) / 1.55), n, (u, v) => slab((u * 2 - 1) * w, v, -0.76))
      for (const side of [-1, 1]) grid(b, 1, n, (u, v) => slab(side * w, v, -0.76 + 0.7 * u))
    }
    for (const [i, [x, z]] of r.points.entries()) {
      if (!owns(x, z)) continue
      const h = liftAt(r, r.parts[i]?.s ?? r.len)
      if (h < 0.05) continue
      const b = batch(x, z, concrete, -8)

      function end(u, v, offset) {
        const dx = Math.cos(u * Math.PI * 2) * w * v,
          dz = Math.sin(u * Math.PI * 2) * w * v
        surfacePoint(b, x + dx, z + dz, r, r.parts[i]?.s ?? r.len, offset)
      }
      grid(b, 32, 4, (u, v) => end(u, v, -0.76))
      grid(b, 32, 1, (u, v) => end(u, 1, -0.76 + 0.7 * v))
    }
  }
  for (const { pos, uv, stripe, indices, mat, order } of batches.values()) {
    yield
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    function add(material) {
      const mesh = new T.Mesh(geo, material)
      mesh.boundingSphere = geo.boundingSphere
      mesh.renderOrder = order
      mesh.receiveShadow = material !== wear
      scene.add(mesh)
      ground.push(mesh)
      cells.push(mesh)
    }
    add(mat)
    if (mat === road) {
      geo.setAttribute('uv1', new T.Float32BufferAttribute(stripe, 2))
      add(wear)
    }
  }
  return road
}
