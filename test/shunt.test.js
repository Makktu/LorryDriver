import test from 'node:test'
import assert from 'node:assert/strict'
import { aligned } from '../src/artic.js'
import { makeYards } from '../src/map.js'
import { start, drive, Dispatch } from '../src/sim.js'
import { createTraffic, overlaps, sizes } from '../src/traffic.js'
import { mph } from '../src/rules.js'

const noop = () => {}
const yards = makeYards(() => 0.4)
const dt = 1 / 60

// Exercise the actual dispatch, contact and traffic steps on a clear straight.
function strike({
  type = 'car',
  weight = 29,
  queue = false,
  wet = 0,
  angle = 0,
  speed = 25,
  target = 0,
} = {}) {
  const job = new Dispatch(yards, noop, () => 0.4)
  Object.assign(job, { tier: 4, loaded: !!weight, weight })
  const p = { ...start(), a: 0, v: speed, d: 3 }
  p.trailer = aligned(p)
  const ai = createTraffic()
  ai.cars.length = queue ? 2 : 1
  const [w, d] = sizes[type]
  const x = p.x,
    z = p.z - p.d - 0.01 - (angle === Math.PI / 2 ? w : d)
  const lane = {
    nodes: [],
    events: [],
    sample(s) {
      return {
        x: x + (s - 100) * Math.sin(angle),
        z: z - (s - 100) * Math.cos(angle),
        a: angle,
        lift: 0,
      }
    },
  }
  ai.cars.forEach((c, i) => {
    const s = 100 + i * 10
    Object.assign(c, { type, w, d, lane, length: 1e9, s, v: target }, lane.sample(s))
  })
  const [car, next] = ai.cars
  const world = { solids: [] }
  const tick = (people = []) => {
    drive(dt, p, new Set(), job, world, ai, noop, { wet })
    ai.update(dt, p, people, { wet }, world)
    assert(!overlaps(p, car))
    if (next) assert(!overlaps(car, next))
  }
  tick()
  return { p, job, ai, car, next, tick, x, z, world }
}

test('a laden artic transfers more momentum and a bus resists a shunt more than a car', () => {
  function distance(options) {
    const { p, car, tick, job } = strike(options)
    const retained = p.v
    assert(car.braking)
    for (let i = 0; i < 480 && car.shunt; i++) tick()
    assert(!car.shunt)
    assert.equal(p.vehicleDamage, 49)
    if (job.loaded) assert.equal(job.damage, 21)
    return { metres: car.s - 100, retained }
  }
  const laden = distance({}),
    empty = distance({ weight: 0 }),
    bus = distance({ type: 'bus' }),
    rain = distance({ wet: 1 })
  assert(laden.metres > 45 && laden.metres < 55)
  assert(laden.metres > empty.metres && empty.metres > bus.metres)
  assert(laden.retained > empty.retained && empty.retained > bus.retained)
  assert(rain.metres > laden.metres)
})

test('a queue receives a secondary impact and can drive away again', () => {
  const { car, next, p, tick } = strike({ queue: true })
  for (let i = 0; i < 24; i++) tick()
  assert(next.shunt && next.s > 110)
  for (let i = 0; i < 480; i++) tick()
  assert.equal(p.vehicleDamage, 49)
  assert(!car.shunt && !next.shunt && car.v > 0 && next.v > 0)
})

test('a light motorway tap lets the driver regain control at speed', () => {
  const { car, p, tick } = strike({ speed: 56 * mph, target: 51 * mph })
  assert.equal(p.vehicleDamage, 1)
  assert(car.v > 51 * mph)
  for (let i = 0; i < 28; i++) tick()
  assert(!car.shunt && car.v > 20)
})

test('side impacts shift the car across its lane, head-on impacts can push it backwards', () => {
  const side = strike({ angle: Math.PI / 2, speed: 10 })
  for (let i = 0; i < 15; i++) side.tick()
  assert(side.z - side.car.z > 0.5 && side.z - side.car.z <= 1.26)
  const head = strike({ angle: Math.PI, target: 8, speed: 14 })
  for (let i = 0; i < 15; i++) head.tick()
  assert(head.car.s < 98 && head.car.z < head.z)
  head.ai.reset(0)
  assert(!head.car.shunt && !head.car.edge)
})

test('a shunt stops short of pedestrians and fixed obstacles', () => {
  for (const pedestrian of [true, false]) {
    const { car, tick, x, z, world } = strike()
    const obstacle = { x, z: z - 8, w: 1, d: 1, a: 0, c: 1, s: 0, walker: true }
    if (!pedestrian) world.obstaclesAt = () => [obstacle]
    for (let i = 0; i < 50; i++) tick(pedestrian ? [obstacle] : [])
    assert(car.s > 103 && car.s < 105 && car.v === 0)
    assert(!overlaps(car, obstacle))
  }
})
