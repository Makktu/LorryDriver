// Check lane clearance against the streamed collision grid without
// requiring a GPU. Stub only the canvas paint operations used for textures.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { buildWorld } from '../src/world.js'
import { makeYards, route } from '../src/map.js'
const paint = new Proxy(
  {
    createImageData: () => ({ data: { set() {} } }),
    createLinearGradient: () => paint,
    createRadialGradient: () => paint,
  },
  { get: (o, k) => o[k] ?? (() => {}) },
)
global.document = { createElement: () => ({ getContext: () => paint }) }
const ys = makeYards(() => 0)
const read = async (id) => JSON.parse(gunzipSync(readFileSync('public/coventry/' + id + '.bin')))
const scene = new T.Scene()
const w = buildWorld(scene, ys, read)
import { roads, liftAt, along } from '../src/map.js'
import { collide } from '../src/sim.js'
import { laneOffset } from '../src/motorways.js'
const motor = process.argv.includes('--motorways')
const bad = new Map()
for (const r of roads.filter((r) =>
  motor
    ? r.motor
    : r.ring ||
      r.name === 'Fairfax Street' ||
      r.name === 'Cox Street' ||
      (r.from === '25712211' && r.to === '25712215'),
)) {
  for (let s = 0; s < r.len; s += 1) {
    for (const side of motor ? Array.from({ length: r.lanes }, (_, i) => i) : r.ring ? [-1, 1] : [0]) {
      const [x, z, a] = along(r, s, motor ? laneOffset(r, side) : r.w * 0.46 * side)
      if (!w.update(x, z)) await w.warm(x, z)
      const lift = liftAt(r, s)
      const hit = w.obstaclesAt(x, z).find((b) => collide({ x, z, a, lift }, b))
      if (hit) bad.set(roads.indexOf(r), [r.name, s, side, lift, hit])
    }
  }
}
assert.deepEqual([...bad], [])
console.log(motor ? 'Motorway lanes and slips clear' : 'All Ring Road lanes and selected passages clear')
