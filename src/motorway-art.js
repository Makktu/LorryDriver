import { gantrySpan, supportOffset } from './roadside.js'
import { barrierEdge, barrierSpans } from './barriers.js'
import { canvas, texture, panel } from './art.js'
import { along, clearMedian, liftAt } from './map.js'

function board(exit, distance, ref) {
  return texture(
    canvas(1280, 384, (g, w, h) => {
      const split = !!exit.through,
        edge = split ? 750 : w
      g.fillStyle = '#064ca2'
      g.fillRect(0, 0, w, h)
      g.strokeStyle = '#fff'
      g.lineWidth = 9
      g.strokeRect(9, 9, w - 18, h - 18)
      if (split) {
        g.beginPath()
        g.moveTo(edge, 9)
        g.lineTo(edge, h - 9)
        g.stroke()
      }
      function text(label, x, y, size, width) {
        g.fillStyle = 'white'
        g.font = 'bold ' + size + 'px Arial'
        g.textAlign = 'center'
        g.fillText(label, x, y, width)
      }
      if (exit.j) {
        g.fillStyle = '#101821'
        g.fillRect(28, 26, 175, 88)
        text(exit.j, 115, 93, 64, 153)
      }
      text(
        distance > 600 ? '½ mile' : distance > 300 ? '¼ mile' : split ? 'Exit' : 'All traffic',
        edge - 177,
        91,
        59,
        310,
      )
      text(exit.ref, edge / 2, 202, 82, edge - 50)
      text(exit.destination, edge / 2, 285, 74, edge - 56)
      text(split ? '↙' : '↓', edge / 2, 357, 80, 130)
      if (split) {
        text(ref, 1016, 143, 112, 410)
        text(exit.through, 1016, 253, 69, 459)
        text('↑', 1016, 354, 100, 125)
      }
    }),
  )
}
export function motorwayFurniture(r, { owns, scene, levelAt, frame, rails, solid }) {
  const steel = 0x828c93
  for (const { s, exit, distance } of r.boards ?? []) {
    const [x, z, a] = along(r, s)
    if (!owns(x, z)) continue
    const { pt, box } = frame(x, z, -a)
    if (distance > 40 && distance < 300) {
      const u = supportOffset(r, s, -r.w - 1.35)
      if (u === null) continue
      box(u, 1.5, 0, 0.88, 2.56, 0.12, 0x074892)
      for (let i = 0; i < Math.round(distance / 91.44); i++)
        box(u, 0.92 + i * 0.56, 0.075, 0.82, 0.155, 0.04, 0xffffff, 'box', 0, 0.43)
      continue
    }
    const span = r.w + 2.1
    const beam = gantrySpan(r, s, span)
    if (!beam.feet.length) continue
    for (const foot of beam.feet) {
      box(foot, 3.45, 0, 0.26, 7, 0.32, steel)
      box(foot, 0.58, 0, 0.59, 1.4, 0.74, 0x93989a)
    }
    box(beam.centre, 6.95, 0, beam.width + 0.4, 0.48, 0.4, steel)
    const width = Math.min(12, 2 * span - 0.5),
      h = width * 0.3
    box(0, 5.75 + h / 2, 0.32, width, h, 0.2, 0x263849)
    const [u, v] = pt(0, 0.45)
    const face = panel(
      scene,
      board(exit, distance, r.ref),
      u,
      levelAt(x, z) + 5.75 + h / 2,
      v,
      width,
      h,
      -a,
    )
    face.material.emissiveMap = face.material.map
    face.material.emissive.setRGB(0.32, 0.32, 0.32)
  }
  if (r.slip && r.join && r.len > 95) {
    const offset = supportOffset(r, 30, -r.w - 1.9, 1.9)
    const [x, z, a] = along(r, 30, offset ?? 0)
    if (offset !== null && owns(x, z)) {
      const { box } = frame(x, z, -a)
      for (const u of [-1.2, 1.2]) box(u, 1.25, 0, 0.08, 3, 0.08, steel)
      const face = panel(
        scene,
        board({ ref: r.join.split(' · ')[0], destination: r.join.split(' · ')[1] }, 0),
        x,
        levelAt(x, z) + 2.65,
        z,
        3.7,
        1.11,
        -a,
      )
      face.material.emissiveMap = face.material.map
      face.material.emissive.setRGB(0.3, 0.3, 0.3)
    }
  }
  if (!r.mainline) return
  // Median protection stops short of weaving lanes and diverges.
  const edge = barrierEdge(r, 1, 0.72, levelAt)
  const clear = (s) => {
    const { x, z } = edge(s)
    return clearMedian(x, z, r, liftAt(r, s))
  }
  const beam = rails.beam(0.21, 0.46, 0.84, steel)
  for (const { a, b, x, z, y, yaw, length } of barrierSpans(r, 4, owns, edge, clear)) {
    beam(a, b)
    const { box } = frame(x, z, yaw, y)
    box(0, 0.34, 0, 0.12, 0.85, 0.14, 0x535c65)
    box(0, 0.87, 0, 0.16, 0.1, 0.13, 0xffc44d)
    solid(x, z, 0.22, length, yaw)
  }
}
