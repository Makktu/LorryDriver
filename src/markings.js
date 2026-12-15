import * as T from 'three'
import { along, graph } from './map.js'
import { signalState } from './rules.js'
import { canvas, texture, panel } from './art.js'

export function roundel(value) {
  return texture(
    canvas(192, 192, (g) => {
      if (value === 'stop' || value === 'give_way') {
        const stop = value === 'stop',
          n = stop ? 8 : 3
        for (const r of [94, stop ? 89 : 76]) {
          g.fillStyle = (r === 94) === stop ? 'white' : '#be1b28'
          g.beginPath()
          for (let i = 0; i < n; i++) {
            const a = (i * Math.PI * 2) / n + (stop ? Math.PI / 8 : Math.PI / 2)
            g.lineTo(96 + Math.cos(a) * r, (stop ? 96 : 77) + Math.sin(a) * r)
          }
          g.closePath()
          g.fill()
        }
        g.textAlign = 'center'
        g.fillStyle = stop ? 'white' : '#181b1d'
        g.font = stop ? 'bold 52px Arial' : 'bold 25px Arial'
        if (stop) g.fillText('STOP', 96, 114)
        else {
          g.fillText('GIVE', 96, 66)
          g.fillText('WAY', 96, 91)
        }
        return
      }
      for (const [radius, colour] of [
        [95, '#cf152a'],
        [75, 'white'],
      ]) {
        g.fillStyle = colour
        g.beginPath()
        g.arc(96, 96, radius, 0, Math.PI * 2)
        g.fill()
      }
      g.textAlign = 'center'
      g.fillStyle = '#101519'
      g.font = 'bold 106px Arial'
      g.fillText(value, 96, 133)
    }),
  )
}
const white = 0xfff9e5
export function markings(r, { owns, add, frame, heads, scene, levelAt, signs }) {
  function stripe(s, l, w, d, angle = 0, col = white) {
    if (s < 0 || s > r.len) return
    const [x, z, a] = along(r, s, l)
    if (owns(x, z)) add('box', x, 0.027, z, w, 0.012, d, col, -a + angle)
  }
  const wide = r.oneway && r.lanes >= 2 && r.w >= 3
  const lanes = wide ? Math.min(r.lanes, Math.floor((2 * r.w) / 2.4)) : 1
  const taper = (s) => r.taper && (r.merge ? r.len - s : s) < r.taper
  if (!r.circle) {
    for (let s = 2.2; s < r.len - 1; s += r.mainline ? 12 : r.ring ? 7 : 6) {
      if (!r.motor && ((s < 5 && graph[r.from].length > 2) || (s > r.len - 5 && graph[r.to].length > 2)))
        continue
      if (!r.oneway && r.lanes > 1 && r.w >= 3.15)
        stripe(s, 0, 0.135, s < 22 || s > r.len - 22 ? 3.7 : 1.95)
      if (wide && !taper(s))
        for (let i = 1; i < lanes; i++)
          stripe(s, ((2 * i) / lanes - 1) * (r.motor ? r.w - 0.35 : r.w), 0.15, r.mainline ? 3 : 2.35)
    }
  }
  if (r.motor || r.ring || r.kind === 'trunk')
    for (let s = 0.9; s < r.len; s += 1.8)
      for (const k of [-1, 1]) {
        if (r.slip && (s < 18 || s > r.len - 18 || (taper(s) && k > 0))) continue
        const l = k * (r.w - (r.motor ? 0.35 : 0.22))
        const diverge = r.mainline && k < 0 && (s < r.splitLength || s > r.len - r.mergeLength)
        if (!diverge || Math.floor(s / 1.8) % 2 === 0) stripe(s, l, r.motor ? 0.2 : 0.13, 1.85)
        if (r.mainline && Math.floor(s / 1.8) % 6 === 0)
          stripe(s, l + k * 0.21, 0.13, 0.23, 0, diverge ? 0x50ec95 : k < 0 ? 0xff4b37 : 0xffc130)
      }
  for (const c of r.controls) {
    const { s, rev, kind } = c,
      dir = rev ? -1 : 1
    const w = r.oneway ? r.w * 2 : r.w,
      mid = r.oneway ? 0 : (-dir * w) / 2
    const [x, z, a] = along(r, s, -dir * (r.w + 0.74)),
      yaw = -a + (rev ? Math.PI : 0)
    if (kind === 'speed') {
      if (!owns(x, z)) continue
      const { box } = frame(x, z, yaw)
      box(0, 1.23, 0, 0.083, 2.52, 0.083, 0x60666a, 'round')
      panel(scene, signs.get(r.limits[+rev]), x, levelAt(x, z) + 2.24, z, 0.8, 0.8, yaw)
      continue
    }
    if (kind === 'zebra') {
      if (rev) continue
      for (let l = -r.w + 0.45; l < r.w; l += 1.06) stripe(c.at, l, 0.55, 3.5)
      for (const side of [-1, 1])
        for (let i = 0; i < 6; i++)
          stripe(c.at + side * (3 + i * 1.65), side * (r.w - 0.56), 0.11, 1.73, (i % 2 ? 1 : -1) * 0.29)
      continue
    }
    if ((kind === 'stop' || (kind === 'give_way' && (c.circle || c.mini))) && owns(x, z)) {
      const { box } = frame(x, z, yaw)
      box(0, 1.22, 0, 0.083, 2.46, 0.083, 0x666c6e, 'round')
      panel(scene, signs.get(kind), x, levelAt(x, z) + 2.31, z, 1.08, 1.08, yaw)
    }
    if (kind === 'signal' || kind === 'stop') {
      stripe(s, mid, w - 0.2, 0.32)
      if (kind === 'signal' && owns(x, z)) {
        const { box, pt } = frame(x, z, yaw)
        box(0, 1.93, 0, 0.118, 3.9, 0.118, 0x303639, 'round')
        box(0, 3.23, -0.013, 0.57, 1.49, 0.15, 0x262b2f)
        box(0, 3.23, 0.1, 0.61, 1.52, 0.18, 0xe8e7dc)
        box(0, 3.23, -0.013, 0.57, 1.49, 0.15, 0x262b2f)
        box(0, 3.23, 0.155, 0.55, 1.45, 0.17, 0x12191c)
        for (let i = 0; i < 3; i++) box(0, 3.82 - i * 0.425, 0.35, 0.37, 0.05, 0.29, 0x182123)
        heads.push({ c, pt: pt(0, 0.25), y: levelAt(x, z), yaw })
      }
    } else {
      const n = Math.max(3, Math.round(w / 0.86))
      for (let i = 0; i < n; i++)
        for (const row of [0, 0.36])
          stripe(s - dir * row, mid + ((i + 0.5) / n - 0.5) * w, (w / n) * 0.61, 0.17)
      if ((rev ? r.len - s : s) > 6) {
        stripe(s - dir * 5, mid, 1.63, 0.16)
        for (const k of [-1, 1]) stripe(s - dir * 3.8, mid + k * 0.4, 0.16, 2.55, -dir * k * 0.32)
      }
      if (c.mini && graph[c.id][0][1] === r) {
        const [u, v] = along(r, rev ? 0 : r.len)
        if (owns(u, v)) add('round', u, 0.04, v, 2.5, 0.02, 2.5, white)
      }
    }
  }
  for (const rev of r.oneway ? [false] : [false, true]) {
    const turns = r.arrows[+rev]?.split('|')
    if (!turns || r.len < 15) continue
    const dir = rev ? -1 : 1,
      s = rev ? 12 : r.len - 12
    turns.forEach((turn, i) => {
      if (turn === 'none' || !turn) return
      const l = dir * (((i + 0.5) * (r.oneway ? 2 : 1) * r.w) / turns.length - r.w)
      stripe(s, l, 0.18, 3.5)
      for (const k of [-1, 1]) {
        if (turn.includes('through')) stripe(s + 1.48 * dir, l + k * 0.25, 0.18, 1, k * dir * 0.55)
        if (turn.includes(k === 1 ? 'right' : 'left')) {
          stripe(s + 1.62 * dir, l + k * dir * 0.44, 0.97, 0.17)
          for (const j of [-1, 1])
            stripe(s + (1.62 + j * 0.21) * dir, l + k * dir * 0.66, 0.16, 0.72, -k * j * 0.85)
        }
      }
    })
  }
}
// A single dynamic instanced mesh per tile for the illuminated lenses.
export function signalHeads(scene, heads) {
  if (!heads.length) return () => {}
  const mesh = new T.InstancedMesh(
    new T.SphereGeometry(0.157, 12, 8),
    new T.MeshBasicMaterial(),
    heads.length * 3,
  )
  const obj = new T.Object3D(),
    colour = new T.Color()
  heads.forEach(({ pt: [x, z], y, yaw }, i) => {
    for (let k = 0; k < 3; k++) {
      obj.position.set(x, y + 3.655 - k * 0.425, z)
      obj.rotation.y = yaw
      obj.scale.z = 0.46
      obj.updateMatrix()
      mesh.setMatrixAt(i * 3 + k, obj.matrix)
    }
  })
  scene.add(mesh)
  let previous = -1
  return (time) => {
    if (Math.floor(time) === previous) return
    previous = Math.floor(time)
    heads.forEach(({ c }, i) => {
      const phase = signalState(c, time)
      const on = [
        phase === 'red' || phase === 'ready',
        phase === 'amber' || phase === 'ready',
        phase === 'green',
      ]
      for (let k = 0; k < 3; k++)
        mesh.setColorAt(i * 3 + k, colour.set(on[k] ? [0xff2721, 0xffb200, 0x21ff97][k] : 0x292f2e))
    })
    mesh.instanceColor.needsUpdate = true
  }
}
