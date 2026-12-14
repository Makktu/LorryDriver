import {
  nearest,
  along,
  roads,
  distance,
  wrap,
  district,
  localGreen,
  green,
  localRoads,
  width,
  height,
} from './map.js'
import { clamp, tau } from './art.js'
export const gold = '#ffd14d'
export const formatDist = (d) =>
  d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / (d > 35 ? 5 : 1)) * (d > 35 ? 5 : 1) + ' m'
export function instruction(p, nav, job) {
  const t = nav.turn
  if (job.target.inside(p.x, p.z) || nav.dist < 30)
    return ['MapPin', 'Loading bay', formatDist(distance(job.target.bay, [p.x, p.z]))]
  const next = nav.line.find(([x, z]) => Math.hypot(x - p.x, z - p.z) > 10)
  if (next && Math.abs(wrap(Math.atan2(next[0] - p.x, p.z - next[1]) - p.a)) > 2.28)
    return ['CornerDownLeft', 'Turn around', 'When clear']
  return [
    Math.abs(t.a) < 0.28 ? 'ArrowUp' : t.a < 0 ? 'CornerUpLeft' : 'CornerUpRight',
    t.name,
    formatDist(t.d),
  ]
}
export function fitCanvas(canvas, w, h) {
  const k = Math.min(devicePixelRatio, 2)
  if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) {
    canvas.width = Math.round(w * k)
    canvas.height = Math.round(h * k)
  }
  const g = canvas.getContext('2d')
  g.setTransform(k, 0, 0, k, 0, 0)
  return g
}
export const mapScale = (w, h) => Math.min(w / (width + 80), h / (height + 90))
export function mapDraw(g, w, h, p, nav, yards, job, big = false, preview = null, view = {}) {
  g.save()
  g.beginPath()
  g.rect(0, 0, w, h)
  g.clip()
  g.fillStyle = '#202b37'
  g.fillRect(0, 0, w, h)
  const a = big ? 0 : p.a,
    x = big ? (view.x ?? width / 2) : p.x,
    z = big ? (view.z ?? height / 2) : p.z
  const scale = big ? mapScale(w, h) * (view.zoom ?? 1) : clamp(h / (nav.dist + 45), 0.46, 1.45)
  const point = ([X, Z]) => [
    w * 0.5 + scale * ((X - x) * Math.cos(a) + (Z - z) * Math.sin(a)),
    h * (big ? 0.5 : 0.73) + scale * ((Z - z) * Math.cos(a) - (X - x) * Math.sin(a)),
  ]
  const path = (pts) => {
    g.beginPath()
    for (const q of pts) g.lineTo(...point(q))
  }
  const label = (s, x, y, c, size = 12, align = 'center') => {
    g.textAlign = align
    g.fillStyle = c
    g.font = '600 ' + size + 'px Barlow, sans-serif'
    g.lineWidth = 3
    g.strokeStyle = '#202b37'
    g.strokeText(s, x, y)
    g.fillText(s, x, y)
  }
  for (const [, forest, ring] of big ? green : localGreen(x, z, Math.hypot(w / 2, h * 0.74) / scale)) {
    path(ring)
    g.fillStyle = forest ? '#244c40' : '#294439'
    g.fill()
  }
  g.fillStyle = big ? '#41505f' : '#334150'
  g.beginPath()
  const range = (w + h) / scale
  if (big && view.overview && scale >= 0.16) {
    g.save()
    g.translate(w / 2 - x * scale, h / 2 - z * scale)
    g.scale(scale / 2, scale / 2)
    for (const tile of view.overview.paths) {
      if (
        Math.abs(tile.pos[0] - x) > w / (2 * scale) + 250 ||
        Math.abs(tile.pos[1] - z) > h / (2 * scale) + 250
      )
        continue
      g.fill((tile.path ??= new Path2D(tile.d)))
    }
    g.restore()
  }
  for (const [, , , , ring] of view.buildings ?? []) {
    if (!big && (Math.abs(ring[0][0] - x) > range || Math.abs(ring[0][1] - z) > range)) continue
    g.moveTo(...point(ring[0]))
    for (let i = 1; i < ring.length; i++) g.lineTo(...point(ring[i]))
    g.closePath()
  }
  g.fill()
  g.lineJoin = g.lineCap = 'round'
  const visibleRoads =
    big && scale < 0.25 ? roads : localRoads(x, z, Math.hypot(w / 2, h * 0.74) / scale)
  for (const pass of [0, 1])
    for (const r of visibleRoads) {
      path(r.points)
      g.strokeStyle = pass
        ? r.ring
          ? '#c7dbe5'
          : r.w >= 4
            ? '#93a1ab'
            : r.w > 3
              ? '#718395'
              : '#556879'
        : '#182330'
      g.lineWidth =
        Math.max((big ? (scale < 0.17 ? 0.26 : 0.6) : 1.4) * r.w, 2 * r.w * scale) + (pass ? 0 : 1.6)
      g.stroke()
    }
  if (!view.streets) {
    for (const y of yards) {
      const { span: s, depth: d } = y
      path([y.pt(-s, 4), y.pt(s, 4), y.pt(s, d), y.pt(-s, d)])
      g.fillStyle = y === job.target ? '#857340' : '#384856'
      g.fill()
    }
    if (preview) {
      path([job.from.bay, ...preview.line])
      g.lineWidth = 3.3
      g.strokeStyle = '#58b5ff'
      g.setLineDash([5, 6])
      g.stroke()
      g.setLineDash([])
    }
    path([[p.x, p.z], ...nav.line])
    g.lineWidth = big ? 7 : 9
    g.strokeStyle = '#312b20'
    g.stroke()
    g.lineWidth = big ? 4 : 5
    g.strokeStyle = gold
    g.stroke()
  }
  const [px, pz] = point([p.x, p.z])
  const occupied = [[px, pz, 21]]
  const collides = (x, y, r) =>
    occupied.some(([a, b, c]) => Math.abs(x - a) < r + c + 4 && Math.abs(y - b) < 17)
  // Reserve label space around the lorry and both contract pins first.
  const positions = new Map()
  if (big && !view.streets)
    for (const yard of [job.target, job.to, ...yards]) {
      if (positions.has(yard)) continue
      const [u, v] = point(yard.bay)
      if (u < 0 || v < 0 || u > w || v > h) continue
      const radius = yard.name.length * 3.5
      for (const dy of [-13, 21, -28, 35]) {
        const x = clamp(u, radius + 3, w - radius - 3),
          y = v + dy
        if (y < 15 || y > h - 4 || collides(x, y, radius)) continue
        positions.set(yard, [x, y])
        occupied.push([x, y, radius])
        break
      }
    }

  const labels = [
    ['City Centre', 7410, 6780],
    ['Coventry Cathedral', 7629, 6674],
    ['Holy Trinity', 7506, 6701],
    ['Christchurch Spire', 7328, 7000],
    ['Coventry Building Society Arena', 8343, 2253],
    ['Willenhall Wood', 11180, 9530],
    ...district.places,
  ]
  if (big && scale > 0.52)
    for (const r of visibleRoads) {
      if (r.len < 45 || r.name === 'Link road') continue
      const [x, z] = along(r, r.len / 2)
      labels.push([r.name, x, z])
    }
  const labelled = new Set()
  for (const [s, x, z] of labels) {
    if (labelled.has(s)) continue
    const [u, v] = point([x, z])
    const radius = s.length * (big ? 3 : 2.6)
    if (u < radius || u > w - radius || v < 14 || v > h - 4 || collides(u, v, radius)) continue
    if (big && ((u > w - 95 && v < 142) || (u < 130 && (v < 46 || v > h - 46)))) continue
    labelled.add(s)
    occupied.push([u, v, radius])
    label(s, u, v, s.includes('Wood') ? '#82b896' : '#aebbc9', big ? 12 : 10)
  }
  if (view.streets && scale > 0.39)
    for (const [name, X, Z] of view.overview?.names ?? []) {
      if (!name) continue
      const [u, v] = point([X, Z]),
        r = name.length * 3.2
      if (u < r || u > w - r || v < 16 || v > h - 5 || collides(u, v, r)) continue
      occupied.push([u, v, r])
      label(name, u, v, '#dde7f1', 12)
    }
  if (!view.streets)
    for (const y of yards) {
      if (!big && y !== job.target) continue
      const [u, v] = point(y.bay),
        active = y === job.target
      g.fillStyle = active ? gold : y === job.to ? '#58b5ff' : '#97a8ba'
      g.strokeStyle = '#19202c'
      g.lineWidth = 2
      g.beginPath()
      g.arc(u, v, active ? 7 : 4, 0, tau)
      g.fill()
      g.stroke()
      if (active) {
        g.beginPath()
        g.arc(u, v, 2.3, 0, tau)
        g.fillStyle = '#272a30'
        g.fill()
      }
      if (positions.has(y))
        label(
          y.name,
          ...positions.get(y),
          active ? gold : y === job.to ? '#58b5ff' : '#e1e7f2',
          active ? 14 : 12,
        )
    }
  if (big) {
    const unit = scale < 0.45 ? 200 : scale < 0.9 ? 100 : scale < 1.8 ? 50 : 20
    const len = unit * scale
    g.fillStyle = '#13202ded'
    g.fillRect(9, h - 41, len + 22, 33)
    label(unit + ' m', 20 + len * 0.5, h - 23, '#dbe8ee', 12)
    g.strokeStyle = '#dbe8ee'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(20, h - 19)
    g.lineTo(20, h - 15)
    g.lineTo(20 + len, h - 15)
    g.lineTo(20 + len, h - 19)
    g.stroke()
  }
  if (view.inspection) {
    g.beginPath()
    g.arc(...point(view.inspection), 6, 0, tau)
    g.fillStyle = '#13202d'
    g.fill()
    g.strokeStyle = 'white'
    g.lineWidth = 3
    g.stroke()
  }
  g.translate(...point([p.x, p.z]))
  g.rotate(p.a - a)
  g.beginPath()
  g.moveTo(0, -13)
  g.lineTo(10, 10)
  g.lineTo(0, 6)
  g.lineTo(-10, 10)
  g.closePath()
  g.lineWidth = 5
  g.strokeStyle = '#13202d'
  g.stroke()
  g.lineWidth = 2.4
  g.strokeStyle = 'white'
  g.stroke()
  g.fillStyle = '#40aafa'
  g.fill()
  g.restore()
}
export function dial(g, cx, cy, r, value, max, step, label, small = false) {
  g.save()
  g.translate(cx, cy)
  g.scale(r / 100, r / 100)
  const ring = (radius, w, c, from = 0, to = tau) => {
    g.beginPath()
    g.arc(0, 0, radius, from, to)
    g.strokeStyle = c
    g.lineWidth = w
    g.stroke()
  }
  g.beginPath()
  g.arc(0, 0, 100, 0, tau)
  g.fillStyle = '#101924f5'
  g.fill()
  ring(99, 1.6, '#bbcbd54d')
  ring(91, 2, '#354151')
  const start = 0.755 * Math.PI,
    span = Math.PI * 1.49,
    end = start + span
  ring(91, 4, '#586270', start, end)
  ring(91, 4, gold, start, start + span * clamp(value / max, 0, 1))
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let j = 0; j <= (max / step) * 5; j++) {
    const a = start + (((j / 5) * step) / max) * span,
      c = Math.cos(a),
      s = Math.sin(a),
      major = j % 5 === 0
    const l = major ? 76 : 82
    g.beginPath()
    g.moveTo(c * l, s * l)
    g.lineTo(c * 87, s * 87)
    g.strokeStyle = major ? '#e5ecf3' : '#89939e'
    g.lineWidth = major ? 2.5 : 1.3
    g.stroke()
    if (major) {
      g.fillStyle = '#d8dfe6'
      g.font = '600 ' + (small ? 16 : 13) + 'px Barlow, Arial'
      g.fillText((j / 5) * step, c * 65, s * 65)
    }
  }
  const an = start + span * clamp(value / max, 0, 1)
  g.save()
  g.rotate(an)
  g.fillStyle = small ? '#ff553c' : gold
  g.beginPath()
  g.moveTo(92, 0)
  g.lineTo(small ? -11 : 55, small ? 3.9 : 4)
  g.lineTo(small ? -11 : 55, -4)
  g.fill()
  g.restore()
  if (small) {
    ring(7, 8, '#313c49')
    ring(7, 1, '#99a4b1')
  } else {
    g.font = '700 63px "Barlow Condensed"'
    g.fillStyle = '#fff'
    g.fillText(Math.round(value), 0, -8)
  }
  g.font = '700 ' + (small ? 16 : 13) + 'px Barlow'
  g.fillStyle = '#c4ccda'
  g.fillText(label, 0, small ? 41 : 32)
  g.restore()
}

export function gradient(grade) {
  const pct = Math.round(grade * 1000) / 10
  return (pct > 0 ? '+' : '') + pct.toFixed(1) + '%'
}

// The preview follows the offered haul. Once loaded it follows the remaining
// route, including the approach to the receiving bay.
export function elevationProfile(canvas, caption, line, terrain, colour, locate) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  const g = fitCanvas(canvas, w, h)
  let length = 0,
    rise = 0,
    fall = 0,
    min = Infinity,
    max = -Infinity
  const samples = []
  for (const [i, [x, z]] of line.entries()) {
    const [px, pz] = line[i - 1] ?? [x, z]
    const run = Math.hypot(x - px, z - pz)
    if (i && run < 0.001) continue
    const steps = Math.max(1, Math.ceil(run / 4))
    for (let j = 1; j <= steps; j++) {
      const u = px + ((x - px) * j) / steps,
        v = pz + ((z - pz) * j) / steps
      const f = j / steps
      const y = terrain.height(u, v) + (line[i - 1]?.[3] ?? 0) * (1 - f) + (line[i][3] ?? 0) * f
      const delta = y - (samples.at(-1)?.y ?? y)
      rise += Math.max(0, delta)
      fall += Math.max(0, -delta)
      min = Math.min(min, y)
      max = Math.max(max, y)
      length += run / steps
      samples.push({ point: [u, v], y, d: length })
    }
  }
  const X = (s) => 4 + (s.d / Math.max(0.01, length)) * (w - 8)
  const Y = (s) => h / 2 - ((s.y - (min + max) / 2) / Math.max(4, max - min)) * (h - 12)
  function draw(active) {
    g.clearRect(0, 0, w, h)
    g.beginPath()
    for (const s of samples) g.lineTo(X(s), Y(s))
    g.lineWidth = 2
    g.strokeStyle = colour
    g.stroke()
    g.lineTo(w - 4, h)
    g.lineTo(4, h)
    g.closePath()
    const wash = g.createLinearGradient(0, 0, 0, h)
    wash.addColorStop(0, colour + '68')
    wash.addColorStop(1, colour + '0a')
    g.fillStyle = wash
    g.fill()
    for (const s of [samples[0], samples.at(-1), active]) {
      if (!s) continue
      g.beginPath()
      g.arc(X(s), Y(s), s === active ? 4 : 3, 0, tau)
      g.fillStyle = s === active ? 'white' : colour
      g.fill()
    }
    caption.textContent = active
      ? formatDist(active.d) +
        '   ·   ' +
        active.y.toFixed(1) +
        ' m   ·   ' +
        nearest(...active.point).r.name
      : Math.round(min) +
        '–' +
        Math.round(max) +
        ' m   ·   ↑ ' +
        rise.toFixed(1) +
        ' m   ↓ ' +
        fall.toFixed(1) +
        ' m'
  }
  draw()
  canvas.onpointermove = (e) => {
    const s = samples.reduce((a, b) => (Math.abs(X(a) - e.offsetX) < Math.abs(X(b) - e.offsetX) ? a : b))
    draw(s)
    locate(s.point)
  }
  canvas.onpointerleave = () => {
    draw()
    locate(null)
  }
}
