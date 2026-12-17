import { test } from 'node:test'
import assert from 'node:assert/strict'
import { roads } from '../src/map.js'
import { journey } from '../src/flow.js'
import { createTraffic, overlaps, sizes } from '../src/traffic.js'
import { stressJunctions } from '../scripts/junctions.js'

test('Gibbet Hill Road opposing buses, lorries and cars pass in the wet', () => {
  const traffic = createTraffic(),
    cars = traffic.cars
  const pair = roads.filter(
    (r) => r.name === 'Gibbet Hill Road' && r.oneway && Math.abs(r.len - 210) < 1,
  )
  assert.equal(pair.length, 2)
  assert.equal(pair[0].from, pair[1].to)
  assert.equal(pair[1].from, pair[0].to)
  cars.length = 2
  const types = ['bus', 'car', 'lorry']
  for (const a of types)
    for (const b of types)
      for (let s = 13; s < 205; s += 9) {
        traffic.reset(0)
        cars.forEach((c, i) => {
          const type = i ? b : a,
            [w, d, max] = sizes[type]
          const lane = journey(pair[i], Math.max(0, (i ? 210 - s : s) - 12), false, () => 0.51)
          Object.assign(c, lane.sample(0), {
            type,
            w,
            d,
            max,
            s: 0,
            v: 5,
            node: null,
            idle: false,
            lane,
            length: lane.length,
          })
        })
        for (let j = 0; j < 140; j++) {
          traffic.update(0.05, { x: 0, z: 0, v: 0, a: 0 }, [], { rain: 0.9, wet: 1, fog: 0.35 })
          assert(!overlaps(...cars))
        }
        assert(
          cars.every((c) => c.s >= 24),
          a + ' passing ' + b + ' at ' + s + ' m',
        )
      }
})

test('mixed traffic clears tight turns, forks and short links between successive junctions', () => {
  const ids = [
    '287205',
    '605340',
    '637889',
    '665592',
    '2262453',
    '2270471',
    '13782154',
    '21583562',
    '26991499',
    '148975195',
    '29145521',
    '32675551',
  ]
  const result = stressJunctions(ids)
  assert.equal(result.sites, ids.length)
  assert.equal(result.clusters, 9)
  assert.equal(result.contacts, 0)
  assert.equal(result.failed, 0)
})

test('long vehicles interlocked at closely spaced junctions back out, pass or hold the kerb until clear', () => {
  // Replays of stand-offs found by the map-wide sweep: three-way cycles
  // where a retreat runs alongside a third vehicle, a bus sliding back off
  // the kerb into the one it has just passed, lorries creeping together on
  // a bend, two drivers trading places through a junction, and a
  // negotiated move re-arming the give-way it was meant to clear.
  const cases = [
    [0, ['687541479', '2280550318', '849102977', '1629799245']],
    [1, ['300104771', '13664763197']],
    [2, ['705211653', '801279477', '941295448', '2294646626']],
    [3, ['2109366274', '6338226683']],
  ]
  for (const [seed, ids] of cases) {
    const result = stressJunctions(ids, seed)
    assert.equal(result.sites, ids.length)
    assert.equal(result.contacts, 0, 'seed ' + seed)
    assert.equal(result.failed, 0, 'seed ' + seed)
  }
})
