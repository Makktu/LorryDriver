import test from 'node:test'
import assert from 'node:assert/strict'
import { createStream } from '../src/stream.js'
import { makeYards, spawn, route, shortest, roads, nearest, along } from '../src/map.js'
import { readTile } from '../scripts/fixtures.mjs'

test('old requests cannot repopulate a new neighbourhood and terrain is repeatable', async () => {
  let count = 0
  const delayed = []
  const signals = []
  const load = async (id, signal) => {
    if (count++ < 6) {
      signals.push(signal)
      await new Promise((resolve) => delayed.push(resolve))
    }
    return readTile(id)
  }
  const live = new Set()
  const create = (t) => ({
    id: t.id,
    step() {
      live.add(t.id)
      return true
    },
    dispose() {
      assert(live.delete(t.id))
    },
  })
  const stream = createStream([], create, load)
  assert(!stream.update(150, 150))
  assert(!stream.update(...spawn.slice(0, 2)))
  assert(signals.every((signal) => signal.aborted))
  // Even an obsolete loader that ignores the abort must not block the new location.
  await stream.warm(...spawn)
  delayed.forEach((fn) => fn())
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert(!stream.raw.has('0,0'))
  const original = stream.terrain.height(...spawn)
  await stream.warm(150, 150)
  assert.throws(() => stream.terrain.height(...spawn), /Missing terrain/)
  await stream.warm(...spawn)
  assert.equal(stream.terrain.height(...spawn), original)
  assert.equal(live.size, stream.active.size)
  assert(stream.stats.peakData < 60 && stream.stats.released > 10)
})
test('compact regional routes retain exact delivery distances, timing and instructions', () => {
  const ys = makeYards(() => 0.4)
  const stops = [
    ys[0],
    ...['Rugby', 'Nuneaton', 'Bedworth', 'Leamington Spa', 'Hinckley'].map((town) =>
      ys.find((y) => y.town === town),
    ),
    ys[0],
  ]
  let densePoints = 0,
    compactPoints = 0
  for (let i = 1; i < stops.length; i++) {
    const { x, z, a } = stops[i - 1]
    const dense = route(x, z, stops[i], a)
    const compact = route(x, z, stops[i], a, undefined, true, true)
    const { line: full, ...result } = dense
    const { line, ...compactResult } = compact
    assert.deepEqual(compactResult, result)
    assert.deepEqual(line.at(-1), full.at(-1))
    assert(line.every((point) => point.slice(0, 2).every(Number.isFinite)))
    densePoints += full.length
    compactPoints += line.length
  }
  assert(compactPoints < densePoints * 0.6)
})
test('long hauls work in both directions without going against one-way links', () => {
  const ys = makeYards(() => 0)
  const a = ys[0],
    b = ys.find((y) => y.name === 'Keresley Freight')
  for (const [from, to] of [
    [a, b],
    [b, a],
  ]) {
    const r = route(from.x, from.z, to)
    assert(r.dist > 5000)
    const path = shortest(from.r.to, to.r.from).path
    assert(path.some((e) => e.r.oneway))
    for (const e of path) if (e.r.oneway) assert.equal(e.r.from, e.from)
  }
})
test('spatial road lookup covers the entire expanded graph', () => {
  for (const r of roads) {
    const [x, z] = along(r, r.len * 0.5)
    assert(nearest(x, z).d < 0.001)
  }
})

test('both A4053 laps pass all nine junctions in order at full scale', () => {
  for (const [start, order] of [
    ['605781', '345678912'],
    ['26931341', '198765432'],
  ]) {
    let node = start,
      exits = '',
      metres = 0
    do {
      // At the J1 roundabout continue onto the next Ringway.
      const next = roads.filter((r) => r.from === node && r.ring)
      const r = next.find((r) => r.name !== 'A4053') ?? next[0]
      assert(r?.oneway)
      if (r.exit) exits += r.exit
      node = r.to
      metres += r.len
      assert(metres < 3800)
    } while (node !== start)
    assert.equal(exits, order)
    assert(metres > 3500)
  }
})
