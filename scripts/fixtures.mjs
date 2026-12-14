import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { district } from '../src/map.js'
export function readTile(id) {
  return JSON.parse(gunzipSync(readFileSync('public/coventry/' + id + '.bin')))
}
export const tiles = Object.values(district.manifest).map(readTile)
export const pack = { ...district.pack, tiles: tiles.map((t) => t.tile) }
export const buildings = tiles.flatMap((t) => t.buildings)
