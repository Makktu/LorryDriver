import test from 'node:test'
import assert from 'node:assert/strict'
import { structures, roads, along, liftAt, origin, graph, makeYards } from '../src/map.js'
import { Terrain } from '../src/terrain.js'
import { tiles, pack } from '../scripts/fixtures.mjs'
import { overlaps, createTraffic } from '../src/traffic.js'
import { demand, journey } from '../src/flow.js'
import { rng } from '../src/art.js'
import { start, drive, resetTruck } from '../src/sim.js'

const terrain = new Terrain(origin, pack)
for (const { corrections: c } of tiles)
  for (let i = 0; i < c.length; i += 2) terrain.corrections.set(c[i], c[i + 1] / 1000)
const section = (a, b) => roads.findIndex((r) => r.from === a && r.to === b)
const whitefriars = section('1491694545', '2462234220'),
  underpass = section('25712211', '25712215'),
  queens = section('637876', '26931335')
function vehicle(i, s) {
  const r = roads[i],
    [x, z, a] = along(r, s)
  return { ...start(), x, z, a, lift: liftAt(r, s) }
}
test('every stacked crossing has independent surfaces, recovery and collision', () => {
  assert(structures.crossings.length > 82)
  for (const [i, s, j, t] of structures.crossings) {
    const top = vehicle(i, s),
      bottom = vehicle(j, t)
    assert(terrain.vehiclePose(top).y - terrain.vehiclePose(bottom).y > 6.4)
    assert(!overlaps(top, bottom))
    assert(overlaps(top, { ...bottom, lift: top.lift }))
    for (const p of [top, bottom]) {
      const original = p.lift
      assert(resetTruck(p, []))
      assert(Math.abs(p.lift - original) < 1)
    }
  }
})
test('ramps remain continuous at nodes and through half-metre driving samples', () => {
  for (const r of roads)
    if (r.profile) {
      for (const [node, d] of [
        [r.from, 0],
        [r.to, r.len],
      ]) {
        for (const [, other] of graph[node])
          assert.equal(liftAt(r, d), liftAt(other, other.from === node ? 0 : other.len))
      }
      let lift = liftAt(r, 0)
      for (let s = 0; s < r.len; s += 0.5) {
        const [x, z, a] = along(r, s, r.ring ? 1.7 : 0)
        const p = { x, z, a, lift }
        const pose = terrain.vehiclePose(p)
        assert(Math.abs(pose.grade) < 0.12)
        assert(Math.abs(p.lift - liftAt(r, s)) < 0.5, r.name)
        lift = p.lift
      }
    }
})
test('Whitefriars traffic passes over a stopped vehicle and a laden lorry climbs the approach', () => {
  const top = vehicle(whitefriars, 59),
    below = vehicle(underpass, 100.85)
  const ai = createTraffic(terrain),
    c = ai.cars[0]
  ai.cars.splice(1)
  const lane = journey(roads[whitefriars], 35, false, rng(1))
  Object.assign(c, lane.sample(0), { lane, s: 0, length: lane.length, v: 8 })
  for (let step = 0; step < 160; step++) ai.update(1 / 30, below)
  assert(c.s > 34)
  const job = { yards: makeYards(), loaded: true, weight: 9.7 }
  const p = vehicle(whitefriars, 10)
  p.v = 7
  const flat = { ...p }
  const world = { terrain, solids: [] }
  const coast = (q, w) => drive(0.1, q, new Set(), job, w, { cars: [below] }, () => {})
  coast(p, world)
  coast(flat, { solids: [] })
  assert(p.grade > 0.025 && p.v < flat.v)
  assert(!overlaps(top, below))
})
test('every section can seed traffic, including dead ends and short links', () => {
  const random = rng(44)
  for (const r of roads) {
    assert(demand(r, 510) > demand(r, 720) && demand(r, 720) > demand(r, 120) && demand(r, 120) > 0)
    const q = journey(r, r.len * 0.5, false, random).sample(0)
    assert(Number.isFinite(q.x + q.z + q.a + q.lift))
  }
  assert(
    demand(roads[whitefriars], 510) >
      demand(
        roads.find((r) => r.kind === 'residential'),
        510,
      ),
  )
})
test('major passage buildings have grounded lower walls', () => {
  for (const id of [25290701, 25426838, 154503970, 831403952]) assert(structures.passages[id].length > 0)
})
test('traffic adapts to neighbourhood changes, the morning peak and overnight quiet', () => {
  const ai = createTraffic()
  const p = vehicle(whitefriars, 59)
  const count = () => ai.cars.filter((c) => Math.hypot(c.x - p.x, c.z - p.z) < 370).length
  function advance(minutes) {
    for (let i = 0; i < 600; i++) ai.update(1 / 30, p, [], { minutes })
    return count()
  }
  const morning = advance(510)
  const night = advance(120)
  assert(morning > night * 1.5)
  assert(advance(1035) > night * 1.5)
  Object.assign(p, vehicle(queens, 30))
  for (let i = 0; i < 12; i++) ai.update(1 / 30, p, [], { minutes: 510 })
  assert(ai.cars.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 210))
})

import railDecks from '../src/rail-decks.json' with { type: 'json' }
import { bridgeHeight } from '../src/countryside.js'
import { crossings as gates } from '../src/railway.js'
test('rail and road decks clear one another on both carriageways and stay flush at gates', () => {
  const raw = new Map()
  const size = pack.size
  for (const tile of tiles) {
    const [e, n] = tile.tile
    raw.set((e - origin[0]) / size + ',' + ((origin[1] - n) / size - 1), tile)
  }
  function rail(x, z) {
    const i = Math.floor(x / size),
      j = Math.floor(z / size),
      needs = []
    for (let u = i - 1; u <= i + 1; u++)
      for (let v = j - 1; v <= j + 1; v++) if (raw.has(u + ',' + v)) needs.push(u + ',' + v)
    return bridgeHeight({ cx: (i + 0.5) * size, cz: (j + 0.5) * size, needs }, raw, terrain)(x, z)
  }
  const kenpas = new Set()
  for (const [i, s, over] of railDecks.spans) {
    const r = roads[i]
    const [x, z] = along(r, s)
    const delta = liftAt(r, s) - rail(x, z)
    assert(over ? delta < -6 : delta > 6.4, r.name + ' ' + i + ' ' + delta)
    if (r.name === 'Kenpas Highway') {
      assert(!over)
      kenpas.add(i)
    }
  }
  assert.equal(kenpas.size, 2)
  for (const c of gates) assert(Math.abs(rail(c.x, c.z) - liftAt(c.r, c.s)) < 0.1)
})

import { deckLift } from '../src/decks.js'
import { lines } from '../src/railway.js'
import { railHeight } from '../src/rail-level.js'
import { spans, trackHeight } from '../src/countryside.js'

test('Festival Island deck retains its climb without steps at strip ends', () => {
  const r = roads[7031]
  assert.equal(r.name, 'Festival Island')
  const y = (s) => {
    const [x, z] = along(r, s)
    return terrain.height(x, z) + deckLift(x, z, liftAt(r, s))
  }
  assert(y(20) - y(0) > 0.95)
  for (let s = 2; s <= 22; s++) assert(Math.abs(y(s - 2) - 2 * y(s) + y(s + 2)) < 0.06)
})

test('passenger and freight bogies follow continuous grades on every service', () => {
  for (const line of lines) {
    let last
    for (let s = 0; s < line.length; s += 2) {
      const grade = (railHeight(line, s + 2) - railHeight(line, s)) / 2
      assert(Math.abs(grade) < 0.0601)
      if (last !== undefined && s < line.length - 7) assert(Math.abs(grade - last) < 0.013)
      last = grade
    }
  }
})

test('ballast joins stay drivable across streamed tiles and switches', () => {
  const size = pack.size,
    raw = new Map()
  for (const tile of tiles) {
    const [e, n] = tile.tile
    raw.set((e - origin[0]) / size + ',' + ((origin[1] - n) / size - 1), tile)
  }
  let count = 0
  for (const [key, tile] of raw) {
    if (!tile.rural?.some(([k]) => k === 'rail')) continue
    const [i, j] = key.split(',').map(Number),
      needs = []
    for (let a = i - 1; a <= i + 1; a++)
      for (let b = j - 1; b <= j + 1; b++) if (raw.has(a + ',' + b)) needs.push(a + ',' + b)
    const area = { x: i * size, z: j * size, cx: (i + 0.5) * size, cz: (j + 0.5) * size, needs }
    const lift = bridgeHeight(area, raw, terrain)
    for (const [kind, , points] of tile.rural)
      if (kind === 'rail') {
        for (const [x, z, a, d] of spans(area, points, 6)) {
          const u = (Math.cos(a) * d) / 2,
            v = (-Math.sin(a) * d) / 2
          const start = trackHeight(x - u, z - v, terrain, lift)
          const end = trackHeight(x + u, z + v, terrain, lift)
          assert(Math.abs(start - end) <= d * 0.06 + 0.001, key + ' at ' + x + ',' + z)
          count++
        }
      }
  }
  assert(count > 63000)
})
