import test from 'node:test'
import assert from 'node:assert/strict'
import { snapshot, decode, restore, maxSize } from '../src/save.js'
import { makeYards, control } from '../src/map.js'
import { start, Dispatch } from '../src/sim.js'
import { Climate } from '../src/climate.js'
import { stations, refuel, fuelStep } from '../src/fuel.js'
function session(random) {
  const yards = makeYards(random)
  const job = new Dispatch(yards, () => {}, random)
  return {
    p: start(),
    job,
    yards,
    control,
    weather: new Climate(),
    cab: false,
    sound: { muted: false },
    ai: {
      time: () => job.clock,
      reset(t) {
        assert.equal(t, job.clock)
      },
    },
    world: {
      reloadYards() {
        this.reloaded = true
      },
    },
  }
}
test('manual save restores a laden job at a randomised depot in another session', () => {
  const a = session(() => 0.1),
    b = session(() => 0.93)
  a.job.startAt(a.p, a.yards[3])
  a.job.interact(a.p)
  a.job.update(3, a.p)
  Object.assign(a.job, { damage: 8, earnings: -230 })
  Object.assign(a.p, { fuel: 47.5, metres: 517, park: false, v: 7 })
  a.cab = true
  a.stop = stations[3]
  a.weather.mode = 'Rain'
  a.weather.advance(15)
  control.set('Roadworks', a.p)
  const text = snapshot(a)
  control.set('Clear', a.p)
  restore(b, decode(text, b))
  assert(b.world.reloaded)
  assert.equal(b.job.from.name, a.job.from.name)
  assert.equal(b.job.target, b.job.to)
  assert.equal(b.job.target.name, a.job.target.name)
  assert.equal(b.job.earnings, -230)
  assert.equal(b.job.damage, 8)
  assert.equal(b.job.cargo, a.job.cargo)
  assert.equal(b.p.fuel, 47.5)
  assert.equal(b.p.v, 7)
  assert.equal(b.stop, a.stop)
  assert(b.cab)
  assert.equal(b.weather.wet, a.weather.wet)
  assert.equal(b.weather.clock, a.weather.clock)
  assert(control.active.length > 0)
  assert.equal(control.active[0].until, Infinity)
  b.job.assign(b.job.to)
  assert(b.yards.includes(b.job.from))
})
test('mid-fill saves resume with no double billing', () => {
  const a = session(() => 0),
    b = session(() => 0.45)
  const [x, z] = stations[0].bay
  Object.assign(a.p, { fuel: 20, x, z })
  refuel(a.p, a.job, () => {})
  fuelStep(a.p, a.job, 2, () => {})
  restore(b, decode(snapshot(a), b))
  fuelStep(b.p, b.job, 7, () => {})
  assert.equal(b.p.fuel, 100)
  assert.equal(b.job.earnings, -124)
})
test('invalid or incompatible saves do not change the current drive', () => {
  const a = session(() => 0.3)
  const before = snapshot(a)
  for (const change of [
    (s) => s.version++,
    (s) => (s.truck.x = -1),
    (s) => (s.truck.fuel = 'bad'),
    (s) => s.job.offers.fill(0),
    (s) => (s.depots[1] = 'unknown'),
    (s) => (s.weather.mode = 'hail'),
    (s) => s.motorway.sites.pop(),
    (s) => (s.traffic.time = null),
  ]) {
    const s = JSON.parse(before)
    change(s)
    assert.throws(() => decode(JSON.stringify(s), a))
  }
  assert.throws(() => decode('{', a))
  assert.throws(() => decode(' '.repeat(maxSize + 1), a))
  const get = (text) => {
    const s = JSON.parse(text)
    delete s.savedAt
    return s
  }
  assert.deepEqual(get(before), get(snapshot(a)))
})
