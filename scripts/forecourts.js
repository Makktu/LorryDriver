// Search both verges near each mapped petrol station for a drive-through HGV bay.
import { writeFileSync } from 'node:fs'
import { roads, nearby, localRoads, along, makeYards, distance, locality } from '../src/map.js'
import { tiles, buildings } from './fixtures.mjs'
import { footprintIndex } from '../src/buildings.js'
import { coverAt } from '../src/countryside.js'
import data from '../src/services.json' with { type: 'json' }
const yards = makeYards(),
  { built } = footprintIndex(buildings)
const rural = new Map(
  tiles.map((t) => [
    [(t.tile[0] - 426000) / 250, (297000 - t.tile[1]) / 250 - 1].join(','),
    t.rural ?? [],
  ]),
)
const sites = []
const totals = {}
for (const [[x, z], name] of data.sites) {
  let best = 80,
    site
  for (const r of localRoads(x, z, 80)) {
    if (r.motor || r.circle || r.profile || r.len < 34) continue
    for (let s = 16; s <= r.len - 16; s += 4) {
      const [u, v, a] = along(r, s)
      if (Math.hypot(u - x, v - z) > 85) continue
      for (const side of [-1, 1]) {
        if (r.oneway && side === 1) continue
        const pt = (i, j) => [
          u + i * Math.sin(a) + side * j * Math.cos(a),
          v - i * Math.cos(a) + side * j * Math.sin(a),
        ]
        const bay = pt(0, r.w + 8)
        const cost = distance(bay, [x, z])
        if (
          cost >= best ||
          sites.some((q) => distance(q.bay, bay) < 95) ||
          yards.some((y) => distance(y.bay, bay) < 52)
        )
          continue
        let clear = true
        check: for (let i = -15; i <= 15; i += 3)
          for (let j = 2; j <= 14; j += 3) {
            const [X, Z] = pt(i, r.w + j)
            const road = nearby(X, Z, r)
            const layer = rural.get(Math.floor(X / 250) + ',' + Math.floor(Z / 250))
            if (
              !layer ||
              built(X, Z, 2.2) ||
              road.d < (road.r?.w ?? 0) + 1.5 ||
              nearby(X, Z).d < r.w + 0.6 ||
              ['water', 'rail'].includes(coverAt(layer, X % 250, Z % 250, 2))
            ) {
              clear = false
              break check
            }
          }
        if (clear) {
          best = cost
          site = { name, bay, id: roads.indexOf(r), s, side }
        }
      }
    }
  }
  if (site) {
    sites.push(site)
    const k = locality(...site.bay)
    totals[k] = (totals[k] || 0) + 1
  }
}
console.log(sites.length, totals)
writeFileSync(
  'src/forecourts.json',
  JSON.stringify(sites.map(({ name, id, s, side }) => [id, s, side, name])),
)
