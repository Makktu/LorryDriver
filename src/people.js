import * as T from 'three'
import { localRoads, spawn, along, nearby } from './map.js'
import { rng } from './art.js'
import { overlaps } from './traffic.js'

export function makeWalkers(
  yards,
  roads = localRoads(spawn[0], spawn[1], 400),
  built = () => false,
  owns = () => true,
) {
  const rand = rng(75),
    people = [],
    crossings = []
  function clear(r, s, side) {
    const [x, z] = along(r, s, (r.w + 1.5) * side)
    return !built(x, z, 0.6) && !yards.some((y) => y.inside(x, z, 4)) && nearby(x, z, r).d > 6.7
  }
  function add(r, s, side, lo, hi, crossing = false) {
    const dir = side === 1 ? -1 : 1
    const u = (r.w + 1.52) * side
    const [x, z, a] = along(r, s, u)
    if (!owns(x, z)) return
    people.push({
      x,
      z,
      a: crossing ? a - (side * Math.PI) / 2 : a + (dir < 0 ? Math.PI : 0),
      r,
      s,
      side,
      lo: Math.max(lo, s - 45),
      hi: Math.min(hi, s + 45),
      u,
      dir,
      crossing,
      wait: crossing ? 6 + rand() * 19 : 0,
      v: 0,
      pace: 1.05 + rand() * 0.52,
      phase: rand() * 6,
      walker: true,
      w: 0.27,
      d: 0.212,
    })
  }
  for (const r of roads) {
    if (r.len < 50 || r.oneway || r.profile) continue
    for (const c of r.controls ?? [])
      if (c.kind === 'zebra' && !c.rev) {
        const [x, z, a] = along(r, c.at)
        if (!owns(x, z)) continue
        crossings.push({ r, s: c.at, x, z, a, mapped: true })
        add(r, c.at, rand() > 0.5 ? 1 : -1, 0, 0, true)
      }
    for (const side of [-1, 1]) {
      let lo = 10
      for (let s = 10; s <= r.len - 7; s += 2) {
        if (s < r.len - 10 && clear(r, s, side)) continue
        const hi = s - 2
        if (hi - lo >= 28) {
          const pos =
            r.from === 'start' && lo <= 18 && hi >= 24
              ? side < 0
                ? 24
                : 18
              : lo + (hi - lo) * (0.17 + 0.64 * rand())
          add(r, pos, side, lo, hi)
        }
        lo = s + 2
      }
    }
    if (
      !r.controls?.some((c) => ['signal', 'zebra'].includes(c.kind)) &&
      (r.id % 13 === 0 ||
        ['start', 'rem', 'hub', 'care', 'dun', 'ave', 'middle', 'loop', 'mem'].includes(r.from)) &&
      r.len > 95
    ) {
      for (let s = 49; s < r.len - 25; s += 12) {
        if (!clear(r, s, -1) || !clear(r, s, 1)) continue
        const [x, z, a] = along(r, s)
        if (!owns(x, z)) break
        crossings.push({ r, s, x, z, a })
        add(r, s, rand() > 0.5 ? -1 : 1, 0, 0, true)
        break
      }
    }
  }
  function update(dt, p, cars) {
    for (const b of people) {
      const { r, pace } = b
      if (b.wait > 0) {
        b.wait -= dt
        b.v = 0
        continue
      }
      if (b.crossing && Math.abs(b.u) > r.w + 1.48) {
        // Wait at the kerb if a vehicle is already too close to stop.
        const close = (c) => {
          if (c.lift > 3.8) return false
          const dx = b.x - c.x,
            dz = b.z - c.z,
            f = dx * Math.sin(c.a) - dz * Math.cos(c.a)
          return (
            Math.abs(dx * Math.cos(c.a) + dz * Math.sin(c.a)) < r.w * 2 + 3 &&
            f > -(c.d ?? 4) - 1 &&
            f < (c.d ?? 4) + 2 + Math.max(0, c.v) * 1.65
          )
        }
        if (close(p) || (p.trailer && close(p.trailer)) || cars.some(close)) {
          b.v = 0
          continue
        }
      }
      const u = b.crossing ? b.u - b.side * dt * pace : b.u
      const s = b.crossing ? b.s : b.s + dt * b.dir * pace
      const [x, z, a] = along(r, s, u)
      const pose = {
        x,
        z,
        w: b.w,
        d: b.d,
        a: b.crossing ? a - (b.side * Math.PI) / 2 : a + (b.dir === 1 ? 0 : Math.PI),
      }
      if (
        overlaps(pose, p, 0.12) ||
        (p.trailer && overlaps(pose, p.trailer, 0.12)) ||
        cars.some((c) => overlaps(pose, c, 0.11))
      ) {
        b.v = 0
        continue
      }
      Object.assign(b, pose, { s, u, v: pace })
      b.phase += dt * pace * 4.65
      if (b.crossing && u * b.side < -r.w - 1.52) {
        b.side *= -1
        b.wait = 14 + rand() * 18
        b.u = b.side * (r.w + 1.52)
      } else if (!b.crossing && (s < b.lo || s > b.hi)) {
        b.dir *= -1
        b.wait = 1 + rand() * 3
      }
    }
  }
  return { people, crossings, update }
}

export function pedestrians(scene, yards, terrain, roads, built, owns) {
  const walkers = makeWalkers(yards, roads, built, owns)
  const beacon = new T.MeshBasicMaterial({ color: 0xffb510 })
  const material = new T.MeshLambertMaterial()
  const road = new T.InstancedMesh(new T.BoxGeometry(), material, walkers.crossings.length * 56)
  const parts = new T.InstancedMesh(new T.SphereGeometry(1, 10, 8), material, walkers.people.length * 20)
  const bulbs = new T.InstancedMesh(
    new T.SphereGeometry(0.175, 12, 8),
    beacon,
    walkers.crossings.length * 2,
  )
  parts.frustumCulled = false
  parts.count = 0
  parts.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parts.castShadow = parts.receiveShadow = road.receiveShadow = true
  scene.add(parts, road, bulbs)
  const obj = new T.Object3D(),
    color = new T.Color()
  let j = 0,
    n = 0
  for (const { r, s, a, mapped } of walkers.crossings) {
    function block(offset, l, y, w, h, d, col) {
      const [x, z] = along(r, s + offset, l)
      obj.position.set(x, terrain.height(x, z) + y, z)
      obj.scale.set(w, h, d)
      const pavement = h < 0.1 ? terrain.pose(x, z, a, d / 2, d / 2, w / 2) : null
      obj.rotation.set(pavement?.pitch ?? 0, -a, pavement?.roll ?? 0, 'YXZ')
      obj.updateMatrix()
      road.setMatrixAt(j, obj.matrix)
      road.setColorAt(j++, color.set(col))
    }
    if (!mapped)
      for (let x = -r.w + 0.63; x < r.w - 0.35; x += 1.09) block(0, x, 0.023, 0.55, 0.018, 3.4, 0xf4f3e8)
    for (const k of [-1, 1]) {
      block(k * 3, -k * r.w * 0.5, 0.025, r.w - 0.4, 0.018, 0.194, 0xf7f6e8)
      for (let i = 0; i < 9; i++)
        block(
          k * 1.79,
          k * (r.w + 0.48),
          0.16 + i * 0.31,
          0.117,
          0.31,
          0.117,
          i % 2 ? 0xedece1 : 0x242631,
        )
      const [x, z] = along(r, s + k * 1.79, k * (r.w + 0.48))
      bulbs.setMatrixAt(n++, new T.Matrix4().makeTranslation(x, terrain.height(x, z) + 2.87, z))
    }
  }
  road.count = j
  const coats = [0xb04634, 0x31406a, 0x457564, 0x993f65, 0xe8b862, 0x424654, 0x876446, 0x569aca]
  const skin = [0xc18968, 0x7b4936, 0xe9b08c, 0x9c6a50]
  function sync(p, time) {
    beacon.color.set(time % 1 < 0.5 ? 0xffc312 : 0xdb8018)
    let idx = 0
    for (const [i, b] of walkers.people.entries()) {
      if ((b.x - p.x) ** 2 + (b.z - p.z) ** 2 > 130 ** 2) continue
      const level = terrain.height(b.x, b.z)
      const sin = Math.sin(b.a),
        cos = Math.cos(b.a),
        scale = 0.93 + (i % 5) * 0.026,
        shirt = coats[i % coats.length],
        face = skin[(i * 7) % 4],
        trouser = i % 2 ? 0x27354b : 0x3f3b39
      const wave = b.v ? Math.sin(b.phase) : 0,
        bob = 0.039 * Math.abs(wave)
      function part(u, y, v, w, h, d, col, tilt = 0) {
        obj.position.set(
          b.x + (cos * u + sin * v) * scale,
          level + y * scale,
          b.z + (sin * u - cos * v) * scale,
        )
        obj.rotation.set(tilt, -b.a, 0, 'YXZ')
        obj.scale.set(w * scale, h * scale, d * scale)
        obj.updateMatrix()
        parts.setMatrixAt(idx, obj.matrix)
        parts.setColorAt(idx++, color.set(col))
      }
      part(0, 1.18 + bob, 0, 0.244, 0.372, 0.154, shirt)
      part(0, 0.944 + bob, 0, 0.199, 0.159, 0.135, trouser)
      part(0, 1.49 + bob, 0, 0.087, 0.136, 0.086, face)
      part(0, 1.65 + bob, 0.025, 0.12, 0.162, 0.139, face)
      part(0, 1.727 + bob, -0.014, 0.134, 0.112, 0.149, i % 3 ? 0x392720 : 0x151921)
      part(0, 1.63 + bob, 0.155, 0.03, 0.039, 0.026, face)
      if (i % 3 === 0) part(0, 1.22 + bob, -0.161, 0.17, 0.263, 0.084, 0x312d31)
      for (const k of [-1, 1]) {
        const swing = wave * k
        part(k * 0.106, 0.735 + bob, 0.099 * swing, 0.104, 0.265, 0.099, trouser, swing * 0.4)
        part(
          k * 0.106,
          0.317 + bob,
          0.232 * swing - 0.043,
          0.077,
          0.25,
          0.076,
          trouser,
          swing * 0.255 - 0.15,
        )
        part(k * 0.106, 0.087 + bob, 0.29 * swing - 0.01, 0.085, 0.079, 0.167, 0x212227)
        part(k * 0.25, 1.256 + bob, -0.055 * swing, 0.081, 0.191, 0.079, shirt, -swing * 0.35)
        part(
          k * 0.265,
          0.99 + bob,
          0.043 - 0.157 * swing,
          0.065,
          0.177,
          0.066,
          shirt,
          -swing * 0.34 + 0.26,
        )
        part(k * 0.268, 0.834 + bob, 0.091 - 0.2 * swing, 0.058, 0.084, 0.057, face)
      }
    }
    parts.count = idx
    parts.instanceMatrix.needsUpdate = true
    if (parts.instanceColor) parts.instanceColor.needsUpdate = true
  }
  return { ...walkers, sync }
}
