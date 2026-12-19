import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvas, texture } from './art.js'
import { fleetAt, serviceAt } from './bus-services.js'

const liveries = {
  coventry: ['#636f7c', '#444e5e', '#00ade0', 'Coventry'],
  county: ['#f1eee4', '#111e3a', '#075197', 'Stagecoach'],
  hinckley: ['#00bce2', '#009fc8', '#0086a9', 'arriva'],
}
const ink = '#121b25'
// Paint in metres. Each side of the body occupies a strip of a shared atlas.
function livery(fleet) {
  const city = fleet === 'coventry',
    aqua = fleet === 'hinckley'
  const [body, skirt, band, brand] = liveries[fleet]
  const h = city ? 4.38 : 3.23
  const sheet = canvas(2048, 1024, (g) => {
    const rect = (x, y, w, b, col) => {
      g.fillStyle = col
      g.fillRect(x, y, w, b)
    }
    const shape = (col, ...points) => {
      g.beginPath()
      for (const [x, y] of points) g.lineTo(x, y)
      g.closePath()
      g.fillStyle = col
      g.fill()
    }
    const round = (x, y, w, b, r, col) => {
      g.fillStyle = col
      g.beginPath()
      g.roundRect(x, y, w, b, r)
      g.fill()
    }
    const text = (s, x, y, size, w, col = 'white') => {
      g.save()
      g.translate(x, y)
      g.scale(0.01, -0.01)
      g.fillStyle = col
      g.font = 'bold ' + size * 100 + 'px Arial'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(s, 0, 0, w * 100)
      g.restore()
    }
    function pane(x, y, w, b, r = 0.04) {
      const glass = g.createLinearGradient(0, y, 0, y + b)
      for (const [p, c] of [
        [0, '#172130'],
        [0.35, '#212d3c'],
        [0.65, '#39495c'],
        [1, '#6b8090'],
      ])
        glass.addColorStop(p, c)
      round(x, y, w, b, r, glass)
      g.save()
      g.clip()
      shape('#bbdafa17', [x, y + b], [x + 0.52 * w, y + b], [x + 0.19 * w, y], [x - 0.22 * w, y])
      for (let j = 0.3; j < w; j += 0.72) {
        rect(x + j, y, 0.018, b * 0.83, '#bea57e66')
        round(x + j - 0.25, y - 0.06, 0.32, 0.33, 0.065, '#142236a8')
      }
      rect(x, y + b - 0.04, w, 0.023, '#b1cce360')
      g.restore()
    }
    function strip(i, w) {
      const [u, v] = [
        [0, 0],
        [0, 512],
        [1536, 0],
        [1536, 512],
      ][i]
      g.save()
      g.translate(u, v + 512)
      g.scale((i < 2 ? 1536 : 512) / w, -512 / h)
      g.beginPath()
      g.rect(0, 0, w, h)
      g.clip()
      rect(0, 0, w, h, body)
      rect(0, 0, w, 0.78, skirt)
      rect(0, 0.78, w, 0.034, city ? '#a1b1c1' : aqua ? '#98ebf7' : '#e99845')
    }
    for (let side = 0; side < 2; side++) {
      strip(side, 10.5)
      if (side) {
        g.translate(10.5, 0)
        g.scale(-1, 1)
      }
      if (!city && !aqua) {
        shape('#ef6636', [7, 0.8], [10.5, 2.85], [10.5, 0.8])
        shape('#14579b', [7.6, 0.78], [10.5, 2.05], [10.5, 0.78])
      } else shape(band, [1, 0.35], [2.3, 0.35], [4.1, 1.36], [2.8, 1.36])
      for (const x of [2.18, 8.35]) {
        round(x - 0.61, -0.15, 1.22, 1.27, 0.55, '#49515a')
        round(x - 0.56, -0.15, 1.12, 1.23, 0.51, '#10151b')
      }
      for (let j = 2.9; j < 10; j += 1.56) {
        rect(j, 0.41, 0.014, 0.81, '#0f223949')
        rect(j + 0.65, 1.16, 0.15, 0.035, ink)
      }
      for (let j = 0; j < 6; j++) rect(9.25, 0.84 + j * 0.067, 0.91, 0.038, ink)
      rect(0, 1.3, 10.5, city ? 1.14 : 1.55, ink)
      for (let j = 0; j < 8; j++) {
        const x = 0.14 + j * 1.28
        pane(x, 1.365, 1.21, city ? 1 : 1.4)
        rect(x, city ? 2.12 : 2.49, 1.21, 0.035, ink)
      }
      if (city) {
        rect(0, 3.01, 10.5, 1.29, ink)
        for (let j = 0; j < 8; j++) pane(0.14 + j * 1.28, 3.08, 1.21, 1.14)
        rect(0, 2.44, 10.5, 0.57, band)
        shape('#e3eef3', [4, 2.44], [5, 3.01], [10.5, 3.01], [10.5, 2.44])
      } else rect(0, 2.85, 10.5, 0.18, band)
      if (!side) {
        rect(0.29, 0.34, 1.34, city ? 2.05 : 2.51, ink)
        for (const x of [0.36, 0.98]) pane(x, 0.5, 0.55, city ? 1.8 : 2.18)
        rect(0.31, 0.39, 1.3, 0.045, '#ffd345')
      }
      if (side) {
        g.translate(10.5, 0)
        g.scale(-1, 1)
      }
      const mid = side ? 5.15 : 5.36
      text(brand, mid, 1.058, 0.28, 2.7, city || aqua ? 'white' : band)
      if (city) {
        text('ZERO EMISSIONS', side ? 8.42 : 2.07, 2.74, 0.222, 3.1)
        text('COVENTRY   •   ELECTRIC', side ? 3 : 7.25, 2.74, 0.3, 5, ink)
      }
      for (const x of [0.18, 3.01, 7.43, 10.15]) rect(x, 0.56, 0.122, 0.061, '#ffae37')
      g.restore()
    }
    strip(2, 2.5)
    rect(0, 0.84, 2.5, 0.43, city ? body : aqua ? body : band)
    round(0.04, 1.145, 2.42, h - 1.22, [0.35, 0.35, 0.18, 0.18], ink)
    pane(0.102, 1.22, 2.296, city ? 1.21 : 1.35, [0.34, 0.34, 0.11, 0.11])
    if (city) {
      pane(0.105, 3.03, 2.29, 1.19, 0.14)
      rect(0.02, 2.41, 2.46, 0.096, body)
      rect(0.83, 2.41, 0.84, 0.09, band)
      text('zero emissions', 1.25, 2.457, 0.078, 0.7)
    }
    // Right-hand driving position, fare console and grab rail beside the doors.
    round(0.47, 1.45, 0.39, 0.38, 0.09, '#17212c')
    round(0.56, 1.79, 0.212, 0.255, 0.105, '#28313b')
    rect(0.36, 1.36, 0.64, 0.11, '#152532')
    rect(1.57, 1.25, 0.035, 0.96, '#ca5236')
    rect(1.3, 1.25, 0.3, 0.35, '#1b2b38')
    for (let k = 0; k < 2; k++) {
      const x = 0.18 + k * 0.99
      shape('#111622', [x, 1.5], [x + 0.85, 1.32], [x + 0.85, 1.35], [x, 1.53])
      shape('#101621', [x + 0.29, 1.22], [x + 0.44, 1.44], [x + 0.48, 1.44], [x + 0.34, 1.22])
    }
    text(brand, 1.25, 0.984, 0.157, 1.29)
    text(city ? 'E081' : aqua ? '3804' : '39693', 2, 0.995, 0.078, 0.31)
    for (const side of [-1, 1]) {
      g.save()
      g.translate(1.25, 0)
      g.scale(side, 1)
      shape(
        city ? '#333c45' : aqua ? '#0086a9' : '#d9d8d4',
        [0.59, 0.6],
        [0.73, 0.803],
        [1.194, 0.991],
        [1.175, 0.693],
        [1.08, 0.574],
      )
      shape('#eef7fa', [0.6, 0.6], [0.86, 0.55], [1.18, 0.645], [1.18, 0.667], [0.86, 0.57])
      for (const [x, y] of [
        [0.749, 0.688],
        [0.924, 0.758],
        [1.086, 0.833],
      ]) {
        round(x - 0.078, y - 0.078, 0.156, 0.156, 0.078, '#182332')
        round(x - 0.063, y - 0.063, 0.126, 0.126, 0.063, '#abbcc6')
      }
      g.restore()
    }
    if (aqua) {
      for (let i = 0; i < 3; i++)
        shape(
          '#283749',
          [0.81 + i * 0.3, 0.792],
          [1.08 + i * 0.3, 0.792],
          [1.025 + i * 0.3, 0.692],
          [0.9 + i * 0.3, 0.692],
        )
    }
    round(0.635, 0.505, 1.23, 0.155, 0.045, ink)
    rect(0.89, 0.385, 0.72, 0.145, '#edf1f2')
    text(city ? 'LG72 EEN' : aqua ? 'TUJ 7935' : 'KX08 LVO', 1.25, 0.457, 0.13, 0.67, ink)
    g.restore()
    strip(3, 2.5)
    round(0.07, 1.57, 2.36, h - 1.69, 0.16, ink)
    pane(0.13, 1.64, 2.24, city ? 0.74 : 0.82)
    if (city) pane(0.13, 3.04, 2.24, 1.14)
    rect(0, 1.25, 2.5, 0.32, band)
    text(brand, 1.25, 1.415, 0.195, 1.78)
    for (let j = 0; j < 5; j++) rect(0.57, 0.79 + j * 0.083, 1.35, 0.045, ink)
    for (const x of [0.12, 2.12]) round(x, 0.55, 0.26, 0.71, 0.078, '#8c2628')
    rect(0.896, 0.507, 0.708, 0.153, '#ffca42')
    text(city ? 'LG72 EEN' : aqua ? 'TUJ 7935' : 'KX08 LVO', 1.25, 0.584, 0.132, 0.67, ink)
    g.restore()
  })
  // Bend each corner through two quarter arcs, preserving the flat sign faces.
  const positions = [],
    uv = [],
    indices = []
  for (let side = 0; side < 4; side++) {
    const width = side < 2 ? 10.5 : 2.5,
      R = city ? 0.255 : 0.21
    const offset = positions.length / 3
    const levels = [
      [0.34, 0.065],
      [0.58, 0],
      [1.16, 0],
      [2.4, 0.038],
      [h - 0.2, 0.115],
      [h, 0.195],
    ]
    const nLevels = levels.length
    for (let j = 0; j < 10; j++) {
      const end = j < 5 ? -1 : 1,
        angle = ((j < 5 ? 4 - j : j - 5) * Math.PI) / 16
      const along = end * (width / 2 - R + R * Math.sin(angle)),
        out = (side < 2 ? 1.25 : 5.25) - R * (1 - Math.cos(angle))
      for (const [y, inset] of levels) {
        const z = side < 2 ? (side ? -along : along) : side === 2 ? -out : out
        positions.push(
          side < 2 ? (side ? out : -out) : side === 2 ? -along : along,
          y,
          z + (z < -4.7 ? inset : 0),
        )
        uv.push(
          (side < 2 ? 0 : 0.75) + (along / width + 0.5) * (side < 2 ? 0.75 : 0.25),
          (side % 2 ? 0 : 0.5) + (y / h) * 0.5,
        )
      }
      if (j)
        for (let i = 0; i < nLevels - 1; i++) {
          const n = offset + j * nLevels + i
          indices.push(n - nLevels, n, n + 1, n - nLevels, n + 1, n + 1 - nLevels)
        }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(
    geo,
    new T.MeshPhongMaterial({ map: texture(sheet), shininess: 45, specular: 0x33383e }),
  )
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

function fittings(fleet, builders, finish) {
  const city = fleet === 'coventry',
    h = city ? 4.38 : 3.23
  const g = new T.Group(),
    { box, soft, wheel } = builders(g)
  const dark = 0x141c23,
    metal = 0x9aa5ad
  soft(
    0,
    h - 0.04,
    0.103,
    2.49,
    0.15,
    10.23,
    city ? 0x888f96 : fleet === 'county' ? 0xedede8 : 0x00bbde,
    0.07,
  )
  soft(0, h + 0.087, 1.64, 1.76, 0.18, 3.15, 0xd2d6d9, 0.08)
  box(0, 0.42, 0, 2.31, 0.21, 10.34, dark)
  for (const k of [-1, 1]) {
    for (const z of [-3.07, 3.1]) {
      wheel(k * 1.188, 0.492, z, 0.49, 0.21, 0x111517)
      wheel(k * 1.299, 0.492, z, 0.315, 0.025, metal)
      wheel(k * 1.316, 0.492, z, 0.23, 0.017, 0x37414d)
      wheel(k * 1.331, 0.492, z, 0.122, 0.028, metal)
      for (let j = 0; j < 8; j++)
        wheel(
          k * 1.332,
          0.492 + Math.sin((j * Math.PI) / 4) * 0.259,
          z + Math.cos((j * Math.PI) / 4) * 0.259,
          0.028,
          0.014,
          0x27313a,
        )
    }
    box(k * 1.284, 2.54, -5.03, 0.46, 0.052, 0.096, dark)
    soft(k * 1.455, 2.31, -5.04, 0.166, 0.394, 0.148, city ? dark : 0xf8bc1e, 0.043)
    box(k * 1.455, 2.31, -4.962, 0.128, 0.343, 0.022, metal)
    box(k * 0.94, h - 0.12, 5.252, 0.16, 0.058, 0.025, 0xf34120)
    if (city) {
      box(k * 1.16, h + 0.14, -2.9, 0.048, 0.05, 3.13, metal)
      for (const j of [-1, 1]) box(k * 1.16, h + 0.076, -2.9 + 1.52 * j, 0.05, 0.16, 0.06, metal)
    }
  }
  return finish(g)
}
function displays(city) {
  const parts = []
  for (const [x, y, z, w, h, a, num] of [
    [0, city ? 2.765 : 2.865, city ? -5.218 : -5.19, 2.06, 0.48, Math.PI, false],
    [-1.256, city ? 2.14 : 2.52, -2.35, 1.78, 0.366, -Math.PI / 2, false],
    [0, city ? 2.71 : 2.774, 5.26, 0.715, 0.457, 0, true],
  ]) {
    const plane = new T.PlaneGeometry(w, h)
    const uv = plane.attributes.uv
    for (let i = 0; i < 4; i++) uv.setX(i, num ? 0.708 + uv.getX(i) * 0.292 : uv.getX(i))
    parts.push(plane.rotateY(a).translate(x, y, z))
  }
  return mergeGeometries(parts)
}

function writeSign(g, { dest, number, via, fleet }) {
  const col = fleet === 'county' ? '#ffae38' : '#fff6da'
  g.fillStyle = '#101418'
  g.fillRect(0, 0, 512, 120)
  g.fillStyle = col
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = 'bold 58px Arial'
  g.fillText(dest, 185, 43, 336)
  g.font = 'bold 28px Arial'
  g.fillText('via ' + via, 185, 91, 333)
  g.font = 'bold 94px Arial'
  g.fillText(number, 437, 61, 133)
  g.fillStyle = '#0003'
  for (let j = 0; j < 120; j += 4) g.fillRect(0, j, 512, 1)
  for (let i = 0; i < 512; i += 4) g.fillRect(i, 0, 1, 120)
}

// Shared static meshes per fleet and one reusable sign texture per AI slot.
// Recycled vehicles are assigned a service when they enter the visible area.
export function busModels(builders, finish, lightScene = () => {}) {
  const models = new Map()
  const boards = [displays(false), displays(true)]
  return (root) => {
    const sign = canvas(512, 120, () => {})
    const map = texture(sign)
    const board = new T.Mesh(boards[0], new T.MeshBasicMaterial({ map }))
    root.add(board)
    let model, service, lane, x, z
    return (c) => {
      if (c.idle) {
        lane = null
        return
      }
      const moved = (x - c.x) ** 2 + (z - c.z) ** 2
      if (service && lane === c.lane && moved < 4 ** 2) return
      x = c.x
      z = c.z
      const fleet = fleetAt(x, z)
      if (service?.fleet === fleet && lane === c.lane && moved < 300 ** 2) return
      if (fleet !== service?.fleet) {
        if (!models.has(fleet)) {
          const body = new T.Group()
          body.add(livery(fleet), fittings(fleet, builders, finish))
          lightScene(body)
          models.set(fleet, body)
        }
        if (model) root.remove(model)
        model = models.get(fleet).clone()
        root.add(model)
        board.geometry = boards[+(fleet === 'coventry')]
      }
      lane = c.lane
      service = serviceAt(c, fleet)
      writeSign(sign.getContext('2d'), service)
      map.needsUpdate = true
    }
  }
}
