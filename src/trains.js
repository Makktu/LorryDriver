import { railHeight } from './rail-level.js'
import * as T from 'three'
import { crossings, lines, sampleRail, service } from './railway.js'
import { cube } from './art.js'
import { along } from './map.js'
import { home } from './stream.js'

// Each active tile contributes only the range of chainage visible there.
const sections = new Map()
for (const line of lines)
  for (const { x, z, s, len, dx, dz } of line.parts) {
    for (let t = 0; t < len; t += 45) {
      const k = home(x + t * dx, z + t * dz)
      if (!sections.has(k)) sections.set(k, new Map())
      const cell = sections.get(k)
      if (!cell.has(line)) cell.set(line, [s, s + len])
      cell.get(line)[1] = s + len
    }
  }
export function trains(scene, world, sound) {
  const make = (geo, mat, n) => {
    const mesh = new T.InstancedMesh(geo, mat, n)
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.count = 0
    scene.add(mesh)
    return mesh
  }
  const bodies = make(cube, new T.MeshLambertMaterial(), 4608)
  const bright = make(cube, new T.MeshBasicMaterial(), 512)
  const bulbs = make(new T.SphereGeometry(1, 10, 6), new T.MeshBasicMaterial(), 32)
  const wheels = make(
    new T.CylinderGeometry(0.5, 0.5, 1, 12).rotateZ(Math.PI / 2),
    new T.MeshLambertMaterial(),
    512,
  )
  const o = new T.Object3D(),
    color = new T.Color()
  function local(x, y, z, yaw, pitch = 0) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      u = Math.sin(pitch),
      v = Math.cos(pitch)
    return (l, h, d, w, b, len, col, mesh = bodies, roll = 0) => {
      if (mesh.count >= mesh.instanceMatrix.count) return
      const t = d * v - h * u
      o.position.set(x + c * l + s * t, y + h * v + d * u, z - s * l + c * t)
      o.rotation.set(-pitch, yaw, roll, 'YXZ')
      o.scale.set(w, b, len)
      o.updateMatrix()
      mesh.setMatrixAt(mesh.count, o.matrix)
      mesh.setColorAt(mesh.count++, color.set(col))
    }
  }
  function coach(line, s, length, index, freight, p, speed) {
    const a = sampleRail(line, s - length * 0.36),
      b = sampleRail(line, s + length * 0.36)
    const x = (a[0] + b[0]) / 2,
      z = (a[1] + b[1]) / 2
    const dist = Math.hypot(x - p.x, z - p.z)
    if (dist > 370 || !world.active.has(home(x, z))) return
    if (sound.scene && dist < 240) {
      const span = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      sound.scene.coach(
        p,
        listenerYaw,
        x,
        z,
        (b[0] - a[0]) / span,
        (b[1] - a[1]) / span,
        speed,
        length,
        index,
        freight,
        elapsed,
        inside,
      )
    }
    const ya = railHeight(line, s - length * 0.36) + 0.17,
      yb = railHeight(line, s + length * 0.36) + 0.17
    const box = local(
      x,
      (ya + yb) / 2,
      z,
      Math.atan2(b[0] - a[0], b[1] - a[1]),
      Math.atan2(yb - ya, length * 0.72),
    )
    const L = length - 0.46,
      dark = 0x232932,
      glass = 0x172534,
      yellow = 0xffbf22
    box(0, 0.78, 0, 2.55, 0.46, L, 0x35393b)
    for (const end of [-1, 1]) {
      const centre = end * length * 0.36
      box(0, 0.52, centre, 2.2, 0.4, 3.22, 0x25282a)
      box(0, 0.69, end * length * 0.5, 0.47, 0.26, 0.6, 0x1f2124)
      if (dist < 150)
        for (const axle of [-1, 1]) {
          box(0, 0.38, centre + axle * 0.99, 2.24, 0.78, 0.78, 0x181e21, wheels)
          box(0, 0.38, centre + axle * 0.99, 2.32, 0.37, 0.37, 0x626365, wheels)
        }
    }
    if (freight && index) {
      const paint = [0x41788b, 0xa34932, 0x596655, 0x95382a, 0x285383, 0xb4babc, 0x176665][
        (index + line.id) % 7
      ]
      box(0, 2.36, 0, 2.53, 2.7, L - 0.65, paint)
      if (dist < 115) for (let j = -6; j <= 6; j++) box(0, 2.36, j * 1.11, 2.62, 2.52, 0.18, 0x54565a)
      box(0, 3.74, 0, 2.56, 0.08, L - 0.62, 0x777d7f)
      return
    }
    const paint = freight ? 0x9c2826 : 0xe1e6e6
    box(0, 2.23, 0, 2.74, 2.63, L, paint)
    box(0, 3.65, 0, 2.53, 0.27, L - 0.14, 0x666d73)
    box(0, 3.86, -1, 1.94, 0.23, 6, 0x42484e)
    box(0, 1.21, 0, 2.8, 0.46, L, freight ? yellow : 0x174063)
    box(0, 3.46, 0, 2.78, 0.08, L, 0xee8c29)
    if (freight) {
      box(0, 2.63, 0, 2.78, 1.1, 10, dark)
      if (dist < 150) for (let i = -7; i <= 7; i++) box(0, 2.63, i * 0.64, 2.81, 1.1, 0.07, 0x575858)
    } else {
      box(0, 2.67, 0, 2.79, 1.13, L - 0.2, 0x1c394a)
      for (let j = -3; j <= 3; j++) {
        box(0, 2.69, j * 1.9, 2.81, 0.83, 1.68, 0x445b6b)
        if (dist < 110) box(0, 2.92, j * 1.9, 2.82, 0.16, 1.68, 0x81909a)
      }
    }
    for (const end of [-1, 1]) {
      box(0, 2.2, end * (L / 2 - 2.2), 2.82, 2.34, 1.28, freight ? 0x802222 : 0x15969b)
      box(0, 2.7, end * (L / 2 - 2.2), 2.84, 0.88, 0.79, glass)
      const cab = freight || (end === 1 ? index === 0 : index === 3)
      box(0, 2.15, (end * L) / 2, cab ? 2.68 : 2.14, 2.63, 0.28, cab ? yellow : dark)
      if (!cab) continue
      box(0, 2.78, end * (L / 2 + 0.16), 2.46, 1.06, 0.12, glass)
      box(0, 2.78, end * (L / 2 + 0.24), 0.09, 1.06, 0.03, dark)
      for (const side of [-1, 1])
        box(
          side * 0.96,
          1.64,
          end * (L / 2 + 0.19),
          0.36,
          0.19,
          0.1,
          end === 1 ? 0xfffee3 : 0xff3024,
          bright,
        )
    }
  }
  function gates(c, time) {
    for (const dir of [1, -1]) {
      const [x, z, a] = along(c.r, c.s - dir * 8, -dir * (c.r.w + 0.56))
      const box = local(x, world.terrain.height(x, z), z, -a + (dir < 0 ? Math.PI : 0))
      box(0, 1.83, 0, 0.14, 3.72, 0.14, 0x414749)
      box(0, 3, 0, 1.78, 1.39, 0.16, 0xf8f7ed)
      box(0, 3, 0.09, 1.58, 1.19, 0.06, 0x111721)
      for (let j = -2; j <= 2; j++)
        for (const side of [-1, 1]) box(0.36 * j, 3 + side * 0.65, 0.1, 0.18, 0.1, 0.08, 0xdc3729)
      for (const k of [-1, 0, 1]) {
        const on =
          c.closed &&
          (k === 0
            ? c.warning > 0 && c.warning < 2.5
            : (c.warning === 0 || c.warning >= 2.5) && k === (time % 0.8 < 0.4 ? 1 : -1))
        box(
          k * 0.42,
          k ? 3.21 : 2.77,
          0.19,
          0.209,
          0.209,
          0.094,
          on ? (k ? 0xff2312 : 0xffb505) : 0x362523,
          bulbs,
        )
      }
      box(0, 0.64, 0, 0.66, 1.24, 0.62, 0x73797d)
      const angle = (1 - c.down) * 1.52
      const width = c.r.w * 2 + 0.9
      for (let j = 0; j < 14; j++) {
        const d = (width * (j + 0.5)) / 14
        box(
          d * Math.cos(angle),
          1.22 + d * Math.sin(angle),
          -0.35,
          width / 14 + 0.01,
          0.19,
          0.14,
          j % 2 ? 0xf6f6ef : 0xde2825,
          bodies,
          angle,
        )
      }
      box(c.r.w / 2 + 0.56, 0.047, 2, c.r.w, 0.025, 0.32, 0xffffff)
    }
  }
  let nextBell = 0,
    previousTime,
    listenerYaw,
    inside,
    elapsed
  const delays = new Map()
  const nearby = new Map()
  return (time, p, cab = false, yaw = p.a) => {
    elapsed = time - (previousTime ?? time)
    previousTime = time
    inside = cab
    listenerYaw = yaw
    if (time < nextBell - 0.5) nextBell = 0
    bodies.count = bright.count = bulbs.count = wheels.count = 0
    nearby.clear()
    for (const k of world.active.keys()) {
      const part = sections.get(k)
      if (!part) continue
      for (const [line, [lo, hi]] of part) {
        const span = nearby.get(line)
        if (span) {
          span[0] = Math.min(lo, span[0])
          span[1] = Math.max(hi, span[1])
        } else nearby.set(line, [lo, hi])
      }
    }
    for (const c of crossings) {
      const d = Math.hypot(p.x - c.x, p.z - c.z)
      if (d > 310 || !world.active.has(home(c.x, c.z))) continue
      gates(c, time)
      if (d < 85 && c.warning > 0 && c.warning < 8 && time > nextBell) {
        sound.play('crossing')
        nextBell = time + 0.49
      }
    }
    for (const [line, [lo, hi]] of nearby) {
      const held = line.delay - (delays.get(line) ?? line.delay)
      delays.set(line, line.delay)
      const speed = elapsed > 0 && held > 0 ? line.speed * Math.max(0, 1 - held / elapsed) : line.speed
      const spacing = line.period * line.speed
      for (let probe = lo; probe < hi + spacing; probe += spacing) {
        const { freight, front, length } = service(line, time, probe)
        if (front < lo - 45 || front > hi + length + 45) continue
        const len = freight ? 18 : 21
        for (let i = 0; i < length / len; i++) {
          const s = front - len * (i + 0.5)
          if (s > 0 && s < line.length) coach(line, s, len, i, freight, p, speed)
        }
      }
    }
    sound.scene?.finishRail(cab)
    for (const mesh of [bodies, bright, bulbs, wheels]) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      for (const [attr, stride] of [
        [mesh.instanceMatrix, 16],
        [mesh.instanceColor, 3],
      ]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, mesh.count * stride)
        attr.needsUpdate = true
      }
    }
  }
}
