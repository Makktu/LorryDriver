import { heritage, crown, heritageFront, gothic } from './heritage.js'
// OSM ways have positive IDs, relations negative. Heights in metres.
// Towers and tracery are interpretations built from the town's shared meshes.
const stone = 0xaa7860,
  trim = 0xe0c29e,
  lead = 0x474954,
  bronze = 0x568478
const features = new Map([
  [25312565, [16, stone]],
  [203134288, [8, stone]],
  [-11528001, [13, stone]],
  [25312607, [26, 0xb37458]],
  [-3727101, [12, 0xa66951]],
  [-2071021, [16, 0xac6e54]],
  [-1832945, [23, 0xa7b5c0]],
  [266185587, [12, 0x82929b]],
])
export function landmark(id, type) {
  return heritage.get(id) ?? features.get(id) ?? (type === 'church' ? [9, 0xbd8c71] : null)
}
function steeple(frame, x, z, datum, a, h, w, col) {
  const height = h * 0.49
  const { box } = frame(x, z, a, datum)
  box(0, height / 2, 0, w, height, w, col, 'brick')
  for (const y of [0.3, 0.58, 0.93, 1]) box(0, height * y, 0, w + 0.6, 0.56, w + 0.6, trim)
  box(0, height + (h - height) / 2, 0, w * 1.13, h - height, w * 1.13, col, 'spire')
  for (let i = 0; i < 4; i++) {
    const side = frame(x, z, a + (i * Math.PI) / 2, datum).box
    for (const u of [-1, 1]) {
      side(u * w * 0.46, height / 2, w * 0.5, 0.72, height + 0.8, 1, trim)
      side(u * w * 0.46, height + 2.1, w * 0.46, 1.35, 4.6, 1.35, col, 'spire')
      side(u * w * 0.16, height * 0.76, w * 0.505, w * 0.21, height * 0.25, 0.14, 0x363039)
      side(u * w * 0.16, height * 0.76, w * 0.53, 0.13, height * 0.25, 0.16, trim)
    }
    for (let j = -2; j <= 2; j++) side(j * w * 0.2, height + 0.65, w * 0.48, w * 0.115, 1.32, 0.6, col)
  }
  box(0, h + 0.5, 0, 0.21, 3, 0.21, 0xd6ac59)
  box(0, h + 1, 0, 1.55, 0.2, 0.2, 0xd6ac59)
}
export function decorate(frame, id, x, z, front, datum, h, col) {
  if (heritage.has(id)) return crown(frame, id, datum, h, col)
  if (id === -11528001) steeple(frame, 7565, 18014, datum, 0.18, 89.6, 10.5, col)
  else if (id === 25312565) steeple(frame, 7507, 17949, datum, 0.15, 72, 8.4, col)
  else if (id === 203134288) steeple(frame, x, z, datum, 0.1, 64, 6.2, col)
  else if (id === 25312607) {
    const { box } = frame(7626, 17923, 0.15, datum)
    box(0, h + 0.3, 0, 29, 0.8, 83, bronze)
    box(0, h + 7, -31, 0.6, 15, 0.6, 0xc89747)
    box(0, h + 10, -31, 6, 0.55, 0.55, 0xc89747)
    for (let i = -4; i <= 4; i++) box(0, h + 0.8, i * 9, 29.5, 0.42, 0.58, trim)
  } else if (id === -1832945) {
    const { box } = frame(8376, 13520, 0.62, datum)
    box(0, 0.4, 0, 72, 1, 107, 0x579850)
    for (let j = -5; j <= 5; j++) box(0, 0.92, j * 9.5, 69, 0.03, 9.5, j % 2 ? 0x508948 : 0x619f56)
  } else if (id === -2071021 || id === -3727101) {
    const { box } = frame(front.cx, front.cz, front.a, datum)
    box(0, h + 2, -4, 7, 6, 7, col, 'brick')
    box(0, h + 8, -4, 8, 8, 8, lead, 'spire')
  } else if (!features.has(id) && front.w > 6) {
    const { pt } = frame(front.cx, front.cz, front.a, datum)
    steeple(frame, ...pt(0, -2.7), datum, front.a, 19, 4.2, col)
  }
}
export function facade(box, id, w, h, col) {
  if (heritage.has(id) && !gothic(id)) return heritageFront(box, id, w, h, col)
  const arena = id === -1832945,
    modern = id === 25312607 || arena || id === 266185587
  const ruined = id === -11528001
  const n = Math.max(1, Math.round(w / (modern ? 6 : 4)))
  const step = w / n
  for (let i = 0; i < n; i++) {
    const u = step * (i + 0.5) - w / 2
    if (modern) {
      box(u, h * 0.54, 0.1, step * 0.84, h * 0.68, 0.24, arena ? 0x5d99ba : 0x527689, 'glass')
      box(u - step * 0.46, h * 0.5, 0.42, 0.45, h, 1, arena ? 0xf3f5eb : trim)
      box(u, h * 0.89, 0.35, step, 0.7, 0.85, arena ? 0x398cc9 : bronze)
    } else {
      box(u - step * 0.44, h * 0.47, 0.38, 0.62, h * 0.94, 1.4, col)
      box(u - step * 0.44, h * 0.94, 0.35, 0.77, 0.45, 1.5, trim)
      if (ruined) continue
      box(u, h * 0.51, 0.09, step * 0.56, h * 0.56, 0.2, 0x354860, 'glass')
      for (const k of [-1, 0, 1]) box(u + k * step * 0.22, h * 0.51, 0.22, 0.11, h * 0.58, 0.19, trim)
      for (const k of [-1, 1])
        box(u + k * step * 0.135, h * 0.79, 0.26, 0.15, step * 0.38, 0.22, trim, 'box', 0, k * 0.8)
    }
  }
  box(0, h, 0.12, w, 0.47, 0.54, modern ? bronze : trim)
}
