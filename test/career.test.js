import test from 'node:test'
import assert from 'node:assert/strict'
import {
  advanceDay,
  post,
  witness,
  monitor,
  recoveryCharge,
  losses,
  newCareer,
  fineAmount,
} from '../src/career.js'
import { Climate } from '../src/climate.js'
import { start, Dispatch, drive } from '../src/sim.js'
import { roads, makeYards, along } from '../src/map.js'
import { signalState } from '../src/rules.js'
import { createTraffic } from '../src/traffic.js'

const noop = () => {}
const world = { solids: [] }
const car = { police: true, x: 0, z: 50, a: 0, w: 1, d: 2 }
const job = () =>
  new Dispatch(
    makeYards(() => 0.4),
    noop,
    () => 0.4,
  )
test('delivery earnings survive midnight, the following contract and a failed job', () => {
  const j = job(),
    p = start(),
    weather = new Climate()
  function deliver() {
    for (let i = 0; i < 2; i++) {
      ;[p.x, p.z] = j.target.bay
      j.update(0, p)
      assert(j.interact(p))
      j.update(3, p)
    }
  }
  const first = j.pay
  deliver()
  post(j, 'fuel', -50)
  weather.advance(15.5 * 3600, 1)
  advanceDay(j, weather.dayNumber)
  assert.equal(j.career.day, 2)
  assert.equal(j.career.opening, first - 50)
  assert(j.free)
  assert(j.accept(p, j.board(j.from), 0))
  const second = j.pay
  deliver()
  j.fail(p)
  j.restart()
  assert.equal(j.earnings, first + second - 300)
  assert.equal(j.career.income, first + second)
  assert.equal(j.career.penalties, 250)
  assert.equal(j.count, 2)
})
test('delivery receipt contains freight payment and damage while road charges stay in the career balance', () => {
  const j = job(),
    p = start()
  let receipt
  j.report = (event, _, detail) => {
    if (event === 'paid') receipt = detail
  }
  const handle = () => {
    ;[p.x, p.z] = j.target.bay
    j.update(0, p)
    assert(j.interact(p))
    j.update(3, p)
  }
  post(j, 'income', 1000)
  post(j, 'fines', -65) // Before pickup.
  handle()
  const gross = j.pay
  const destination = j.to.name
  post(j, 'fines', -120)
  post(j, 'recovery', -70)
  post(j, 'fuel', -30)
  advanceDay(j, 2)
  j.damage = 15
  const before = j.earnings
  handle()
  const paid = Math.round(gross * 0.85)
  assert.equal(receipt.destination, destination)
  assert.equal(receipt.damage, 15)
  assert.equal(receipt.damageLoss, gross - paid)
  assert(!Object.hasOwn(receipt, 'fines'))
  assert(!Object.hasOwn(receipt, 'recovery'))
  assert.equal(receipt.paid, paid)
  assert.equal(receipt.before, before)
  assert.equal(receipt.after, before + paid)
  assert.equal(j.earnings, receipt.after)
  assert.equal(j.career.fines, 185)
  assert.equal(j.career.recovery, 70)

  assert(j.accept(p, j.board(j.from), 0))
  handle()
  handle()
  assert.equal(receipt.damageLoss, 0)
  assert.equal(receipt.paid, receipt.gross)
})
test('patrols must be active, nearby and able to see the lorry', () => {
  const p = { x: 0, z: 0 }
  const ai = createTraffic()
  const n = ai.cars.filter((c) => c.police).length
  assert(n > 0 && n < ai.cars.length / 10)
  assert.equal(witness(p, world, [car]), car)
  for (const patch of [{ police: false }, { a: Math.PI }, { lift: 6 }, { idle: true }, { z: 90 }])
    assert(!witness(p, world, [{ ...car, ...patch }]))
  assert(!witness(p, world, [car], { fog: 1 }))
  assert(!witness(p, world, [car, { type: 'bus', x: 0, z: 24, w: 1.2 }]))
  assert(!witness(p, { clearView: () => false }, [car]))
})
test('a speeding episode incurs one scaled fine even when multiple patrols see it', () => {
  const j = job(),
    p = { x: 0, z: 0, v: 16, limit: 30 },
    ai = { cars: [] }
  function run(n) {
    for (let i = 0; i < n; i++) {
      j.clock += 0.25
      monitor(0.25, p, j, world, ai, {}, false)
    }
  }
  run(8)
  assert.equal(j.earnings, 0)
  post(j, 'income', 10000)
  const firstFine = fineAmount('speed', j.earnings)
  ai.cars = [{ ...car }, { ...car }]
  run(50)
  assert.equal(j.earnings, 10000 - firstFine)
  assert.equal(j.career.tickets, 1)
  p.v = 10
  run(10)
  p.v = 16
  const secondFine = fineAmount('speed', j.earnings)
  run(5)
  assert.equal(j.career.tickets, 2)
  assert.equal(j.career.fines, firstFine + secondFine)
})
test('a witnessed crossing of the Binley Road stop line is fined on red only', () => {
  const r = roads.find((r) => r.from === '164835811' && r.to === '26095029')
  const line = r.controls.find((c) => c.kind === 'signal' && !c.rev)
  const [x, z, a] = along(r, line.s - 4.2)
  for (const phase of ['green', 'amber', 'red', 'ready']) {
    let t = 0
    while (t < 48 && signalState(line, t) !== phase) t++
    const p = { ...start(), x, z, a, v: 6, park: false },
      j = job()
    const ai = { time: () => t, cars: [{ ...car, x: x + 12, z }] }
    drive(0.05, p, new Set(), j, world, ai, noop)
    assert.equal(j.earnings, phase === 'red' ? -180 : 0)
    assert.equal(j.career.tickets, phase === 'red' ? 1 : 0)
  }
})
test('moving across a stop line as red changes to red + amber is not fined', () => {
  const r = roads.find((r) => r.from === '164835811' && r.to === '26095029')
  const line = r.controls.find((e) => e.kind === 'signal' && !e.rev)
  const [x, z, a] = along(r, line.s - 4.2)
  const ready = (46 - line.offset - line.axis * 24 + 96) % 48
  const p = { ...start(), x, z, a, v: 6, park: false },
    j = job()
  const ai = { time: () => ready - 0.005, cars: [{ ...car, x: x + 12, z }] }
  drive(0.05, p, new Set(), j, world, ai, noop)
  assert.equal(j.earnings, 0)
  assert.equal(j.career.tickets, 0)
})
test('vehicle impacts incur a fine only with a witness', () => {
  for (const police of [true, false]) {
    const p = { ...start(), v: 7, park: false },
      j = job()
    const other = {
      ...car,
      police: false,
      a: p.a,
      x: p.x + 6.2 * Math.sin(p.a),
      z: p.z - 6.2 * Math.cos(p.a),
    }
    drive(0.05, p, new Set(), j, world, { cars: [other, { ...car, police, x: p.x + 14, z: p.z }] }, noop)
    assert.equal(p.v, 0)
    assert.equal(j.earnings, police ? -275 : 0)
  }
})
test('stronger engines pull faster up the same hill', () => {
  const j = job()
  const speed = [0, 1, 2].map((tier) => {
    j.tier = tier
    const p = { ...start(), park: false, v: 10 }
    drive(
      0.05,
      p,
      new Set(['w']),
      j,
      { solids: [], terrain: { pose: () => ({ grade: 0.05, y: 80 }) } },
      { cars: [] },
      noop,
    )
    return p.v
  })
  assert(speed[2] > speed[1] && speed[1] > speed[0])
})

test('recovery costs a tenth of the balance and every charge is flagged to the interface', () => {
  assert.equal(recoveryCharge(12345), 1234)
  assert.equal(recoveryCharge(-500), 0)
  const job = { earnings: 1000, career: newCareer() },
    heard = []
  losses.listen = (amount) => heard.push(amount)
  try {
    post(job, 'recovery', -recoveryCharge(job.earnings))
    post(job, 'fines', -65)
    post(job, 'penalties', -250)
    post(job, 'fuel', -80)
    post(job, 'income', 300)
  } finally {
    losses.listen = null
  }
  assert.deepEqual(heard, [100, 65, 250])
  assert.equal(job.career.recovery, 100)
  assert.equal(job.earnings, 805)
})
