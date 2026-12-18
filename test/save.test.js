import { couple, aligned } from '../src/artic.js'
import { trade, quote, fleet } from '../src/fleet.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { snapshot, decode, restore, maxSize } from '../src/save.js'
import { makeYards, control, roads, along } from '../src/map.js'
import { start, Dispatch } from '../src/sim.js'
import { Climate } from '../src/climate.js'
import { stations, refuel, fuelStep } from '../src/fuel.js'
import { post } from '../src/career.js'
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
test('career fines survive a laden save, including saves with the old pickup charge field', () => {
  const a = session(() => 0.1)
  post(a.job, 'fines', -65)
  a.job.startAt(a.p, a.yards[0])
  assert(a.job.interact(a.p))
  a.job.update(3, a.p)
  post(a.job, 'fines', -120)
  const text = snapshot(a)
  const saved = decode(text, a)
  assert.equal(saved.job.earnings, -185)
  assert.equal(saved.job.career.fines, 185)

  const old = JSON.parse(text)
  old.job.pickupCharges = { fines: 65, recovery: 0, penalties: 0 }
  const legacy = decode(JSON.stringify(old), a)
  assert.equal(legacy.job.earnings, -185)
  assert.equal(legacy.job.career.fines, 185)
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
for (const artic of [false, true])
  test('empty travel and waypoint survive a save and allow work elsewhere, artic=' + artic, () => {
    const a = session(() => 0.3),
      b = session(() => 0.6)
    if (artic) {
      a.job.earnings = 200000
      assert(trade(a.job, a.p, 3))
      assert(!a.p.trailer.coupled)
    }
    assert(a.job.leave(a.p))
    a.job.target = a.yards[4]
    restore(b, decode(snapshot(a), b))
    const { p, job, yards } = b
    assert(job.free && !job.to && !job.pay)
    assert.equal(job.target, yards[4])
    if (artic) assert(p.trailer && !p.trailer.coupled)
    const board = job.board(yards[4])
    assert(!job.accept(p, board, 0))
    ;[p.x, p.z] = yards[4].pt(0, 12)
    job.update(0, p)
    assert(!job.interact(p))
    assert(job.accept(p, board, 0))
    assert.equal(job.target, yards[4])
    assert(job.pay > 0 && !job.loaded && !job.free)
    if (artic) assert(!p.trailer.coupled && job.yardAt(p.trailer) === job.from)
  })
test('old destination lists retain the chosen load and quote', () => {
  const a = session(() => 0.2),
    b = session(() => 0.7)
  const old = JSON.parse(snapshot(a))
  old.job.offers = a.yards.slice(1).map((y) => y.i)
  old.job.offer = 9
  delete old.job.offset
  delete old.job.free
  delete old.job.waypoint
  const card = a.job.freight(a.job.from, a.yards[10], 9)
  restore(b, decode(JSON.stringify(old), b))
  assert.equal(b.job.offers.length, 5)
  assert.equal(b.job.to.name, card.to.name)
  assert.equal(b.job.pay, card.pay)
  assert.equal(b.job.cargo, card.cargo)
})
function expressSession() {
  const a = session(() => 0.2)
  const { job, p, yards } = a
  job.leave(p)
  const board = job.board(yards[1])
  const card = board.cards.find((c) => c.until)
  assert(card)
  assert(!job.accept(p, board, card.index))
  ;[p.x, p.z] = board.from.bay
  return { a, board, card }
}
test('express collection expires while travelling and cannot be reclaimed from a stale board', () => {
  const {
    a: { job, p },
    board,
    card,
  } = expressSession()
  job.update(card.until + 1, p)
  assert(!job.accept(p, board, card.index))
  assert(!job.board(board.from).cards.some((c) => c.until))
})
for (const late of [true, false])
  test('express quote and delivery clock survive a portable save, late=' + late, () => {
    const { a, board, card } = expressSession()
    const base = a.job.freight(board.from, card.to, card.index).pay
    assert.equal(card.pay, Math.round(base * 2.5))
    a.job.update(5, a.p)
    assert(a.job.accept(a.p, board, card.index))
    assert.equal(a.job.deadline, 5 + card.seconds)
    assert(!a.job.accept(a.p, board, card.index))
    assert(a.job.interact(a.p))
    a.job.update(3, a.p)
    const b = session(() => 0.7)
    restore(b, decode(snapshot(a), b))
    const { job, p } = b
    assert.equal(job.deadline - job.clock, card.seconds - 3)
    assert.equal(job.pay, card.pay)
    assert(!job.board(job.from).cards.some((c) => c.until))
    ;[p.x, p.z] = job.to.bay
    job.update(late ? card.seconds : 1, p)
    assert.equal(job.pay, late ? base : card.pay)
    assert(job.interact(p))
    job.update(3, p)
    assert.equal(job.earnings, late ? base : card.pay)
    assert(job.free && !job.deadline)
  })
test('a long approach survives listing rotation, revisiting and a portable save', () => {
  const a = session(() => 0.3),
    b = session(() => 0.7)
  const { job, p, yards } = a
  job.leave(p)
  job.target = yards[1]
  const first = job.board(job.target, a.weather, 1200).cards.find((c) => c.until)
  assert.equal(first.until, 1380)
  job.update(960, p)
  restore(b, decode(snapshot(a), b))
  const board = b.job.board(b.job.target, b.weather, 700)
  const next = board.cards.find((c) => c.until)
  assert.equal(next.to.name, first.to.name)
  assert.equal(next.until, first.until)
  ;[b.p.x, b.p.z] = board.from.bay
  assert(b.job.accept(b.p, board, next.index))
  assert.equal(b.job.deadline, 960 + next.seconds)
  assert(!b.job.board(board.from).cards.some((c) => c.until))
})
test('a short approach expires and cannot be restarted while the listing is still in rotation', () => {
  const { job, p, yards } = session(() => 0.2)
  job.leave(p)
  const first = job.board(yards[1], {}, 60).cards.find((c) => c.until)
  assert.equal(first.until, 105)
  job.update(106, p)
  assert(!job.board(yards[1], {}, 60).cards.some((c) => c.until))
})

test('legacy saves on Kenpas Highway resume on the road above the railway', () => {
  const a = session(() => 0.25)
  const old = JSON.parse(snapshot(a))
  delete old.railDecks
  const [x, z, angle] = along(roads[7257], 5)
  Object.assign(old.truck, { x, z, a: angle, lift: 0 })
  const b = decode(JSON.stringify(old), a)
  // The deck carries the A45 about 8 m over the track bed, 4.6 m of it above
  // the corrected ground on the approach.
  assert(b.p.lift > 4)
})
