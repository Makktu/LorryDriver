// Compile the regional graph and independent British National Grid payloads.
// Only the graph and a small district index are needed before the first drive.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { Terrain } from '../src/terrain.js'
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const source = read('.checks/coventry.json')
const { origin, width, height, buildings, roads, ...rest } = source
const folder = process.argv[2] ?? '.checks/regional-tiles'
const { files, ...pack } = read(folder + '/index.json')
const size = pack.size
const chunks = new Map()
const terrain = new Terrain(origin, pack)
const dir = 'public/coventry'
mkdirSync(dir, { recursive: true })
function save(id, data) {
  writeFileSync(dir + '/' + id + '.bin', gzipSync(JSON.stringify(data), { level: 9 }))
}
for (const file of files) {
  const tile = read(folder + '/' + file)
  terrain.register(tile)
  const [e, n] = tile
  const i = (e - origin[0]) / size,
    j = (origin[1] - n) / size - 1
  chunks.set(i + ',' + j, { tile, buildings: [], corrections: [] })
}
const extra = {}
const overview = { paths: [], names: [] }
for (const building of buildings) {
  const [, , , name, points] = building
  const centre = [0, 1].map((axis) => points.reduce((s, p) => s + p[axis], 0) / points.length)
  const id = centre.map((v) => Math.floor(v / size)).join(',')
  chunks.get(id).buildings.push(building)
  // A few large warehouses reach past the standard one-tile apron.
  for (const [x, z] of points) {
    const i = Math.floor(x / size),
      j = Math.floor(z / size)
    if (
      Math.abs(i - Math.floor(centre[0] / size)) <= 1 &&
      Math.abs(j - Math.floor(centre[1] / size)) <= 1
    )
      continue
    const needs = (extra[id] ??= [])
    if (!needs.includes(i + ',' + j)) needs.push(i + ',' + j)
  }
  if (name) overview.names.push([name, ...centre])
}
for (const [id, b] of chunks) {
  if (b.buildings.length)
    overview.paths.push([
      id,
      b.buildings
        .map(
          ([, , , , p]) =>
            'M' + p.map(([x, z]) => Math.round(x * 2) + ' ' + Math.round(z * 2)).join('L') + 'Z',
        )
        .join(''),
    ])
}
const edges = []
for (const [, , width, , , p] of roads)
  for (let k = 1; k < p.length; k++) {
    const [x, z] = p[k - 1],
      dx = p[k][0] - x,
      dz = p[k][1] - z,
      len = Math.hypot(dx, dz)
    if (len) edges.push({ x, z, len, dx: dx / len, dz: dz / len, r: { w: width / 2 } })
  }
// Fit in blocks with overlapping approaches. Only the central tiles own
// corrections, so road junctions are sampled with their neighbours intact.
const block = 2000,
  halo = 250
for (let x = 0; x < width; x += block)
  for (let z = 0; z < height; z += block) {
    const nearby = edges.filter(
      (e) =>
        e.x + Math.max(0, e.dx * e.len) >= x - halo &&
        e.x + Math.min(0, e.dx * e.len) < x + block + halo &&
        e.z + Math.max(0, e.dz * e.len) >= z - halo &&
        e.z + Math.min(0, e.dz * e.len) < z + block + halo,
    )
    terrain.prepareRoads(nearby)
    for (const [key, v] of terrain.corrections) {
      const i = Math.round(key / 100000),
        j = key - i * 100000
      if (
        (x && i * 2 < x) ||
        (z && j * 2 < z) ||
        (x + block < width && i * 2 >= x + block) ||
        (z + block < height && j * 2 >= z + block)
      )
        continue
      const tile = chunks.get(Math.floor((2 * i) / size) + ',' + Math.floor((2 * j) / size))
      const mm = Math.round(v * 1000)
      if (mm) tile.corrections.push(key, mm)
    }
  }
terrain.corrections.clear()
const manifest = {}
for (const [key, b] of chunks) {
  const [e, n] = b.tile,
    id = e + '-' + n
  save(id, b)
  manifest[key] = id
}
// A separate, map-only layer. It never enters the active driving tile cache.
const heights = []
for (let z = 0; z <= height; z += 25)
  for (let x = 0; x <= width; x += 25) heights.push(Math.round(terrain.survey(x, z) * 100))
overview.step = 25
overview.heights = Buffer.from(Int16Array.from(heights).buffer).toString('base64')
save('overview', overview)
writeFileSync(
  'src/coventry.json',
  JSON.stringify({
    ...rest,
    origin,
    width,
    height,
    roads,
    buildingCount: buildings.length,
    manifest,
    extra,
    pack,
  }) + '\n',
)
console.log(roads.length, 'road sections,', buildings.length, 'buildings,', chunks.size, 'tiles')
