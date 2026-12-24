import * as T from 'three'
import { canvas, texture, rng } from './art.js'
import { nearby } from './map.js'

// OSM ways facing Remembrance Road, including the ends of rows whose
// nearest road is a side street. Keep this selection local to Willenhall.
export function remembrance(id, x, z) {
  if (x < 10540 || x > 10990 || z < 20050 || z > 20320) return
  if (id === 46987037) return 'parade'
  if (id === 156511615) return 'heron'
  if (id === 527917037) return 'cottages'
  if (id === 527917036) return 'hall'
  if (id === 527917041) return 'clinic'
  if (id === 527917035) return 'service'
  if (
    (id >= 528035503 && id <= 528035523) ||
    (id >= 1051456273 && id <= 1051456296) ||
    (id >= 1051640246 && id <= 1051640262) ||
    [527917015, 527917016, 527917018, 527917019, 528046853, 542020338].includes(id)
  )
    return 'house'
}

export function frontage(kind, faces, x, z) {
  if (kind === 'parade' || kind === 'heron') return faces.reduce((a, b) => (a.w > b.w ? a : b))
  // Project onto the street, even on corner plots. Normal points towards
  // increasing map Z for the north row, and the reverse on the south row.
  const bend = x < 10741 ? 0.352 : x < 10844 ? 0.51 : 0.723
  const south =
    z >
    (x < 10741
      ? 20130 + (x - 10680) * 0.352
      : x < 10844
        ? 20152 + (x - 10741) * 0.51
        : 20205 + (x - 10844) * 0.723)
  const score = (f) =>
    (south ? -1 : 1) * (Math.cos(f.a) - bend * Math.sin(f.a)) - (f.party ? 2 : 0) - (f.w < 3 ? 0.5 : 0)
  return faces.reduce((a, b) => (score(a) > score(b) ? a : b))
}

const white = 0xf2f0e7,
  iron = 0x35393b,
  blue = 0x275580
const shops = [
  ['The Betty Ennis Hub', '#56aed2'],
  ['Remembrance Mini Market', '#799622'],
  ['', '#c4c1b5'],
  ['local express', '#ae3334'],
  ['NEWS  &  FOOD', '#254872'],
  ['Chace   POST OFFICE', '#d89821'],
  ['FISH & CHIPS', '#21657e'],
  ['Acorn Pharmacy', '#258763'],
  ['sense', '#642184'],
  ['WILLENHALL  •  BARBERS', '#32363e'],
  ['BAKERY', '#984634'],
  ['Heron Foods', '#164b9c'],
  ['WILLENHALL  DENTAL  CARE', '#256c81'],
  ['THE WELLSPRING OF JOY', '#394887'],
]

// Eight different shop displays share the bottom strip of the fascia sheet.
function displays(g, top) {
  const rand = rng(84)
  for (let i = 0; i < 8; i++) {
    g.save()
    g.translate(128 * i, top)
    const glass = g.createLinearGradient(0, 0, 0, 176)
    glass.addColorStop(0, '#1b2933')
    glass.addColorStop(0.48, '#526372')
    glass.addColorStop(1, '#26323a')
    g.fillStyle = glass
    g.fillRect(0, 0, 128, 176)
    g.fillStyle = '#d7e0d4'
    g.fillRect(13, 12, 97, 3)
    for (let y = 73; y < 176; y += 26) {
      for (let x = 3; x < 125; x += 12) {
        const height = 9 + rand() * 12
        g.fillStyle = ['#b68343', '#b05a4e', '#b3b2a4', '#6e8a75', '#dfcc8e'][Math.floor(rand() * 5)]
        g.fillRect(x, y - height, 10, height)
        g.fillStyle = '#fff7'
        g.fillRect(x, y - height * 0.7, 10, 4)
      }
      g.fillStyle = '#31353c'
      g.fillRect(0, y, 128, 6)
      g.fillStyle = '#e6d8ab'
      g.fillRect(4, y, 116, 3)
    }
    if (i !== 0 && i !== 4) {
      const [title, line, bg] = [
        null,
        ['OPEN', '7 DAYS', '#29598a'],
        ['£1', 'DEALS', '#bf2525'],
        ['NEW', 'IN STORE', '#d96923'],
        null,
        ['2 for 1', 'OFFERS', '#765385'],
        ['+', 'PHARMACY', '#2c8c63'],
        ['50%', 'OFF', '#c33848'],
      ][i]
      const x = i % 2 ? 12 : 39
      g.fillStyle = '#fff3de'
      g.fillRect(x, 41, 78, 98)
      g.fillStyle = bg
      g.fillRect(x + 3, 44, 72, 65)
      g.fillStyle = 'white'
      g.font = '900 36px Arial'
      g.textAlign = 'center'
      g.fillText(title, x + 39, 89, 66)
      g.fillStyle = '#192634'
      g.font = 'bold 15px Arial'
      g.fillText(line, x + 39, 130, 69)
    }
    g.fillStyle = '#b3d9ff24'
    g.beginPath()
    g.moveTo(0, 25)
    g.lineTo(128, 49)
    g.lineTo(128, 102)
    g.lineTo(0, 122)
    g.fill()
    g.restore()
  }
}

// One sign sheet per loaded precinct tile. Generate lettering locally so the
// portable build needs no photographs, external texture files or font fetches.
export function lettering(batch, triangle, x, z, labels = shops) {
  const map = texture(
    canvas(1024, labels.length * 112 + 176, (g, w) => {
      displays(g, labels.length * 112)
      labels.forEach(([title, bg], i) => {
        const y = i * 112
        g.fillStyle = bg
        g.fillRect(0, y, w, 112)
        g.fillStyle = labels === shops && i === 5 ? '#481f29' : 'white'
        g.font = i === 11 ? 'italic 900 93px Arial' : 'bold 74px Arial'
        g.textAlign = 'center'
        g.fillText(title, w / 2, y + 82, w - 56)
        if (i === 11) {
          g.fillStyle = '#ffdf41'
          g.fillRect(0, y + 99, w, 9)
        }
      })
    }),
  )
  const sheet = batch(x, z, new T.MeshLambertMaterial({ map, vertexColors: true }))
  return ({ pt }, i, u, y, v, w, h) => {
    function point(a, b) {
      const [px, pz] = pt(u + (a - 0.5) * w, v)
      const display = i >= labels.length
      const uTex = display ? (i - labels.length + 0.02 + 0.96 * a) / 8 : a
      const vTex = display
        ? (b * 170 + 3) / map.image.height
        : 1 - ((i + 0.97 - 0.94 * b) * 112) / map.image.height
      return [px, y + (b - 0.5) * h, pz, uTex, vTex]
    }
    const a = point(0, 0),
      b = point(1, 0),
      c = point(1, 1),
      d = point(0, 1)
    triangle(sheet, 0xffffff, a, b, c)
    triangle(sheet, 0xffffff, a, c, d)
  }
}

export function windowBay(box, u, y, w, h, trim, lit = false) {
  box(u, y, 0.055, w, h, 0.125, trim)
  box(u, y, 0.13, w - 0.14, h - 0.14, 0.046, 0xb0c0ca, lit ? 'litWindow' : 'glass')
  box(u + w * 0.145, y, 0.16, 0.055, h - 0.11, 0.048, trim)
  box(u + w * 0.32, y + h * 0.23, 0.16, w * 0.31, 0.054, 0.045, trim)
  box(u, y - h / 2, 0.108, w + 0.11, 0.082, 0.254, 0xe4d9c6)
}

export function terrace({ id, kind, front, faces, frame, terrain, datum, h, rand, inYard, sign }) {
  const { a, w, cx, cz } = front
  const f = frame(cx, cz, a, datum),
    { box, pt } = f
  const ground = terrain.height(cx, cz) - datum
  const trim = rand() < 0.18 ? iron : white
  for (const face of faces) {
    const rear = Math.cos(face.a - a) < -0.92
    if (face.party || (!rear && face !== front)) continue
    const wall = frame(face.cx, face.cz, face.a, datum).box
    wall(0, h - 0.05, 0.064, face.w, 0.18, 0.18, white)
    wall(0, h + 0.04, 0.17, face.w, 0.108, 0.138, iron)
    if (rear && face.w > 3 && kind !== 'service')
      for (const y of [1.55, 4.28]) windowBay(wall, 0, y, 1.94, 1.36, white)
  }
  if (kind === 'service') {
    box(0, 1.17, 0.08, w - 0.6, 2.45, 0.15, 0x5f706c)
    for (let i = 1; i < 9; i++) box(0, i * 0.26, 0.17, w - 0.65, 0.032, 0.03, iron)
    return
  }
  if (kind === 'cottages') {
    // The terrace is a single mapped outline. Four homes share the ridge.
    const bay = w / 4
    box(0, 4.36, 0.035, w - 0.55, 2.21, 0.092, 0xe5d9b9)
    for (let i = 0; i < 4; i++) {
      const u = (i - 1.5) * bay,
        dir = i % 2 ? -1 : 1
      const door = u + dir * 0.97
      for (const dx of [-1.21, 1.21]) windowBay(box, u + dx, 4.4, 0.71, 1.68, white)
      windowBay(box, u - dir * 0.85, 1.44, 1.81, 1.48, white, true)
      box(door, 1.08, 0.09, 1.03, 2.22, 0.17, white)
      box(door, 1.57, 0.19, 0.54, 0.72, 0.05, 0x8096ab, 'glass')
      box(door, 0.93, 0.2, 0.34, 0.081, 0.07, iron)
      box(u, 2.78, 0.65, bay - 0.15, 0.14, 1.75, 0x665856, 'roof', 0.53)
      box(u, 2.33, 1.4, bay - 0.16, 0.099, 0.12, iron)
      box(door, 0, 1.13, 1, 0.063, 2.3, 0xa3978d, 'path')
      const garden = frame(...pt(u - dir * 0.57, 1.91), a)
      garden.box(0, 0.13, 0, bay - 1.24, 0.49, 0.27, 0xa58467, 'brick')
      garden.box(0, 0.57, 0, bay - 1.24, 0.061, 0.081, 0x566453)
      for (let n = -8; n <= 8; n++) garden.box(n * 0.19, 0.566, 0, 0.089, 0.49, 0.06, 0x63796a)
      garden.obstacle(0, 0, bay - 1.24, 0.26)
      garden.box(-dir * 0.47, 0.68, -0.6, 1.8, 1.42, 0.91, 0x43602b, 'hedge')
    }
    return
  }
  if (kind === 'hall') {
    // The long north wall faces Remembrance Road across a deep lawn.
    for (let i = 0; i < 8; i++)
      windowBay(box, w * ((i + 0.5) / 8 - 0.5), 2.03, w / 8 - 0.23, 1.44, white, i % 3 === 1)
    const entrance = -w / 2 + 1.44
    box(entrance, 1.28, 0.29, 3.34, 2.94, 0.67, white)
    for (const dx of [-0.58, 0.58]) box(entrance + dx, 1.12, 0.67, 1.11, 2.47, 0.12, blue)
    box(entrance, 2.84, 0.62, 3.74, 0.16, 1.42, iron)
    box(-4.59, 0.8, 0.14, 5.42, 0.83, 0.25, white)
    sign(f, 13, -4.59, datum + 0.8, 0.28, 5.38, 0.77)
    for (let i = 0; i < 12; i++) box(entrance, 0, 1 + i * 2, 1.84, 0.077, 2.03, 0xbcb39e, 'path')
    for (let u = -18; u < 7; u += 2) {
      if (Math.abs(u - entrance) < 1.9) continue
      const hedge = frame(...pt(u, 23.3), a)
      hedge.box(0, 0.56, 0, 2.06, 1.38 + rand() * 0.12, 0.97, 0x405f28, 'hedge')
      hedge.obstacle(0, 0, 2, 0.85)
    }
    for (const [u, v] of [
      [-14, 16],
      [-3, 18],
      [4, 17],
    ]) {
      const tree = frame(...pt(u, v), a)
      tree.box(0, 2.84, 0, 0.27, 5.91, 0.27, 0x64523d, 'round')
      tree.obstacle(0, 0, 0.27, 0.27)
      for (let j = 0; j < 5; j++)
        tree.box(
          Math.sin(j * 2) * 1.45,
          6.33 + j * 0.46,
          Math.cos(j * 2) * 1.46,
          2.42,
          2.07,
          2.32,
          0x628043,
          'leaf',
        )
    }
    return
  }
  if (kind === 'clinic') {
    const n = 3
    for (let i = 0; i < n; i++) {
      const u = w * ((i + 0.5) / n - 0.5)
      windowBay(box, u, 4.42, (w / n) * 0.76, 1.52, white, i % 3 === 0)
      if (i !== 1) windowBay(box, u, 1.48, (w / n) * 0.76, 1.6, white, true)
      else {
        box(u, 1.1, 0.1, 1.83, 2.32, 0.22, blue)
        windowBay(box, u, 1.34, 1.69, 1.31, white)
        box(u, 2.45, 0.61, 2.44, 0.14, 1.31, white)
      }
    }
    box(0, 3.04, 0.11, w * 0.85, 0.69, 0.22, blue)
    sign(f, 12, 0, datum + 3.04, 0.24, w * 0.85, 0.68)
    box(0, 0, 1.39, w, 0.08, 2.88, 0xc9bfb2, 'path')
    return
  }
  const dir = id % 2 ? 1 : -1,
    door = dir * (w / 2 - 1.23),
    pane = -dir * w * 0.212
  const doorColour = [0x34515f, 0x3c443b, 0x913e35, white, 0x333234][Math.floor(rand() * 5)]
  const width = Math.min(2.02, w * 0.365)
  for (const u of [pane, dir * w * 0.238]) windowBay(box, u, 4.38, width, 1.39, trim, rand() < 0.32)
  windowBay(box, pane, 1.5, width, 1.49, trim, rand() < 0.52)
  box(door, ground + 1.095, 0.092, 1.64, 2.29, 0.19, trim)
  box(door, ground + 1.085, 0.206, 0.965, 2.13, 0.07, doorColour)
  box(door - dir * 0.627, ground + 1.27, 0.199, 0.22, 1.66, 0.055, 0x85949d, 'glass')
  box(door, ground + 1.61, 0.254, 0.51, 0.72, 0.045, 0x8e9fa7, 'glass')
  box(door, ground + 0.86, 0.26, 0.31, 0.063, 0.05, 0xc2ad78)
  box(door, ground + 2.34, 0.396, 2, 0.13, 0.95, 0xe4ded0)
  box(door, ground + 2.42, 0.4, 2.05, 0.055, 0.99, iron)
  box(door, ground + 0.025, 0.343, 1.84, 0.19, 0.69, 0xa49b91)
  box(-dir * (w / 2 - 0.13), h / 2, 0.12, 0.081, h, 0.084, iron)
  if (dir > 0) {
    box(w / 2 - 0.29, h + 1.96, -3.78, 0.83, 1.49, 0.79, 0xb47759, 'brick')
    box(w / 2 - 0.29, h + 2.74, -3.78, 0.94, 0.11, 0.89, 0xb5aba1)
    for (const d of [-0.21, 0.21])
      box(w / 2 - 0.29 + d, h + 2.94, -3.78, 0.22, 0.37, 0.22, 0x9c5843, 'round')
  }
  // Short separate slabs follow the gradient down to the public footway.
  const driveway = rand() < 0.47,
    length = Math.min(10, nearby(cx, cz).d - 6)
  if (length < 1 || inYard(...pt(door, length), 1)) return
  const count = Math.ceil(length / 2)
  for (let i = 0; i < count; i++) {
    const v = (length * (i + 0.5)) / count
    box(
      driveway ? 0 : door,
      0,
      v,
      driveway ? w - 0.08 : 1.1,
      0.066,
      length / count + 0.025,
      driveway ? 0xb4a899 : 0xd5d0bc,
      'path',
    )
  }
  if (!driveway && rand() < 0.66) {
    const v = length - 0.55,
      u = -dir * 1.08
    const hedge = frame(...pt(u, v), a)
    hedge.box(0, 0.37, 0, w * 0.49, 0.86, 0.49, 0x61763e, 'hedge')
    hedge.obstacle(0, 0, w * 0.49, 0.49)
  }
  if (rand() < 0.44) {
    const bin = frame(...pt(door - dir * 1.24, 0.74), a)
    bin.box(0, 0.456, 0, 0.55, 0.962, 0.64, 0x244837)
    bin.box(0, 0.964, 0, 0.59, 0.085, 0.68, 0x263934)
  }
}

// The long parade rises towards Robin Hood Road. Keep the eaves continuous
// but fit the thresholds, kick plates and bollards to each bay's own level.
export function precinct({ kind, front, faces, frame, terrain, datum, h, sign }) {
  const { w, a, p } = front
  const f = frame(...p, a, datum),
    { box, pt } = f
  const heron = kind === 'heron'
  const slate = 0x676262,
    clay = 0xd17a54
  const start = heron ? 22 : 0,
    end = heron ? w : w - 6
  const fascia = h - 0.64
  const base = (u) => terrain.height(...pt(u, 0.42)) - datum - 0.08
  // Pitched tile roof over the arcade, flat service roof behind.
  box(w / 2, h + 1.24, -4.6, w, 2.48, 11.6, slate, 'gable')
  const sheets = Math.ceil(w / 6)
  for (const side of [-1, 1])
    for (let i = 0; i < sheets; i++)
      box(
        ((i + 0.5) * w) / sheets,
        h + 1.28,
        -4.6 + side * 2.92,
        w / sheets + 0.008,
        0.133,
        6.45,
        slate,
        'roof',
        side * 0.407,
      )
  box(w / 2, h + 2.59, -4.6, w, 0.15, 0.21, 0xa8785a)
  box(w / 2, h - 0.083, 0.56, w, 0.185, 1.38, blue)
  box(w / 2, h + 0.008, 1.25, w, 0.144, 0.153, iron)
  function gable(u, width, level, depth, colour) {
    const g = frame(...pt(u, depth), a + Math.PI / 2, datum).box
    g(0, level + width * 0.2, 0, 3.8, width * 0.4, width, colour, 'gable')
    for (const side of [-1, 1]) {
      box(
        u + side * width * 0.25,
        level + width * 0.2,
        depth,
        width * 0.68,
        0.124,
        4,
        slate,
        'roof',
        0,
        -side * 0.675,
      )
      box(
        u + side * width * 0.25,
        level + width * 0.2,
        depth + 2.016,
        width * 0.68,
        0.11,
        0.09,
        blue,
        'box',
        0,
        -side * 0.675,
      )
    }
  }
  const hub = 11.4
  const count = heron ? 4 : 10,
    first = heron ? start : hub,
    step = (end - first) / count
  for (let i = 0; i < count; i++) {
    const u = first + (i + 0.5) * step,
      v = base(u)
    const idx = heron ? 11 : i + 1,
      trim = i === 3 && !heron ? 0x57243b : blue
    const top = fascia - 0.4
    box(u, fascia, 0.231, step - 0.17, 0.78, 0.36, trim)
    if (!heron) sign(f, idx, u, datum + fascia, 0.43, step - 0.31, 0.69)
    box(u - step / 2, h / 2 - 0.47, 0.41, 0.35, h + 0.91, 0.88, clay, 'brick')
    box(u - step / 2 + 0.23, h / 2 - 0.46, 0.46, 0.082, h + 0.91, 0.093, iron)
    box(u, top - 0.06, 0.36, step - 0.39, 0.149, 0.24, 0x797973)
    if (idx === 2) {
      box(u, (v + top) / 2, 0.14, step - 0.39, top - v, 0.25, 0x999a99)
      for (let y = v + 0.08; y < top; y += 0.109) box(u, y, 0.281, step - 0.46, 0.027, 0.036, 0x646463)
    } else {
      const entry = !heron || i === 2
      const glass = step - 0.48,
        left = u - glass / 2
      box(u, (top + v) / 2, 0.097, glass, top - v, 0.192, trim)
      for (let j = 0; j < 4; j++) {
        const x = left + ((j + 0.5) * glass) / 4
        const door = entry && j === (heron || idx === 5 || idx === 4 ? 1 : 3)
        const low = v + (door ? 0.13 : 0.53)
        box(
          x,
          (low + top) / 2,
          0.224,
          glass / 4 - 0.071,
          top - low - 0.16,
          0.048,
          0x91acb8,
          idx === 6 || idx === 9 || i === 3 ? 'glass' : 'litWindow',
        )
        if (door) {
          box(x - 0.44, v + 1.14, 0.31, 0.054, 0.68, 0.097, white)
          box(x, v + 1.56, 0.269, 0.45, 0.31, 0.03, white)
        } else {
          box(x, v + 0.234, 0.21, glass / 4, 0.58, 0.149, clay, 'brick')
          box(
            x,
            v + 0.739,
            0.27,
            glass / 4,
            0.26,
            0.043,
            heron ? 0x164b9c : [0xabc343, 0xdbac4c, 0xca4636][i % 3],
          )
          if ((idx === 9 || idx === 6) && j !== 1) continue
          const display =
            idx === 7 && j === 1
              ? 6
              : idx === 9 || idx === 6
                ? 1
                : [0, 1, 2, 3, 4, 5, 7][(i * 3 + j * 2 + (heron ? 1 : 0)) % 7]
          const high = Math.min(top - 0.62, v + 2.58)
          sign(
            f,
            shops.length + display,
            x,
            datum + (v + 0.87 + high) / 2,
            0.268,
            glass / 4 - 0.08,
            high - v - 0.87,
          )
        }
      }
      box(u, Math.min(top - 0.54, v + 2.59), 0.274, glass, 0.075, 0.06, trim)
    }
    if (idx === 7) {
      box(u - 1.99, 2.76, 0.72, 0.087, 0.86, 0.31, iron)
      for (const [w, h] of [
        [0.89, 0.29],
        [0.29, 0.89],
      ])
        box(u - 2, 2.77, 1.23, 0.16, h, w, 0x3ba774)
    }
    if (idx === 9) {
      for (let j = 0; j < 9; j++)
        box(u - 2.16, 1.56 + j * 0.128, 0.54, 0.19, 0.133, 0.19, [0xd54c3c, white, blue][j % 3], 'round')
    }
    if (idx === 5) {
      box(u + 1.77, v + 1.24, 0.47, 0.91, 1.64, 0.54, 0xb4b1a9)
      box(u + 1.77, v + 1.44, 0.76, 0.64, 0.5, 0.077, iron)
      box(u + 1.77, v + 1.42, 0.806, 0.45, 0.31, 0.03, 0x639fa7)
      box(u + 1.77, v + 0.95, 0.751, 0.46, 0.087, 0.22, iron)
    }
    if (!heron && [0, 3, 7].includes(i)) {
      box(u, h + 0.45, -0.51, 3.39, 1.08, 2.49, white)
      gable(u, 3.43, h + 1, -1.14, white)
      box(u, h + 0.49, 0.78, 2.85, 0.84, 0.1, blue)
      box(u, h + 0.5, 0.848, 2.66, 0.69, 0.055, 0x94a4ab, 'glass')
      for (const dx of [-0.66, 0, 0.66]) box(u + dx, h + 0.49, 0.89, 0.057, 0.7, 0.05, blue)
    }
  }
  if (heron) {
    const mid = (start + w) / 2
    box(mid, fascia, 0.69, w - start, 0.93, 0.5, 0x164b9c)
    sign(f, 11, mid, datum + fascia, 0.965, 10, 0.93)

    const side = frame(...front.q, a + Math.PI / 2, datum)
    side.box(8, h - 0.9, 0.13, 9, 1.14, 0.25, blue)
    sign(side, 11, 8, datum + h - 0.9, 0.27, 8.96, 1.1)
  } else {
    // Seating and community noticeboard on the blank return by the supermarket.
    const bx = end + 2.69
    const bench = frame(...pt(bx, 1), a)
    for (const dx of [-0.86, 0.86]) bench.box(dx, 0.356, 0, 0.087, 0.87, 0.46, iron)
    for (let i = 0; i < 3; i++) {
      bench.box(0, 0.435, 0.21 - i * 0.18, 2.21, 0.067, 0.156, 0xab7045)
      bench.box(0, 0.58 + i * 0.14, -0.217, 2.21, 0.121, 0.068, 0x925b38)
    }
    bench.obstacle(0, 0, 2.2, 0.61)
    const boardY = base(bx) + 2.13
    box(bx, boardY, 0.104, 2.51, 1.29, 0.179, blue)
    box(bx, boardY, 0.2, 2.39, 1.16, 0.038, 0xb4aa92)
    for (let j = 0; j < 5; j++) {
      const u = bx - 0.94 + j * 0.46,
        y = boardY + 0.21 - 0.115 * (j % 3)
      box(u, y, 0.24, 0.395, 0.56, 0.031, white)
      box(u, y + 0.105, 0.265, 0.334, 0.262, 0.032, [0xdd9d48, blue, 0x578364][j % 3])
      box(u, y - 0.141, 0.265, 0.28, 0.039, 0.035, iron)
    }
    const v = base(5)
    for (const u of [1.6, 4.2, 6.8, 9.4]) {
      if (u === 6.8) {
        box(u, v + 1.25, 0.08, 2.32, 2.61, 0.19, blue)
        for (const dx of [-0.52, 0.52]) {
          box(u + dx, v + 1.33, 0.21, 0.94, 2.13, 0.061, 0x88acbc, 'litWindow')
          box(u + dx * 0.24, v + 1.18, 0.295, 0.043, 0.59, 0.083, white)
        }
        continue
      }
      windowBay(box, u, v + 1.75, 2.26, 2.44, blue, true)
      for (const y of [1.12, 1.94, 2.61]) box(u, v + y, 0.203, 2.27, 0.071, 0.061, blue)
    }
    box(5.6, fascia, 0.1, 7.41, 0.69, 0.22, blue)
    sign(f, 0, 5.6, datum + fascia, 0.25, 7.37, 0.63)
    // Return gable and grid glazing facing the Robin Hood Road junction.
    const corner = faces.find((face) => face.q === p)
    const face = frame(corner.cx, corner.cz, corner.a, datum)
    const g = frame(...face.pt(0, -1.5), corner.a + Math.PI / 2, datum)
    g.box(0, h + 1.09, 0, 4, 2.2, 5.6, clay, 'gable')
    for (const d of [-1, 1])
      face.box(d * 1.4, h + 1.14, -1.43, 3.77, 0.14, 4.13, slate, 'roof', 0, -d * 0.666)
    face.box(0, h / 2, -0.02, 5.6, h, 0.81, clay, 'facade')
    for (const d of [-1, 1])
      face.box(d * 1.4, h + 1.11, 0.47, 3.7, 0.16, 0.24, white, 'box', 0, -d * 0.666)
    face.box(0, 2.15, 0.42, 2.68, 2.78, 0.13, 0x92afbd, 'litWindow')
    for (let i = -2; i <= 2; i++) face.box(i * 0.67, 2.15, 0.53, 0.071, 2.81, 0.087, blue)
    for (let i = 0; i < 5; i++) face.box(0, 0.779 + i * 0.68, 0.53, 2.73, 0.068, 0.092, blue)
    for (const d of [-1, 1]) {
      face.box(d * 4.27, 3.62, 0.084, 2.36, 0.81, 0.14, blue)
      for (let i = -1; i <= 1; i++)
        face.box(d * 4.27 + i * 0.74, 3.62, 0.181, 0.66, 0.67, 0.079, 0x94adbf, 'glass')
      face.box(d * 4.27, 1.42, 0.052, 2.98, 0.11, 0.079, 0x766659)
    }
    face.box(0, 3.79, 0.56, 5.55, 0.607, 0.108, blue)
    sign(face, 0, 0, datum + 3.79, 0.64, 5.54, 0.59)
  }
  for (let u = start + 1; u < end; u += 3.2) {
    const [x, z] = pt(u, 2.42)
    if (nearby(x, z).d < 6.2) continue
    const b = frame(x, z, a)
    b.box(0, 0.394, 0, 0.158, 0.976, 0.158, iron, 'round')
    b.box(0, 0.829, 0, 0.192, 0.087, 0.192, 0x646462, 'round')
    b.obstacle(0, 0, 0.17, 0.17)
  }
}
