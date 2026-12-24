import railDecks from './rail-decks.json' with { type: 'json' }
import { MotorwayControl, delay } from './control.js'
import { configureMotorways } from './motorways.js'
import signs from './rules.json' with { type: 'json' }
import structures from './structures.json' with { type: 'json' }
export { structures }
import data from './coventry.json' with { type: 'json' }

// British National Grid metres. Local X increases east, Z increases south.
export { data as district }
export const { width, height, buildingCount, green, origin, timestamp } = data
export const towns = [
  ['Coventry', 7410, 18030],
  ...data.places
    .filter(([s]) => ['Rugby', 'Royal Leamington Spa', 'Nuneaton', 'Bedworth', 'Hinckley'].includes(s))
    .map(([s, x, z]) => [s.replace('Royal ', ''), x, z]),
]
export function locality(x, z) {
  let result = 'Warwickshire',
    best = Infinity
  for (const [town, u, v] of towns) {
    const d = Math.hypot(x - u, z - v)
    if (d < best && d < (town === 'Coventry' ? 6800 : town === 'Bedworth' ? 2800 : 3800)) {
      best = d
      result = town
    }
  }
  return result
}
export const P = {},
  roads = [],
  edges = [],
  graph = {}
for (const [id, name, metres, from, to, points, oneway] of data.roads) {
  // Keep long straight rural spans inside the rendering tile's data apron.
  for (let j = points.length - 1; j > 0; j--) {
    const [x, z] = points[j - 1],
      dx = points[j][0] - x,
      dz = points[j][1] - z
    const count = Math.ceil(Math.hypot(dx, dz) / 150)
    for (let k = count - 1; k > 0; k--) points.splice(j, 0, [x + (dx * k) / count, z + (dz * k) / count])
  }
  // The short link between the J8 merge and diverge has no street name.
  const ring =
    (metres === 7.4 && (name.startsWith('Ringway ') || name === 'A4053')) ||
    (from === '1691744886' && to === '605762')
  const r = {
    index: roads.length,
    railRamp: !!railDecks.profiles[roads.length],
    profile: railDecks.profiles[roads.length] ?? structures.profiles[roads.length],
    kind: structures.classes[roads.length],
    ring,
    exit: ring ? (['605774', '605784'].includes(to) ? '1' : data.exits[to]) : null,
    id,
    name,
    ref: data.refs?.[id],
    label: data.refs?.[id] && !name.includes(data.refs[id]) ? data.refs[id] + ' · ' + name : name,
    w: metres / 2,
    from,
    to,
    points,
    oneway,
    parts: [],
    len: 0,
  }
  r.mainline = r.kind === 'motorway'
  r.slip = r.kind === 'motorway_link'
  r.motor = r.mainline || r.slip
  // Routing costs are estimated seconds per metre. Keep actual metres
  // separate for freight payment, trip distance and turn countdowns.
  const cruising = r.mainline
    ? 56
    : r.slip
      ? 34
      : ring
        ? 36
        : r.kind === 'trunk'
          ? 48
          : r.kind === 'primary'
            ? 36
            : r.kind === 'secondary'
              ? 31
              : r.kind === 'tertiary'
                ? 26
                : r.kind === 'living_street'
                  ? 12
                  : 20
  const tags = signs.ways[id] ?? {}
  const rate = (limit) => {
    const posted = limit?.endsWith(' mph') ? parseFloat(limit) : Number(limit) * 0.621371
    return 1 / (0.44704 * Math.min(cruising, posted || cruising))
  }
  r.cost = ['forward', 'backward'].map((dir) => rate(tags['maxspeed:' + dir] || tags.maxspeed))
  if (tags.oneway === '-1') r.cost.reverse()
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
if (structures.classes.length === roads.length) configureMotorways(roads, graph, data.junctions)
export const totalMetres = roads.reduce((sum, r) => sum + r.len, 0)
export const opening = roads.find((r) => r.from === 'start' && r.to === 'rem')

export const at = (e, s, l = 0) => [e.x + e.dx * s - e.dz * l, e.z + e.dz * s + e.dx * l]
export function along(r, s, l = 0) {
  // A single M6 section can be nearly nine kilometres long.
  let lo = 0,
    hi = r.parts.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1,
      part = r.parts[mid]
    if (s <= part.s + part.len) hi = mid
    else lo = mid + 1
  }
  const e = r.parts[lo]
  return [...at(e, s - e.s, l), e.a]
}
export const control = new MotorwayControl(roads, along)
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
// The spatial index includes an apron of one bucket on every side.
export function roadEdgesAt(x, z) {
  return local.get(bucket(Math.floor(x / 64), Math.floor(z / 64))) ?? []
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
// A lower road can be nearer in plan than the lane on the adjacent deck.
// Test every neighbouring span before installing a solid median barrier.
export function clearMedian(x, z, road, lift) {
  for (const e of roadEdgesAt(x, z)) {
    if (e.r === road) continue
    const u = x - e.x,
      v = z - e.z
    const d = u * e.dx + v * e.dz
    if (d < -7 || d > e.len + 7 || Math.abs(u * e.dz - v * e.dx) > e.r.w + 1) continue
    // The next section of the same carriageway shares the median.
    // Preserve the full exclusion distance at merges and diverges.
    if (
      e.r.mainline &&
      (e.r.from === road.to || e.r.to === road.from) &&
      graph[e.r.from === road.to ? road.to : road.from].length === 2 &&
      Math.abs(u * e.dz - v * e.dx) > e.r.w + 0.18
    )
      continue
    if (Math.abs(liftAt(e.r, e.s + Math.max(0, Math.min(d, e.len))) - lift) < 3.8) return false
  }
  return true
}
export function nearby(x, z, skip) {
  return (
    search(x, z, skip, roadEdgesAt(x, z)) ?? {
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
const nodeIds = Object.keys(graph)
const nodeIndex = new Map(nodeIds.map((id, i) => [id, i]))
const trees = new Map()
let liveRevision = -1
function destinationTree(end, fast) {
  const live = fast === 'live'
  if (live && liveRevision !== control.revision) {
    for (const key of trees.keys()) if (key.startsWith('live:')) trees.delete(key)
    liveRevision = control.revision
  }
  const key = (live ? 'live:' + control.revision + ':' : fast ? 'time:' : 'metres:') + end
  let tree = trees.get(key)
  if (tree) {
    trees.delete(key)
    trees.set(key, tree)
    return tree
  }
  const destination = nodeIndex.get(String(end))
  if (destination === undefined) throw Error('Unknown road ' + end)
  // One fixed-width distance and two indices per graph node. Retaining
  // entire objects for every node in 12 destination trees was expensive.
  const dist = new Float64Array(nodeIds.length)
  const nextNode = new Int32Array(nodeIds.length)
  const nextRoad = new Int32Array(nodeIds.length)
  dist.fill(Infinity)
  dist[destination] = 0
  const heap = [[0, destination]]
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
    const id = nodeIds[k]
    for (const [from, r] of graph[id]) {
      if (r.oneway && r.to !== id) continue
      const source = nodeIndex.get(from)
      const next =
        d + r.len * (fast ? r.cost[+(r.from !== from)] : 1) + (live && r.control ? delay(r) : 0)
      if (next >= dist[source]) continue
      dist[source] = next
      nextNode[source] = k
      nextRoad[source] = r.index
      let i = heap.length
      while (i > 0 && heap[(i - 1) >> 1][0] > next) {
        heap[i] = heap[(i - 1) >> 1]
        i = (i - 1) >> 1
      }
      heap[i] = [next, source]
    }
  }
  if (trees.size >= 12) trees.delete(trees.keys().next().value)
  tree = { dist, nextNode, nextRoad, destination }
  trees.set(key, tree)
  return tree
}
function pathFrom(tree, start, fast) {
  const source = nodeIndex.get(String(start))
  const cost = tree.dist[source]
  if (!Number.isFinite(cost)) throw Error('Unconnected road ' + start)
  const path = []
  for (let k = source; k !== tree.destination;) {
    const next = tree.nextNode[k]
    path.push({ from: nodeIds[k], to: nodeIds[next], r: roads[tree.nextRoad[k]] })
    k = next
  }
  return { path, cost, len: fast ? path.reduce((s, e) => s + e.r.len, 0) : cost }
}
export function shortest(start, end, fast = false) {
  return pathFrom(destinationTree(end, fast), start, fast)
}
export function makeYards(random = Math.random, layout) {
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
  while (sites.length < 7) {
    const i = layout
      ? opts.findIndex((site) => site[4] === layout[sites.length])
      : Math.floor(random() * opts.length)
    if (i < 0) throw new Error('Unknown depot layout')
    sites.push(...opts.splice(i, 1))
  }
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
    ['300303395', '316150248', 69, 1, 'Rugby \u00b7 Central', true, 'Rugby'],
    ['900771821', '2294666072', 69, 1, 'Rugby \u00b7 Tech Park', true, 'Rugby'],
    ['908885863', '3248243089', 42, -1, 'Rugby \u00b7 West', true, 'Rugby'],
    ['276620237', '279600004', 51, 1, 'Rugby \u00b7 Hillmorton', true, 'Rugby'],
    ['13048042770', '278782048', 60, 1, 'Rugby \u00b7 Brownsover', true, 'Rugby'],
    ['470591848', '10862661939', 42, -1, 'Leamington Spa \u00b7 Central', true, 'Leamington Spa'],
    ['8674406664', '620801876', 42, -1, 'Leamington Spa \u00b7 Queensway', true, 'Leamington Spa'],
    ['516269575', '516269616', 51, -1, 'Leamington Spa \u00b7 Jenton', true, 'Leamington Spa'],
    ['1455819579', '3274474149', 42, -1, 'Leamington Spa \u00b7 North', true, 'Leamington Spa'],
    ['1221429075', '539068605', 42, -1, 'Leamington Spa \u00b7 Newbold', true, 'Leamington Spa'],
    ['1614309869', '847346630', 42, -1, 'Nuneaton \u00b7 Central', true, 'Nuneaton'],
    ['1677030390', '385347601', 42, -1, 'Nuneaton \u00b7 Tuttle Hill', true, 'Nuneaton'],
    ['287103', '1682099334', 114, -1, 'Nuneaton \u00b7 Avenue', true, 'Nuneaton'],
    ['31891300', '31891291', 240, -1, 'Nuneaton \u00b7 Eastboro', true, 'Nuneaton'],
    ['694366150', '877040825', 150, 1, 'Nuneaton \u00b7 Heath End', true, 'Nuneaton'],
    ['665615267', '489971369', 114, -1, 'Bedworth \u00b7 Colliery', true, 'Bedworth'],
    ['11341944021', '11341944035', 60, -1, 'Bedworth \u00b7 Palmerston', true, 'Bedworth'],
    ['148299271', '716453662', 42, -1, 'Bedworth \u00b7 Mile Tree', true, 'Bedworth'],
    ['1264914246', '11341944065', 42, -1, 'Bedworth \u00b7 School Lane', true, 'Bedworth'],
    ['1400947250', '878170020', 240, -1, 'Bedworth \u00b7 Mill Lane', true, 'Bedworth'],
  )
  sites.push(
    ['16182589', '254980227', 339, -1, 'Hinckley · Watling', true, 'Hinckley'],
    ['4678944337', '19747451', 51, -1, 'Hinckley · Rugby Rd', true, 'Hinckley'],
  )
  return sites.map(([from, to, s, side, name, compact = false, town = 'Coventry'], i) => {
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
      town,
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
// Ease the short grade breaks in imported ramps once, in metres along
// the road. Keep shared nodes exact and protect the clearance envelope.
for (const r of roads) {
  const h = r.profile
  if (!h || h.length < 3) continue
  const radius = Math.max(1, Math.round((7 * (h.length - 1)) / r.len))
  r.profile = h.map((y, i) => {
    const n = Math.min(radius, i, h.length - 1 - i)
    let delta = 0
    for (let k = 1; k <= n; k++) delta += (h[i - k] + h[i + k] - 2 * y) * (n + 1 - k)
    return y + Math.max(-100, Math.min(100, delta / (n + 1) ** 2))
  })
}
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
  const list = roadEdgesAt(x, z)
  for (const e of list) {
    const dx = x - e.x,
      dz = z - e.z,
      k = Math.max(0, Math.min(e.len, dx * e.dx + dz * e.dz))
    const d = Math.hypot(dx - k * e.dx, dz - k * e.dz)
    if (d > e.r.w + 2.5) continue
    const lift = liftAt(e.r, e.s + k)
    const delta = previous == null ? 0 : Math.abs(lift - previous)
    if (delta > 1) continue
    // A slip's centreline runs through lane one before the painted fork.
    // Keep through drivers on the motorway until they cross its edge.
    const alignment = Number.isFinite(heading) ? Math.cos(heading - e.a) : 1
    const through = e.r.mainline && d < e.r.w - 0.25 && alignment > 0.91
    const cost = d + delta * 0.32 + 1 - Math.abs(alignment) - (through ? e.r.w : 0)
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
// Dense sampling is retained for survey/traversal callers. The live
// satnav only needs every bend, with dense points near the driver and on
// elevated road profiles. This keeps long hauls cheap to refresh.
function routePoints(line, rd, u, v, travelled, compact) {
  const d = Math.sign(v - u)
  const push = (s) => line.push([...along(rd, s), liftAt(rd, s)])
  if (!compact || rd.profile) {
    for (let s = u; d * (v - s) > 0; s += d * 4) push(s)
  } else {
    const reach = Math.min(Math.abs(v - u), Math.max(0, 80 - travelled))
    const denseEnd = u + d * reach
    for (let s = u; d * (denseEnd - s) > 0; s += d * 4) push(s)
    if (denseEnd !== v) {
      push(denseEnd)
      // Preserve the exact vertices of the imported road in both directions.
      for (let i = d > 0 ? 0 : rd.parts.length - 1; i >= 0 && i < rd.parts.length; i += d) {
        const s = rd.parts[i].s
        if (d * (s - denseEnd) > 0 && d * (v - s) > 0) push(s)
      }
    }
  }
  push(v)
}
export function route(x, z, yard, heading, level, live = true, compact = false) {
  const match = matchRoad(x, z, heading, level)
  const { r, s, p } = match,
    b = yard.r
  let best =
    r === b && (!r.oneway || s <= yard.s)
      ? { cost: Math.abs(s - yard.s) * r.cost[+(s > yard.s)], steps: [[r, s, yard.s]] }
      : { cost: Infinity }
  for (const i of [r.from, r.to])
    for (const j of [b.from, b.to]) {
      if ((r.oneway && i === r.from) || (b.oneway && j === b.to)) continue
      const tree = destinationTree(j, live && control.revision ? 'live' : true),
        cost = tree.dist[nodeIndex.get(i)],
        u = i === r.from ? 0 : r.len,
        v = j === b.from ? 0 : b.len
      const total =
        cost +
        (live ? delay(r, s, u) : 0) +
        Math.abs(s - u) * r.cost[+(s > u)] +
        Math.abs(v - yard.s) * b.cost[+(v > yard.s)]
      if (total < best.cost) best = { cost: total, tree, i, u, v }
    }
  if (!best.steps)
    best.steps = [
      [r, s, best.u],
      ...pathFrom(best.tree, best.i, true).path.map(({ from, r }) =>
        from === r.from ? [r, 0, r.len] : [r, r.len, 0],
      ),
      [b, best.v, yard.s],
    ]
  const line = [[...p, undefined, match.lift]],
    turns = [],
    trafficSegments = []
  let disruption
  let moving = 0,
    waiting = 0
  let total = 0,
    last
  for (const [rd, u, v] of best.steps) {
    if (Math.abs(u - v) < 0.001) continue
    if (!disruption && live && rd.control && u < rd.control.end)
      disruption = { event: rd.control, d: total + Math.max(0, rd.control.start - u) }
    const d = Math.sign(v - u),
      a = along(rd, u)[2] + (d < 0 ? Math.PI : 0)
    // Only count controls passed in this direction on the remaining segment.
    const rev = d < 0
    const limit = Math.min(rd.limits?.[+rev] || Infinity, rd.oneway ? 60 : 50)
    const segmentMoving = Math.abs(v - u) * Math.max(rd.cost[+rev], 1 / (limit * 0.44704))
    const incident = live && rd.control ? delay(rd, u, v) : 0
    let queue = 0
    for (const c of rd.controls ?? []) {
      if (c.rev !== rev || (c.s - u) * d <= 0 || (v - c.s) * d < 0) continue
      if (c.kind === 'signal') queue += c.crossing ? 2 : 10
      else if (c.kind === 'give_way') queue += c.circle ? 5 : 3
      else if (c.kind === 'stop') queue += 6
    }
    if (last && Math.abs(wrap(a - last.a)) > 0.75) queue += 3
    moving += segmentMoving
    waiting += incident + queue
    trafficSegments.push({
      road: rd.index,
      from: u,
      to: v,
      moving: segmentMoving,
      waiting: incident + queue,
      queue,
    })
    if (last?.rd.interchange && rd.mainline && last.rd.to === '337418') {
      turns.push({ d: total, a: 0.45, name: 'Keep right · A46 Coventry' })
    } else if (last?.rd.interchange && !rd.mainline) {
      const { j, ref, destination } = last.rd.interchange
      turns.push({
        d: total,
        a: -0.7,
        name: [j, ref, destination.split(' / ')[0]].filter(Boolean).join(' · '),
      })
    } else if (last?.rd.slip && rd.mainline) {
      turns.push({ d: total, a: last.rd.merge ? 0.42 : 0, name: 'Join ' + rd.ref })
    } else if (last && rd.slip && (!last.rd.slip || (rd.join !== last.rd.join && rd.join))) {
      turns.push({ d: total, a: wrap(a - last.a), name: rd.label })
    } else if (last?.rd.ring && !rd.ring && last.rd.exit)
      turns.push({ d: total, a: -0.65, name: 'Ring Road · Exit ' + last.rd.exit })
    else if (last && !rd.slip && last.rd.name !== rd.name && !(last.rd.ring && rd.ring))
      turns.push({ d: total, a: wrap(a - last.a), name: rd.ring ? 'Ring Road' : rd.label })
    routePoints(line, rd, u, v, total, compact)
    total += Math.abs(v - u)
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
    affected: !live && best.steps.some(([rd, u, v]) => rd.control && delay(rd, u, v) > 0),
    timing: inYard
      ? { moving: 0, waiting: 0 }
      : { moving: moving + (distance([x, z], p) + 22) / 4, waiting, segments: trafficSegments },
    line: inYard ? [[x, z], yard.bay] : line,
    turn: turns[0] || turn,
    dist: inYard ? distance([x, z], yard.bay) : total + distance([x, z], p) + 22,
    disruption,
    road: r.label,
    motorways: [...new Set(best.steps.filter(([rd]) => rd.mainline).map(([rd]) => rd.ref))],
  }
}
