import { gantrySpan } from './roadside.js'
import * as T from 'three'
import { canvas, texture, cube, flat } from './art.js'
import { control, along, liftAt } from './map.js'
import { laneOffset } from './motorways.js'
import { home } from './stream.js'

// One illuminated panel per gantry, with the symbols centred over actual lanes.
function display(r, stage) {
  const event = r.control
  const n = r.lanes
  return texture(
    canvas(320 * n, 332, (g, w, h) => {
      g.fillStyle = '#070c12'
      g.fillRect(0, 0, w, h)
      g.textAlign = 'center'
      g.fillStyle = '#ffc54c'
      g.font = 'bold 60px monospace'
      const title =
        stage === 2
          ? 'END'
          : !event
            ? 'KEEP LEFT UNLESS OVERTAKING'
            : event.type === 'Roadworks'
              ? 'ROAD WORKS'
              : 'INCIDENT'
      g.fillText(
        title +
          (event && stage < 2
            ? stage
              ? '  •  LANE ' + (event.lane + 1) + ' CLOSED'
              : '  •  MERGE ' + (event.lane ? 'LEFT' : 'RIGHT')
            : ''),
        w / 2,
        71,
        w - 44,
      )
      g.fillStyle = '#232932'
      g.fillRect(0, 92, w, 5)
      for (let i = 0; i < n; i++) {
        g.save()
        g.translate((i + 0.5) * 320, 212)
        if (!event && stage !== 2) {
          g.fillStyle = '#152029'
          g.fillRect(-104, -95, 208, 190)
        } else if (stage === 2) {
          g.fillStyle = '#f1f5fa'
          g.beginPath()
          g.arc(0, 0, 85, 0, Math.PI * 2)
          g.fill()
          g.rotate(-Math.PI / 4)
          g.fillStyle = '#090b10'
          g.fillRect(-86, -14, 172, 28)
        } else if (i === event.lane) {
          if (stage === 1) {
            g.strokeStyle = '#ff3035'
            g.lineWidth = 27
            for (const k of [-1, 1]) {
              g.beginPath()
              g.moveTo(-72, 72 * k)
              g.lineTo(72, -72 * k)
              g.stroke()
            }
            g.fillStyle = '#ff3135'
            for (const x of [-128, 128])
              for (const y of [-77, 77]) {
                g.beginPath()
                g.arc(x, y, 12, 0, Math.PI * 2)
                g.fill()
              }
          } else {
            g.scale(i === 0 ? 1 : -1, 1)
            g.strokeStyle = '#ffbd20'
            g.lineWidth = 24
            g.beginPath()
            g.moveTo(-78, -76)
            g.lineTo(73, 75)
            g.moveTo(-49, 75)
            g.lineTo(73, 75)
            g.lineTo(73, -47)
            g.stroke()
          }
        } else {
          g.lineWidth = 16
          g.strokeStyle = '#ff242c'
          g.beginPath()
          g.arc(0, 0, 92, 0, Math.PI * 2)
          g.stroke()
          g.fillStyle = 'white'
          g.font = 'bold 115px Arial'
          g.fillText(stage ? event.limit : event.approach, 0, 41)
        }
        g.restore()
      }
    }),
  )
}

// Build and release only the equipment belonging to resident driving tiles.
// Never keep a reference to an evicted tile's terrain or GPU resources.
export function gantries(stream, lightScene = () => {}) {
  let revision = -1,
    token = -1
  const live = new Map()
  const cones = new T.CylinderGeometry(0.06, 0.29, 0.81, 10)
  function build(items, root) {
    const group = new T.Group(),
      solids = [],
      lights = [],
      batches = new Map()
    const o = new T.Object3D()
    const box = (position, u, y, v, w, h, d, color, geo = cube, lit = false) => {
      const { x, z, a, level } = position
      o.position.set(
        x + u * Math.cos(a) - v * Math.sin(a),
        level + y,
        z + u * Math.sin(a) + v * Math.cos(a),
      )
      o.rotation.set(0, -a, 0)
      o.scale.set(w, h, d)
      o.updateMatrix()
      const key = lit ? 'lamps' : geo === cube ? 'box' : 'cone'
      if (!batches.has(key)) batches.set(key, { geo, lit, parts: [] })
      batches.get(key).parts.push([o.matrix.clone(), color])
    }
    for (const item of items) {
      const { r, s, x, z, a, stage } = item,
        level = stream.terrain.height(x, z) + liftAt(r, s)
      item.level = level
      const draw = (...args) => box(item, ...args)
      if (stage !== undefined) {
        const beam = gantrySpan(r, s, r.w + 1.64)
        for (const foot of beam.feet) {
          draw(foot, 3.6, 0, 0.32, 7.8, 0.34, 0x687580)
          draw(foot, 0.5, 0, 0.68, 1.3, 0.75, 0x94989a)
        }
        draw(beam.centre, 7.45, 0, beam.width + 0.32, 0.5, 0.44, 0x65717c)
        draw(0, 7.55, 0.35, 2 * r.w - 0.45, 4, 0.45, 0x242d34)
        const m = new T.Mesh(
          flat,
          new T.MeshBasicMaterial({ map: display(r, stage), toneMapped: false }),
        )
        m.scale.set(3.65 * r.lanes, 3.79, 1)
        m.rotation.y = -a
        m.position.set(x - 0.59 * Math.sin(a), level + 7.55, z + 0.59 * Math.cos(a))
        group.add(m)
      } else if (item.cone) {
        draw(0, 0.055, 0, 0.64, 0.11, 0.64, 0x242730)
        draw(0, 0.48, 0, 1, 1, 1, 0xff5915, cones)
        draw(0, 0.55, 0, 0.68, 0.21, 0.68, 0xffffff, cones)
        if (item.beacon) draw(0, 0.99, 0, 0.16, 0.2, 0.17, 0xffb313, cube, true)
      } else {
        // Maintenance truck or stranded van inside the coned lane.
        const works = r.control.type === 'Roadworks'
        draw(0, 0.52, 0, 2.18, 0.64, 5.6, 0x303640)
        draw(0, 1.39, -1.6, 2.16, 1.77, 2.25, works ? 0xffac16 : 0xd4dce0)
        draw(0, 1.72, -1.72, 2.19, 0.78, 2.12, 0x243648)
        draw(0, works ? 1.09 : 1.55, 1, 2.18, works ? 0.59 : 2, 3.47, works ? 0xe19835 : 0xd8dfe2)
        draw(0, 1.18, 2.76, 2.16, 0.79, 0.09, 0xffde2a)
        for (let k = -2; k <= 2; k++) draw(k * 0.43, 1.18, 2.82, 0.19, 0.76, 0.04, 0xe34318)
        for (const k of [-1, 1]) {
          for (const v of [-1.88, 1.91]) draw(k, 0.41, v, 0.31, 0.82, 0.87, 0x16191c)
          draw(k * 0.78, 2.43, -1.5, 0.29, 0.25, 0.24, 0xffae00, cube, true)
          draw(k * 0.82, 0.74, 2.83, 0.28, 0.22, 0.1, 0xff1506)
        }
        solids.push({
          x,
          z,
          c: Math.cos(a),
          s: -Math.sin(a),
          w: 1.1,
          d: 2.85,
          r: 3.1,
          lift: liftAt(r, s),
        })
      }
    }
    for (const { geo, lit, parts } of batches.values()) {
      const mat = lit ? new T.MeshBasicMaterial() : new T.MeshLambertMaterial()
      const mesh = new T.InstancedMesh(geo, mat, parts.length)
      parts.forEach(([matrix, col], i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new T.Color(col))
      })
      if (lit) lights.push(mat)
      group.add(mesh)
    }
    lightScene(group)
    root.add(group)
    return {
      solids,
      lights,
      dispose() {
        root.remove(group)
        for (const mesh of group.children) {
          mesh.material.map?.dispose()
          mesh.material.dispose()
          if (mesh.isInstancedMesh) mesh.dispose()
        }
      },
    }
  }
  let layout = new Map()
  function refresh() {
    const changed = revision !== control.revision
    const now = stream.stats.built + stream.stats.released
    if (!changed && token === now) return
    token = now
    if (changed) {
      revision = control.revision
      layout = new Map()
      for (const { r, start } of control.sites) {
        const e = r.control
        function add(s, l, info) {
          const [x, z, a] = along(r, s, l)
          const key = home(x, z)
          if (!layout.has(key)) layout.set(key, [])
          layout.get(key).push({ x, z, a, r, s, ...info })
        }
        add(e?.warning ?? Math.max(22, start - 420), 0, { stage: 0 })
        add(start, 0, { stage: 1 })
        if (!e) continue
        add(e.end, 0, { stage: 2 })
        const lane = laneOffset(r, e.lane),
          side = e.lane === 0 ? 1 : -1
        for (let s = start + 4, i = 0; s < e.end - 6; s += 7, i++) {
          const taper = Math.min(1, (s - start) / 52, (e.end - s) / 30)
          add(s, lane + side * (taper * 3 - 1.56), { cone: true, beacon: i % 4 === 0 })
        }
        add(start + Math.min(84, (e.end - start) * 0.62), lane, {})
      }
    }
    for (const [key, entry] of live)
      if (changed || !stream.active.has(key)) {
        entry.dispose()
        live.delete(key)
      }
    for (const [key, items] of layout)
      if (stream.active.has(key) && !live.has(key))
        live.set(key, build(items, stream.active.get(key).scene))
  }
  return {
    refresh,
    release(key) {
      live.get(key)?.dispose()
      live.delete(key)
    },
    flash(time) {
      for (const entry of live.values())
        for (const mat of entry.lights) mat.color.setScalar(time % 1 < 0.48 ? 1 : 0.17)
    },
    obstacles(out) {
      for (const entry of live.values()) out.push(...entry.solids)
    },
  }
}
