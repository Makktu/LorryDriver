// Exercise real scene construction and eviction along a satnav path without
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
const a = ys[0],
  b = ys.find((y) => y.name === 'Keresley Freight')
await w.warm(...a.bay)
const times = []
let stalls = 0
for (const [from, to] of [
  [a, b],
  [b, a],
]) {
  const path = route(from.x, from.z, to)
  for (const [x, z] of path.line) {
    const start = performance.now()
    if (!w.update(x, z)) {
      stalls++
      await w.warm(x, z)
    }
    times.push(performance.now() - start)
    assert(Number.isFinite(w.terrain.height(x, z)))
    await new Promise((resolve) => setImmediate(resolve))
  }
  await w.warm(...to.bay)
  console.log(
    to.name,
    Math.round(path.dist),
    'm',
    w.active.size,
    'live',
    w.raw.size,
    'data',
    w.stats.released,
    'released',
  )
  assert.equal(w.active.size, scene.children.length)
}
times.sort((a, b) => a - b)
console.log(w.stats, { stalls, steps: times.length, p95: times[Math.floor(times.length * 0.95)] })
assert(w.stats.peak < 28 && w.stats.peakData < 60 && w.stats.released > 35 && !w.stats.failures)
