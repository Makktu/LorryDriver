import joints from './rail-joints.json' with { type: 'json' }
import railDecks from './rail-decks.json' with { type: 'json' }
import { crossings } from './railway.js'
import { railLevel } from './rail-level.js'
import * as T from 'three'
import { canvas, rng, texture } from './art.js'
import { nearby, liftAt, along, roads } from './map.js'
import { size } from './stream.js'
import { fieldShader } from './atmosphere.js'

const channels = new Set(['canal', 'river', 'stream'])
const land = new Set(['crop', 'meadow', 'orchard', 'plant_nursery', 'farmyard'])
const grains = ['#d7b65e', '#85a239', '#c89b58', '#69903b', '#b09a53', '#debf73', '#997253', '#779940']
const colours = { meadow: '#729449', farmyard: '#aaa08b', orchard: '#567635', plant_nursery: '#728539' }
const wet = '#2c6579'
function trace(g, points) {
  g.moveTo(...points[0])
  for (let i = 1; i < points.length; i++) g.lineTo(...points[i])
}
// A tile-local mask on the existing terrain avoids thousands of separate crop
// meshes. Coordinates in metres (including a gutter) continue across tile joins.
export function groundCover(base, tile, data, uniforms) {
  if (!data?.some(([k]) => land.has(k) || channels.has(k) || k === 'water')) return base
  const mask = canvas(256, 256, (g) => {
    g.fillStyle = '#87a65d'
    g.fillRect(0, 0, 256, 256)
    g.translate(3, 3)
    g.lineJoin = g.lineCap = 'round'
    const polygon = (rings, colour) => {
      g.beginPath()
      for (const ring of rings) {
        trace(g, ring)
        g.closePath()
      }
      g.fillStyle = colour
      g.fill('evenodd')
    }
    for (const [k, seed, rings] of data)
      if (land.has(k) && k !== 'farmyard') {
        polygon(rings, colours[k] ?? grains[seed % grains.length])
      }
    for (const [k, , rings] of data) if (k === 'farmyard') polygon(rings, colours.farmyard)
    for (const [k, width, points] of data)
      if (channels.has(k)) {
        g.beginPath()
        trace(g, points)
        g.strokeStyle = '#506637'
        g.lineWidth = width + (k === 'canal' ? 7 : 4.6)
        g.stroke()
        if (k === 'canal') {
          g.strokeStyle = '#c2ad84'
          g.lineWidth = width + 4.6
          g.stroke()
        }
      }
    for (const [k, width, points] of data) {
      if (k === 'water') polygon(points, wet)
      if (channels.has(k)) {
        g.beginPath()
        trace(g, points)
        g.strokeStyle = wet
        g.lineWidth = width
        g.stroke()
      }
    }
  })
  const m = base.clone()
  m.map = texture(mask)
  m.map.flipY = false
  m.map.anisotropy = 2
  m.color.set(0xffffff)
  const field = fieldShader('grain')
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, {
      fieldOrigin: { value: new T.Vector2(tile.x, tile.z) },
      grain: { value: base.map },
    })
    s.fragmentShader =
      'uniform vec2 fieldOrigin; uniform sampler2D grain; uniform float rippleTime; uniform vec3 skyTint;\n' +
      field.pars +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
       vec2 metres=vMapUv*10.;
       vec3 tint=texture2D(map,(metres-fieldOrigin+3.)/256.).rgb;
       ${field.grit}
       float wetness=smoothstep(.015,.082,tint.b-tint.r);
       float crop=1.-smoothstep(.001,.026,tint.b-.073);
       vec2 dir=tint.g>tint.r?vec2(.8944,.4472):vec2(-.31623,.94868);
       float row=dot(metres,dir);
       float alias=1.-smoothstep(.14,.65,fwidth(row));
       float tracks=abs(abs(fract(row/19.)-.5)*19.-1.);
       float lines=.085*sin(row*10.)*alias-.23*(1.-smoothstep(.12,.32+fwidth(row),tracks));
       diffuseColor.rgb=tint*mix(grit*tone,vec3(.85),wetness)*(1.+crop*lines);
     `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
       if(wetness>.0){
         float rippleNoise=texture2D(grain,metres*vec2(.017,.074)+vec2(.008,-.017)*rippleTime).r;
         float ripples=(grit.r+rippleNoise-1.25)*1.3+.18*sin(metres.y*6.+sin(metres.x*1.9+rippleTime)*3.+rippleTime*1.8);
         ripples*=1.-smoothstep(.18,1.25,fwidth(metres.y));
         float fresnel=pow(1.-abs(normalize(vViewPosition).y),3.);
         vec3 glint=skyTint*(.095+fresnel*.20+max(0.,ripples)*.16);
         outgoingLight=mix(outgoingLight,outgoingLight*.62+glint,wetness);
       }
       #include <opaque_fragment>
     `,
        )
  }
  return m
}

function contains(points, x, z) {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [a, b] = points[i],
      [c, d] = points[j]
    if (b > z !== d > z && x < a + ((c - a) * (z - b)) / (d - b)) inside = !inside
  }
  return inside
}
function nearLine(points, x, z, r) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1],
      dx = points[i][0] - a,
      dz = points[i][1] - b
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)))
    if ((x - a - dx * t) ** 2 + (z - b - dz * t) ** 2 < r * r) return true
  }
  return false
}
export function coverAt(data, x, z, pad = 0) {
  let field
  for (const [kind, width, points] of data) {
    if (channels.has(kind)) {
      if (nearLine(points, x, z, width / 2 + pad)) return 'water'
    } else if (kind === 'rail') {
      if (nearLine(points, x, z, 2.15 + pad)) field = 'rail'
    } else if (
      (kind === 'water' || land.has(kind)) &&
      contains(points[0], x, z) &&
      !points.slice(1).some((r) => contains(r, x, z))
    ) {
      if (kind === 'water') return kind
      if (!field || kind === 'farmyard') field = kind
    }
  }
  return field
}
export function railTexture() {
  const map = texture(
    canvas(256, 128, (g) => {
      const random = rng(221)
      g.fillStyle = '#726963'
      g.fillRect(0, 0, 256, 128)
      for (let i = 0; i < 6400; i++) {
        g.fillStyle = random() < 0.5 ? '#312a2355' : '#fff6dc48'
        g.fillRect(random() * 256, random() * 128, random() * 6, random() * 5)
      }
      for (let x = 0; x < 256; x += 32) {
        g.fillStyle = '#392d26'
        g.fillRect(x + 3, 17, 13, 95)
        g.fillStyle = '#a7a094'
        g.fillRect(x + 3, 17, 10, 92)
        for (const y of [38, 90]) {
          g.fillStyle = '#534337'
          g.fillRect(x, y - 6, 16, 12)
        }
      }
    }),
  )
  return map
}

export function* spans(tile, points, step) {
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1],
      dx = points[i][0] - x,
      dz = points[i][1] - z
    const len = Math.hypot(dx, dz),
      n = Math.ceil(len / step)
    if (len < 0.16) continue
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n
      yield [tile.x + x + dx * t, tile.z + z + dz * t, -Math.atan2(dz, dx), len / n]
    }
  }
}
// A tagged rail bridge owns the deck. Interpolate the approaches on both
// sides, including across tile boundaries. At-grade crossings stay flush.
const railSpans = railDecks.spans.filter(([, , over]) => over).map(([i, s]) => along(roads[i], s))
export function bridgeHeight(tile, raw, terrain) {
  const decks = []
  // Adjacent tracks at the same overbridge can have different way tags.
  for (const [x, z] of railSpans)
    if (Math.abs(x - tile.cx) < size / 2 + 110 && Math.abs(z - tile.cz) < size / 2 + 110)
      decks.push([x, z, 0, 0, 1])
  for (const key of tile.needs) {
    const [i, j] = key.split(',').map(Number)
    for (const [k, flags, points] of raw.get(key).rural ?? []) {
      if (k !== 'rail' || !(flags & 1)) continue
      for (let n = 1; n < points.length; n++) {
        const [x, z] = points[n - 1],
          dx = points[n][0] - x,
          dz = points[n][1] - z
        // Tiny culverts next to a level crossing do not need a road-height flyover.
        if (crossings.some((c) => Math.hypot(x + i * size - c.x, z + j * size - c.z) < 22)) continue
        decks.push([x + i * size, z + j * size, dx, dz, dx * dx + dz * dz || 1])
      }
    }
  }
  // Service lines follow their engineered profile. Sidings and yards off
  // those lines keep the local estimate, blended across a few metres.
  const estimate = (x, z) => {
    let d = 95 ** 2
    for (const [a, b, dx, dz, len] of decks) {
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / len))
      d = Math.min(d, (x - a - dx * t) ** 2 + (z - b - dz * t) ** 2)
    }
    const f = Math.max(0, 1 - Math.sqrt(d) / 95)
    let height = 6.7 * f * f * (3 - 2 * f)
    // A short bridge approach must meet the road surface at a level crossing.
    for (const c of crossings) {
      if (Math.abs(x - c.x) > 100 || Math.abs(z - c.z) > 100) continue
      const d = Math.hypot(x - c.x, z - c.z)
      height = Math.min(height, Math.max(0, d - 9) * 0.09)
      // Carry the track over shallow drainage cuts beside the road, instead
      // of following the surveyed bottom of the cut with each bogie.
      if (d < 48) {
        const fill = terrain.height(c.x, c.z) - terrain.height(x, z) - 0.015 * d
        height = Math.max(height, fill * Math.min(1, (48 - d) / 18))
      }
    }
    return height
  }
  return (x, z) => {
    const line = railLevel(x, z)
    if (!line || line.d > 12) return estimate(x, z)
    const lift = line.y - terrain.height(x, z)
    if (line.d < 6) return lift
    const f = (12 - line.d) / 6
    return lift * f * f * (3 - 2 * f) + estimate(x, z) * (1 - f * f * (3 - 2 * f))
  }
}

// Integer centimetres identify the shared endpoint of two ballast strips.
// The sparse offline corrections only affect awkward switches and sidings.
export function jointKey(x, z) {
  return Math.round(x * 100) * 10000000 + Math.round(z * 100)
}
export function trackHeight(x, z, terrain, lift) {
  const mm = joints[jointKey(x, z)]
  return mm === undefined ? terrain.height(x, z) + lift(x, z) : mm / 1000
}

export function* countryside(tile, raw, terrain, { frame, solid, inYard, built }) {
  const data = raw.get(tile.id).rural ?? []
  const rand = rng(1357 + tile.i * 137 + tile.j * 311)
  const at = (x, z, pad) => coverAt(data, x - tile.x, z - tile.z, pad)
  const clear = (x, z, r) => {
    if (inYard(x, z, r + 5) || built(x, z, r)) return false
    const road = nearby(x, z)
    return !road.r || road.d > road.r.w + 2.75 + r
  }
  let lift
  let work = 0
  for (const [kind, param, points] of data) {
    if (++work % 18 === 0) yield
    if (kind === 'rail') {
      lift ??= bridgeHeight(tile, raw, terrain)
      for (const [x, z, a, d] of spans(tile, points, 6)) {
        if (++work % 20 === 0) yield
        const l = (Math.cos(a) * d) / 2,
          m = (-Math.sin(a) * d) / 2
        const y1 = trackHeight(x - l, z - m, terrain, lift)
        const y2 = trackHeight(x + l, z + m, terrain, lift)
        const height = (y1 + y2) / 2,
          angle = Math.atan2(y2 - y1, d),
          length = Math.hypot(y2 - y1, d) + 0.055
        const { box, pt } = frame(x, z, a, height)
        const road = nearby(x, z)
        const over = height - terrain.height(x, z),
          line = railLevel(x, z),
          deck = line && line.d < 6 ? line.bridge : over > 5.8,
          close = road.r && road.d < road.r.w + 4
        const crossing = close && over < 0.6 && liftAt(road.r, road.s) < 0.6
        if (!crossing) box(0, -0.13, 0, length, 0.46, 3.65, 0xffffff, 'ballast', 0, angle)
        for (const side of [-1, 1]) {
          box(
            0,
            crossing ? 0.013 : 0.154,
            side * 0.74,
            length,
            crossing ? 0.02 : 0.145,
            0.105,
            0x949493,
            'box',
            0,
            angle,
          )
          if (deck) {
            box(0, 0.29, side * 1.85, length, 0.82, 0.18, 0x495450, 'box', 0, angle)
            box(0, 0.76, side * 1.85, length, 0.12, 0.21, 0x9fa49d, 'box', 0, angle)
          }
        }
        if (over > 0.18)
          box(
            0,
            deck || close ? -0.48 : -over / 2 - 0.28,
            0,
            length,
            deck || close ? 0.68 : over + 0.56,
            3.8,
            deck || close ? 0x646768 : 0x68744b,
            'box',
            0,
            angle,
          )
        if (param & 2 && (!close || deck)) {
          box(0, 5.9, 0, length, 0.035, 0.035, 0x32312a, 'box', 0, angle)
          const [u, v] = pt(0, 2.14)
          if (rand() < d / 46 && (deck || clear(u, v, 0.3))) {
            box(0, 3.55, 2.14, 0.15, 7.17, 0.16, 0x777b7a)
            box(0, 6.28, 1, 0.105, 0.11, 2.76, 0x515655)
            box(0, 6.62, 1.21, 0.08, 0.09, 2.05, 0x616462, 'box', -0.33)
          }
        }
      }
    }
    if (kind === 'hedge' || kind === 'edge') {
      for (const [x, z, a, d] of spans(tile, points, 4.8)) {
        if (++work % 25 === 0) yield
        if (!clear(x, z, d / 2 + 0.3) || ['rail', 'water'].includes(at(x, z, 1))) continue
        hedge(frame, solid, terrain, rand, x, z, a, d, 1.21 + rand() * 0.58)
      }
    }
    if (kind === 'canal' || kind === 'river') {
      let reach = 0
      for (const [x, z, a, d] of spans(tile, points, 5)) {
        if (++work % 18 === 0) yield
        if (x < tile.x || x >= tile.x + size || z < tile.z || z >= tile.z + size) continue
        reach += d
        const { pt } = frame(x, z, a)
        if (kind === 'canal' && param >= 7 && reach > 64 && rand() < 0.18 && clear(x, z, 12)) {
          const offset = param / 2 - 1.7
          const [u, v] = pt(0, offset)
          if (
            at(...pt(-6, offset)) === 'water' &&
            at(...pt(6, offset)) === 'water' &&
            Math.abs(terrain.height(...pt(-6, offset)) - terrain.height(...pt(6, offset))) < 0.4
          ) {
            narrowboat(frame(u, v, a).box, rand() < 0.5 ? 0x823939 : 0x264e65)
            reach = 0
          }
        }
        for (const side of [-1, 1]) {
          const [u, v] = pt(0, side * (param * 0.5 + 0.28))
          if (!clear(u, v, 0.4)) continue
          const { box } = frame(u, v, a)
          const slope = terrain.pose(u, v, -a, 1, 1, d / 2).roll
          if (kind === 'canal') {
            box(0, 0.04, 0, d + 0.23, 0.42, 0.44, 0x806855, 'brick', 0, slope)
            if (side === 1 && rand() < 0.22) {
              box(0, 0.38, 0, 0.22, 0.42, 0.22, 0x313739, 'round')
              box(0, 0.59, 0, 0.32, 0.09, 0.32, 0xf4efe1, 'round')
            }
          }
          if (kind === 'river' || side === -1) {
            box(0, 0.31, side * 0.71, d + 0.45, 0.85 + rand() * 0.75, 1, 0x95a84d, 'spray', 0.16, slope)
            if (rand() < 0.67)
              box(0, 0.29, side * 1.5, d * 1.1, 0.9 + rand() * 1.55, 1.95, 0x697c37, 'bush', 0, slope)
            for (let j = 0; j < 3; j++)
              box(
                rand() * d - d / 2,
                0.33,
                side * 0.22,
                0.12,
                0.63 + rand() * 0.58,
                0.15,
                0xb6a04b,
                'spire',
                0,
                rand() - 0.5,
              )
          }
        }
      }
    }
    if (kind === 'farmyard' || (kind === 'crop' && param % 8 === 0)) {
      const farm = kind === 'farmyard'
      const ring = points[0]
      let x0 = 250,
        z0 = 250,
        x1 = 0,
        z1 = 0
      for (const [x, z] of ring) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        z0 = Math.min(z0, z)
        z1 = Math.max(z1, z)
      }
      if (x1 - x0 < 9 || z1 - z0 < 9) continue
      for (let i = 0; i < (farm ? 12 : 7); i++) {
        const x = tile.x + x0 + 4 + rand() * (x1 - x0 - 8),
          z = tile.z + z0 + 4 + rand() * (z1 - z0 - 8)
        if (at(x, z) !== kind || !clear(x, z, farm ? 4 : 2)) continue
        const a = rand() * Math.PI,
          { box } = frame(x, z, a)
        if (farm) {
          const h = 7 + rand() * 4
          box(0, h / 2, 0, 4.6, h, 4.6, 0xb6bbb6, 'silo')
          for (let y = 0.4; y < h; y += 1.24) box(0, y, 0, 4.7, 0.1, 4.7, 0x6f7977, 'silo')
          box(0, h + 0.92, 0, 4.95, 2, 4.95, 0x878f88, 'spire')
          box(0, h + 1.96, 0, 0.76, 0.35, 0.76, 0x465957, 'round')
          for (const side of [-1, 1]) box(side * 0.26, h / 2, 2.39, 0.066, h, 0.065, 0x465250)
          for (let y = 0.3; y < h; y += 0.48) box(0, y, 2.39, 0.54, 0.052, 0.06, 0x65706c)
          solid(x, z, 4.6, 4.6, a)
          break
        } else {
          box(0, 0.74, 0, 1.61, 1.39, 1.61, 0xd2ad60, 'silo', Math.PI / 2)
          for (const s of [-1, 1])
            box(0, 0.74, s * 0.44, 1.63, 0.04, 1.63, 0x8a7342, 'silo', Math.PI / 2)
          solid(x, z, 1.6, 1.4, a)
        }
      }
    }
  }
}

// Small alpha-cutout sprays break up the silhouettes of the long hedges.
// A single repeated leaf texture is shared by every country tile.
export function hedgeLeaves() {
  const random = rng(431)
  return texture(
    canvas(384, 144, (g) => {
      for (let i = 0; i < 4900; i++) {
        const x = random() * 384,
          y = 144 * Math.sqrt(random())
        if (y < 16 + 7 * Math.sin(x * 0.08) || x < random() * 29 || 384 - x < random() * 26) continue
        const l = Math.floor(122 + random() * 92 + (1 - y / 144) * 39)
        g.fillStyle = 'rgb(' + l + ',' + l + ',' + Math.floor(l * 0.84) + ')'
        g.beginPath()
        g.ellipse(x, y, 3 + random() * 6, 1.5 + random() * 3, random() * 3.14, 0, 6.29)
        g.fill()
      }
    }),
  )
}

function hedge(frame, solid, terrain, random, x, z, a, d, h) {
  const w = 1.22 + random() * 0.42
  const { box } = frame(x, z, a)
  const roll = terrain.pose(x, z, -a, 1, 1, d / 2).roll
  box(0, h * 0.31, 0, d + 0.23, h * 0.89, w * 0.72, 0x3b5429, 'hedge', 0, roll)
  for (const k of [-1, 1]) {
    box(
      k * d * 0.24,
      h * 0.68,
      0,
      d * 0.59,
      h * (0.76 + random() * 0.35),
      w * 0.9,
      random() < 0.5 ? 0x566d30 : 0x647d39,
      'bush',
      0,
      roll,
    )
    box(
      0,
      h * 0.55,
      k * w * 0.4,
      d + 0.55,
      h * (1.1 + random() * 0.3),
      1,
      0x758c3e,
      'spray',
      k * 0.18,
      roll,
    )
  }
  solid(x, z, d, w, a)
}

// Supplement unmapped field edges only. Never put a fence across a junction,
// a yard entrance or a mapped rail/water corridor.
export function verges(tile, data, road, { frame, solid, terrain, cover, owns, built, inYard }) {
  const random = rng(road.id + tile.i * 997 + tile.j * 37)
  const lines = data.filter(([k]) => k === 'hedge' || k === 'edge')
  for (const side of [-1, 1]) {
    const phase = (road.id % 81) + side * 51
    for (let s = 7; s < road.len - 6; s += 4) {
      const [x, z, heading] = along(road, s, side * (road.w + 3.65))
      if (!owns(x, z) || built(x, z, 3) || inYard(x, z, 8)) continue
      const k = cover(x, z, 2)
      if (!['crop', 'meadow', 'orchard'].includes(k)) continue
      const other = nearby(x, z, road)
      if ((other.r && other.d < other.r.w + 6) || nearby(x, z).d < road.w + 2.9) continue
      if (lines.some(([, , points]) => nearLine(points, x - tile.x, z - tile.z, 3))) continue
      const a = Math.PI / 2 - heading
      const run = (s + phase + 156) % 156
      if (run < 10) continue
      if (run < 66 || run > 135) {
        hedge(frame, solid, terrain, random, x, z, a, 4.14, 1.05 + random() * 0.54)
      } else {
        const { box } = frame(x, z, a)
        const slope = terrain.pose(x, z, -a, 1, 1, 2).roll
        const gate = run >= 98 && run < 102
        for (const u of gate ? [-2, 2] : [-2]) {
          box(u, 0.51 + u * Math.tan(slope), 0, 0.16, 1.34, 0.16, 0x806043)
        }
        for (const y of gate ? [0.22, 0.45, 0.68, 0.9, 1.12] : [0.39, 0.89])
          box(0, y, 0, 4.09, gate ? 0.055 : 0.105, 0.084, gate ? 0xb8bdb6 : 0x937351, 'box', 0, slope)
        if (gate)
          for (const f of [-1, 1])
            box(f, 0.67 + f * Math.tan(slope), 0, 2.17, 0.07, 0.09, 0xb8bdb6, 'box', 0, slope + f * 0.41)
        solid(x, z, 4.06, 0.15, a)
      }
      const [u, v] = along(road, s, side * (road.w + 1.63))
      frame(u, v, a).box(
        0,
        0.13,
        0,
        4.65,
        0.41 + random() * 0.43,
        1,
        0x95a64c,
        'spray',
        0.18,
        terrain.pose(u, v, -a, 1, 1, 2).roll,
      )
    }
  }
}

function narrowboat(box, colour) {
  box(0, 0.19, 0, 13.2, 0.67, 2.04, 0x1d2732)
  box(0, 0.57, 0, 13.1, 0.12, 2.1, 0xe7b363)
  box(-0.42, 1.18, 0, 10.7, 1.35, 1.92, colour)
  box(-0.42, 1.94, 0, 10.88, 0.18, 2.04, 0xf4e8cd)
  box(-4.35, 2.35, 0.43, 0.24, 1, 0.24, 0x283038, 'round')
  for (const side of [-1, 1]) {
    box(-0.42, 1.7, side * 0.97, 10.7, 0.08, 0.05, 0xe7b363)
    for (let j = -2; j <= 2; j++) {
      box(j * 1.93 - 0.3, 1.28, side * 0.973, 1.25, 0.64, 0.06, 0xe7b363)
      box(j * 1.93 - 0.3, 1.28, side * 1.01, 1.1, 0.52, 0.04, 0x618294, 'glass')
    }
    box(side * 6.15, 0.68, 0, 0.16, 0.19, 0.16, 0x19242d, 'round')
  }
}
