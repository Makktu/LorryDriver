// Engineer a vertical profile for each passenger and freight line after
// scripts/rail-decks.js. Bare-earth LiDAR is noisy and drops through rail
// bridges, so following it directly gives a switchback. Railways climb at
// a few per mille, keep headroom over roads beneath and meet level crossings.
import { writeFileSync } from 'node:fs'
import { tiles, pack } from './fixtures.mjs'
import { roads, along, liftAt, origin, district } from '../src/map.js'
import { lines, sampleRail, crossings } from '../src/railway.js'
import { Terrain } from '../src/terrain.js'
import railDecks from '../src/rail-decks.json' with { type: 'json' }

export const step = 5
const grade = 0.012, // ruling gradient for a main line
  approach = 0.03, // short ramps up to a level crossing
  steepest = 0.025, // never steeper than the Lickey Incline
  headroom = 6.2, // rail level above a road passing under
  cover = 6.6 // road deck above rail level
const terrain = new Terrain(origin, pack)
for (const { corrections: c } of tiles)
  for (let i = 0; i < c.length; i += 2) terrain.corrections.set(c[i], c[i + 1] / 1000)

// Mapped rail bridges, in world coordinates.
const size = pack.size
const bridges = []
// Fixture tiles are in manifest order.
for (const [index, id] of Object.keys(district.manifest).entries()) {
  const [i, j] = id.split(',').map(Number)
  for (const [kind, flags, pts] of tiles[index].rural ?? []) {
    if (kind !== 'rail' || !(flags & 1)) continue
    for (let n = 1; n < pts.length; n++) {
      const [x, z] = pts[n - 1]
      bridges.push([x + i * size, z + j * size, pts[n][0] - x, pts[n][1] - z])
    }
  }
}
function onBridge(x, z) {
  for (const [a, b, dx, dz] of bridges) {
    if (Math.abs(x - a) > 60 && Math.abs(x - a - dx) > 60) continue
    const len = dx * dx + dz * dz || 1
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / len))
    if (Math.hypot(a + dx * t - x, b + dz * t - z) < 4.5) return true
  }
  return false
}
// Nearest position on a line, if the line passes within reach.
function locate(line, x, z, reach = 6) {
  let best
  for (const { x: a, z: b, dx, dz, len, s } of line.parts) {
    const t = Math.max(0, Math.min(len, (x - a) * dx + (z - b) * dz))
    const d = Math.hypot(a + dx * t - x, b + dz * t - z)
    if (d < reach && (!best || d < best.d)) best = { s: s + t, d }
  }
  return best
}
// Ease any stretch steeper than the limit, moving both ends equally.
const limit = (y, g) => {
  y = y.slice()
  for (let pass = 0; pass < 400; pass++) {
    let excess = 0
    for (let k = 1; k < y.length; k++) {
      const d = y[k] - y[k - 1],
        over = Math.abs(d) - g * step
      if (over <= 0) continue
      excess = Math.max(excess, over)
      y[k] -= (Math.sign(d) * over) / 2
      y[k - 1] += (Math.sign(d) * over) / 2
    }
    if (excess < 0.002) break
  }
  return y
}
const smooth = (y, radius) => {
  const k = Math.round(radius / step)
  return y.map((_, i) => {
    let sum = 0,
      w = 0
    for (let j = Math.max(0, i - k); j <= Math.min(y.length - 1, i + k); j++) {
      const f = k + 1 - Math.abs(i - j)
      sum += y[j] * f
      w += f
    }
    return sum / w
  })
}

const out = [],
  decks = []
let conflicts = 0
for (const line of lines) {
  const n = Math.floor(line.length / step) + 1
  const at = Array.from({ length: n }, (_, k) => sampleRail(line, Math.min(line.length, k * step)))
  // The raw survey, not the ground correction that carries a road deck
  // across the cutting above the railway. Mapped tracks can sit a few metres
  // off the formation, so take the median across it rather than a side slope.
  const ground = at.map(([x, z], k) => {
    const [u, v] = sampleRail(line, Math.min(line.length, k * step + 1))
    const len = Math.hypot(u - x, v - z) || 1,
      nx = (v - z) / len,
      nz = -(u - x) / len
    const across = [-4, -3, -2, -1, 0, 1, 2, 3, 4].map((o) => terrain.survey(x + nx * o, z + nz * o))
    return across.sort((a, b) => a - b)[4]
  })
  const bridge = at.map(([x, z]) => onBridge(x, z))
  const low = new Array(n).fill(-Infinity),
    high = new Array(n).fill(Infinity),
    fixed = []
  for (const [i, s, deck] of railDecks.spans) {
    const r = roads[i],
      [x, z] = along(r, s)
    const hit = locate(line, x, z)
    if (!hit) continue
    const k = Math.round(hit.s / step)
    const road = terrain.height(x, z) + liftAt(r, s)
    if (deck) {
      low[k] = Math.max(low[k], road + headroom)
      // LiDAR under the deck is the road, not the formation.
      for (let j = Math.max(0, k - 3); j <= Math.min(n - 1, k + 3); j++) bridge[j] = true
    } else high[k] = Math.min(high[k], road - cover)
  }
  for (const c of crossings) {
    const hit = locate(line, c.x, c.z, 4)
    if (!hit) continue
    const k = Math.round(hit.s / step)
    fixed.push([k, terrain.height(c.x, c.z)])
  }
  // Span bridges and short LiDAR holes with the approaches either side.
  const base = ground.slice()
  for (let k = 0; k < n; k++) {
    if (!bridge[k]) continue
    let a = k,
      b = k
    while (a > 0 && bridge[a]) a--
    while (b < n - 1 && bridge[b]) b++
    for (let j = a + 1; j < b; j++) {
      const f = (j - a) / (b - a)
      base[j] = Math.max(ground[a], ground[b]) * 0.5 + (ground[a] + (ground[b] - ground[a]) * f) * 0.5
    }
    k = b
  }
  let level = smooth(base, 30)
  // Grade envelopes from every constraint along the line.
  const envelope = (points, sign, g, ease = 0) => {
    const e = new Array(n).fill(sign * -Infinity)
    for (const [k, y] of points)
      for (let j = 0; j < n; j++) {
        // A parabolic crest has zero grade at the bridge and meets the
        // straight approach tangentially at the end of the easement.
        const d = Math.abs(j - k) * step
        const v = y - sign * g * (d < ease ? (d * d) / (2 * ease) : d - ease / 2)
        e[j] = sign > 0 ? Math.max(e[j], v) : Math.min(e[j], v)
      }
    return e
  }
  const lows = low.flatMap((y, k) => (y > -Infinity ? [[k, y]] : []))
  const highs = high.flatMap((y, k) => (y < Infinity ? [[k, y]] : []))
  const floor = envelope(lows, 1, grade)
  const ceiling = envelope(highs, -1, grade)
  const crossing = envelope(fixed, -1, approach)
  const crossingFloor = envelope(fixed, 1, approach)
  const clamp = (y) =>
    y.map((v, j) => Math.max(Math.min(Math.max(v, floor[j]), ceiling[j], crossing[j]), crossingFloor[j]))
  level = clamp(limit(level, steepest))
  for (let pass = 0; pass < 3; pass++) level = clamp(limit(smooth(level, 15), steepest))
  // Where the mapped layers disagree, a road passing under a rail bridge
  // still gets its headroom, over a short, steeper local ramp.
  const hump = envelope(lows, 1, 0.06, 55)
  if (level.some((v, j) => v < hump[j] - 0.05)) {
    conflicts++
    for (let pass = 0; pass < 2; pass++)
      level = smooth(
        level.map((v, j) => Math.max(v, hump[j])),
        5,
      ).map((v, j) => Math.max(v, hump[j]))
  }
  for (const [k, y] of fixed) level[k] = y
  // Spread sharp changes of grade along the approach, keeping clearances
  // and gate levels fixed. Distribute curvature over all three samples
  // so even a constrained bridge crest gains a gradual transition.
  for (const [k, y] of fixed) low[k] = high[k] = y
  for (let pass = 0; pass < 90; pass++) {
    for (let k = 1; k < n - 1; k++) {
      const bend = level[k - 1] + level[k + 1] - 2 * level[k]
      const excess = Math.abs(bend) - 0.018
      if (excess <= 0) continue
      const d = (Math.sign(bend) * excess) / 6
      for (let j = k - 1; j <= k + 1; j++)
        level[j] = Math.max(low[j], Math.min(high[j], level[j] + (j === k ? 2 : -1) * d))
    }
    // Spread the rise outwards rather than steepening either approach.
    for (let j = 1; j < n; j++)
      level[j] = Math.min(high[j], Math.max(level[j], level[j - 1] - 0.06 * step))
    for (let j = n - 2; j >= 0; j--)
      level[j] = Math.min(high[j], Math.max(level[j], level[j + 1] - 0.06 * step))
  }
  out.push(level.map((y) => Math.round(y * 100)))
  // Parapets wherever the line is carried over a gap, as [first, last] samples.
  const runs = []
  bridge.forEach((b, k) => {
    if (!b) return
    if (runs.length && runs.at(-1)[1] === k - 1) runs.at(-1)[1] = k
    else runs.push([k, k])
  })
  decks.push(runs)
}
// Report how the new levels sit against the ground they replace.
let above = 0,
  below = 0,
  worst = 0,
  count = 0
out.forEach((levels, id) =>
  levels.forEach((v, k) => {
    const [x, z] = sampleRail(lines[id], Math.min(lines[id].length, k * step))
    const d = v / 100 - terrain.survey(x, z)
    count++
    if (d > 0.5) above++
    if (d < -0.3) below++
    worst = Math.min(worst, d)
  }),
)
console.log(
  conflicts,
  'lines with a local headroom ramp,',
  lines.length,
  'lines',
  count,
  'samples',
  above,
  'raised >0.5 m',
  below,
  'below ground >0.3 m',
  'lowest',
  worst.toFixed(2),
)
writeFileSync('src/rail-levels.json', JSON.stringify({ step, levels: out, decks }))
