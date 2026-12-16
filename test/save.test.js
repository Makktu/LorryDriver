import { couple, aligned } from '../src/artic.js'
import { trade, quote, fleet } from '../src/fleet.js'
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

test('career statements and active fines survive a portable save, including legacy balances', () => {
  const state = session(() => 0.3)
  Object.assign(state.job, { earnings: 810, charged: 'speed', fineUntil: { speed: 5 } })
  Object.assign(state.job.career, {
    day: 4,
    income: 900,
    opening: 900,
    fines: 90,
    tickets: 1,
    last: { day: 4, kind: 'speed', amount: 90 },
  })
  const text = snapshot(state)
  const saved = decode(text, state)
  assert.equal(saved.weather.dayNumber, 4)
  assert.deepEqual(saved.job.career, state.job.career)
  assert.equal(saved.job.charged, 'speed')
  assert.equal(saved.job.fineUntil.speed, 5)
  const old = JSON.parse(text)
  old.job.career.last.kind = 'invalid'
  assert.throws(() => decode(JSON.stringify(old), state))
  delete old.job.career
  const legacy = decode(JSON.stringify(old), state)
  assert.equal(legacy.job.career.opening, 810)
  assert.equal(legacy.job.earnings, 810)
})

test('trade-in quotes, empty-only exchange, freight upgrade and portable ownership', () => {
  const a = session(() => 0.1),
    { job, p } = a
  const base = job.pay,
    from = job.from,
    to = job.to
  assert(!trade(job, p, 1))
  job.earnings = 42000
  assert.equal(quote(job, p, 1).cost, 12000)
  p.v = 2
  assert(!trade(job, p, 1))
  p.v = 0
  job.loaded = true
  assert(!trade(job, p, 1))
  job.loaded = false
  assert(trade(job, p, 1))
  assert(!trade(job, p, 1))
  assert.equal(job.from, from)
  assert.equal(job.to, to)
  assert.equal(job.earnings, 30000)
  assert(job.weight > 9.7 && job.pay > base && p.park)
  const mid = job.pay
  assert(trade(job, p, 2))
  assert.equal(job.earnings, 0)
  assert.equal(job.career.vehicles, 42000)
  assert(job.weight > 15.5 && job.pay > mid)
  assert.equal(quote(job, p, 0).cost, -17000)
  for (const model of fleet) assert(model.loads.every(([, t]) => t <= model.capacity))
  job.startAt(p, a.yards[1])
  job.interact(p)
  job.update(3, p)
  const b = session(() => 0.8)
  restore(b, decode(snapshot(a), b))
  assert.equal(b.job.tier, 2)
  assert.equal(b.job.loaded, true)
  assert.equal(b.job.weight, job.weight)
  assert.equal(b.job.pay, job.pay)
  assert.equal(b.job.career.vehicles, 42000)
  assert.equal(b.p.d, 5.3)
  const bad = JSON.parse(snapshot(a))
  bad.job.tier = 3
  assert.throws(() => decode(JSON.stringify(bad), b))
})

test('portable saves preserve a dropped trailer and a turning laden artic, and reject a broken hitch', () => {
  const a = session(() => 0.3),
    b = session(() => 0.2)
  a.job.earnings = 250000
  trade(a.job, a.p, 2)
  trade(a.job, a.p, 3)
  const dropped = snapshot(a)
  restore(b, decode(dropped, b))
  assert.deepEqual(b.p.trailer, a.p.trailer)
  a.job.startAt(a.p, a.yards[0])
  ;[a.p.x, a.p.z] = a.job.from.pt(0, 17.4)
  couple(a.p, a.job)
  a.job.interact(a.p)
  a.job.update(3, a.p)
  a.p.trailer = aligned(a.p, a.p.a + 0.45)
  const laden = snapshot(a)
  restore(b, decode(laden, b))
  assert.equal(b.job.loaded, true)
  assert.deepEqual(b.p.trailer, a.p.trailer)
  const broken = JSON.parse(laden)
  broken.trailer.x += 3
  assert.throws(() => decode(JSON.stringify(broken), b))
})

test('the starter can buy either artic directly at the exact price and trade back to a rigid', () => {
  for (const [tier, price] of [
    [3, 76000],
    [4, 130000],
  ]) {
    const a = session(() => 0.1),
      { job, p } = a
    job.earnings = price - 1
    assert.equal(quote(job, p, tier).cost, price)
    assert(!trade(job, p, tier))
    job.earnings++
    assert(trade(job, p, tier))
    assert.equal(job.earnings, 0)
    assert.equal(p.trailer.coupled, false)
    assert.equal(decode(snapshot(a), a).job.tier, tier)
    const refund = fleet[tier].credit - fleet[0].price
    assert(trade(job, p, 0))
    assert.equal(job.earnings, refund)
    assert.equal(job.career.vehicles, price - refund)
    assert.equal(p.trailer, null)
    const saved = decode(snapshot(a), a)
    assert.equal(saved.job.tier, 0)
    assert.equal(saved.p.trailer, null)
  }
})
