import test from 'node:test'
import assert from 'node:assert/strict'
import { Climate } from '../src/climate.js'
import { start, drive } from '../src/sim.js'
import { createTraffic, overlaps } from '../src/traffic.js'

const dt = 1 / 60
const mph30 = 30 * 0.44704
const empty = { solids: [], cars: [] }
const noop = () => {}

function run(weather, weight, keys, ticks, speed = mph30) {
  const p = { ...start(), v: speed }
  const job = { loaded: weight > 0, weight: weight || 9.7, yards: [], clock: 0 }
  const input = new Set(keys)
  for (let i = 0; i < ticks; i++) drive(dt, p, input, job, empty, empty, noop, weather)
  return p
}

function brakingDistance(weather, weight, brake = ' ') {
  const p = run(weather, weight, brake, 600)
  assert.equal(p.v, 0)
  assert.equal(p.gripLimited, false)
  return p.metres
}

test('water increases braking distance progressively, especially with a full payload', () => {
  const dry = { wet: 0 },
    wet = { wet: 1 }
  const emptyDry = brakingDistance(dry, 0),
    emptyWet = brakingDistance(wet, 0)
  const ladenDry = brakingDistance(dry, 9.7),
    ladenWet = brakingDistance(wet, 9.7)
  assert(emptyDry < ladenDry && emptyWet < ladenWet)
  assert(emptyWet > emptyDry * 1.5)
  assert(ladenWet / ladenDry > emptyWet / emptyDry)
  assert(ladenWet > 26 && ladenWet < 28)
  assert(brakingDistance(wet, 6.4) < ladenWet)
  assert(brakingDistance({ wet: 0.5 }, 9.7) > ladenDry)
  assert(brakingDistance({ wet: 0.5 }, 9.7) < ladenWet)
  for (const key of ['s', 'arrowdown']) {
    const dryRun = run(dry, 9.7, [key], 60)
    const wetRun = run(wet, 9.7, [key], 60)
    assert(wetRun.v > dryRun.v && wetRun.v < mph30)
  }
})

test('road moisture drives grip after rain stops, independent of visibility', () => {
  const sky = new Climate()
  sky.mode = 'Rain'
  sky.advance(8)
  const rain = brakingDistance(sky, 9.7)
  sky.mode = 'Clear'
  sky.advance(0)
  assert.equal(brakingDistance(sky, 9.7), rain)
  sky.advance(10)
  const drying = brakingDistance(sky, 9.7)
  sky.advance(90)
  assert(rain > drying && drying > brakingDistance(sky, 9.7))
  assert.equal(brakingDistance({ wet: 0, fog: 1 }, 9.7), brakingDistance({ wet: 0 }, 9.7))
})

test('wet corners run wider, braking shares grip and slow yard manoeuvres stay precise', () => {
  const wet = { wet: 1 },
    dry = { wet: 0 }
  const turn = (weather, keys, speed = mph30) =>
    Math.abs(run(weather, 9.7, keys, 60, speed).a - start().a)
  assert(turn(wet, 'd') < turn(dry, 'd') * 0.75)
  assert(turn(wet, 'd ') < turn(wet, 'd'))
  assert(run(wet, 9.7, 'd ', 30).v > run(wet, 9.7, ' ', 30).v)
  assert(run(wet, 9.7, 'd', 30).gripLimited)
  assert(!run(dry, 9.7, 'd', 30).gripLimited)
  assert.equal(turn(wet, 'a', 2), turn(dry, 'a', 2))
  assert(run(wet, 9.7, 'w', 60, 0).v < run(dry, 9.7, 'w', 60, 0).v)
})

// Isolate one car on the long straight after the start node.
function straight() {
  const ai = createTraffic(),
    c = ai.cars[0]
  ai.cars.splice(1)
  c.s = c.lane.nodes.find((n) => n.id === 'start').t + 15
  c.v = c.max
  Object.assign(c, c.lane.sample(c.s))
  return { ai, c }
}

test('traffic slows progressively in rain and fog and recovers its dry cruising speed', () => {
  const { ai, c } = straight()
  const p = { x: 0, z: 0, a: 0, v: 0 }
  const advance = (weather, n) => {
    for (let i = 0; i < n; i++) ai.update(dt, p, [], weather)
    return c.v / c.max
  }
  const rain = { wet: 1, rain: 1, fog: 0.28 }
  assert.equal(advance({}, 1), 1)
  const easing = advance(rain, 10)
  assert(c.braking && easing > 0.9 && easing < 1)
  const shower = advance(rain, 100)
  assert(shower > 0.6 && shower < 0.75)
  const fog = advance({ wet: 0.13, fog: 1 }, 100)
  assert(fog > 0.5 && fog < shower)
  assert.equal(advance({}, 180), 1)
})

test('traffic leaves extra room behind a stopped player in rain or fog', () => {
  function gap(weather) {
    const { ai, c } = straight()
    const p = { ...c.lane.sample(c.s + 45), v: 0 }
    for (let i = 0; i < 550; i++) {
      ai.update(dt, p, [], weather)
      assert(!overlaps(c, p))
    }
    assert.equal(c.v, 0)
    return Math.hypot(c.x - p.x, c.z - p.z)
  }
  const dry = gap({})
  assert(gap({ wet: 1, rain: 1 }) > dry + 1)
  assert(gap({ fog: 1 }) > dry + 1)
})
