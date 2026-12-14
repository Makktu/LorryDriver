import structures from './structures.json' with { type: 'json' }
export { structures }
import data from './coventry.json' with { type: 'json' }

// British National Grid metres. Local X increases east, Z increases south.
export { data as district }
export const { width, height, buildingCount, green, origin, timestamp } = data
export const P = {},
  roads = [],
  edges = [],
  graph = {}
for (const [id, name, metres, from, to, points, oneway] of data.roads) {
  // The short link between the J8 merge and diverge has no street name.
  const ring =
    (metres === 7.4 && (name.startsWith('Ringway ') || name === 'A4053')) ||
    (from === '1691744886' && to === '605762')
  const r = {
    profile: structures.profiles[roads.length],
    kind: structures.classes[roads.length],
    ring,
    exit: ring ? (['605774', '605784'].includes(to) ? '1' : data.exits[to]) : null,
    id,
    name,
    w: metres / 2,
    from,
    to,
    points,
    oneway,
    parts: [],
    len: 0,
  }
  P[from] = points[0]
  P[to] = points.at(-1)
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1],
      dx = points[i][0] - x,
      dz = points[i][1] - z,
      len = Math.hypot(dx, dz)
    if (!len) continue
    const e = { r, x, z, dx: dx / len, dz: dz / len, len, s: r.len, a: Math.atan2(dx, -dz) }
    edges.push(e)
    r.parts.push(e)
    r.len += len
  }
  roads.push(r)
  ;(graph[from] ??= []).push([to, r])
  ;(graph[to] ??= []).push([from, r])
}
export const totalMetres = roads.reduce((sum, r) => sum + r.len, 0)
export const opening = roads.find((r) => r.from === 'start' && r.to === 'rem')

export const at = (e, s, l = 0) => [e.x + e.dx * s - e.dz * l, e.z + e.dz * s + e.dx * l]
export function along(r, s, l = 0) {
  const e = r.parts.find((e) => s <= e.s + e.len) || r.parts.at(-1)
  return [...at(e, s - e.s, l), e.a]
}
export const spawn = along(opening, 13, -opening.w / 2)
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
// A query in the central bucket is exact within 64 metres, including edges
// across a bucket boundary. Only open country needs the full search.
const local = new Map()
const bucket = (i, j) => i * 100000 + j
for (const e of edges) {
  const x = e.x + e.dx * e.len,
    z = e.z + e.dz * e.len
  for (let i = Math.floor(Math.min(x, e.x) / 64) - 1; i <= Math.floor(Math.max(x, e.x) / 64) + 1; i++)
    for (
      let j = Math.floor(Math.min(z, e.z) / 64) - 1;
      j <= Math.floor(Math.max(z, e.z) / 64) + 1;
      j++
    ) {
      const k = bucket(i, j)
      if (!local.has(k)) local.set(k, [])
      local.get(k).push(e)
    }
}
export function localRoads(x, z, radius) {
  const result = new Set()
  for (let i = Math.floor((x - radius) / 64); i <= Math.floor((x + radius) / 64); i++)
    for (let j = Math.floor((z - radius) / 64); j <= Math.floor((z + radius) / 64); j++)
      for (const e of local.get(bucket(i, j)) ?? []) result.add(e.r)
  return result
}
// Reuse polygon bounds for both scenery placement and satnav.
const parks = new Map()
for (const area of green) {
  const xs = area[2].map((p) => p[0]),
    zs = area[2].map((p) => p[1])
  for (let i = Math.floor(Math.min(...xs) / 250); i <= Math.floor(Math.max(...xs) / 250); i++)
    for (let j = Math.floor(Math.min(...zs) / 250); j <= Math.floor(Math.max(...zs) / 250); j++) {
      const k = bucket(i, j)
      if (!parks.has(k)) parks.set(k, [])
      parks.get(k).push(area)
    }
}
export function localGreen(x, z, r = 0) {
  if (!r) return parks.get(bucket(Math.floor(x / 250), Math.floor(z / 250))) ?? []
  const areas = new Set()
  for (let i = Math.floor((x - r) / 250); i <= Math.floor((x + r) / 250); i++)
    for (let j = Math.floor((z - r) / 250); j <= Math.floor((z + r) / 250); j++)
      for (const area of parks.get(bucket(i, j)) ?? []) areas.add(area)
  return areas
}
export function nearby(x, z, skip) {
  return (
    search(x, z, skip, local.get(bucket(Math.floor(x / 64), Math.floor(z / 64))) ?? []) ?? {
      d: Infinity,
    }
  )
}
export function nearest(x, z, skip) {
  const list = local.get(bucket(Math.floor(x / 64), Math.floor(z / 64)))
  const best = list && search(x, z, skip, list)
  return best?.d <= 64 ? best : search(x, z, skip, edges)
}
function search(x, z, skip, list) {
  let best = Infinity,
    res
  for (const e of list) {
    if (e.r === skip) continue
    const dx = x - e.x,
      dz = z - e.z,
      k = Math.min(e.len, Math.max(0, e.dx * dx + e.dz * dz))
    const d = (dx - k * e.dx) ** 2 + (dz - k * e.dz) ** 2
    if (d < best) {
      best = d
      res = { d: Math.sqrt(d), e, r: e.r, s: e.s + k, p: at(e, k), side: dz * e.dx - dx * e.dz }
    }
  }
  return res
}

// Reverse Dijkstra reuses a destination tree as the lorry moves. The heap
// and bounded cache avoid all-pairs path storage on large connected networks.
const trees = new Map()
export function shortest(start, end) {
  if (!trees.has(end)) {
    const dist = { [end]: 0 },
      via = {},
      heap = [[0, end]]
    while (heap.length) {
      const [d, k] = heap[0],
        last = heap.pop()
      if (heap.length) {
        let i = 0
        while (2 * i + 1 < heap.length) {
          let c = 2 * i + 1
          if (heap[c + 1]?.[0] < heap[c][0]) c++
          if (heap[c][0] >= last[0]) break
          heap[i] = heap[c]
          i = c
        }
        heap[i] = last
      }
      if (d !== dist[k]) continue
      for (const [from, r] of graph[k]) {
        if (r.oneway && r.to !== k) continue
        const next = d + r.len
        if (next >= (dist[from] ?? Infinity)) continue
        dist[from] = next
        via[from] = { from, to: k, r }
        let i = heap.length
        while (i > 0 && heap[(i - 1) >> 1][0] > next) {
          heap[i] = heap[(i - 1) >> 1]
          i = (i - 1) >> 1
        }
        heap[i] = [next, from]
      }
    }
    if (trees.size >= 12) trees.delete(trees.keys().next().value)
    trees.set(end, { via, dist })
  }
  const { via, dist } = trees.get(end)
  if (!(start in dist)) throw Error('Unconnected road ' + start)
  const path = []
  for (let k = start; k !== end; k = via[k].to) path.push(via[k])
  return { path, len: dist[start] }
}
export function makeYards(random = Math.random) {
  // Metres along the imported section and side of road. These are fictional
  // gameplay overlays, selected for clearance from roads and building outlines.
  const opts = [
    ['start', 'rem', 124, -1, 'St James Freight'],
    ['hub', 'wood', 65, -1, 'Woodside Stores'],
    ['bend', '370419628', 95, 1, 'Westside Logistics', true],
    ['599551887', '599551904', 88, 1, 'Meadfoot Works'],
    ['252733349', 'care', 106, 1, 'Robin Hood Depot'],
    ['411515210', '7373302828', 33, -1, 'Remembrance Goods', true],
    ['252729878', '599553651', 45, 1, 'Euston Timber'],
    ['252732014', '252732024', 64, 1, 'Yarningale Farm', true],
    ['5774608917', 'west', 110.18, -1, 'Chace Parcels'],
    ['bottom', '1668951159', 66, 1, 'Wroxall Supply', true],
    ['hub', 'wood', 186, 1, 'Middle Ride Produce', true],
  ]
  // Sample only pre-cleared sites. The first is reachable straight ahead.
  const first = opts.shift(),
    sites = [first]
  while (sites.length < 7) sites.push(...opts.splice(Math.floor(random() * opts.length), 1))
  sites.push(
    ['164835811', '26095029', 42, 1, 'Binley Exchange', true],
    ['117542828', '151030981', 177, -1, 'Progress Freight', true],
    ['155076493', '1765319997', 42, 1, 'Stoke Green Stores', true],
    ['25712223', '31021662', 42, -1, 'Wheler Road Works', true],
    ['9367872343', '9960500025', 42, -1, 'London Road Freight', true],
    ['21475700', '357371688', 87, -1, 'Daventry Road Depot', true],
    ['264207174', '264207069', 105, -1, 'Corporation Street Stores', true],
    ['276555290', '277106395', 51, -1, 'Priory Parcels', true],
    ['255068652', '265588324', 186, 1, 'Arena Distribution', true],
    ['12611699', '1586098691', 51, 1, 'University Supplies', true],
    ['21278428', '21278741', 42, -1, 'Tile Hill Goods', true],
    ['364435583', '26990981', 51, -1, 'Allesley Garden Supplies', true],
    ['26990944', '1571129941', 42, 1, 'Lake View Timber', true],
    ['420396429', '638919', 42, -1, 'Long Lane Farm', true],
    ['12290329668', '2259984', 168, 1, 'Keresley Freight', true],
    ['11582976605', '12831184061', 42, 1, 'Meggitt Components', true],
    ['393378643', '264122804', 51, -1, 'Chingford Cold Store', true],
    ['248831479', '6863895267', 60, -1, 'Deedmore Distribution', true],
    ['166671491', '158702479', 42, 1, 'Walsgrave Medical', true],
    ['148975177', '148975178', 159, -1, 'Ravensdale Works', true],
    ['251200354', '251200369', 60, -1, 'Swan Lane Depot', true],
    ['1168799777', '21587832', 105, 1, 'Beechwood Furnishings', true],
    ['21505426', '21505424', 42, -1, 'Green Lane Stores', true],
    ['117603861', '117603864', 42, 1, 'Finham Logistics', true],
    ['13532469434', '13532469394', 42, -1, 'Flints Green Farm', true],
    ['21643972', '21643941', 42, -1, 'Canley Engineering', true],
    ['21259864', '21259859', 45, 1, 'Leaf Lane Logistics', true],
  )
  return sites.map(([from, to, s, side, name, compact = false], i) => {
    const span = compact ? 22 : 32,
      depth = compact ? 40 : 46
    const r = roads.find((r) => r.from === from && r.to === to)
    const [x, z, a] = along(r, s)
    const pt = (u, v) => [
      x + Math.sin(a) * u + Math.cos(a) * side * v,
      z - Math.cos(a) * u + Math.sin(a) * side * v,
    ]
    const local = (X, Z) => [
      (X - x) * Math.sin(a) - (Z - z) * Math.cos(a),
      ((X - x) * Math.cos(a) + (Z - z) * Math.sin(a)) * side,
    ]
    return {
      name,
      compact,
      span,
      depth,
      i,
      x,
      z,
      a,
      r,
      s,
      side,
      pt,
      local,
      bay: pt(0, 22),
      inside: (x, z, pad = 0) => {
        const [u, v] = local(x, z)
        return Math.abs(u) < span + pad && v > 4 - pad && v < depth + pad
      },
    }
  })
}
// Lift is relative to the same underlying terrain on both decks. Tracking
// this separately from elevation prevents snapping to a road directly below.
export function liftAt(r, s) {
  const h = r?.profile
  if (!h) return 0
  const t = Math.min(h.length - 1, Math.max(0, (s / r.len) * (h.length - 1))),
    i = Math.min(h.length - 2, Math.floor(t))
  return (h[i] + (h[i + 1] - h[i]) * (t - i)) * 0.001
}
export function matchRoad(x, z, heading, previous) {
  let best,
    score = Infinity
  const list = local.get(bucket(Math.floor(x / 64), Math.floor(z / 64))) ?? []
  for (const e of list) {
    const dx = x - e.x,
      dz = z - e.z,
      k = Math.max(0, Math.min(e.len, dx * e.dx + dz * e.dz))
    const d = Math.hypot(dx - k * e.dx, dz - k * e.dz)
    if (d > e.r.w + 2.5) continue
    const lift = liftAt(e.r, e.s + k)
    const delta = previous == null ? 0 : Math.abs(lift - previous)
    if (delta > 1) continue
    const cost =
      d + delta * 0.32 + (Number.isFinite(heading) ? 1 - Math.abs(Math.cos(heading - e.a)) : 0)
    if (cost < score) {
      best = e
      score = cost
    }
  }
  const m = best ? search(x, z, null, [best]) : nearest(x, z)
  m.lift = best ? liftAt(m.r, m.s) : 0
  m.outside = !best
  return m
}
export function route(x, z, yard, heading, level) {
  const match = matchRoad(x, z, heading, level)
  const { r, s, p } = match,
    b = yard.r
  let best =
    r === b && (!r.oneway || s <= yard.s)
      ? { len: Math.abs(s - yard.s), steps: [[r, s, yard.s]] }
      : { len: Infinity }
  for (const i of [r.from, r.to])
    for (const j of [b.from, b.to]) {
      if ((r.oneway && i === r.from) || (b.oneway && j === b.to)) continue
      const { path, len } = shortest(i, j),
        u = i === r.from ? 0 : r.len,
        v = j === b.from ? 0 : b.len
      const total = len + Math.abs(s - u) + Math.abs(v - yard.s)
      if (total < best.len)
        best = {
          len: total,
          steps: [
            [r, s, u],
            ...path.map(({ from, r }) => (from === r.from ? [r, 0, r.len] : [r, r.len, 0])),
            [b, v, yard.s],
          ],
        }
    }
  const line = [[...p, undefined, match.lift]],
    turns = []
  let total = 0,
    last
  for (const [rd, u, v] of best.steps) {
    if (Math.abs(u - v) < 0.001) continue
    const d = Math.sign(v - u),
      a = along(rd, u)[2] + (d < 0 ? Math.PI : 0)
    if (last?.rd.ring && !rd.ring && last.rd.exit)
      turns.push({ d: total, a: -0.65, name: 'Ring Road · Exit ' + last.rd.exit })
    else if (last && last.rd.name !== rd.name && !(last.rd.ring && rd.ring))
      turns.push({ d: total, a: wrap(a - last.a), name: rd.ring ? 'Ring Road' : rd.name })
    for (let s = u; d * (v - s) > 0; s += d * 4) line.push([...along(rd, s), liftAt(rd, s)])
    total += Math.abs(v - u)
    line.push([...along(rd, v), liftAt(rd, v)])
    last = { a: along(rd, v)[2] + (d < 0 ? Math.PI : 0), rd }
  }
  const inYard = yard.inside(x, z)
  const turn = {
    d: total,
    name: yard.name,
    a: wrap(yard.a + (yard.side * Math.PI) / 2 - (last?.a ?? yard.a)),
  }
  line.push(yard.bay)
  return {
    line: inYard ? [[x, z], yard.bay] : line,
    turn: turns[0] || turn,
    dist: inYard ? distance([x, z], yard.bay) : total + distance([x, z], p) + 22,
    road: r.name,
  }
}
