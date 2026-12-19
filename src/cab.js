import { duration } from './journey.js'
import { fuelColour, litres } from './fuel.js'
import {
  condition,
  conditionColour,
  enforcementDamage,
  serviceInterval,
  unroadworthy,
} from './maintenance.js'
import { pivots, windscreen } from './rain.js'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { canvas, texture, noise, tau, clamp } from './art.js'
import { gradient, instruction, mapDraw } from './nav.js'

function display(width, height) {
  const image = canvas(width, height, () => {})
  const tex = texture(image)
  tex.generateMipmaps = false
  tex.minFilter = T.LinearFilter
  return { g: image.getContext('2d'), tex, mat: new T.MeshBasicMaterial({ map: tex }) }
}
function legend(g, s, x, y, size, colour = '#eff3ec') {
  g.font = 'bold ' + size + 'px Barlow, sans-serif'
  g.fillStyle = colour
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(s, x, y)
}
function round(g, x, y, r, fill) {
  g.fillStyle = fill
  g.beginPath()
  g.arc(x, y, r, 0, tau)
  g.fill()
}
function gauge(g, x, y, r, value, max, step, caption, red) {
  g.save()
  g.translate(x, y)
  g.scale(r / 100, r / 100)
  const chrome = g.createLinearGradient(0, -100, 0, 100)
  ;['#d9dadd', '#696668', '#353637', '#a39d90', '#343232'].forEach((c, i) =>
    chrome.addColorStop(i / 4, c),
  )
  round(g, 0, 0, 100, chrome)
  round(g, 0, 0, 95, '#070909')
  const face = g.createRadialGradient(0, 14, 0, 0, 0, 94)
  face.addColorStop(0, '#252628')
  face.addColorStop(0.8, '#101215')
  face.addColorStop(1, '#020304')
  round(g, 0, 0, 91, face)
  const base = Math.PI * 0.74,
    range = Math.PI * 1.52
  for (let i = 0; i <= (max / step) * 5; i++) {
    const a = base + (((i / 5) * step) / max) * range,
      s = Math.sin(a),
      c = Math.cos(a),
      major = i % 5 === 0
    const col = (i / 5) * step >= red ? '#ff5e35' : '#fff3d6'
    g.strokeStyle = col
    g.lineWidth = major ? 3 : 1.1
    g.beginPath()
    g.moveTo(c * 86, s * 86)
    g.lineTo(c * (major ? 73 : 80), s * (major ? 73 : 80))
    g.stroke()
    if (major) legend(g, String((i / 5) * step), 58 * c, 58 * s, r < 100 ? 20 : 15, col)
  }
  legend(g, caption, 0, 37, r < 100 ? 19 : 13, '#e3e3db')
  g.rotate(base + range * clamp(value / max, 0, 1))
  g.fillStyle = '#ff5235'
  g.shadowColor = '#fc562e'
  g.shadowBlur = 6
  g.beginPath()
  g.moveTo(84, 0)
  g.lineTo(-17, -3)
  g.lineTo(-17, 3)
  g.fill()
  g.shadowBlur = 0
  round(g, 0, 0, 11, chrome)
  round(g, 0, 0, 8, '#292a2c')
  g.restore()
}
function cluster(screen, { p, weather, job }) {
  const { g } = screen
  g.fillStyle = '#080a0b'
  g.fillRect(0, 0, 1080, 430)
  const mph = Math.abs(p.v) * 2.23694
  gauge(g, 303, 242, 151, mph, 60, 10, 'MPH', 50)
  gauge(g, 777, 242, 151, p.rpm / 100, 30, 5, '×100 RPM', 23)
  const colour = fuelColour(p.fuel, job.clock)
  gauge(g, 84, 148, 71, p.fuel, 100, 50, 'FUEL', 101)
  gauge(g, 84, 308, 71, 84, 120, 30, '°C', 110)
  gauge(g, 996, 148, 71, 8.3, 12, 3, 'BAR', 11)
  gauge(g, 996, 308, 71, 13.9, 18, 6, 'V', 16)
  const minutes = weather.minutes
  g.fillStyle = '#33424c'
  g.fillRect(423, 29, 234, 125)
  g.fillStyle = '#101c24'
  g.fillRect(427, 33, 226, 117)
  legend(
    g,
    String(Math.floor(minutes / 60) % 24).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0'),
    492,
    65,
    36,
  )
  legend(g, p.limit + ' mph', 600, 65, 28, mph > p.limit + 0.5 ? '#ff5757' : '#ffbc59')
  if (unroadworthy(p)) legend(g, 'UNROADWORTHY', 540, 119, 26, '#ff5757')
  else if ((p.vehicleDamage ?? 0) >= enforcementDamage)
    legend(g, 'REPAIR REQUIRED', 540, 119, 25, '#ff5757')
  else if ((p.serviceKm ?? 0) >= serviceInterval) legend(g, 'SERVICE DUE', 540, 119, 29, '#ffbc59')
  else if (p.gripLimited || p.unstable)
    legend(g, p.unstable ? 'SLOW DOWN' : 'LOW GRIP', 540, 119, 33, '#ffbc59')
  else {
    legend(g, (p.metres / 1000).toFixed(1) + ' km', 489, 119, 29)
    legend(g, gradient(p.grade), 596, 119, 31, '#97daff')
  }
  legend(g, Math.round(mph), 540, 222, 91)
  legend(g, 'MPH', 540, 276, 28, '#e2ded0')
  legend(g, p.park ? 'P' : p.gear < 0 ? 'R' : 'A' + p.gear, 607, 273, 36, '#ffd891')
  legend(g, p.lights ? '◉' : '', 476, 273, 40, '#69c4fc')
  g.fillStyle = '#142029'
  g.fillRect(430, 299, 220, 58)
  legend(g, 'DIESEL', 478, 325, 24, colour)
  legend(g, litres(p.fuel), 586, 325, 41, colour)
  g.fillStyle = colour
  g.fillRect(430, 351, p.fuel * 2.2, 6)
  const health = conditionColour(p)
  g.fillStyle = '#142029'
  g.fillRect(430, 366, 220, 49)
  legend(g, 'LORRY', 478, 387, 24, health)
  legend(g, Math.round(condition(p)) + '%', 586, 387, 31, health)
  g.fillStyle = health
  g.fillRect(430, 406, condition(p) * 2.2, 6)
  for (const k of [-1, 1])
    legend(g, k === 1 ? '➜' : '⬅', 540 + k * 211, 49, 55, p.blink === k ? '#59ff76' : '#22302a')
  screen.tex.needsUpdate = true
}
function navigation(screen, state) {
  const { g } = screen,
    { p, nav, yards, job } = state
  g.save()
  g.scale(2, 2)
  g.fillStyle = '#080f15'
  g.fillRect(0, 0, 394, 260)
  g.save()
  g.translate(0, 52)
  mapDraw(g, 394, 168, p, nav, yards, job, false, null, {
    buildings: state.world.buildings,
    corridors: state.world.corridors,
  })
  g.restore()
  const [arrow, name, dist] = instruction(p, nav, job)
  const symbol = {
    ArrowUp: '↑',
    CornerUpLeft: '↰',
    CornerUpRight: '↱',
    CornerDownLeft: '↶',
    MapPin: '◎',
  }[arrow]
  legend(g, symbol, 25, 26, 37, '#ffcc36')
  legend(g, dist, 100, 27, 24, '#ffcc36')
  legend(g, name, 274, 27, name.length > 16 ? 20 : 24)
  if (nav.seconds != null) {
    g.save()
    g.beginPath()
    g.rect(6, 220, 241, 40)
    g.clip()
    legend(g, nav.road, 126, 239, nav.road.length > 18 ? 17 : 21)
    g.restore()
    legend(g, '~' + duration(nav.seconds), 319, 239, 23, '#ffcc36')
  } else legend(g, nav.road, 197, 239, 23)
  g.restore()
  screen.tex.needsUpdate = true
}

export function createCab() {
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(66, 1, 0.025, 5)
  const instruments = display(1080, 430),
    sat = display(788, 520)
  const trim = noise(222, 43),
    leather = noise(217, 65)
  trim.repeat.set(3, 2)
  leather.repeat.set(10, 1)
  const surface = (c, map = null, shine = 15, specular = 0x242322) =>
    new T.MeshPhongMaterial({ color: c, map, shininess: shine, specular })
  const black = surface(0x121316),
    rubber = surface(0x191a1a, trim, 9, 0x121112),
    dash = surface(0x353638, trim, 16, 0x1d1e20),
    mid = surface(0x535353, trim),
    alu = surface(0x94969a, null, 62, 0x898984),
    bronze = surface(0x956943, null, 45),
    hide = surface(0x232121, leather, 25, 0x3d3937)
  const light = new T.DirectionalLight(0xffebce, 2.05)
  light.position.set(-2, 4, -1.1)
  const fill = new T.HemisphereLight(0xd8e6ff, 0xb1a295, 1.41)
  scene.add(light, fill)
  const back = new T.DirectionalLight(0xfff6ed, 0.59)
  back.position.set(2, 0.8, 3)
  scene.add(back)
  function group(parent, x, y, z, rx = 0, ry = 0) {
    const o = new T.Group()
    parent.add(o)
    o.position.set(x, y, z)
    o.rotation.set(rx, ry, 0, 'YXZ')
    return o
  }
  function mesh(parent, geo, material, x, y, z, rx = 0, ry = 0, rz = 0) {
    const o = new T.Mesh(geo, material)
    parent.add(o)
    o.position.set(x, y, z)
    o.rotation.set(rx, ry, rz, 'YXZ')
    return o
  }
  const box = (parent, x, y, z, w, h, d, m, r = 0, rx = 0, ry = 0, rz = 0) =>
    mesh(
      parent,
      r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      m,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    )
  const panel = (parent, x, y, z, w, h, m) => mesh(parent, new T.PlaneGeometry(w, h), m, x, y, z)
  const label = (s, bg = '#17191b', fg = '#eddab6', font = 'bold 55px Barlow') => {
    const img = texture(
      canvas(384, 92, (g) => {
        g.fillStyle = bg
        g.fillRect(0, 0, 384, 92)
        g.font = font
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillStyle = fg
        g.fillText(s, 192, 45, 355)
      }),
    )
    return new T.MeshBasicMaterial({ map: img })
  }
  // Geometry in metres relative to the driver's eyes. The interior stays fixed when the head turns.
  box(scene, -0.584, -0.937, -0.11, 2.39, 0.13, 2.3, rubber)
  box(scene, -0.584, 0.589, -0.08, 2.41, 0.11, 2.38, mid, 0.03)
  box(scene, -0.584, 0.47, -0.853, 2.4, 0.19, 0.46, rubber, 0.045)
  box(scene, -0.58, 0.388, -0.966, 2.32, 0.052, 0.125, dash, 0.021)
  box(scene, -0.58, -0.04, 0.824, 2.34, 1.52, 0.12, dash, 0.04)
  for (const [x, m] of [
    [-1.71, -1],
    [0.54, 1],
  ]) {
    const door = group(scene, x, 0, -0.1, 0, (-m * Math.PI) / 2)
    box(door, 0, -0.646, 0, 1.94, 0.582, 0.13, dash, 0.044)
    box(door, 0.1, -0.386, 0.04, 1.75, 0.095, 0.104, rubber, 0.025)
    box(door, 0, -0.494, 0.075, 1.28, 0.015, 0.026, alu, 0.004)
    box(door, 0.02, -0.638, 0.124, 0.848, 0.115, 0.169, rubber, 0.042)
    box(door, -m * 0.255, -0.559, 0.108, 0.224, 0.081, 0.055, black, 0.019)
    box(door, -m * 0.255, -0.54, 0.143, 0.161, 0.027, 0.025, alu, 0.011)
    for (let i = 0; i < 4; i++)
      box(door, -m * 0.28 + i * 0.046, -0.579, 0.154, 0.031, 0.024, 0.059, black, 0.005)
    box(door, 0, 0.44, 0, 2, 0.159, 0.133, dash, 0.018)
    box(door, 0.619 * m, 0, 0, 0.382, 1.03, 0.129, mid, 0.039)
    box(door, 0.422 * m, 0, 0, 0.043, 0.866, 0.12, rubber)

    box(scene, x, 0.03, -0.97, 0.132, 1.15, 0.153, black, 0.032, -0.135)
    box(scene, x - m * 0.02, 0.03, -0.956, 0.108, 1.15, 0.153, mid, 0.042, -0.135)
    box(scene, x - m * 0.072, 0.03, -0.953, 0.023, 1.15, 0.122, rubber, 0.011, -0.135)
    box(scene, x - m * 0.072, -0.054, -0.819, 0.033, 0.522, 0.045, rubber, 0.016, -0.16)
    for (const y of [-0.292, 0.171])
      box(scene, x - m * 0.072, y, -0.87 - y * 0.14, 0.04, 0.044, 0.127, rubber, 0.015)
  }
  // Passenger seat, head restraint, centre storage and cup holders.
  for (const x of [-1.206, 0]) {
    box(scene, x, -0.699, 0.009, 0.604, 0.2, 0.592, rubber, 0.07)
    box(scene, x, -0.355, 0.298, 0.61, 0.823, 0.156, rubber, 0.076, 0.105)
    box(scene, x, -0.33, 0.21, 0.487, 0.66, 0.068, dash, 0.029, 0.105)
    box(scene, x, 0.053, 0.301, 0.408, 0.24, 0.163, rubber, 0.072)
    for (const k of [-1, 1])
      box(scene, x + k * 0.266, -0.365, 0.172, 0.099, 0.661, 0.166, hide, 0.044, 0.119)
  }
  box(scene, -0.632, -0.75, 0.03, 0.526, 0.36, 0.8, rubber, 0.052)
  box(scene, -0.632, -0.559, 0.141, 0.485, 0.084, 0.518, hide, 0.032)
  for (const u of [-0.77, -0.547]) {
    mesh(scene, new T.CylinderGeometry(0.076, 0.076, 0.026, 32), black, u, -0.564, -0.213)
    mesh(scene, new T.TorusGeometry(0.075, 0.006, 8, 42), alu, u, -0.55, -0.213, Math.PI / 2)
  }
  box(scene, -0.585, -0.588, -0.897, 2.29, 0.67, 0.45, dash, 0.056)
  box(scene, -0.59, -0.26, -0.892, 2.263, 0.075, 0.485, dash, 0.033)
  for (const [x, w] of [
    [-1.247, 0.924],
    [0.365, 0.298],
  ]) {
    box(scene, x, -0.307, -0.656, w, 0.022, 0.033, alu, 0.006)
    box(scene, x, -0.324, -0.655, w, 0.008, 0.034, bronze)
  }
  box(scene, -1.21, -0.449, -0.62, 0.731, 0.226, 0.114, rubber, 0.028)
  box(scene, -1.21, -0.415, -0.555, 0.246, 0.026, 0.031, alu, 0.01)
  panel(scene, -1.23, -0.348, -0.555, 0.187, 0.041, label('W E S T W A Y', '#1e2021', '#bfc0c1'))
  const drops = windscreen(scene)
  const arms = pivots.map((x) => {
    const pivot = group(scene, x, -0.231, -1.065)
    box(pivot, -0.329, 0.005, -0.012, 0.566, 0.014, 0.014, rubber, 0.005)
    box(pivot, -0.205, 0.014, 0.002, 0.41, 0.014, 0.014, black, 0.004, 0, 0, -0.042)
    box(pivot, -0.317, 0.009, -0.002, 0.145, 0.027, 0.017, dash, 0.006)
    box(pivot, 0, 0, 0, 0.06, 0.036, 0.034, black, 0.012)
    return pivot
  })
  function vent(parent, x, y, z, w, h) {
    box(parent, x, y, z, w, h, 0.038, mid, 0.012)
    box(parent, x, y, z + 0.013, w - 0.011, h - 0.011, 0.028, black, 0.008)
    for (let i = 0; i < 7; i++)
      box(parent, x, y + (h * (i - 3)) / 8, z + 0.031, w - 0.02, 0.005, 0.013, dash, 0, -0.27)
    box(parent, x, y, z + 0.04, 0.035, 0.008, 0.012, alu, 0.002)
  }
  // Hooded binnacle with a recessed cluster and mechanical bezels.
  const binnacle = group(scene, 0, -0.293, -0.707, -0.21)
  box(binnacle, 0, 0, 0, 0.586, 0.274, 0.205, rubber, 0.052)
  box(binnacle, 0, 0, 0.093, 0.538, 0.228, 0.044, black, 0.022)
  panel(binnacle, 0, 0, 0.116, 0.514, 0.205, instruments.mat)
  box(binnacle, 0, 0.122, 0.079, 0.575, 0.042, 0.194, hide, 0.019)
  for (const k of [-1, 1])
    box(binnacle, k * 0.277, 0.01, 0.086, 0.026, 0.215, 0.127, rubber, 0.012, 0, k * 0.062, k * 0.113)
  const infotainment = group(scene, -0.509, -0.39, -0.612, -0.17, 0.38)
  infotainment.scale.setScalar(0.91)
  box(infotainment, 0, -0.057, -0.063, 0.494, 0.564, 0.206, dash, 0.034)
  box(infotainment, 0, -0.049, 0.036, 0.455, 0.503, 0.025, rubber, 0.012)
  vent(infotainment, 0, 0.144, 0.054, 0.387, 0.073)
  box(infotainment, 0, -0.013, 0.061, 0.349, 0.231, 0.047, alu, 0.014)
  box(infotainment, 0, -0.013, 0.081, 0.342, 0.226, 0.03, black, 0.011)
  panel(infotainment, 0, -0.013, 0.097, 0.31, 0.199, sat.mat)
  for (const k of [-1, 1]) {
    vent(infotainment, k * 0.194, -0.014, 0.059, 0.046, 0.226)
    for (const y of [-0.128, 0.094])
      mesh(
        infotainment,
        new T.CylinderGeometry(0.015, 0.015, 0.022, 18),
        rubber,
        k * 0.169,
        y,
        0.098,
        Math.PI / 2,
      )
  }
  const symbols = ['◀', 'A/C', '☼', '△', '▧', '❄', '▶']
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.058
    box(infotainment, x, -0.174, 0.066, 0.053, 0.046, 0.033, i === 3 ? surface(0x92271d) : black, 0.008)
    panel(
      infotainment,
      x,
      -0.173,
      0.084,
      0.046,
      0.026,
      label(symbols[i], i === 3 ? '#831c14' : '#141517', '#eee', 'bold 73px Arial'),
    )
  }
  for (let k = -1; k <= 1; k++) {
    mesh(
      infotainment,
      new T.CylinderGeometry(0.043, 0.043, 0.036, 40),
      alu,
      k * 0.137,
      -0.251,
      0.065,
      Math.PI / 2,
    )
    mesh(
      infotainment,
      new T.CylinderGeometry(0.039, 0.039, 0.039, 40),
      rubber,
      k * 0.137,
      -0.251,
      0.074,
      Math.PI / 2,
    )
    box(infotainment, k * 0.137, -0.226, 0.096, 0.005, 0.019, 0.003, alu)
  }
  vent(scene, 0.382, -0.326, -0.623, 0.133, 0.15)
  box(scene, 0.379, -0.483, -0.656, 0.186, 0.139, 0.134, rubber, 0.01)
  mesh(scene, new T.CylinderGeometry(0.041, 0.041, 0.041, 28), alu, 0.382, -0.477, -0.578, Math.PI / 2)
  mesh(scene, new T.CylinderGeometry(0.036, 0.036, 0.052, 28), black, 0.382, -0.477, -0.574, Math.PI / 2)
  box(scene, 0.382, -0.477, -0.536, 0.018, 0.065, 0.025, dash, 0.006, 0, 0, 0.53)
  // Tilted wheel, column stalks, stitching and thumb controls.
  const column = group(scene, 0, -0.363, -0.456, -0.5)
  box(column, 0, 0, -0.122, 0.154, 0.17, 0.266, black, 0.028)
  for (const k of [-1, 1]) {
    box(column, 0.179 * k, 0.043, -0.087, 0.24, 0.024, 0.027, black, 0.009, 0, 0, k * 0.13)
    box(column, 0.288 * k, 0.058, -0.087, 0.096, 0.041, 0.043, rubber, 0.011, 0, 0, k * 0.13)
    panel(column, 0.29 * k, 0.06, -0.063, 0.072, 0.023, label(k < 0 ? '◀  ●  ▶' : '+   −'))
  }
  const wheel = group(column, 0, 0, 0)
  mesh(wheel, new T.TorusGeometry(0.245, 0.023, 20, 112), hide, 0, 0, 0)
  mesh(wheel, new T.TorusGeometry(0.228, 0.00145, 6, 110), bronze, 0, 0, 0.0154)
  for (const k of [-1, 1]) {
    box(wheel, k * 0.148, -0.013, 0, 0.179, 0.089, 0.039, hide, 0.016, 0, 0, k * 0.16)
    box(wheel, k * 0.152, -0.049, 0.017, 0.159, 0.015, 0.02, alu, 0.006, 0, 0, k * 0.19)
    box(wheel, k * 0.166, -0.009, 0.024, 0.081, 0.056, 0.017, black, 0.008)
    for (let i = -1; i <= 1; i++)
      box(wheel, k * 0.166 + i * 0.025, -0.01, 0.035, 0.022, 0.04, 0.012, dash, 0.004)
    panel(
      wheel,
      k * 0.166,
      -0.01,
      0.043,
      0.072,
      0.023,
      label(k === 1 ? '+   ●   −' : '◀  OK  ▶', '#2a2b2d', '#ffefd5', 'bold 74px Arial'),
    )
    box(wheel, k * 0.069, -0.154, 0, 0.043, 0.163, 0.032, alu, 0.012, 0, 0, k * 0.26)
  }
  box(wheel, 0, -0.004, 0.015, 0.249, 0.173, 0.069, hide, 0.032)
  box(wheel, 0, 0.001, 0.053, 0.193, 0.129, 0.02, rubber, 0.01)
  box(wheel, 0, 0.024, 0.067, 0.138, 0.035, 0.013, alu, 0.006)
  panel(
    wheel,
    0,
    0.024,
    0.075,
    0.132,
    0.03,
    label('WESTWAY', '#79271e', '#faf0da', 'italic bold 67px Arial'),
  )
  // Graduated sun strip across the top of the windscreen.
  const tint = texture(
    canvas(4, 128, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0, '#122934bf')
      grad.addColorStop(0.77, '#22506629')
      grad.addColorStop(1, '#22506600')
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
    }),
  )
  panel(
    scene,
    -0.58,
    0.274,
    -1.037,
    2.19,
    0.256,
    new T.MeshBasicMaterial({ map: tint, transparent: true, depthWrite: false }),
  )
  const mirrors = []
  for (const k of [-1, 1]) {
    const rig = group(
      scene,
      k === 1 ? 0.843 : -2.075,
      -0.074,
      k === 1 ? -1.018 : -0.741,
      0,
      k === 1 ? -0.65 : 1.04,
    )
    const target = new T.WebGLRenderTarget(640, 832, { samples: 2 }),
      rear = new T.PerspectiveCamera(88, 640 / 832, 0.29, 790)
    for (const y of [-0.234, 0.232]) box(rig, -0.135 * k, y, -0.09, 0.36, 0.024, 0.031, black, 0.009)
    box(rig, 0, 0, 0, 0.224, 0.503, 0.085, black, 0.041)
    box(rig, 0, 0, 0.036, 0.21, 0.478, 0.031, rubber, 0.014)
    for (const wide of [false, true]) {
      const mat = new T.ShaderMaterial({
        uniforms: {
          view: { value: target.texture },
          framing: {
            value: new T.Vector4(
              ...(wide ? [0.94, 0.415, 0.03, 0.036] : [0.424, 0.517, k === 1 ? 0.333 : 0.243, 0.366]),
            ),
          },
        },
        vertexShader:
          'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec2 v;uniform sampler2D view;uniform vec4 framing;
    void main(){
     vec2 d=abs(v-.5)-.435;if(length(max(d,0.))>.065)discard;
     vec2 uv=vec2(1.-v.x,v.y)*framing.xy+framing.zw;
     gl_FragColor=texture2D(view,uv)*vec4(.82,.87,.89,1.);
     #include <colorspace_fragment>
    }`,
      })
      panel(rig, 0, wide ? -0.157 : 0.072, 0.055, 0.193, wide ? 0.136 : 0.303, mat)
    }
    mirrors.push({ target, rear, k, last: -1, visible: false })
  }
  let last = -1,
    satTime = -1
  // At 60 Hz this updates the displays every other frame, with a small
  // tolerance for the variation in animation-frame timing.
  const displayInterval = 1 / 30 - 0.001
  function render(renderer, exterior, state, yaw, pitch) {
    const { p, job, weather: w } = state
    for (const arm of arms) arm.rotation.z = -w.sweep
    light.intensity = 0.14 + 1.93 * w.day * (1 - w.cloud * 0.81) + w.cabGlow * 0.88
    fill.intensity = 0.39 + 1.04 * w.day
    back.intensity = 0.26 + 0.33 * w.day + w.cabGlow * 0.4
    back.color.set(w.day < 0.25 ? 0xffaf72 : 0xfff6ed)
    sat.mat.color.setScalar(0.64 + 0.36 * w.day)
    drops(renderer, w, p)
    const aspect = innerWidth / innerHeight
    const fov = Math.min(96, Math.max(69, (Math.atan(1.18 / aspect) * 360) / Math.PI))
    if (eye.aspect !== aspect || eye.fov !== fov) {
      eye.fov = fov
      eye.aspect = aspect
      eye.updateProjectionMatrix()
    }
    eye.rotation.set(pitch, -yaw, p.steer * 0.005, 'YXZ')
    eye.position.set(Math.sin(yaw) * 0.082, state.cabBob, -0.045 * (1 - Math.cos(yaw)))
    // Gentle around centre, with the original full travel at lock. Visual only.
    wheel.rotation.z = -8.4 * p.steer * (0.23 + 0.77 * p.steer * p.steer)
    if (job.clock - last > 0.045 || job.clock < last || last < 0) {
      cluster(instruments, state)
      last = job.clock
    }
    if (job.clock - satTime >= displayInterval || job.clock < satTime || satTime < 0) {
      navigation(sat, state)
      satTime = job.clock
    }
    renderer.shadowMap.autoUpdate = false
    for (const mirror of mirrors) {
      const { target, rear, k } = mirror
      const visible = k === 1 ? yaw >= -0.45 : yaw <= -0.24
      const entered = visible && !mirror.visible
      mirror.visible = visible
      if (!visible) continue
      if (
        !entered &&
        mirror.last >= 0 &&
        job.clock >= mirror.last &&
        job.clock - mirror.last < displayInterval
      )
        continue
      const { position, quaternion } = state.chassis
      rear.position
        .set(1.53 * k, 2.55, -3.247 - ((p.d ?? 4.1) - 4.1))
        .applyQuaternion(quaternion)
        .add(position)
      rear.rotation.set(-0.305, Math.PI + 0.282 * k, 0, 'YXZ')
      rear.quaternion.premultiply(quaternion)
      renderer.setRenderTarget(target)
      renderer.render(exterior, rear)
      mirror.last = job.clock
    }
    renderer.setRenderTarget(null)
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(scene, eye)
    renderer.autoClear = true
    renderer.shadowMap.autoUpdate = true
  }
  return { render, eye }
}
