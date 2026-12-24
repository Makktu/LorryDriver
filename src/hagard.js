import * as T from 'three'
import { canvas, rng, texture } from './art.js'

// The source tile spells the name "Haggard". Bind to the way, not the label.
export const HAGARD = 47002178

function buffBrick() {
  const random = rng(HAGARD)
  return texture(
    canvas(576, 288, (g, w, h) => {
      g.fillStyle = '#958675'
      g.fillRect(0, 0, w, h)
      // 16 stretchers across, 24 courses high. Offset the bond on alternate rows.
      for (let y = 0; y < h; y += 12) {
        for (let x = -(y % 24 ? 18 : 0); x < w; x += 36) {
          const tone = random() * 26 - 13
          g.fillStyle = `rgb(${225 + tone},${207 + tone},${182 + tone + random() * 10})`
          g.fillRect(x, y, 34.5, 10.6)
          g.fillStyle = '#fff6e75e'
          g.fillRect(x, y, 34, 1.1)
          g.fillStyle = '#5c4a3630'
          g.fillRect(x, y + 9.5, 34.5, 1.2)
        }
      }
      const image = g.getImageData(0, 0, w, h)
      for (let i = 0; i < image.data.length; i += 4) {
        const grain = (random() - 0.5) * 25
        for (let j = 0; j < 3; j++) image.data[i + j] += grain
      }
      g.putImageData(image, 0, 0)
    }),
    true,
  )
}

const trim = 0xeeeae0,
  metal = 0x54575a,
  graphite = 0x535354
const height = 7.55,
  soffit = 3.15

// Local +X runs towards the shops, +Z out towards Remembrance Road.
// Keep the mapped shell, including the stepped returns at the rear. The upper
// floor cantilevers over the footway on either side of the entrance.
export function hagard(faces, loop, terrain, foundation, frame, { batch, triangle, roof }) {
  const front = faces.reduce((best, f) => (f.w > best.w ? f : best))
  const east = faces[(faces.indexOf(front) + faces.length - 1) % faces.length]
  const base = terrain.height(...front.p)
  const floor = foundation - base
  const building = frame(...front.p, front.a, base)
  const { box, pt } = building
  const artwork = new T.TextureLoader().load(new URL('./hagard.svg', import.meta.url).href)
  artwork.colorSpace = T.SRGBColorSpace
  artwork.anisotropy = 8
  // Two tile-owned materials for all the masonry and painted panels. The
  // metalwork, glazing and cladding go into the town's existing instances.
  function surface(map) {
    return batch(front.cx, front.cz, new T.MeshLambertMaterial({ map, vertexColors: true }))
  }
  const brick = surface(buffBrick()),
    paint = surface(artwork)
  function quad(material, tint, a, b, c, d) {
    triangle(material, tint, a, b, c)
    triangle(material, tint, a, c, d)
  }
  function plaque({ pt, box }, u, y, v, w, h, left, top, width, depth, tint = 0xffffff) {
    box(u, y, v, w + 0.026, h + 0.026, 0.042, metal)
    function corner(i, j) {
      const [x, z] = pt(u + (i - 0.5) * w, v + 0.035)
      return [
        x,
        base + y + (j - 0.5) * h,
        z,
        (left + i * width) / 1024,
        1 - (top + (1 - j) * depth) / 768,
      ]
    }
    quad(paint, tint, corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1))
  }
  for (const tri of T.ShapeUtils.triangulateShape(loop, [])) {
    triangle(
      roof,
      0x545560,
      ...tri.map((i) => {
        const [x, z] = faces[i].p
        return [x, base + height, z, x / 5, z / 3]
      }),
    )
  }
  for (const f of faces) {
    const wall = frame(f.cx, f.cz, f.a, base)
    wall.obstacle(0, 0, f.w, 0.16)
    wall.box(0, height, 0, f.w + 0.06, 0.134, 0.18, metal)
    const spans =
      f === front
        ? [
            [floor, 0.35],
            [0.14, 0.87],
            [1.5, 0.94],
            [soffit, 0.48],
            [height, 1],
          ]
        : [
            [floor, 0.58],
            [1.2, 0.97],
            [height, 1],
          ]
    function corner([x, z], u, [y, shade]) {
      return [x, base + y, z, u / 3.6, y / 1.8, shade]
    }
    for (let i = 1; i < spans.length; i++) {
      const lo = spans[i - 1],
        hi = spans[i]
      quad(
        brick,
        0xffffff,
        corner(f.p, 0, lo),
        corner(f.q, f.w, lo),
        corner(f.q, f.w, hi),
        corner(f.p, 0, hi),
      )
    }
    if (f === front || f === east || f.w < 4) continue
    // Restrained service elevations on the unsighted sides.
    const n = Math.floor(f.w / 3.4)
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * f.w
      wall.box(x, 5.4, 0.035, 2, 1.67, 0.1, trim)
      wall.box(x, 5.4, 0.098, 1.86, 1.53, 0.04, 0x79848b, 'glass')
      wall.box(x, 5.4, 0.13, 0.072, 1.55, 0.04, trim)
    }
    wall.box(f.w / 2 - 0.2, 3.93, 0.09, 0.105, 7.17, 0.105, metal, 'round')
  }

  // Powder-coated horizontal boards, deep vertical cover strips and recessed
  // double sashes. Continue the boarding round the four exposed ends.
  function boards(box, x, width, depth, from, to, count) {
    const pitch = (to - from) / count
    for (let i = 0; i < count; i++)
      box(
        x,
        from + (i + 0.5) * pitch,
        depth,
        width,
        pitch - 0.012,
        0.054,
        i % 3 === 1 ? 0xe8e7e1 : 0xefefec,
      )
  }
  function wing(start, end, count) {
    const width = end - start,
      mid = (start + end) / 2,
      spacing = width / count
    box(mid, 5.35, 0.496, width, 4.4, 1.016, 0x696968)
    box(mid, soffit, 0.52, width, 0.09, 1.1, 0xa6a39a)
    box(mid, height, 0.52, width + 0.125, 0.235, 1.2, graphite)
    boards(box, mid, width, 1.03, 3.2, 4.31, 7)
    boards(box, mid, width, 1.03, 6.36, 7.43, 7)
    for (const side of [-1, 1]) {
      const { box: returnBox } = frame(
        ...pt(mid + (side * width) / 2, 0.5),
        front.a + (side * Math.PI) / 2,
        base,
      )
      boards(returnBox, 0, 1.035, 0.022, 3.2, 7.43, 27)
      returnBox(0, 5.28, 0.063, 0.68, 1.67, 0.055, trim)
      returnBox(0, 5.28, 0.098, 0.556, 1.53, 0.027, 0x99a7b2, 'glass')
      returnBox(0, 4.42, 0.092, 0.756, 0.071, 0.145, trim)
    }
    for (let i = 0; i <= count; i++) {
      const edge = start + i * spacing
      box(edge, 5.31, 1.074, 0.145, 4.27, 0.115, 0xd6d5cf)
      box(edge - 0.045, 5.31, 1.136, 0.033, 4.27, 0.021, trim)
      if (i === count) break
      const u = edge + spacing / 2
      box(u, 5.338, 1.016, spacing - 0.126, 2.116, 0.079, trim)
      box(
        u,
        5.338,
        1.061,
        spacing - 0.256,
        1.932,
        0.034,
        i % 3 === 0 ? 0xc6c9cd : 0xb1bcc7,
        (i >= 4 && i <= 6) || i === count - 2 ? 'litWindow' : 'glass',
      )
      box(u, 5.338, 1.09, 0.055, 1.97, 0.052, trim)
      box(u, 5.36, 1.093, spacing - 0.23, 0.066, 0.053, trim)
      box(u, 4.29, 1.086, spacing - 0.136, 0.078, 0.186, 0xd6d2c9)
    }
  }
  wing(0, 34.2, 18)
  wing(38.2, front.w, 4)
  // Follow the fall of the pavement at the damp-proof course.
  const rise = terrain.height(...front.q) - base
  box(
    front.w / 2,
    rise / 2 + 0.02,
    0.015,
    front.w,
    0.22,
    0.047,
    0x885e52,
    'box',
    0,
    Math.atan2(rise, front.w),
  )
  for (const x of [1.2, 16.4, 27.6]) {
    box(x, 1.98, 0.034, 0.29, 0.16, 0.06, 0xb42e21)
    box(x, 1.98, 0.069, 0.092, 0.068, 0.02, trim)
  }
  for (const x of [10.5, 21.2, 31.8]) box(x, 1.76, 0.025, 0.045, 2.76, 0.068, 0x888075)

  // Glazed doors in the break between the two halls.
  box(36.2, 1.51, 0.07, 3.87, 2.56, 0.16, graphite)
  for (const dx of [-1.33, -0.48, 0.48, 1.33]) {
    const w = Math.abs(dx) > 1 ? 0.68 : 0.86
    box(36.2 + dx, 1.58, 0.17, w, 2.12, 0.064, 0x9cb3bd, 'litWindow')
    box(36.2 + dx, 1.3, 0.218, w, 0.094, 0.04, trim)
    if (w > 0.8) box(36.2 + dx * 0.24, 1.42, 0.273, 0.048, 0.56, 0.09, 0xe5bd58)
  }
  plaque(building, 36.2, 3.103, 0.18, 3.36, 0.64, 4, 396, 1016, 184)
  box(36.2, 3.64, 0.49, 3.99, 0.137, 1.04, metal)
  box(36.2, 3.55, 0.61, 0.78, 0.048, 0.32, trim)
  box(38.73, 1.58, 0.13, 0.56, 0.44, 0.29, 0xe6a72b)
  box(38.73, 1.66, 0.285, 0.39, 0.055, 0.031, graphite)
  for (const u of [39, 41.5, 44, 46.5]) {
    box(u, 0.69, 2.5, 0.164, 1.1, 0.164, graphite, 'round')
    box(u, 1.11, 2.5, 0.17, 0.084, 0.17, 0xf3deb0, 'round')
    building.obstacle(u, 2.5, 0.18, 0.18)
  }

  // The east end is visible first on the drive up from St James Lane.
  const side = frame(...east.q, east.a, base)
  const end = side.box
  for (const [i, u] of [-12.64, -9.69, -6.52, -3.93].entries()) {
    plaque(side, u, 3.98, 0.04, i === 3 ? 1.28 : 2.26, 2.83, i * 256 + 3, 3, 250, 378, 0xe5e5e1)
  }
  for (const u of [-5.73, -3.54]) plaque(side, u, 1.68, 0.045, 0.412, 0.52, 4, 596, 132, 168)
  for (const u of [-14.6, -3.36]) {
    end(u, 5.21, 0.19, 0.075, 0.11, 0.41, graphite)
    end(u, 5.19, 0.41, 0.43, 0.264, 0.107, graphite, 'box', 0.54)
    end(u, 5.155, 0.466, 0.36, 0.187, 0.039, 0xffefcb, 'box', 0.54)
  }
  end(-1.94, 1.3, 0.048, 1.26, 2.34, 0.1, graphite)
  end(-1.94, 1.275, 0.11, 1.14, 2.266, 0.058, 0xadacad)
  end(-1.94, 1.27, 0.146, 0.027, 2.25, 0.029, metal)
  end(-1.73, 1.22, 0.184, 0.16, 0.044, 0.078, graphite)
  // Landing and tubular handrails at the accessible side entrance.
  end(-2.19, -0.055, 1.66, 3.79, 0.51, 3.4, 0xbab4a6)
  const rampEnd = terrain.height(...side.pt(-2.19, 6)) - base - 0.077
  const pitch = Math.atan2(0.2 - rampEnd, 2.66)
  end(-2.19, rampEnd / 2 - 0.13, 4.67, 3.79, 0.46, 2.68, 0xbab4a6, 'box', pitch)
  for (const u of [-3.92, -0.52]) {
    for (const v of [0.35, 1.78, 3.21]) end(u, 0.69, v, 0.046, 1.01, 0.046, metal, 'round')
    for (const y of [0.67, 1.18]) end(u, y, 1.78, 0.047, 0.047, 2.88, metal)
    for (const y of [0.67, 1.18])
      end(u, y - 0.1 + rampEnd / 2, 4.57, 0.047, 0.047, 2.75, metal, 'box', pitch)
    end(u, rampEnd + 0.49, 5.92, 0.046, 1.01, 0.046, metal, 'round')
    side.obstacle(u, 3.14, 0.06, 5.62)
  }
  end(-5.64, 0.47, 3.32, 3.25, 1.34, 0.26, 0xd4c1ad, 'brick')
  end(-5.64, 1.154, 3.32, 3.3, 0.105, 0.32, 0xb1a998)
  side.obstacle(-5.64, 3.32, 3.25, 0.26)
}
