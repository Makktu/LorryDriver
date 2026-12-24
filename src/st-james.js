import { along, roads, nearby } from './map.js'
import { terrace, windowBay } from './remembrance.js'

// Grid coordinates in metres. Only search this short chain for buildings
// inside the street's bounds, including corner houses facing minor roads.
const lane = roads
  .filter((r) => r.name === 'St James Lane' && r.id !== 154350716)
  .flatMap((r) => r.parts)
const plots = new Map([
  [219963030, 'post'],
  [219963033, 'marina'],
  [528046770, 'flats'],
  [528046781, 'news'],
  [528046833, 'anne'],
  [528046817, 'office'],
  [224927227, 'local'],
  [154352220, 'school'],
  [277301943, 'market'],
  [219963022, 'chicken'],
])
export function jamesPlot(id, type, levels, x, z, faces) {
  if (x < 10075 || x > 11400 || z < 20120 || z > 20745) return
  let kind = plots.get(id)
  if (!kind && type !== 'residential') return
  let best = Infinity,
    nx,
    nz
  for (const e of lane) {
    const u = e.x - x,
      v = e.z - z,
      t = Math.max(0, Math.min(e.len, -u * e.dx - v * e.dz))
    const dx = u + t * e.dx,
      dz = v + t * e.dz,
      d = Math.hypot(dx, dz)
    if (d < best) {
      best = d
      nx = dx / d
      nz = dz / d
    }
  }
  if (!kind) {
    if (best > (x > 10440 && x < 10740 ? 36 : 28)) return
    kind = x < 10100 ? 'old' : levels === 1 ? 'bungalow' : levels > 2 ? 'flats' : 'home'
  }
  // Both London Road shop fronts face north-west.
  if (kind === 'post' || kind === 'marina') {
    nx = -0.71
    nz = -0.71
  }
  const score = (f) =>
    Math.sin(f.a) * nx +
    Math.cos(f.a) * nz +
    Math.min(12, f.w) * 0.023 -
    (f.w < 3.7 ? 2 : 0) -
    (f.party ? 5 : 0)
  const front = faces.reduce((a, b) => (score(a) > score(b) ? a : b))
  if (front.party || front.w < 3.2) return
  const h =
    {
      old: 4.3,
      bungalow: 2.72,
      flats: levels * 2.8,
      anne: 3.15,
      school: 7.05,
      market: 2.98,
      chicken: 3.55,
      news: 3.47,
      local: 3.6,
      office: 5.95,
    }[kind] ?? 5.62
  const render = kind === 'old' || (kind === 'home' && x > 11250 && z > 20200 - (x - 11300) * 0.4)
  const colour = render
    ? id % 2
      ? 0xe9dfc1
      : 0xefece0
    : {
        market: 0x875597,
        chicken: 0xdcc69e,
        school: 0xbc7566,
        office: 0xc2bfb1,
        anne: 0xbc7151,
        post: 0x9a5342,
        marina: 0xa35943,
      }[kind]
  const pitch = ['school', 'office', 'local', 'flats'].includes(kind)
    ? 0
    : kind === 'old'
      ? 0.78
      : kind === 'anne'
        ? 0.33
        : 0.51
  return { kind, front, h, colour, render, pitch }
}

const white = 0xf3eee0,
  slate = 0x494646,
  steel = 0x54606a
export const fascias = [
  ['WILLENHALL NEWS', '#314c39'],
  ['POST OFFICE', '#ae2634'],
  ['MARINA FISH BAR', '#23232c'],
  ['A A  NEWS & WINE', '#822335'],
  ['Simply Local', '#276c48'],
  ['NAS mini market LTD', '#513975'],
  ['AE FRIED CHICKEN', '#c12523'],
  ['ST ANNE’S', '#2b509a'],
  ['Willenhall Community Primary School', '#224675'],
  ['Whitefriars Housing', '#205384'],
]
function shop({ kind, front, faces, frame, datum, h, sign }) {
  const { cx, cz, a, w } = front
  const f = frame(cx, cz, a, datum),
    { box, pt } = f
  const index = { post: 0, marina: 2, news: 3, local: 4, market: 5, chicken: 6 }[kind]
  const paint = [0x204937, 0, 0x222326, 0x8d2631, 0x276b46, 0x683a88, 0x233f75][index]
  const width = w - 0.42
  box(0, 1.39, 0.062, width, 2.8, 0.14, paint)
  for (const side of [-1, 1]) {
    const u = side * (width / 4 + 0.32),
      span = width / 2 - 0.85
    box(u, 1.47, 0.15, span, 1.81, 0.09, steel, 'glass')
    if (kind === 'chicken') {
      box(u, 1.27, 0.21, span, 2.52, 0.11, paint)
      for (let i = 1; i < 16; i++) box(u, i * 0.157, 0.27, span, 0.019, 0.025, 0x192e4c)
    } else {
      sign(
        f,
        fascias.length + ((index + (side === 1 ? 1 : 0)) % 8),
        u,
        datum + 1.45,
        0.21,
        span - 0.09,
        1.65,
      )
      box(u, 1.45, 0.23, 0.075, 1.79, 0.06, slate)
    }
    box(u, 0.57, 0.2, span + 0.14, 0.09, 0.25, white)
  }
  box(0, 1.17, 0.18, 1.24, 2.35, 0.16, slate)
  box(0, 1.32, 0.28, 1.05, 1.89, 0.05, 0x97abb4, 'glass')
  box(0.44, 1.14, 0.33, 0.04, 0.5, 0.05, white)
  box(0, 2.89, 0.24, width, 0.88, 0.49, paint)
  if (kind !== 'market') sign(f, index, 0, datum + 2.9, 0.495, width - 0.04, 0.83)
  if (kind !== 'market') box(0, 3.39, 0.32, w, 0.12, 0.78, slate)
  if (kind === 'post') {
    const side = faces.find((face) => !face.party && Math.sin(face.a) < -0.5 && Math.cos(face.a) > 0.5)
    if (side) {
      const flank = frame(side.cx, side.cz, side.a, datum)
      for (const u of [-1.7, 1.7]) windowBay(flank.box, u, 4.47, 1.76, 1.35, white)
      flank.box(0, 2.85, 0.1, 5.8, 0.95, 0.24, paint)
      sign(flank, 0, 0, datum + 2.85, 0.235, 5.65, 0.86)
    }
  }
  if (kind === 'post') sign(f, 1, 0, datum + 2.29, 0.31, 2.74, 0.45)
  if (h > 5) for (const u of [-0.32, 0, 0.32]) windowBay(box, u * w, 4.47, w * 0.2, 1.32, white)
  if (kind === 'market') {
    box(0, 3.9, 0.05, 3.4, 0.96, 0.13, white)
    sign(f, 5, 0, datum + 3.9, 0.13, 3.29, 0.86)
    box(0, 3.15, 0.6, w + 0.12, 0.14, 1.42, slate, 'box', 0.16)
  }
  if (kind === 'chicken') {
    box(0, 4.05, -1.5, 4.38, 1.67, 3.02, 0xb9a083, 'brick')
    windowBay(box, 0, 4.18, 3.8, 1.12, white)
    box(0, 4.99, -1.47, 4.71, 0.21, 3.6, slate)
  }
  const depth = ['market', 'chicken', 'post', 'marina'].includes(kind)
    ? 0
    : Math.min(13, nearby(cx, cz).d - 5.9)
  const n = Math.ceil(depth / 2)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < 4; i++) {
      const u = (w * (i - 1.5)) / 4,
        v = ((j + 0.5) * depth) / n
      const road = nearby(...pt(u, v))
      if (road.d > road.r.w + 1.6)
        box(u, 0.005, v, w / 4 + 0.02, 0.064, depth / n + 0.02, 0x888686, 'path')
    }
  if (kind === 'market')
    for (let i = -3; i <= 3; i++)
      if (i) {
        const b = frame(...pt(i * 1.35, 1.3), a)
        b.box(0, 0.4, 0, 0.11, 0.86, 0.11, slate, 'round')
        b.obstacle(0, 0, 0.11, 0.11)
      }
}

export function jamesBuilding(site) {
  const { kind, front, frame, datum, h, sign, faces, id } = site
  const { cx, cz, a, w } = front,
    f = frame(cx, cz, a, datum),
    { box, pt } = f
  if (kind === 'home') {
    terrace({ ...site, kind: 'house' })
    if (cx > 10760 && cx < 10930) {
      box(0, 2.62, 0.44, w - 0.02, 0.14, 1.07, slate, 'box', 0.23)
      box(0, 2.46, 0.95, w, 0.11, 0.1, white)
    }
    return
  }
  if (kind === 'old' || kind === 'bungalow') {
    const old = kind === 'old',
      trim = old ? 0x403636 : white
    const dir = id % 2 ? 1 : -1
    box(0, h, 0.03, w, 0.14, 0.25, slate)
    box(dir * w * 0.27, 1.02, 0.07, 1, 2.1, 0.15, old ? 0x2c2727 : 0x426372)
    box(dir * w * 0.27, 0.88, 0.16, 0.31, 0.063, 0.04, 0xcaae69)
    windowBay(box, -dir * w * 0.18, 1.38, old ? 1.23 : Math.min(2.83, w * 0.42), 1.22, trim, true)
    if (old) {
      windowBay(box, -dir * w * 0.18, 3.71, 1.09, 0.94, trim)
      box(0, h + 2.31, -2.78, 0.72, 1.88, 0.74, 0x965049, 'brick')
      box(0, h + 3.23, -2.78, 0.86, 0.16, 0.86, slate)
    } else box(dir * w * 0.27, 2.27, 0.46, 1.83, 0.15, 1.04, slate, 'box', 0.21)
    return
  }
  if (kind === 'anne') {
    // Low brick church with a raised, slate-clad lantern.
    box(0, 5.31, -6.3, 3.72, 3.88, 6.32, slate)
    for (const k of [-1, 1]) {
      box(k * 2.17, 5.46, -6.3, 0.15, 3.95, 6.6, 0x666461, 'box', 0, k * 0.17)
      for (let i = 0; i < 4; i++)
        box(k * 1.89, 6.05, -8.6 + i * 1.49, 0.12, 1.96, 1.2, 0x748794, 'glass')
    }
    box(0, 7.32, -6.3, 3.97, 0.22, 6.68, slate)
    box(0, 5.89, -3.07, 0.12, 2.05, 0.1, white)
    box(0, 6.25, -3.07, 1.15, 0.13, 0.1, white)
    box(0, 1.22, 0.11, 2.12, 2.48, 0.27, 0x614233)
    box(0, 2.62, 0.6, 3.25, 0.19, 1.4, slate)
    for (const i of [-2, -1, 1, 2]) {
      const hedge = frame(...pt(i * 3.3, 5.2), a)
      const road = nearby(...hedge.pt(0, 0))
      if (road.d > road.r.w + 4) {
        hedge.box(0, 0.42, 0, 3.32, 0.97, 0.7, 0x557239, 'hedge')
        hedge.obstacle(0, 0, 3.32, 0.7)
      }
    }
    const board = frame(...pt(0, 6), a, datum)
    for (const u of [-1, 1]) board.box(u, 0.91, 0, 0.11, 2.26, 0.11, white)
    board.box(0, 1.69, 0, 2.86, 1.02, 0.14, white)
    sign(board, 7, 0, datum + 1.69, 0.08, 2.74, 0.91)
    return
  }
  if (!['school', 'office', 'flats'].includes(kind)) return shop(site)
  const school = kind === 'school'
  for (const face of faces) {
    if (face.party || face.w < 3.4) continue
    const b = frame(face.cx, face.cz, face.a, datum).box
    const n = Math.ceil(face.w / 3.6),
      step = face.w / n
    b(0, h, 0.12, face.w, 0.26, 0.55, school ? slate : white)
    for (let j = 0; j < Math.round(h / 3); j++) {
      const y = h - ((j + 0.5) * h) / Math.round(h / 3)
      if (school) b(0, y, 0.074, face.w, 3.35, 0.15, 0xbb786b)
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5 - n / 2) * step
        if (school) {
          b(u, y + 0.42, 0.18, step - 0.09, 1.62, 0.1, 0x91a6af, 'glass')
          b(u - step / 2, y, 0.24, 0.13, 3.49, 0.14, steel)
          b(u, y + 0.42, 0.25, 0.067, 1.63, 0.07, steel)
        } else windowBay(b, u, y, step * 0.74, 1.48, white, i % 3 === 0)
      }
    }
  }
  box(0, 1.24, 0.3, 2.28, 2.58, 0.66, 0x244674)
  for (const u of [-0.53, 0.53]) {
    box(u, 1.52, 0.65, 0.91, 1.79, 0.06, 0x9eb0c1, 'glass')
    box(u * 0.28, 1.17, 0.71, 0.043, 0.48, 0.055, white)
  }
  box(0, 2.81, 0.82, 3.49, 0.2, 1.88, steel)
  if (kind !== 'flats') sign(f, school ? 8 : 9, 0, datum + 3.34, 0.79, Math.min(7, w), 0.85)
}

// The truss is a separate pedestrian span on the east side. Keep all
// supports outside the carriageway and the train's clearance envelope.
export function ironBridge(r, frame, levelAt) {
  const n = 8,
    step = r.len / n,
    edge = r.w + 1.33
  const iron = 0x788377,
    light = 0xb1b5a4,
    dark = 0x464443
  for (let i = 0; i < n; i++) {
    const s = i * step
    const [x, z, a] = along(r, s + step / 2)
    for (const side of [-1, 1]) {
      const u = side * edge
      const y0 = levelAt(...along(r, s, u)),
        y1 = levelAt(...along(r, s + step, u))
      const dy = y1 - y0,
        tilt = Math.atan2(dy, step),
        len = Math.hypot(step, dy)
      const { box, obstacle } = frame(x, z, -a, (y0 + y1) / 2)
      const h = side === 1 ? (i === 0 || i >= 6 ? 1 : 1.7) : 0.89
      box(u, h / 2 - 0.16, 0, 0.48, h + 0.32, len + 0.06, 0x553e37, 'brick', tilt)
      box(u, h, 0, 0.54, 0.15, len + 0.05, dark, 'box', tilt)
      obstacle(u, 0, 0.48, step)
      if (side === 1) {
        if (i === 2 || i === 5) box(u - 0.25, 1.11, 0, 0.035, 0.46, 0.34, 0xf0bf2c)
        continue
      }
      const centre = u - 1.37
      box(centre, -0.19, 0, 2.87, 0.49, len + 0.05, 0x5f6964, 'box', tilt)
      box(centre, 3.22 - dy / 2, step / 2, 2.89, 0.16, 0.15, iron)
      for (const offset of [-1.21, 1.21]) {
        const b = centre + offset
        box(b, 1.16, 0, 0.09, 1.94, len + 0.025, 0xaaa99c, 'box', tilt)
        for (let row = 0; row < 4; row++)
          box(b, 2.31 + row * 0.22, 0, 0.025, 0.021, len, iron, 'box', tilt)
        for (let j = -5; j <= 5; j++)
          box(b, 2.64 + (j * dy) / 11, (-j * step) / 11, 0.025, 1.12, 0.02, iron)
        box(b, 2.08, 0, 0.17, 0.13, len + 0.05, iron, 'box', tilt)
        box(b, 3.25, 0, 0.21, 0.21, len + 0.055, light, 'box', tilt)
        box(b, 1.69 - dy / 2, step / 2, 0.17, 3.25, 0.17, iron)
        if (i === n - 1) box(b, 1.69 + dy / 2, -step / 2, 0.17, 3.25, 0.17, iron)
        for (let j = -3; j <= 3; j++)
          box(b, 1.49 + (j * dy) / 7, (-j * step) / 7, 0.114, 1.08, 0.046, light)
        const rise = dy + (i % 2 ? -2.96 : 2.96)
        box(b, 1.74, 0, 0.14, 0.163, Math.hypot(step, rise), iron, 'box', Math.atan2(rise, step))
      }
      // Roof lattice between trusses.
      const brace = frame(
        ...along(r, s + step / 2, centre).slice(0, 2),
        -a + (i % 2 ? 1 : -1) * Math.atan2(2.42, step),
        (y0 + y1) / 2,
      )
      brace.box(0, 3.23, 0, 0.13, 0.12, Math.hypot(len, 2.42), iron, 'box', tilt)
    }
  }
  for (const end of [-1, 1]) {
    const [x, z, a] = along(r, end > 0 ? 2 : r.len - 2, -edge + 0.37)
    const { box } = frame(x, z, -a + Math.PI / 2)
    box(0, 1.52, 0, 2.72, 0.89, 0.12, 0xffcd39)
    box(0, 1.52, 0.071, 2.59, 0.77, 0.04, 0x22272a)
    for (const u of [-0.85, 0, 0.85])
      for (const k of [-1, 1])
        box(u, 1.52 + k * 0.17, 0.107, 0.54, 0.142, 0.036, white, 'box', 0, -k * end * 0.76)
  }
}

export function schoolFence(r, frame, owns) {
  // South pavement, with an opening for the school gate.
  for (let s = 88; s < 212; s += 2) {
    const [x, z, a] = along(r, s, -7.62)
    if (!owns(x, z) || Math.abs(x - 10820) < 3) continue
    const { box, obstacle } = frame(x, z, -a)
    if (s % 8 === 0 && Math.abs(x - 10820) > 7) box(-0.75, 0.86, 0, 1.03, 1.93, 7.99, 0x486432, 'hedge')
    for (const y of [0.38, 1.62]) box(0, y, 0, 0.083, 0.073, 2.05, steel)
    for (let j = -4; j < 4; j++) box(0, 0.93, j * 0.25, 0.061, 2.06, 0.062, steel)
    obstacle(0, 0, 0.1, 2)
  }
}

// Join actual end points at the kink, rather than projecting independent
// straight parapet segments past the bend.
export function approachWalls(r, frame, levelAt) {
  const south = r.id === 28754265
  const span = roads.find((way) => way.id === 4309428)
  for (const side of [-1, 1]) {
    let [x, z] = along(span, south ? span.len : 0, (south ? side : -side) * (span.w + 1.33))
    let y = levelAt(x, z)
    for (const s of south ? [4, 8, 11, 14] : [3, 6, 9]) {
      const [u, v] = along(r, s, side * (r.w + 1.68)),
        next = levelAt(u, v)
      const yaw = Math.atan2(u - x, v - z),
        pitch = Math.atan2(y - next, Math.hypot(u - x, v - z))
      const len = Math.hypot(u - x, v - z, next - y) + 0.1
      const { box, obstacle } = frame((x + u) / 2, (z + v) / 2, yaw, (y + next) / 2)
      box(0, 0.32, 0, 0.46, 1.16, len, 0x553e37, 'brick', pitch)
      box(0, 0.92, 0, 0.52, 0.14, len, 0x464443, 'box', pitch)
      obstacle(0, 0, 0.46, len)
      x = u
      z = v
      y = next
    }
  }
}
