// Run after rail-levels.js. Join the rendered rail strips across map tiles.
// Where sidings change their nearest service, the two height estimates can
// be metres apart. Relax these links offline and store only changed joints.
import { writeFileSync } from 'node:fs'
import { tiles, pack } from './fixtures.mjs'
import { district, origin } from '../src/map.js'
import { Terrain } from '../src/terrain.js'
import { bridgeHeight, spans, jointKey } from '../src/countryside.js'
import { railLevel } from '../src/rail-level.js'
import { crossings } from '../src/railway.js'
const terrain = new Terrain(origin, pack)
for (const { corrections: c } of tiles)
  for (let k = 0; k < c.length; k += 2) terrain.corrections.set(c[k], c[k + 1] / 1000)
const raw = new Map(Object.keys(district.manifest).map((k, i) => [k, tiles[i]])),
  size = pack.size
const nodes = new Map(),
  edges = []
for (const [key, tile] of raw) {
  if (!tile.rural?.some(([k]) => k === 'rail')) continue
  const [i, j] = key.split(',').map(Number),
    needs = []
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++) if (raw.has(a + ',' + b)) needs.push(a + ',' + b)
  const area = { x: i * size, z: j * size, cx: (i + 0.5) * size, cz: (j + 0.5) * size, needs }
  const lift = bridgeHeight(area, raw, terrain)
  function joint(x, z) {
    const id = jointKey(x, z)
    if (!nodes.has(id)) {
      const y = terrain.height(x, z) + lift(x, z)
      const fixed = crossings.some((c) => Math.hypot(x - c.x, z - c.z) < 12)
      const weight = fixed ? 0 : railLevel(x, z)?.d < 1 ? 0.04 : 1
      nodes.set(id, { initial: y, y, weight, links: [] })
    }
    return nodes.get(id)
  }
  for (const [kind, , points] of tile.rural)
    if (kind === 'rail') {
      for (const [x, z, a, d] of spans(area, points, 6)) {
        const u = (Math.cos(a) * d) / 2,
          v = (-Math.sin(a) * d) / 2
        const start = joint(x - u, z - v),
          end = joint(x + u, z + v)
        start.links.push([end, d])
        end.links.push([start, d])
        edges.push([start, end, d])
      }
    }
}
const bends = [...nodes.values()].filter((n) => n.links.length === 2)
for (let pass = 0; pass < 160; pass++) {
  for (const mid of bends) {
    const [[a, l], [b, r]] = mid.links
    const bend = (a.y - mid.y) / l + (b.y - mid.y) / r
    if (Math.abs(bend) < 0.009) continue
    const step = (((bend - Math.sign(bend) * 0.009) * l * r) / (l + r)) * 0.5
    const total = a.weight + b.weight + 2 * mid.weight
    if (!total) continue
    mid.y += (step * 2 * mid.weight) / total
    a.y -= (step * a.weight) / total
    b.y -= (step * b.weight) / total
  }
  for (const [a, b, d] of edges) {
    const g = b.y - a.y,
      extra = Math.abs(g) - 0.055 * d
    if (extra <= 0 || !(a.weight + b.weight)) continue
    const step = (Math.sign(g) * extra) / (a.weight + b.weight)
    a.y += step * a.weight
    b.y -= step * b.weight
  }
}
const out = {}
for (const [id, n] of nodes) if (Math.abs(n.initial - n.y) > 0.0005) out[id] = Math.round(n.y * 1000)
const worst = edges.reduce((v, [a, b, d]) => Math.max(v, Math.abs(a.y - b.y) / d), 0)
console.log(
  edges.length,
  'rail spans,',
  Object.keys(out).length,
  'adjusted joints, maximum grade',
  worst,
)
writeFileSync('src/rail-joints.json', JSON.stringify(out))
