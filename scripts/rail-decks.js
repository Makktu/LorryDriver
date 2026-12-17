// Build road spans over the packed rail network after scripts/structures.py.
import { writeFileSync } from 'node:fs'
import { tiles, pack } from './fixtures.mjs'
import { roads, localRoads, origin, along, structures, graph } from '../src/map.js'
import { crossings } from '../src/railway.js'
import { Terrain } from '../src/terrain.js'

const terrain = new Terrain(origin, pack)
const hits = [],
  bridges = []
for (const {
  tile: [e, n],
  rural = [],
  corrections: c,
} of tiles) {
  for (let i = 0; i < c.length; i += 2) terrain.corrections.set(c[i], c[i + 1] / 1000)
  for (const [kind, flags, pts] of rural) {
    if (kind !== 'rail') continue
    for (let i = 1; i < pts.length; i++) {
      const [u, v] = pts[i - 1],
        dx = pts[i][0] - u,
        dz = pts[i][1] - v
      const x = u + e - origin[0],
        z = v + origin[1] - n - pack.size
      if (flags & 1) bridges.push({ x, z, dx, dz })
      for (const r of localRoads(x, z, Math.hypot(dx, dz))) {
        for (const a of r.parts) {
          const den = dx * a.dz - dz * a.dx
          if (Math.abs(den) < 1e-6) continue
          const t = ((a.x - x) * a.dz - (a.z - z) * a.dx) / den
          const l = ((a.x - x) * dz - (a.z - z) * dx) / den
          if (t < 0 || t > 1 || l < 0 || l > a.len) continue
          const s = a.s + l
          if (hits.some((h) => h.r === r && Math.abs(h.s - s) < 0.2)) continue
          hits.push({
            r,
            s,
            x: x + dx * t,
            z: z + dz * t,
          })
        }
      }
    }
  }
}
for (const h of hits) {
  const { x, z } = h
  h.grade = crossings.some((c) => Math.hypot(x - c.x, z - c.z) < 12)
  h.gap = Infinity
  for (const b of bridges) {
    const t = Math.min(
      1,
      Math.max(0, ((x - b.x) * b.dx + (z - b.z) * b.dz) / (b.dx * b.dx + b.dz * b.dz || 1)),
    )
    h.gap = Math.min(h.gap, Math.hypot(b.x + b.dx * t - x, b.z + b.dz * t - z))
  }
  // Parallel tracks in a station throat can share one tagged rail bridge.
  h.deck = h.gap < 45 && !h.grade
}
// Sample only affected roads, sharing junction heights across all arms.
// The new ramps must respect existing flyovers as well as the railway.
const samples = new Map(),
  nodes = new Map(),
  queue = []
const index = new Map(roads.map((r, i) => [r, i]))
function sample(r, k) {
  const n = Math.ceil(r.len / 3)
  const i = index.get(r)
  const end = k === 0 ? r.from : k === n ? r.to : null
  if (end && nodes.has(end)) return nodes.get(end)
  const base = terrain.height(...along(r, (r.len * k) / n))
  const y = base + (structures.profiles[i]?.[k] ?? 0) / 1000
  const p = { base, y, original: y, links: [], end }
  if (end) nodes.set(end, p)
  return p
}
function section(r) {
  if (!samples.has(r)) {
    const n = Math.ceil(r.len / 3)
    const row = Array.from({ length: n + 1 }, (_, k) => sample(r, k))
    for (let k = 1; k <= n; k++) {
      row[k].links.push([row[k - 1], r.len / n])
      row[k - 1].links.push([row[k], r.len / n])
    }
    samples.set(r, row)
  }
  return samples.get(r)
}
function near(r, s) {
  const row = section(r)
  return row[Math.round(((row.length - 1) * s) / r.len)]
}
function raise(p, y) {
  if (y <= p.y + 0.0001) return
  p.y = y
  if (p.end) for (const [, r] of graph[p.end]) section(r)
  queue.push(p)
}
for (const h of hits) {
  if (h.grade || h.deck) continue
  const p = near(h.r, h.s)
  // Measure the clearance from the railway itself. Bare-earth LiDAR drops
  // through the deck to the track, while the road's ground correction may
  // already carry the carriageway across at its real height.
  raise(p, terrain.survey(h.x, h.z) + 7.65)
}
for (let pass = 0; queue.length; pass++) {
  if (pass > 10) throw Error('Inconsistent rail levels')
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]
    for (const [q, d] of p.links) raise(q, p.y - d * 0.056)
  }
  queue.length = 0
  for (const [i, s, j, t] of structures.crossings) {
    if (!samples.has(roads[j])) continue
    const bottom = near(roads[j], t)
    if (bottom.y > bottom.original) raise(near(roads[i], s), bottom.y + 7.15)
  }
}
const changed = new Set()
for (const row of samples.values()) for (const p of row) if (p.y > p.original) changed.add(p)
for (let pass = 0; pass < 5; pass++) {
  const updates = []
  for (const p of changed) {
    let w = 0,
      sum = 0
    for (const [q, d] of p.links) {
      sum += q.y / d
      w += 1 / d
    }
    updates.push([p, Math.max(p.original, (p.y + sum / w) / 2)])
  }
  for (const [p, y] of updates) p.y = y
}
const profiles = {}
for (const [r, row] of samples) {
  if (row.some((p) => p.y > p.original + 0.0005))
    profiles[index.get(r)] = row.map((p) => Math.round((p.y - p.base) * 1000))
}
const spans = hits.filter((h) => !h.grade).map((h) => [index.get(h.r), +h.s.toFixed(2), h.deck ? 1 : 0])
console.log(spans.length, 'rail intersections', Object.keys(profiles).length, 'road profiles')
writeFileSync('src/rail-decks.json', JSON.stringify({ profiles, spans }))
