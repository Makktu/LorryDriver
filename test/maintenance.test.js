import test from 'node:test'
import assert from 'node:assert/strict'
import { makeYards, control } from '../src/map.js'
import { start, Dispatch, drive, collide } from '../src/sim.js'
import { monitorCondition, post } from '../src/career.js'
import { aligned, clearance } from '../src/artic.js'
import { mph } from '../src/rules.js'
import { Climate } from '../src/climate.js'
import { snapshot, decode } from '../src/save.js'
import { trade, tradeCredit } from '../src/fleet.js'
import {
  damageTruck,
  enforcementDamage,
  breakdownDamage,
  condition,
  garageAt,
  garages,
  atRisk,
  breakdown,
  maintenanceQuote,
  maintain,
  towToGarage,
  towPrice,
  unroadworthy,
  performance,
} from '../src/maintenance.js'

const noop = () => {}
const world = { solids: [] }
const ai = { cars: [] }
const job = () =>
  new Dispatch(
    makeYards(() => 0.4),
    noop,
    () => 0.4,
  )
const step = (p, j, keys = [], seconds = 0.05, traffic = ai) =>
  drive(seconds, p, new Set(keys), j, world, traffic, noop)

test('direct impacts scale with closing speed and leave a clean lorry just roadworthy', () => {
  const j = job()
  const crash = (speed, otherSpeed = 0, damage = 0) => {
    const p = { ...start(), v: speed * mph, vehicleDamage: damage }
    const other = {
      x: p.x + 6.101 * Math.sin(p.a),
      z: p.z - 6.101 * Math.cos(p.a),
      a: p.a + (otherSpeed < 0 ? Math.PI : 0),
      v: Math.abs(otherSpeed) * mph,
      d: 2,
      w: 1,
    }
    step(p, j, [], 1 / 60, { cars: [other] })
    if (otherSpeed <= 0) assert.equal(p.v, 0)
    return p
  }
  for (const [speed, loss] of [
    [0.8, 0],
    [2, 1],
    [5, 1],
    [10, 3],
    [20, 9],
    [30, 18],
    [40, 29],
    [50, 44],
    [56, 49],
  ])
    assert.equal(crash(speed).vehicleDamage, loss, speed + ' mph')
  const shunt = crash(56, 51)
  assert.equal(shunt.vehicleDamage, 1)
  assert(Math.abs(shunt.v / mph - 51) < 0.1)
  assert.equal(crash(30, -30).vehicleDamage, 49)
  assert.equal(condition(crash(56, -56)), 51)
  assert(unroadworthy(crash(55, 0, 1)))
  assert(unroadworthy(crash(50, -30, 5)))
})

test('shallow scrapes slide forward or backwards, with one damage charge per contact', () => {
  const j = job()
  j.loaded = true
  for (const sign of [1, -1]) {
    let previous = Infinity
    for (const degrees of [3, 15, 30, 60, 90]) {
      const p = { ...start(), a: (degrees * Math.PI) / 180, v: sign * 4, cruise: 4 }
      const z = p.z
      const wall = {
        x: p.x + sign * (2.91 * Math.sin(p.a) + Math.sqrt(1.27) + 1.001),
        z,
        w: 1,
        d: 20,
        c: 1,
        s: 0,
        r: 21,
      }
      const tick = () => drive(1 / 60, p, new Set(), j, { solids: [wall] }, ai, noop)
      tick()
      assert.equal(j.damage, 0)
      assert.equal(p.cruise, 0)
      assert(sign * p.v >= 0 && sign * p.v < previous)
      previous = sign * p.v
      if (degrees === 90) assert.equal(p.v, 0)
      if (degrees !== 3) continue
      assert(sign * p.v > 3.8)
      for (let i = 0; i < 120; i++) {
        tick()
        assert(!collide(p, wall))
      }
      assert(sign * (z - p.z) > 6)
      assert.equal(p.vehicleDamage, 1)
    }
  }
})

test('a second wall blocks a deflected path', () => {
  const j = job(),
    p = { ...start(), a: 0.06, v: 4 }
  const x = p.x,
    z = p.z
  const side = {
    x: x + 2.91 * Math.sin(p.a) + Math.sqrt(1.27) + 1.001,
    z,
    w: 1,
    d: 20,
    c: 1,
    s: 0,
    r: 21,
  }
  const end = { x, z: z - 2.91 * Math.cos(p.a) - Math.sqrt(1.27) - 1.01, w: 20, d: 1, c: 1, s: 0, r: 21 }
  drive(1 / 60, p, new Set(), j, { solids: [side, end] }, ai, noop)
  assert.deepEqual([p.x, p.z, p.v], [x, z, 0])
})

test('the articulated trailer slides past a post in reverse without breaking the hitch', () => {
  const j = job(),
    p = { ...start(), a: Math.PI / 60, v: -4, d: 3 }
  j.tier = 3
  const t = (p.trailer = aligned(p))
  const post = {
    x: t.x - 5.61 * Math.sin(p.a) - Math.sqrt(1.27) - 1.001,
    z: t.z + 5,
    w: 1,
    d: 1,
    c: 1,
    s: 0,
    r: 1.42,
  }
  for (let i = 0; i < 120; i++) {
    drive(1 / 60, p, new Set(), j, { solids: [post] }, ai, noop)
    assert(!collide(p.trailer, post))
    assert(clearance(p, p.trailer).distance < 0.001)
  }
  assert(p.v < -2 && p.trailer.z > t.z + 6)
  assert.equal(p.vehicleDamage, 1)
})

test('the same collision damages a rigid lorry whether loaded or empty', () => {
  for (const loaded of [true, false]) {
    const j = job(),
      p = { ...start(), v: 8 }
    j.loaded = loaded
    const other = { x: p.x + 6.2 * Math.sin(p.a), z: p.z - 6.2 * Math.cos(p.a), a: p.a, d: 2, w: 1 }
    step(p, j, [], 0.05, { cars: [other] })
    assert.equal(p.v, 0)
    assert.equal(p.vehicleDamage, 7)
    assert.equal(j.damage, loaded ? 1 : 0)
  }
})

test('damage and overdue servicing progressively reduce acceleration, braking and steering', () => {
  const j = job()
  const clean = performance(start())
  const damaged = performance({ vehicleDamage: 45, serviceKm: 150 })
  for (const key of Object.keys(clean)) assert(damaged[key] < clean[key])
  const p = { ...start(), v: 10 },
    worn = { ...p, vehicleDamage: 45, serviceKm: 150 }
  step(p, j, ['w'])
  step(worn, j, ['w'])
  assert(worn.v < p.v)
  p.v = worn.v = 10
  step(p, j, [' '])
  step(worn, j, [' '])
  assert(worn.v > p.v)
  p.v = worn.v = 1
  for (let i = 0; i < 20; i++) {
    step(p, j, ['d'], 0.03)
    step(worn, j, ['d'], 0.03)
  }
  assert(worn.steer < p.steer)
  assert(worn.serviceKm > 150)
})

test('unsafe vehicle attracts individual patrol fines, no repeat until the patrol passes', () => {
  const j = job(),
    p = { ...start(), vehicleDamage: enforcementDamage }
  const police = { police: true, x: p.x + 14, z: p.z, a: 0, w: 1, d: 2 }
  const traffic = { cars: [police], time: () => j.clock }
  const check = () => monitorCondition(0.3, p, j, world, traffic, {}, true, false)
  check()
  assert.equal(j.earnings, -300)
  for (let i = 0; i < 10; i++) check()
  assert.equal(j.career.tickets, 1)
  const second = { ...police, x: p.x - 14 }
  traffic.cars.push(second)
  check()
  assert.equal(j.earnings, -600)
  police.x += 150
  check()
  police.x -= 150
  check()
  assert.equal(j.earnings, -900)
  monitorCondition(0.3, p, j, world, traffic, {}, false, false)
  assert.equal(j.conditionPatrols.size, 0)
})

test('every region has service bays away from its central loading doors', () => {
  const yards = makeYards(() => 0.4),
    sites = garages(yards)
  assert(sites.length >= 20)
  for (const town of ['Coventry', 'Rugby', 'Leamington Spa', 'Nuneaton', 'Bedworth', 'Hinckley'])
    assert(sites.some((g) => g.town === town))
  for (const site of sites) {
    const [x, z] = site.bay
    assert.equal(garageAt({ x, z }, yards), site)
    assert.equal(garageAt({ x: site.depot.bay[0], z: site.depot.bay[1] }, yards), null)
  }
})

test('persistent warning starts at 62% and a collision at 50% triggers recovery', () => {
  const j = job(),
    p = { ...start(), v: 8, vehicleDamage: 43 }
  assert(!atRisk({ vehicleDamage: 37 }))
  assert(atRisk({ vehicleDamage: 38 }))
  assert(!unroadworthy({ vehicleDamage: 49 }))
  assert.equal(breakdown(p, j), null)
  const other = { x: p.x + 6.2 * Math.sin(p.a), z: p.z - 6.2 * Math.cos(p.a), a: p.a, d: 2, w: 1 }
  step(p, j, [], 0.05, { cars: [other] })
  assert.equal(condition(p), 50)
  assert(unroadworthy(p))
  const receipt = breakdown(p, j)
  assert.equal(receipt.fine, 1500)
  assert.equal(j.earnings, -1500 - receipt.tow)
  assert(j.free)
})

test('compulsory recovery cancels express freight, releases trailer and allows repairs in debt', () => {
  const j = job(),
    p = start()
  j.tier = 3
  j.loaded = true
  j.deadline = 1000
  j.earnings = 100
  const pay = j.pay
  p.d = 3
  p.trailer = aligned(p)
  p.serviceKm = 170
  damageTruck(p, breakdownDamage)
  for (let i = 0; i < 20; i++) step(p, j, ['w'])
  assert.equal(p.v, 0)
  const receipt = breakdown(p, j)
  assert.equal(receipt.lostPay, pay)
  assert.equal(receipt.fine, 1502)
  assert.equal(receipt.tow, towPrice(receipt.distance))
  assert.equal(j.earnings, 100 - receipt.fine - receipt.tow)
  assert.equal(j.career.tickets, 1)
  assert.equal(j.career.recoveries, 1)
  assert.equal(j.career.recovery, receipt.tow)
  assert.equal(j.career.fines, receipt.fine)
  assert(!j.loaded && j.free && !p.trailer && !j.target && !j.deadline && !j.pay)
  towToGarage(p, receipt.garage)
  assert.equal(garageAt(p, j.yards), receipt.garage)
  const price = maintenanceQuote(p, j)
  assert(!maintain(p, j, 'service', j.yards))
  assert(maintain(p, j, 'repair', j.yards))
  assert.equal(condition(p), 100)
  assert.equal(p.serviceKm, 170)
  assert(maintain(p, j, 'service', j.yards))
  assert.equal(p.serviceKm, 0)
  assert.equal(j.career.maintenance, price.both)
  assert.equal(j.earnings, 100 - receipt.fine - receipt.tow - price.both)
  p.park = false
  step(p, j, ['w'])
  assert(p.v > 0)
})

test('empty recovery still charges the fine and tow', () => {
  const j = job(),
    p = start()
  j.leave(p)
  p.vehicleDamage = 80
  const receipt = breakdown(p, j)
  assert.equal(receipt.lostPay, 0)
  assert.equal(j.earnings, -1500 - receipt.tow)
})

test('damage, servicing and a workshop waypoint survive portable saves and new vehicles are fresh', () => {
  const j = job(),
    p = start(),
    garage = garages(j.yards)[0]
  Object.assign(p, { vehicleDamage: 27, serviceKm: 105 })
  post(j, 'maintenance', -120)
  const state = {
    p,
    job: j,
    yards: j.yards,
    weather: new Climate(),
    control,
    cab: false,
    sound: { muted: false },
    stop: garage,
    ai: { time: () => 0 },
  }
  const text = snapshot(state)
  const saved = decode(text, state)
  assert.equal(saved.p.vehicleDamage, 27)
  assert.equal(saved.p.serviceKm, 105)
  assert.equal(saved.job.career.maintenance, 120)
  assert.equal(saved.stop.depot.name, garage.depot.name)
  const old = JSON.parse(text)
  delete old.truck.vehicleDamage
  delete old.truck.serviceKm
  delete old.job.career.maintenance
  delete old.workshop
  assert.equal(decode(JSON.stringify(old), state).p.vehicleDamage, 0)
  const credit = tradeCredit(j, p)
  assert(credit < 12000)
  j.earnings = 100000
  assert(trade(j, p, 1))
  assert.equal(p.vehicleDamage, 0)
  assert.equal(p.serviceKm, 0)
})

test('a fast glancing scrape and a low closing speed shunt spare the load', () => {
  const j = job()
  j.loaded = true
  const p = { ...start(), a: 0.05, v: 25 }
  const wall = {
    x: p.x + 2.91 * Math.sin(p.a) + Math.sqrt(1.27) + 1.001,
    z: p.z,
    w: 1,
    d: 20,
    c: 1,
    s: 0,
    r: 21,
  }
  drive(1 / 60, p, new Set(), j, { solids: [wall] }, ai, noop)
  assert.ok(p.vehicleDamage > 0 && p.v > 20)
  assert.equal(j.damage, 0)
  const q = { ...start(), a: 0, v: 25 }
  const car = { x: q.x, z: q.z - 6.101, a: 0, v: 23, d: 2, w: 1 }
  step(q, j, [], 1 / 60, { cars: [car] })
  assert.ok(q.vehicleDamage > 0)
  assert.equal(j.damage, 0)
})
