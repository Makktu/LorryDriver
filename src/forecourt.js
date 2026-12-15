import { panel, signTex } from './art.js'
import { price } from './fuel.js'

export function forecourt(scene, site, frame, terrain) {
  const { a, pt, side, r } = site
  const green = 0x007963,
    trim = 0xf8ca42,
    white = 0xe5ebea
  const [x, z] = site.bay
  const top = terrain.height(x, z)
  const { box } = frame(x, z, -a, top)
  box(0, 5.51, 0, 12, 0.48, 17, white)
  box(0, 5.67, 0, 12.12, 0.36, 17.1, green)
  box(0, 5.44, 0, 12.14, 0.1, 17.13, trim)
  for (const dir of [-1, 1]) {
    const [X, Z] = pt(-dir * 8.58, r.w + 8)
    panel(
      scene,
      signTex('HGV   •   DIESEL', '#006451', '#f8ffed'),
      X,
      top + 5.6,
      Z,
      4.65,
      0.48,
      -a + (dir < 0 ? Math.PI : 0),
    )
    box(0, 5.25, dir * 4, 4, 0.08, 0.45, 0xfff9d4, 'glow')
    const [u, v] = pt(dir * 4.4, r.w + 12.4)
    const f = frame(u, v, -a)
    f.box(0, 2.57, 0, 0.46, 5.5, 0.52, white)
    f.obstacle(0, 0, 0.46, 0.52)
  }
  const [u, v] = pt(0, r.w + 12)
  const pump = frame(u, v, -a)
  pump.box(0, 0.08, 0, 1.55, 0.22, 6.2, 0xbec3b9)
  pump.obstacle(0, 0, 1.45, 6)
  for (const j of [-1, 1]) {
    pump.box(0, 1, j * 1.42, 0.77, 1.95, 1.19, white)
    pump.box(0, 0.62, j * 1.42, 0.79, 1.05, 1.21, green)
    pump.box(-side * 0.4, 1.45, j * 1.42, 0.06, 0.4, 0.85, 0x102333)
    pump.box(-side * 0.44, 1.5, j * 1.42, 0.04, 0.16, 0.45, 0x9adfa7, 'glow')
    pump.box(-side * 0.38, 1, j * 2.1, 0.08, 1.42, 0.08, 0x151a1b)
    pump.box(0, 2.07, j * 1.42, 0.91, 0.26, 1.27, trim)
    pump.box(0, 0.65, j * 2.86, 0.16, 1.3, 0.16, trim, 'round')
  }
  const [sx, sz] = pt(12, r.w + 13)
  const sign = frame(sx, sz, -a)
  sign.box(0, 2.9, 0, 0.49, 5.8, 0.42, green)
  sign.obstacle(0, 0, 0.55, 0.5)
  sign.box(0, 4.74, 0, 3.03, 2.3, 0.45, green)
  sign.box(0, 5.94, 0, 3.06, 0.14, 0.5, trim)
  for (const dir of [-1, 1]) {
    const [X, Z] = pt(12 - dir * 0.24, r.w + 13)
    const rot = -a + (dir < 0 ? Math.PI : 0)
    panel(
      scene,
      signTex('DIESEL', '#007963', '#ffffff'),
      X,
      terrain.height(sx, sz) + 5.18,
      Z,
      2.85,
      0.9,
      rot,
    )
    panel(
      scene,
      signTex((price * 100).toFixed(1) + 'p', '#13242b', '#ffdd67'),
      X,
      terrain.height(sx, sz) + 4.16,
      Z,
      2.85,
      0.96,
      rot,
    )
  }
}
