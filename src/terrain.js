import { matchRoad } from './map.js'
// Heights in metres ODN. Grid keys stay in the National Grid when the local
// rendering origin moves. A one-sample overlap keeps derivatives continuous.
function cubic(a, b, c, d, t) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}
function row(data, i, t) {
  return cubic(data[i - 1], data[i], data[i + 1], data[i + 2], t)
}
// Uniform cubic B-spline. Filter the combined survey and road corrections,
// so their separate grids cannot leave creases in the finished surface.
function spline(a, b, c, d, t) {
  return (a + 4 * b + c + t * (3 * (c - a) + t * (3 * (a - 2 * b + c) + t * (d - a + 3 * (b - c))))) / 6
}
export class Terrain {
  constructor(origin, pack) {
    if (pack.crs !== 'EPSG:27700' || pack.datum !== 'ODN')
      throw Error('Incompatible terrain coordinates')
    this.origin = origin
    this.size = pack.size
    this.step = pack.step
    this.bounds = pack.lidarBounds
    this.tiles = new Map()
    this.pads = new Map()
    // Fixed-size cache of 2 m control points. Streaming changes the available
    // corrections, so never retain a sample across a tile change.
    this.keys = new Float64Array(65536)
    this.samples = new Float64Array(65536)
    this.rawKeys = new Float64Array(65536)
    this.rawSamples = new Float64Array(65536)
    this.stale = true
    this.corrections = new Map()
    for (const tile of pack.tiles) this.register(tile)
  }
  register([e, n, base, encoded, step = this.step, border]) {
    this.stale = true
    if (!this.tiles.has(e)) this.tiles.set(e, new Map())
    const tile = { base, encoded, step }
    if (border) tile.outer = { base: border[0], encoded: border[1], step: border[2] }
    this.tiles.get(e).set(n, tile)
  }
  release(e, n) {
    const column = this.tiles.get(e)
    if (!column) return
    this.stale = true
    column.delete(n)
    if (!column.size) this.tiles.delete(e)
  }
  survey(x, z) {
    const E = this.origin[0] + x,
      N = this.origin[1] - z
    const e = Math.floor(E / this.size) * this.size,
      n = Math.floor(N / this.size) * this.size
    const tile = this.tiles.get(e)?.get(n)
    if (!tile) throw Error('Missing terrain tile at ' + e + ', ' + n)
    const y = this.sample(tile, E - e, N - n)
    if (!tile.outer) return y
    const [, south, east, north] = this.bounds
    const t = Math.min(1, Math.min(N - south, east - E, north - N) / 225)
    const outer = this.sample(tile.outer, E - e, N - n)
    return outer + (y - outer) * t * t * (3 - 2 * t)
  }
  sample(tile, dx, dz) {
    const w = this.size / tile.step + 3
    if (!tile.data) {
      const bytes = atob(tile.encoded)
      if (bytes.length !== w * w * 2) throw Error('Invalid elevation grid')
      const data = new Uint16Array(w * w)
      for (let i = 0; i < data.length; i++)
        data[i] = bytes.charCodeAt(i * 2) + 256 * bytes.charCodeAt(i * 2 + 1)
      tile.data = data
      tile.encoded = null
    }
    const X = dx / tile.step,
      Y = dz / tile.step
    const col = Math.floor(X),
      j = Math.floor(Y),
      u = X - col
    const i = (j + 1) * w + col + 1,
      d = tile.data
    return (
      (tile.base +
        cubic(row(d, i - w, u), row(d, i, u), row(d, i + w, u), row(d, i + 2 * w, u), Y - j)) /
      100
    )
  }
  // A bank beside a road can skew the transverse gradient of a smoothed DTM.
  // Blend towards centreline heights on a sparse 2 m grid. Adjacent segments
  // share samples at junctions. Fade the correction out across the verges.
  prepareRoads(edges) {
    const cells = new Map()
    for (const { x, z, dx, dz, len, r } of edges) {
      const radius = r.w + 6
      const x1 = x + dx * len,
        z1 = z + dz * len
      for (let i = Math.floor((Math.min(x, x1) - radius) / 2); i * 2 <= Math.max(x, x1) + radius; i++)
        for (
          let j = Math.floor((Math.min(z, z1) - radius) / 2);
          j * 2 <= Math.max(z, z1) + radius;
          j++
        ) {
          const along = Math.min(len, Math.max(0, (2 * i - x) * dx + (2 * j - z) * dz))
          const u = x + along * dx,
            v = z + along * dz
          const d = Math.hypot(2 * i - u, 2 * j - v)
          if (d >= radius) continue
          const id = i * 100000 + j
          const k = cells.get(id) ?? { sum: 0, w: 0, fade: 0 }
          const t = Math.min(1, (radius - d) / 6),
            w = (t * t) / (4 + d * d)
          k.offset = Math.min(k.offset ?? Infinity, d - r.w)
          k.sum += this.survey(u, v) * w
          k.w += w
          k.fade = Math.max(k.fade, t * t * (3 - 2 * t))
          cells.set(id, k)
        }
    }
    this.stale = true
    this.corrections.clear()
    for (const [id, k] of cells) {
      const i = Math.round(id / 100000),
        j = id - i * 100000
      k.raw = this.survey(i * 2, j * 2)
      k.y = k.raw + 0.82 * k.fade * (k.sum / k.w - k.raw)
    }
    // Bare-earth LiDAR drops through some bridge decks. Extend a bounded
    // gradient from the higher approach across these gaps, fading at verges.
    const steps = [1, 100000, -1, -100000, 100001, 99999, -99999, -100001]
    let frontier = cells.keys()
    while (true) {
      const changed = new Set()
      for (const id of frontier) {
        const src = cells.get(id)
        if (src.offset > 1.8) continue
        for (let j = 0; j < 8; j++) {
          const other = id + steps[j],
            dst = cells.get(other)
          if (!dst) continue
          const floor = src.y - (j < 4 ? 0.144 : 0.204)
          if (dst.y < floor) {
            dst.y = floor
            changed.add(other)
          }
        }
      }
      if (!changed.size) break
      frontier = changed
    }
    // Taper the raised shoulders into the original embankment.
    for (let m = 0; m < 3; m++)
      for (const [id, k] of cells) {
        if (k.offset <= 1.8) continue
        for (const step of steps) {
          const n = cells.get(id + step)
          if (n && n.offset < k.offset) k.y = Math.max(k.y, n.y - 0.85)
        }
      }
    for (const [id, k] of cells) {
      this.corrections.set(id, k.y - k.raw)
    }
  }
  rawControl(i, j) {
    const key = i * 100000 + j
    const slot = (i * 257 + j) & 65535
    if (this.rawKeys[slot] !== key) {
      const x = i * 2,
        z = j * 2
      const e = Math.floor((this.origin[0] + x) / this.size) * this.size
      const n = Math.floor((this.origin[1] - z) / this.size) * this.size
      if (!this.tiles.get(e)?.has(n)) return NaN
      this.rawSamples[slot] = this.survey(x, z) + (this.corrections.get(key) ?? 0)
      this.rawKeys[slot] = key
    }
    return this.rawSamples[slot]
  }
  control(i, j) {
    const key = i * 100000 + j
    const slot = (i * 257 + j) & 65535
    if (this.keys[slot] !== key) {
      const y = this.rawControl(i, j)
      // Round local ridges, limiting movement next to steep cuttings.
      const axial =
        this.rawControl(i - 1, j) +
        this.rawControl(i + 1, j) +
        this.rawControl(i, j - 1) +
        this.rawControl(i, j + 1)
      const diagonal =
        this.rawControl(i - 1, j - 1) +
        this.rawControl(i + 1, j - 1) +
        this.rawControl(i - 1, j + 1) +
        this.rawControl(i + 1, j + 1)
      const delta = (2 * axial + diagonal - 12 * y) / 16
      this.samples[slot] = y + Math.max(-0.055, Math.min(0.055, delta))
      this.keys[slot] = key
    }
    return this.samples[slot]
  }
  strip(i, j, u) {
    return spline(
      this.control(i - 1, j),
      this.control(i, j),
      this.control(i + 1, j),
      this.control(i + 2, j),
      u,
    )
  }
  roadHeight(x, z) {
    if (this.stale) {
      this.keys.fill(NaN)
      this.rawKeys.fill(NaN)
      this.stale = false
    }
    const i = Math.floor(x / 2),
      j = Math.floor(z / 2),
      u = x / 2 - i
    const y = spline(
      this.strip(i, j - 1, u),
      this.strip(i, j, u),
      this.strip(i, j + 1, u),
      this.strip(i, j + 2, u),
      z / 2 - j,
    )
    return Number.isFinite(y) ? y : this.survey(x, z)
  }
  // Level only the fictional loading pads. Limit the rise from the gate
  // and blend back into the surrounding ground beyond the fence.
  prepareYards(yards) {
    this.pads.clear()
    for (const y of yards) {
      const pad = { y }
      const radius = Math.hypot(y.span + 14, y.depth + 14)
      for (let i = Math.floor((y.x - radius) / this.size); i * this.size <= y.x + radius; i++)
        for (let j = Math.floor((y.z - radius) / this.size); j * this.size <= y.z + radius; j++) {
          const cell = i * 100000 + j
          if (!this.pads.has(cell)) this.pads.set(cell, [])
          this.pads.get(cell).push(pad)
        }
    }
  }
  height(x, z) {
    const raw = this.roadHeight(x, z)
    const pads = this.pads.get(Math.floor(x / this.size) * 100000 + Math.floor(z / this.size))
    if (!pads) return raw
    for (const padInfo of pads) {
      const { y } = padInfo
      const [u, v] = y.local(x, z)
      const t = Math.min(1, (y.depth + 14 - v) / 14, (y.span + 14 - Math.abs(u)) / 14)
      if (t <= 0 || v <= 5) continue
      // Build the ramp from the edge of the carriageway, avoiding the
      // original bank beneath the yard. Keep it level from the bay onwards.
      if (padInfo.level === undefined) {
        const entrance = this.roadHeight(...y.pt(0, 5))
        padInfo.level = entrance + Math.min(0.12, Math.max(-0.12, this.survey(...y.bay) - entrance))
      }
      const level = padInfo.level
      let pad = level
      if (v < 18) {
        const edge = this.roadHeight(...y.pt(u, 5))
        const s = (v - 5) / 13
        pad = edge + (level - edge) * s * s * (3 - 2 * s)
      }
      return raw + (pad - raw) * t * t * (3 - 2 * t)
    }
    return raw
  }
  vehiclePose(vehicle, front = 2.78, rear = 2.48, halfTrack = 1.05) {
    const { x, z, a } = vehicle
    const m = matchRoad(x, z, a, vehicle.lift)
    vehicle.lift = m.lift
    const pose = this.pose(x, z, a, front, rear, halfTrack)
    if (!m.r.profile && !m.lift) return pose
    const f = matchRoad(x + Math.sin(a) * front, z - Math.cos(a) * front, a, m.lift).lift
    const b = matchRoad(x - Math.sin(a) * rear, z + Math.cos(a) * rear, a, m.lift).lift
    pose.grade += (f - b) / (front + rear)
    pose.pitch = Math.atan(pose.grade)
    pose.y += (f * rear + b * front) / (front + rear)
    return pose
  }
  pose(x, z, a, front = 2.78, rear = 2.48, halfTrack = 1.05) {
    const s = Math.sin(a),
      c = Math.cos(a)
    const f = this.height(x + s * front, z - c * front),
      b = this.height(x - s * rear, z + c * rear)
    const right = this.height(x + c * halfTrack, z + s * halfTrack),
      left = this.height(x - c * halfTrack, z - s * halfTrack)
    const grade = (f - b) / (front + rear)
    return {
      y: b + grade * rear,
      grade,
      pitch: Math.atan(grade),
      roll: Math.atan((right - left) / (2 * halfTrack)),
    }
  }
}
