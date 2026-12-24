// Mapped OSM footprint, eaves, masonry, map label and National Grid offset.
// Roof and tower positions use the same metre coordinates as the streamed walls.
const honey = 0xe6cda3,
  cream = 0xf5e7cf,
  slate = 0x424654,
  iron = 0x272b32,
  gold = 0xe6b85e
export const heritage = new Map([
  [29272839, [11, 0xb5896d, 'St Andrew’s', 24386, 21789]],
  [364313972, [7, 0xd1ac80, 'Jubilee Clock Tower', 24326, 21752]],
  [241353295, [15, 0xb15e47, 'Rugby School Chapel', 24212, 22041]],
  [518323971, [15, 0xc56654, 'Leamington Town Hall', 5817, 31220]],
  [518811133, [8, 0xf2e1c4, 'Royal Pump Rooms', 5850, 31481]],
  [103261666, [14, 0xcab49c, 'All Saints’ Church', 5997, 31570]],
  [71196412, [13, 0xaf5943, 'Nuneaton Town Hall', 10229, 5317]],
  [148117471, [10, 0xbd674b, 'Riversley Park Museum', 10326, 5495]],
  [197887845, [10, 0xb07a5e, 'St Nicolas', 10558, 5349]],
  [66907358, [7, 0xb1644a, 'Chamberlaine Almshouses', 9971, 9937]],
  [150623460, [10, 0xb57b59, 'Bedworth All Saints', 9920, 10080]],
  [221379472, [11, 0xb7a48d, 'St Mary’s', 16711, 3178]],
  [231939580, [4.15, 0xffefd4, 'Hinckley Museum', 16559, 2874]],
])
const churches = new Set([29272839, 241353295, 103261666, 197887845, 150623460, 221379472])

function tower(frame, base, x, z, a, w, h, col, spire = 0, clock = false) {
  const { box } = frame(x, z, a, base)
  box(0, h / 2, 0, w, h, w, col, 'brick')
  for (const y of [0.41, 0.65, 0.92, 1]) box(0, h * y, 0, w + 0.58, 0.45, w + 0.58, honey)
  for (let i = 0; i < 4; i++) {
    const face = frame(x, z, a + (i * Math.PI) / 2, base).box
    for (const k of [-1, 1]) {
      face(k * w * 0.46, h * 0.5, w * 0.51, 0.68, h + 0.7, 0.89, honey)
      face(k * w * 0.16, h * 0.79, w * 0.51, w * 0.22, h * 0.19, 0.21, iron)
      for (let j = -2; j <= 2; j++)
        face(k * w * 0.16, h * (0.79 + j * 0.033), w * 0.53, w * 0.22, 0.14, 0.21, slate)
    }
    for (let j = -2; j <= 2; j++) face(j * w * 0.19, h + 0.61, w * 0.47, w * 0.104, 1.1, 0.56, col)
    face(w * 0.46, h + 1.9, w * 0.46, 1.1, 3.7, 1.1, honey, 'spire')
    if (clock) face(0, h * 0.53, w / 2 + 0.12, w * 0.49, w * 0.49, 0.1, 0xffffff, 'clock')
  }
  if (spire) {
    box(0, h + spire / 2, 0, w * 1.12, spire, w * 1.12, slate, 'spire')
    box(0, h + spire, 0, 0.14, 2.1, 0.14, gold)
    box(0, h + spire + 0.33, 0, 1.22, 0.14, 0.14, gold)
  }
}
function portico({ box, obstacle }, w, n, h, depth, singleDoor = true) {
  if (singleDoor) {
    box(0, 1.9, 0.46, 3.64, 3.8, 0.48, honey)
    box(0, 1.68, 0.73, 3.13, 3.35, 0.14, iron)
    for (const k of [-1, 1]) {
      box(k * 0.77, 2, 0.83, 1.34, 2, 0.12, 0x72919c, 'glass')
      box(k * 0.18, 1.35, 0.93, 0.05, 0.54, 0.07, gold)
    }
  }
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * (w - 1.5)
    obstacle?.(x, depth, 1.1, 1.1)
    box(x, h / 2, depth, 0.79, h, 0.79, cream, 'round')
    for (const y of [0.47, h - 0.38]) box(x, y, depth, 1.08, 0.56, 1.08, honey)
    for (const y of [0.17, h - 0.11]) box(x, y, depth, 1.25, 0.26, 1.25, cream)
  }
  box(0, h + 0.54, depth / 2, w, 1.1, depth + 1.35, honey)
  box(0, h + 1.18, depth / 2, w + 0.54, 0.25, depth + 1.72, cream)
  for (let i = 0; i < 3; i++)
    box(0, i * 0.135 - 0.39, depth * 0.5, w + 0.8 - i * 0.4, 0.93, depth + 3 - i * 0.55, 0xb4ada1)
}
function dialTower(frame, x, z, a, base, w, h, col, large) {
  const { box } = frame(x, z, a, base)
  box(0, h / 2, 0, w, h, w, col)
  for (let i = 0; i < 4; i++) {
    const face = frame(x, z, a + (i * Math.PI) / 2, base).box
    for (const k of [-1, 1]) face(k * w * 0.45, h * 0.5, w * 0.51, w * 0.11, h, w * 0.08, honey)
    face(0, h - w * 0.53, w * 0.51, w * 0.74, w * 0.74, 0.08, 0xffffff, 'clock')
    if (!large) {
      face(0, 3.55, 1.52, 1.58, 3.65, 0.15, 0x8e624a)
      face(0, 3.6, 1.63, 1.1, 2.8, 0.08, 0xc3986b)
      face(0, 6.04, 1.59, 0.74, 0.74, 0.16, iron, 'box', 0, Math.PI / 4)
      for (const k of [-1, 1]) face(k * 1.32, 10.25, 1.32, 0.46, 1.65, 0.46, honey, 'spire')
    }
    if (large)
      for (let j = -1; j <= 1; j++) face(j * w * 0.22, h + 2.3, w * 0.48, w * 0.15, 3.3, 0.2, iron)
  }
  for (const y of [h - w * 1.09, h, h + 0.43]) box(0, y, 0, w * 1.21, w * 0.082, w * 1.21, cream)
  if (large) {
    box(0, h + 2.2, 0, w * 0.94, 4.4, w * 0.94, col)
    box(0, h + 4.4, 0, w * 1.11, 0.5, w * 1.11, honey)
    box(0, h + 4.8, 0, w * 1.26, 6, w * 1.26, slate, 'dome')
  }
  if (!large)
    for (const [y, r] of [
      [0.2, 4.5],
      [0.6, 3.94],
      [1, 3.6],
      [1.4, 3.38],
      [6.77, 3.32],
    ])
      box(0, y, 0, r, 0.41, r, y < 1 ? slate : honey)
  const peak = large ? h + 7 : h
  box(0, peak + w * 0.49, 0, w * 1.17, w, w * 1.17, slate, 'spire')
  box(0, peak + w, 0, 0.14, 1.5, 0.14, gold)
}
// Coordinates run along the ridge. Two sloping planes and solid gable ends.
function roof(frame, base, x, z, a, length, w, rise, col = slate) {
  const { box } = frame(x, z, a, base)
  box(0, rise / 2, 0, length, rise, w, col, 'gable')
  for (const k of [-1, 1])
    box(
      0,
      rise / 2,
      (k * w) / 4,
      length + 0.38,
      0.32,
      Math.hypot(rise, w / 2) + 0.4,
      col === 0xc59b5f ? 0xffffff : col,
      col === 0xc59b5f ? 'thatch' : 'roof',
      k * Math.atan2(rise, w / 2),
    )
  box(0, rise, 0, length + 0.4, 0.29, 0.34, col)
}
export function crown(frame, id, base, h, c) {
  const ridge = (...args) => roof(frame, base + h, ...args)
  const bell = (...args) => tower(frame, base, ...args)
  switch (id) {
    case 29272839:
      ridge(24387, 21790, 0.094, 36, 16, 6)
      bell(24366.5, 21787.4, 0.094, 7, 20, c)
      bell(24398, 21779, 0.094, 8.4, 26, c, 29, true)
      break
    case 241353295: {
      ridge(24212, 22041, -0.22, 40, 14, 8)
      const { box } = frame(24217, 22049, -0.22, base)
      box(0, 12, 0, 7, 24, 7, c, 'brick')
      for (let y = 16; y < 24; y += 2) box(0, y, 0, 7.15, 0.45, 7.15, honey)
      box(0, 27, 0, 8, 7, 8, honey, 'round')
      for (let i = 0; i < 8; i++)
        frame(24217, 22049, (i * Math.PI) / 4 + 0.393, base).box(0, 27, 3.73, 1.6, 4.9, 0.22, iron)
      box(0, 37, 0, 9, 14, 9, slate, 'spire')
      break
    }
    case 364313972:
      dialTower(frame, 24326.3, 21752.45, -0.15, base, 2.9, 9.6, c, false)
      break
    case 518323971: {
      dialTower(frame, 5805, 31207, 0.416, base, 5.9, 30, c, true)
      ridge(5817, 31220, -1.155, 39, 19, 5)
      const { box } = frame(5806.1, 31227.6, -1.155, base)
      box(0, 2.6, 0.48, 6.8, 5.2, 1.15, honey)
      for (const j of [-1, 0, 1]) {
        box(j * 2, 2, 0.99, 1.66, 4, 0.35, iron)
        box(j * 2, 3.7, 1.16, 1.65, 1.65, 0.12, iron, 'round', Math.PI / 2)
        box(j * 2, 16, 0.28, 2.3, 2, 0.68, c)
        box(j * 2, 17.5, 0.28, 2.6, 1.6, 0.86, honey, 'gable')
      }
      box(0, 5.42, 0.48, 7.3, 0.93, 1.49, cream)
      for (const k of [-1, 1]) box(k * 4, 16.6, 0.18, 0.58, 3.6, 0.72, honey, 'spire')
      break
    }
    case 518811133:
      portico(frame(5879.5, 31467.5, 2.176, base), 32, 12, 5.2, 2.6)
      break
    case 103261666:
      ridge(5998, 31570, 0.055, 45, 18, 8)
      bell(5973, 31581, 0.055, 9.2, 34, c)
      break
    case 71196412: {
      const entry = frame(10215.4, 5318, -1.599, base),
        { box } = entry
      box(0, 6.6, 0.31, 24, 13.2, 0.66, cream)
      for (let j = -1; j <= 1; j++) {
        box(j * 5, 3, 0.76, 3, 6, 0.42, iron)
        box(j * 5, 8.55, 0.76, 2.7, 3.6, 0.42, 0x627d8a, 'glass')
      }
      portico(entry, 23, 6, 11, 3.2, false)
      ridge(10229, 5318, -1.599, 54, 23, 4)
      break
    }
    case 148117471:
      ridge(10327, 5496, 0.31, 21, 22, 4)
      portico(frame(10332, 5510.2, 0.31, base), 8, 4, 6.2, 1.65)
      break
    case 197887845:
      ridge(10557, 5349, 0.38, 35, 11, 4)
      bell(10539.5, 5354, 0.38, 6.8, 26, c)
      break
    case 66907358:
      for (const [x, z] of [
        [9950, 9919],
        [9962, 9964],
        [9976, 9936],
      ]) {
        const { box } = frame(x, z, x === 9976 ? -1.31 : 0.26, base)
        for (let j = -2; j <= 2; j++) box(j * 8, h + 1, 0, 1.3, 3.4, 1.4, c, 'brick')
      }
      break
    case 150623460:
      ridge(9923, 10079, 0.16, 30, 12, 5)
      bell(9905, 10082, 0.16, 6.6, 22, c, 0, true)
      break
    case 221379472:
      ridge(16713, 3177, 0.063, 30, 16, 6)
      bell(16696, 3178.5, 0.063, 8, 25.3, c, 30.5, true)
      break
    case 231939580: {
      ridge(16559.5, 2874, Math.PI / 2, 22, 7, 3.45, 0xc59b5f)
      for (const z of [2866, 2879])
        frame(16559, z, 0, base).box(0, 7, 0, 1.25, 3.6, 1.1, 0xa35744, 'brick')
      break
    }
  }
}
export function heritageFront(box, id, w, h, col) {
  if (id === 364313972) return
  const timber = id === 231939580,
    tudor = id === 66907358
  const n = Math.max(1, Math.round(w / (timber ? 2.6 : 3.9))),
    step = w / n
  const trim = timber ? 0x422d24 : honey
  box(0, h - 0.13, 0.12, w, 0.34, 0.38, trim)
  box(0, 0.35, 0.1, w, 0.7, 0.23, tudor ? slate : trim)
  if (w < 1.6) return
  if (tudor)
    for (let i = 0; i < n * 2; i++)
      box(((i + 0.5) * step) / 2 - w / 2, h + 0.34, 0, step * 0.27, 0.8, 0.54, col)
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * step - w / 2
    box(x - step * 0.47, h / 2, 0.13, timber ? 0.19 : 0.38, h, 0.39, trim)
    if (timber && w > 8 && i === 1) {
      box(x, 1.06, 0.19, 1.15, 2.16, 0.25, 0x394846)
      box(x + 0.39, 1, 0.34, 0.08, 0.14, 0.06, gold)
    }
    if (timber && i % 3 === 0) {
      for (const k of [-1, 1])
        box(x, h * 0.5 + k * 0.9, 0.19, 0.16, step * 1.2, 0.14, trim, 'box', 0, k * 0.93)
      continue
    }
    if (tudor && i % 3 === 1) {
      for (let j = 0; j < 4; j++) box(x, h + 0.35 + j * 0.48, 0, step * (1 - j * 0.22), 0.53, 0.65, col)
      box(x, 1.38, 0.24, 1.48, 2.8, 0.18, iron)
    }
    for (let k = 0; k < 2; k++) {
      const y = h * (0.267 + 0.45 * k),
        b = step * (timber ? 0.48 : tudor ? 0.45 : 0.58),
        d = h * (timber ? 0.215 : tudor ? 0.24 : 0.29)
      if (!k && ((tudor && i % 3 === 1) || (timber && w > 8 && i === 1))) continue
      box(x, y, 0.11, b + 0.32, d + 0.32, 0.21, trim)
      box(x, y, 0.24, b, d, 0.12, 0x62829a, i % 3 === k ? 'litWindow' : 'glass')
      box(x, y, 0.33, 0.1, d, 0.08, trim)
      box(x, y + d * 0.18, 0.33, b, 0.12, 0.08, trim)
      box(x, y - d * 0.5 - 0.12, 0.24, b + 0.47, 0.18, 0.47, trim)
    }
  }
  box(0, h * 0.5, 0.14, w, 0.23, 0.29, trim)
}
export function gothic(id) {
  return churches.has(id)
}

// Clear paved forecourts of procedural trees. Patches slope with the ground,
// beneath the road surface, even at the edge of a neighbouring stream tile.
export const forecourts = [
  // St James Lane shop aprons, cottage thresholds and school entrance.
  [11204, 20216, 0.39, 26, 14],
  [10107, 20721, -0.79, 31, 17],
  [10089, 20709, -0.79, 17, 6],
  [10821, 20393, 0.41, 4, 12],
  // Remembrance parade and the paved corner in front of the supermarket.
  [10583.4, 20123.91, 1.24, 78, 12],
  [10595, 20093, -0.362, 46, 18],
  [10565, 20158, 1.24, 12, 19],
  // Hagard Community Centre, Remembrance Road and eastern access ramp.
  [10653.69, 20128.29, 2.8071, 52, 5.5],
  [10674.51, 20144.53, 2.8071, 7, 16],
  [5801, 31224, -1.155, 45, 17],
  [5882, 31465, 2.176, 36, 10],
  [10210, 5318, -1.599, 57, 14],
  [10331, 5511, 0.31, 11, 8],
  [16565, 2874, 1.57, 23, 6],
  [24326, 21755, -0.15, 21, 24],
  [9944, 9944, 0.26, 58, 2.2],
  [9969, 9938, 0.26, 2.2, 36],
  [9947, 9927, 0.26, 44, 2],
  [9955, 9959, 0.26, 44, 2],
]
export function clearFront(x, z) {
  for (const [u, v, a, w, d] of forecourts) {
    if (Math.abs(x - u) + Math.abs(z - v) > w + d + 8) continue
    const dx = x - u,
      dz = z - v,
      c = Math.cos(a),
      s = Math.sin(a)
    if (Math.abs(c * dx - s * dz) < w / 2 + 2 && Math.abs(s * dx + c * dz) < d / 2 + 2) return true
  }
  return false
}

const signs = new Map([
  [518811133, [5879.5, 31467.5, 2.176, 5.74, 3.32, 9, 'ROYAL PUMP ROOMS']],
  [71196412, [10215.4, 5318, -1.599, 11.55, 3.92, 10, 'NUNEATON TOWN HALL']],
  [148117471, [10332, 5510.2, 0.31, 6.74, 2.37, 6, 'MUSEUM & ART GALLERY']],
  [231939580, [16562.6, 2878, 1.57, 2.1, 0.45, 3.5, 'HINCKLEY MUSEUM']],
  [518323971, [5806.1, 31227.6, -1.155, 5.45, 1.25, 6.8, 'TOWN HALL']],
])
export function inscription(frame, id, base, paint) {
  const sign = signs.get(id)
  if (!sign) return
  const [x, z, a, y, d, w, text] = sign
  const [u, v] = frame(x, z, a, base).pt(0, d)
  paint(text, u, base + y, v, w, a)
}
