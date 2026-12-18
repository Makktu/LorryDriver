import test from 'node:test'
import assert from 'node:assert/strict'
import { makeYards, control } from '../src/map.js'
import { start, Dispatch, drive } from '../src/sim.js'
import { monitorCondition, post } from '../src/career.js'
import { aligned, clearance } from '../src/artic.js'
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
  nearestGarage,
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

test('the same collision damages a rigid lorry whether loaded or empty', () => {
  for (const loaded of [true, false]) {
    const j = job(),
      p = { ...start(), v: 8 }
    j.loaded = loaded
    const other = { x: p.x + 6.2 * Math.sin(p.a), z: p.z - 6.2 * Math.cos(p.a), a: p.a, d: 2, w: 1 }
    step(p, j, [], 0.05, { cars: [other] })
    assert.equal(p.v, 0)
    assert.equal(p.vehicleDamage, 7)
    assert.equal(j.damage, loaded ? 7 : 0)
  }
})

test('damage and overdue servicing progressively reduce acceleration, braking and steering', () => {
  const j = job()
  const clean = performance(start())
  const damaged = performance({ vehicleDamage: 55, serviceKm: 150 })
  for (const key of Object.keys(clean)) assert(damaged[key] < clean[key])
  const p = { ...start(), v: 10 },
    worn = { ...p, vehicleDamage: 55, serviceKm: 150 }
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

test('breakdown disables power, recovery preserves load and hitch, repair and service permit debt', () => {
  const j = job(),
    p = start()
  j.tier = 3
  j.loaded = true
  p.d = 3
  p.trailer = aligned(p)
  p.serviceKm = 170
  damageTruck(p, breakdownDamage)
  assert(unroadworthy(p))
  for (let i = 0; i < 20; i++) step(p, j, ['w'])
  assert.equal(p.v, 0)
  const destination = nearestGarage(p, j.yards)
  assert(destination)
  assert(towToGarage(p, j, destination))
  assert.equal(j.earnings, -towPrice(destination.distance))
  assert(j.loaded && p.trailer.coupled)
  assert(clearance(p, p.trailer).distance < 0.001)
  assert(garageAt(p, j.yards))
  const price = maintenanceQuote(p, j)
  assert(maintain(p, j, 'repair', j.yards))
  assert.equal(condition(p), 100)
  assert.equal(p.serviceKm, 170)
  assert(maintain(p, j, 'service', j.yards))
  assert.equal(p.serviceKm, 0)
  assert.equal(j.earnings, -towPrice(destination.distance) - price.both)
  assert.equal(j.career.maintenance, -j.earnings)
  assert(j.loaded)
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
