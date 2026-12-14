// Sample the packed, corrected road surface including depot approaches.
import { roads, origin, along } from '../src/map.js'
import { Terrain } from '../src/terrain.js'
import { pack, tiles } from './fixtures.mjs'
import { writeFileSync } from 'node:fs'
const terrain = new Terrain(origin, pack)
for (const { corrections: c } of tiles)
  for (let k = 0; k < c.length; k += 2) terrain.corrections.set(c[k], c[k + 1] / 1000)
writeFileSync(
  '.checks/base.json',
  JSON.stringify(
    roads.map((r) => {
      const n = Math.ceil(r.len / 3)
      return Array.from({ length: n + 1 }, (_, i) => terrain.height(...along(r, (r.len * i) / n)))
    }),
  ),
)
