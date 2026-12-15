// Exercise real scene construction and eviction along a satnav path without
// requiring a GPU. Stub only the canvas paint operations used for textures.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { buildWorld } from '../src/world.js'
import { control, makeYards, route } from '../src/map.js'
const paint = new Proxy(
  {
    createImageData: () => ({ data: { set() {} } }),
    createLinearGradient: () => paint,
    createRadialGradient: () => paint,
  },
  { get: (o, k) => o[k] ?? (() => {}) },
)
global.document = { createElement: () => ({ getContext: () => paint }) }
if (process.argv.includes('--motorways')) control.set('Roadworks')
const ys = makeYards(() => 0)
const read = async (id) => JSON.parse(gunzipSync(readFileSync('public/coventry/' + id + '.bin')))
const scene = new T.Scene()
const w = buildWorld(scene, ys, read)
const a = ys[0],
  b = ys.find((y) => y.name === 'Keresley Freight')
await w.warm(...a.bay)
const times = []
let stalls = 0
const stops = process.argv.includes('--motorways')
  ? [a, ys.at(-1), ys.find((y) => y.town === 'Rugby'), ys.find((y) => y.town === 'Bedworth'), a]
  : process.argv.includes('--regional')
    ? [
        a,
        ...['Rugby', 'Nuneaton', 'Bedworth', 'Leamington Spa'].map((t) => ys.find((y) => y.town === t)),
        a,
      ]
    : [a, b, a]
for (let k = 1; k < stops.length; k++) {
  const from = stops[k - 1],
    to = stops[k]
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
    path.motorways,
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

if (process.argv.includes('--trains')) {
  const { trains } = await import('../src/trains.js')
  const { crossings, updateCrossings } = await import('../src/railway.js')
  const group = new T.Group()
  const sync = trains(group, w, { play() {} })
  const samples = []
  for (const c of crossings) {
    const p = { x: c.x - 30 * c.dx, z: c.z - 30 * c.dz }
    await w.warm(p.x, p.z)
    let peak = 0
    for (let i = 0; i < 65 * 60; i++) {
      const t = i / 60,
        begin = performance.now()
      updateCrossings(t, 1 / 60, p, [])
      sync(t, p)
      samples.push(performance.now() - begin)
      for (const m of group.children) assert(m.count < m.instanceMatrix.count)
      peak = Math.max(peak, group.children[0].count)
    }
    assert(peak > 125)
    console.log(c.r.name, peak, 'body instances')
  }
  samples.sort((a, b) => a - b)
  console.log(
    'Rail update samples',
    samples.length,
    'p95 ms',
    samples[Math.floor(samples.length * 0.95)],
  )
}
