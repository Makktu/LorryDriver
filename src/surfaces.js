import { forecourts } from './heritage.js'
import * as T from 'three'
import { graph, liftAt, width, height } from './map.js'
import { size } from './stream.js'

// Indexed patches use absolute vertices so adjacent batches share a texture
// origin and the reflection pass can project them with the same matrix.
export function surfaceMaterials(grass, stone, asphalt, wearMap, paving) {
  const material = (color, map) => new T.MeshLambertMaterial({ color, map, side: T.DoubleSide })
  const grassMat = material(0x87a65d, grass),
    foot = material(0xb6b2a9, paving)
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
  return { shoulder: material(0x505559, asphalt), grassMat, foot, edge, road, concrete, wear }
}
export function* surfaces(
  scene,
  terrain,
  ground,
  cells,
  { shoulder, grassMat, foot, edge, road, concrete, wear },
  yards,
  roads,
  tile,
  owns,
  country,
) {
  const batches = new Map()
  function batch(x, z, mat, order) {
    const id = order
    if (!batches.has(id)) batches.set(id, { pos: [], uv: [], stripe: [], indices: [], mat, order })
    return batches.get(id)
  }
  const clamp = (x, max) => Math.max(-104, Math.min(max + 104, x))
  function point(b, x, z, lift, u = 0.5) {
    const level = terrain.height(clamp(x, width), clamp(z, height))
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
  for (const y of yards) {
    const b = batch(y.x, y.z, concrete, -9)
    grid(b, y.span * 2, y.depth - 4, (u, v) =>
      point(b, ...y.pt((2 * u - 1) * y.span, 4 + v * (y.depth - 4)), 0.012),
    )
  }
  // At a bend the two sloping strips meet along different directions.
  // Project the round infill onto the incident strips to avoid a flat lip.
  function join(r, i) {
    const p = r.points[i]
    const incident =
      i === 0 || i === r.points.length - 1
        ? graph[i === 0 ? r.from : r.to].map(([, road]) =>
            road.from === (i === 0 ? r.from : r.to) ? road.parts[0] : road.parts.at(-1),
          )
        : [r.parts[i - 1], r.parts[i]]
    if (!incident.some((e) => e?.r.profile)) return () => 0
    return (dx, dz) => {
      let nearest = Infinity,
        h = 0
      for (const e of incident) {
        if (!e) continue
        const x = p[0] + dx - e.x,
          z = p[1] + dz - e.z
        const k = Math.min(e.len, Math.max(0, x * e.dx + z * e.dz))
        const d = (x - k * e.dx) ** 2 + (z - k * e.dz) ** 2
        if (d < nearest) {
          nearest = d
          h = liftAt(e.r, e.s + k)
        }
      }
      return h
    }
  }
  for (const [extra, lift, mat, order] of [
    [2.35, -0.055, foot, -12],
    [0.22, -0.028, edge, -11],
    [0, 0, road, -10],
  ]) {
    for (const r of roads) {
      yield
      const verge = country && !r.motor && !r.profile && !r.ring
      if ((r.motor || verge) && mat === edge) continue
      const pavement = (x, z) =>
        (r.motor || verge) && mat === foot ? batch(x, z, shoulder, -13) : batch(x, z, mat, order)
      const w = r.w + (verge && mat === foot ? 0.54 : extra)
      for (const { x, z, dx, dz, len, s: start } of r.parts) {
        if (!owns(x + (dx * len) / 2, z + (dz * len) / 2)) continue
        const b = pavement(x, z)
        grid(b, Math.ceil((2 * w) / 1.55), Math.ceil(len / 1.55), (u, v) => {
          const l = (u * 2 - 1) * w,
            s = v * len
          point(b, x + dx * s - dz * l, z + dz * s + dx * l, lift + liftAt(r, start + s), u)
        })
      }
      for (const [i, [x, z]] of r.points.entries()) {
        if (!owns(x, z)) continue
        const raised = join(r, i)
        const b = pavement(x, z)
        // Winding matches the strips. Discs close the gaps on tight bends.
        grid(b, 18, Math.ceil(w / 1.55), (u, v) => {
          const a = u * 2 * Math.PI
          point(
            b,
            x + Math.cos(a) * w * v,
            z + Math.sin(a) * w * v,
            lift + raised(Math.cos(a) * w * v, Math.sin(a) * w * v),
            0.24,
          )
        })
      }
    }
  }
  // Continuous underside and fascia, sharing the road's longitudinal samples.
  for (const r of roads) {
    if (!r.profile) continue
    const w = r.w + 2.35
    for (const { x, z, dx, dz, len, s } of r.parts) {
      if (!owns(x + (dx * len) / 2, z + (dz * len) / 2)) continue
      const b = batch(x, z, concrete, -8)
      const n = Math.ceil(len / 1.55)
      function slab(u, v, lift) {
        const d = v * len
        point(b, x + dx * d - dz * u, z + dz * d + dx * u, liftAt(r, s + d) + lift)
      }
      grid(b, Math.ceil((w * 2) / 1.55), n, (u, v) => slab((u * 2 - 1) * w, v, -0.76))
      for (const side of [-1, 1]) grid(b, 1, n, (u, v) => slab(side * w, v, -0.76 + 0.7 * u))
    }
    for (const [i, [x, z]] of r.points.entries()) {
      if (!owns(x, z)) continue
      const h = liftAt(r, r.parts[i]?.s ?? r.len)
      if (h < 0.05) continue
      const b = batch(x, z, concrete, -8)
      const rise = join(r, i)
      function end(u, v, offset) {
        const dx = Math.cos(u * Math.PI * 2) * w * v,
          dz = Math.sin(u * Math.PI * 2) * w * v
        point(b, x + dx, z + dz, rise(dx, dz) + offset)
      }
      grid(b, 18, 4, (u, v) => end(u, v, -0.76))
      grid(b, 18, 1, (u, v) => end(u, 1, -0.76 + 0.7 * v))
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
