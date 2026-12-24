import { rng } from './art.js'

// Same frontage as Remembrance Goods. Positive depth runs away from the kerb.
export const site = { x: 10648.39, z: 20119.09, a: -0.337735 }
export function parkingSite(owns, yards) {
  if (!owns(site.x, site.z) || yards.some((y) => y.name === 'Remembrance Goods')) return
  const c = Math.cos(site.a),
    s = Math.sin(site.a)
  return (u, d) => [site.x + c * u - s * d, site.z - s * u - c * d]
}
export function driveway(x, z) {
  const u = (x - site.x) * Math.cos(site.a) - (z - site.z) * Math.sin(site.a)
  const d = -(x - site.x) * Math.sin(site.a) - (z - site.z) * Math.cos(site.a)
  return u > 14 && u < 21 && d > 3.6 && d < 4.6
}
export function parkingGround(pt, patch) {
  patch(pt, -28, 22, 4.45, 8.9, true)
  patch(pt, -25, 22, 8.83, 38, false)
  patch(pt, 14, 21, 4.14, 9.2, false)
}

const black = 0x232930,
  steel = 0x565f62,
  red = 0xbd2732,
  cream = 0xeee8d9
function parked({ box, obstacle }, colour, estate) {
  const glass = 0x293844
  box(0, 0.582, 0, 1.81, 0.65, 4.16, colour)
  box(0, 0.79, 0.23, 1.78, 0.29, 3.69, colour)
  box(0, 0.37, 0, 1.84, 0.15, 4.23, black)
  const rear = estate ? -1.79 : -1.32
  box(0, 1.14, (rear + 0.75) / 2, 1.66, 0.55, 0.75 - rear, glass)
  box(0, 1.16, 0.908, 1.65, 0.08, 0.81, glass, 'box', 0.775)
  box(0, 1.16, rear - 0.102, 1.65, 0.08, 0.73, glass, 'box', estate ? -0.99 : -0.78)
  box(0, 1.47, (rear + 0.69) / 2, 1.66, 0.116, 0.82 - rear, colour)
  for (const k of [-1, 1]) {
    box(0.817 * k, 1.15, -0.43, 0.066, 0.6, 0.09, black)
    box(0.817 * k, 1.15, rear, 0.084, 0.62, 0.157, colour)
    box(0.826 * k, 1.16, 0.904, 0.071, 0.081, 0.804, colour, 'box', 0.775)
    box(0.98 * k, 1.01, 1, 0.18, 0.13, 0.19, colour)
    for (const j of [-1, 1]) {
      box(0.875 * k, 0.31, 1.35 * j, 0.693, 0.209, 0.693, black, 'round', 0, Math.PI / 2)
      box(0.982 * k, 0.31, 1.35 * j, 0.423, 0.023, 0.423, 0x9aa1a2, 'round', 0, Math.PI / 2)
      box(0.66 * k, 0.754, j * 2.094, 0.428, 0.182, 0.072, j > 0 ? cream : red)
    }
    box(0, 0.534, 2.103 * k, 0.53, 0.136, 0.052, k > 0 ? cream : 0xf7bc39)
  }
  box(0, 0.77, 2.103, 0.72, 0.177, 0.051, black)
  obstacle(0, 0, 1.84, 4.2)
}

function shelter({ box, obstacle }) {
  box(0, 2.49, 0, 5.45, 0.153, 1.92, steel)
  box(0, 2.565, 0, 5.29, 0.078, 1.71, 0xb1b7b2)
  for (const u of [-2.55, -0.78, 0.78, 2.55]) box(u, 1.15, -0.69, 0.083, 2.58, 0.1, black)
  box(0, 1.26, -0.7, 5.12, 2.19, 0.044, 0xa4b8ba, 'shelterGlass')
  box(0, 0.92, -0.66, 5.13, 0.079, 0.032, red)
  box(0, 1.4, -0.615, 1.49, 1.94, 0.106, steel)
  box(0, 1.4, -0.54, 1.32, 1.75, 0.061, 0xaa2334)
  box(0, 1.91, -0.49, 1.1, 0.077, 0.047, cream)
  for (let i = 0; i < 6; i++) box(0, 1.68 - i * 0.14, -0.49, 0.91, 0.04, 0.046, cream)
  for (const k of [-1, 1]) {
    box(k * 2.55, 1.18, 0.54, 0.098, 2.56, 0.102, black)
    box(k * 2.55, 1.27, -0.09, 0.042, 2.19, 1.19, 0x91a4ad, 'shelterGlass')
    box(k * 2.55, 0.923, -0.09, 0.06, 0.077, 1.27, red)
    box(k * 1.68, 0.47, -0.345, 1.63, 0.1, 0.42, black)
    for (const u of [1.01, 1.68, 2.36]) box(k * u, 0.56, -0.34, 0.057, 0.172, 0.43, red)
  }
  obstacle(0, 0, 5.2, 1.52)
  box(-3.12, 0.42, 0.014, 0.59, 1.04, 0.59, black, 'round')
  box(-3.12, 0.75, 0.014, 0.61, 0.036, 0.61, 0xc7984b, 'round')
  obstacle(-3.12, 0, 0.59, 0.59)
  box(2.61, 1.63, -0.68, 0.067, 3.46, 0.067, steel)
  box(2.61, 3.07, -0.68, 0.56, 0.754, 0.091, cream)
  box(2.61, 3.2, -0.621, 0.54, 0.241, 0.034, red)
}

export function carPark(frame, pt) {
  const at = (u, d, reverse = false) => frame(...pt(u, d), site.a + (reverse ? Math.PI : 0))
  const rand = rng(804)
  const colours = [0xae2727, 0xb7bbbd, 0x414749, 0xe6e2d9, 0x22324a, 0xc5b9a1, 0x34869a]
  for (const depth of [11.6, 23.55, 35]) {
    for (let i = 0; i <= 14; i++) {
      const x = -24 + i * 2.69
      // Short pieces follow the fall of the asphalt.
      for (const off of [-1.25, 1.25])
        at(x, depth + off).box(0, 0.015, 0, 0.084, 0.025, 2.5, cream, 'path')
      if (i < 14 && rand() < 0.54)
        parked(
          at(x + 1.345, depth, rand() < 0.47),
          colours[Math.floor(rand() * colours.length)],
          rand() < 0.46,
        )
    }
  }
  for (const x of [-16, 7]) {
    shelter(at(x, 7.025))
    for (let i = -5; i <= 5; i++) {
      at(x + i * 1.45, 3.78).box(0, 0.021, 0, 1.46, 0.014, 0.12, 0xf4c441, 'path')
      at(x + i * 1.45, 1.24).box(0, 0.021, 0, 0.77, 0.014, 0.092, 0xf4c441, 'path')
    }
  }
  for (let i = 0; i < 12; i++) {
    const b = at(-23 + i * 3.9, 38.4)
    b.box(0, 0.46, 0, 3.93, 1.15, 0.53, 0x46632d, 'hedge')
    b.obstacle(0, 0, 3.9, 0.53)
  }
}
