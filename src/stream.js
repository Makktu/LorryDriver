import { district, origin, width, height } from './map.js'
import { Terrain } from './terrain.js'

const { manifest, pack } = district
export const size = pack.size
const key = (i, j) => i + ',' + j
export const home = (x, z) => key(Math.floor(x / size), Math.floor(z / size))

// Hosted builds request just the visible neighbourhood. The portable build
// keeps compressed payloads in inert script tags and uses the same decoder.
export async function readChunk(id, signal) {
  const tag = document.getElementById('map-' + id)
  let source
  if (tag) {
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(tag.textContent)
      : Uint8Array.from(atob(tag.textContent), (c) => c.charCodeAt(0))
    source = new Blob([bytes]).stream()
  } else {
    const timeout = AbortSignal.timeout(15000)
    const res = await fetch('./coventry/' + id + '.bin', {
      signal: signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : (signal ?? timeout),
    })
    if (!res.ok) throw Error('Map tile ' + id + ' HTTP ' + res.status)
    source = res.body
  }
  const unzip = source.pipeThrough(new DecompressionStream('gzip'))
  return new Response(unzip).json()
}

function distance(tile, x, z) {
  return Math.hypot(
    Math.max(0, Math.abs(tile.cx - x) - size / 2),
    Math.max(0, Math.abs(tile.cz - z) - size / 2),
  )
}
// Two rings. Fully built scene tiles have a one-tile data apron for long
// buildings, attitude samples, party walls and roads crossing a seam.
export function createStream(yards, create, load = readChunk) {
  const terrain = new Terrain(origin, pack)
  terrain.prepareYards(yards)
  const raw = new Map(),
    active = new Map(),
    pending = new Map(),
    retry = new Map()
  const stats = { built: 0, released: 0, peak: 0, peakData: 0, failures: 0, buildMs: 0 }
  let desired = [],
    required = new Map(),
    lastX = -1e6,
    lastZ = -1e6,
    work
  function plan(x, z) {
    lastX = x
    lastZ = z
    desired = []
    const apron = new Map()
    for (let i = Math.floor((x - 480) / size); i <= Math.floor((x + 480) / size); i++)
      for (let j = Math.floor((z - 480) / size); j <= Math.floor((z + 480) / size); j++) {
        const id = key(i, j)
        if (!manifest[id]) continue
        const t = {
          id,
          i,
          j,
          x: i * size,
          z: j * size,
          cx: (i + 0.5) * size,
          cz: (j + 0.5) * size,
          needs: [],
        }
        t.d = distance(t, x, z)
        if (t.d > (active.has(id) ? 475 : 385)) continue
        for (let a = i - 1; a <= i + 1; a++)
          for (let b = j - 1; b <= j + 1; b++) {
            const n = key(a, b)
            if (manifest[n]) t.needs.push(n)
          }
        t.needs.push(...(district.extra?.[id] ?? []))
        desired.push(t)
      }
    desired.sort((a, b) => a.d - b.d)
    for (const t of desired) for (const n of t.needs) apron.set(n, manifest[n])
    required = apron
    const keep = new Set(desired.map((t) => t.id))
    if (work && !keep.has(work.id)) {
      work.cancel()
      work = null
    }
    for (const [id, entry] of active)
      if (!keep.has(id)) {
        entry.dispose()
        active.delete(id)
        stats.released++
      }
    for (const [id, b] of raw)
      if (!required.has(id)) {
        terrain.release(...b.tile)
        for (const k of b.corrections) terrain.corrections.delete(k)
        raw.delete(id)
      }
    for (const [id, entry] of pending)
      if (!required.has(id)) {
        pending.delete(id)
        entry.controller.abort()
      }
    for (const id of retry.keys()) if (!required.has(id)) retry.delete(id)
  }
  function pump() {
    for (const [id, file] of required) {
      if (pending.size >= 6) break
      if (raw.has(id) || pending.has(id) || retry.get(id) > performance.now()) continue
      const entry = { controller: new AbortController(), task: null }
      pending.set(id, entry)
      entry.task = (async () => load(file, entry.controller.signal))()
        .then((b) => {
          if (pending.get(id) !== entry || !required.has(id)) return
          if (
            !b.tile ||
            b.tile[0] + '-' + b.tile[1] !== file ||
            !Array.isArray(b.buildings) ||
            !Array.isArray(b.corrections)
          )
            throw Error('Invalid tile ' + id)
          terrain.register(b.tile)
          const c = b.corrections
          const keys = new Float64Array(c.length / 2)
          for (let k = 0; k < c.length; k += 2) {
            terrain.corrections.set(c[k], c[k + 1] / 1000)
            keys[k / 2] = c[k]
          }
          raw.set(id, { ...b, tile: b.tile.slice(0, 2), corrections: keys })
          retry.delete(id)
          stats.peakData = Math.max(raw.size, stats.peakData)
        })
        .catch((err) => {
          if (pending.get(id) !== entry) return
          console.warn(err)
          stats.failures++
          retry.set(id, performance.now() + 1500)
        })
        .finally(() => {
          if (pending.get(id) === entry) {
            pending.delete(id)
            pump()
          }
        })
    }
  }
  function update(x, z, budget = 3) {
    if (Math.hypot(x - lastX, z - lastZ) > 10) plan(x, z)
    pump()
    const start = performance.now()
    do {
      if (!work) {
        const t = desired.find((t) => !active.has(t.id) && t.needs.every((n) => raw.has(n)))
        if (!t) break
        work = create(t, raw, terrain)
      }
      if (work.step()) {
        active.set(work.id, work)
        work = null
        stats.built++
        stats.peak = Math.max(stats.peak, active.size)
      }
    } while (performance.now() - start < budget)
    stats.buildMs = performance.now() - start
    return desired.every((t) => t.d > 170 || active.has(t.id))
  }
  const fraction = () => (raw.size + active.size) / Math.max(1, required.size + desired.length)
  async function warm(x, z, { progress } = {}) {
    for (;;) {
      update(x, z, 12)
      progress?.(fraction())
      if (desired.every((t) => active.has(t.id))) return
      if (!pending.size && retry.size) throw Error('Map data unavailable')
      if (pending.size) await Promise.race([...pending.values()].map((entry) => entry.task))
      else await new Promise((resolve) => setTimeout(resolve, 0))
    }
  }
  return {
    reset() {
      work?.cancel()
      work = null
      for (const entry of active.values()) entry.dispose()
      stats.released += active.size
      active.clear()
      lastX = lastZ = -1e6
      terrain.prepareYards(yards)
    },
    active,
    raw,
    terrain,
    stats,
    update,
    warm,
    get progress() {
      return fraction()
    },
    get failed() {
      return retry.size > 0
    },
  }
}
