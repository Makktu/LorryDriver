import { kerbStep } from './kerbs.js'
import { journeyEstimate, collectionTime } from './journey.js'
import { TOWN_RATE } from './climate.js'
import { expressUntil, premium, allowance, startBooking } from './express.js'
import { parked, dock, follow, clearance, aligned, canHook } from './artic.js'
import { spec } from './fleet.js'
import { newCareer, post, cite, monitor, monitorCondition } from './career.js'
import {
  damageTruck,
  atRisk,
  impactDamage,
  cargoImpactDamage,
  enforcementDamage,
  unroadworthy,
  performance as vehiclePerformance,
} from './maintenance.js'
import { foulsCrossing, gateBlocks } from './railway.js'
import { fuelStep } from './fuel.js'
import { restriction } from './control.js'
import { laneOffset } from './motorways.js'
import { mph, truckLimit, signalState } from './rules.js'
import { overlaps, shunt } from './traffic.js'
import { spawn, width, height, along, liftAt, matchRoad, nearest, distance, wrap, route } from './map.js'
const clamp = (v, l, h) => Math.max(l, Math.min(h, v))
const toward = (v, t, d) => v + clamp(t - v, -d, d)
export function start() {
  const [x, z, a] = spawn
  return {
    x,
    z,
    a,
    v: 0,
    grade: 0,
    elevation: 0,
    engineLoad: 0,
    steer: 0,
    steerRate: 0,
    sideLoad: 0,
    limit: 30,
    acc: 0,
    gripLimited: false,
    brake: false,
    park: false,
    cruise: 0,
    rev: 0,
    gear: 1,
    rpm: 620,
    lights: false,
    indicator: 0,
    blink: 0,
    metres: 0,
    fuel: 100,
    filling: false,
    vehicleDamage: 0,
    serviceKm: 0,
  }
}
export class Dispatch {
  constructor(yards, report, random = Math.random) {
    Object.assign(this, {
      yards,
      report,
      random,
      career: newCareer(),
      tier: 0,
      charged: null,
      fineUntil: {},
      observed: 0,
      legalTime: 0,
      conditionPatrols: new Map(),
      conditionCheck: 0,
      earnings: 0,
      count: 0,
      clock: 0,
      claimed: {},
      bookings: {},
      deadline: 0,
    })
    this.assign(yards[0])
  }
  // Keep the slate stable across visits until another delivery is completed.
  destinations(from, preferred) {
    const pool = this.yards
      .filter((y) => y !== from)
      .sort((a, b) => distance(from.bay, a.bay) - distance(from.bay, b.bay))
    const size = Math.min(pool.length, [5, 3, 2, 4, 1, 3, 4, 2, 3, 5][from.i % 10])
    const picks = []
    const feature =
      from.name === 'St James Freight'
        ? 'Hinckley · Rugby Rd'
        : from.name === 'Binley Exchange'
          ? 'Rugby · Brownsover'
          : null
    const add = (y) => {
      if (y && picks.length < size && !picks.includes(y)) picks.push(y)
    }
    add(preferred)
    if (size > 1) add(pool[0])
    add(pool.find((y) => y.name === feature))
    if (from.name === 'St James Freight') add(pool.find((y) => y.name === 'Corporation Street Stores'))
    const seed = from.i * 17 + this.count * 7
    // Shortlist by proximity, then price only the finalists on the road graph.
    const medium = 5000 + (seed % 7) * 500
    const middle = pool.reduce((best, y) =>
      Math.abs(distance(from.bay, y.bay) - medium) < Math.abs(distance(from.bay, best.bay) - medium)
        ? y
        : best,
    )
    const single = (from.i + this.count) % 3
    if (size === 1) add([pool[0], middle, pool.at(-1)][single])
    const fractions = [0.96, 0.68, 0.15]
    for (const q of fractions) {
      if (q === 0.68) add(middle)
      const i = Math.floor(q * (pool.length - 1))
      add(pool[Math.min(pool.length - 1, i + (seed % 3))])
    }
    for (const y of pool) add(y)
    return picks
  }
  prepare(from, preferred) {
    this.from = from
    this.offers = this.destinations(from, preferred)
    this.offset = 0
    this.offer = preferred ? 0 : this.offers.length - 1
  }
  assign(from, preferred) {
    this.prepare(from, preferred)
    this.select(from)
  }
  get free() {
    return this.stage === 'free'
  }
  yardAt(p) {
    return this.yards.find((y) => y.inside(p.x, p.z))
  }
  board(from, weather, travel, options = {}) {
    if (this.free && travel != null) startBooking(this, from, travel)
    const offers = from === this.from ? this.offers : this.destinations(from)
    const offset = from === this.from ? this.offset : 0
    const { artic } = spec(this)
    const collection = collectionTime(artic)
    const departureMinute =
      options.departureMinute ??
      (Number.isFinite(weather?.minutes)
        ? weather.minutes + ((travel ?? 0) * (weather.rate ?? TOWN_RATE)) / 60
        : undefined)
    const forecast = {
      traffic: options.traffic,
      departureMinute: Number.isFinite(departureMinute)
        ? (departureMinute + (collection * TOWN_RATE) / 60) % 1440
        : undefined,
      departureSeconds: (options.departureSeconds ?? travel ?? 0) + collection,
    }
    const cards = offers.map((to, index) => {
      const freight = this.freight(from, to, index + offset)
      // Price the normal route, but budget time for any current diversion.
      const path = freight.affected ? route(from.x, from.z, to, undefined, undefined, true, true) : null
      const timing = path?.timing ?? freight.timing
      const estimate = journeyEstimate(timing, weather, freight.weight, artic, forecast)
      return {
        ...freight,
        index,
        timing,
        driving: estimate.seconds,
        trafficDelay: estimate.trafficDelay,
        line: path?.line ?? freight.line,
        via: path?.motorways ?? freight.via,
        driveMetres: path ? path.dist + 22 : freight.metres,
      }
    })
    const until = expressUntil(this, from)
    if (until) {
      const listing = this.bookings[from.i] > this.clock ? this.claimed[from.i] : until
      const card = cards[(from.i + Math.floor(listing / 900)) % cards.length]
      card.until = until
      card.seconds = allowance(card.driving, artic)
      card.pay = premium(card.pay)
    }
    cards.sort((a, b) => a.metres - b.metres)
    return { from, offers, offset, cards }
  }
  accept(p, board, index) {
    if (this.loaded || this.wait || !board.offers[index] || this.failed) return false
    if (this.free ? this.yardAt(p) !== board.from : this.from !== board.from) return false
    const card = board.cards.find((c) => c.index === index)
    if (!card || this.deadline) return false
    if (
      card.until &&
      (expressUntil(this, board.from) !== card.until ||
        this.yardAt(p) !== board.from ||
        Math.abs(p.v) > 0.45)
    )
      return false
    if (spec(this).artic && (!p.trailer || board.from !== this.from)) {
      const t = parked(board.from)
      if (overlaps(p, t) && !canHook(p, t)) return false
      p.trailer = t
    }
    this.offers = board.offers
    this.offset = board.offset
    this.offer = index
    this.select(board.from)
    if (card.until) {
      if (this.bookings[board.from.i] !== card.until) this.claimed[board.from.i] = card.until
      delete this.bookings[board.from.i]
      this.deadline = this.clock + card.seconds
      this.pay = premium(this.pay)
    }
    this.update(0, p)
    return true
  }
  leave(p) {
    if (this.loaded || this.wait || this.failed || p.trailer?.coupled) return false
    Object.assign(this, {
      stage: 'free',
      standardPay: 0,
      deadline: 0,
      damage: 0,
      target: null,
      to: null,
      cargo: '',
      pay: 0,
      weight: 0,
      metres: 0,
      via: [],
      inBay: false,
    })
    return true
  }
  startAt(p, yard) {
    if (this.failed || !this.yards.includes(yard)) return false
    const local = this.yards.filter((y) => y !== yard && y.town === yard.town)
    local.sort((a, b) => distance(yard.bay, a.bay) - distance(yard.bay, b.bay))
    this.assign(yard, local[0])
    // Keep the session totals and fuel. Face the road with the brake set until loading.
    Object.assign(p, start(), {
      x: yard.bay[0],
      z: yard.bay[1],
      a: wrap(yard.a - (yard.side * Math.PI) / 2),
      metres: p.metres,
      fuel: p.fuel,
      vehicleDamage: p.vehicleDamage,
      serviceKm: p.serviceKm,
      park: true,
      lift: 0,
      strain: 0,
      lowRange: false,
      unstable: false,
      motorWarning: null,
      signal: null,
      lastLight: null,
    })
    if (spec(this).artic) {
      p.trailer = parked(yard)
      ;[p.x, p.z] = yard.pt(0, 12)
    }
    this.update(0, p)
    return true
  }
  fail(p) {
    if (this.failed) return
    this.penalty = 250
    post(this, 'penalties', -this.penalty)
    this.loaded = false
    this.wait = 0
    this.failed = true
    this.stage = 'cancelled'
    p.v = p.cruise = p.acc = 0
    p.gripLimited = false
    p.park = true
    this.report('bump')
  }
  restart() {
    if (!this.failed) return
    this.failed = false
    this.assign(this.to ?? this.from)
  }
  freight(from, to, slot) {
    const items = spec(this).loads
    const [cargo, weight] = items[(this.count + slot) % items.length]
    const planned = route(from.x, from.z, to, undefined, undefined, false, true)
    const metres = planned.dist + 22
    return {
      to,
      cargo,
      weight,
      metres,
      via: planned.motorways,
      line: planned.line,
      timing: planned.timing,
      affected: planned.affected,
      pay: Math.round((70 + metres * 0.19 + weight * 7) * (1 + this.tier * 0.45)),
    }
  }
  select(from) {
    const { line, timing, affected, ...freight } = this.freight(
      from,
      this.offers[this.offer],
      this.offer + this.offset,
    )
    Object.assign(this, {
      from,
      ...freight,
      standardPay: freight.pay,
      loaded: false,
      wait: 0,
      damage: 0,
      inBay: false,
      stage: 'pickup',
      deadline: 0,
      target: from,
    })
  }
  interact(p) {
    if (this.failed || !this.inBay || this.wait || Math.abs(p.v) > 0.45) return false
    this.wait = 2.4
    p.v = p.acc = p.cruise = 0
    p.park = true
    this.report('handling')
    return true
  }
  update(dt, p) {
    if (this.failed) return
    this.clock += dt
    if (this.free) return
    if (this.deadline && this.clock > this.deadline) {
      this.deadline = 0
      this.pay = this.standardPay
      this.report('air', 'Express deadline missed • Standard pay applies')
    }
    const [u, v] = this.target.local(p.x, p.z)
    this.inBay = p.trailer
      ? dock(p.trailer, this.target).ready &&
        (this.loaded ? !p.trailer.coupled && canHook(p, p.trailer) : p.trailer.coupled)
      : Math.abs(u) < 9.1 && Math.abs(v - 22) < 4.6
    if (!this.wait) return
    this.wait = Math.max(0, this.wait - dt)
    if (this.wait) return
    p.park = false
    if (!this.loaded) {
      this.loaded = true
      this.stage = 'delivery'
      this.target = this.to
      this.report('loaded', 'Loaded • Deliver to ' + this.to.name)
    } else {
      const amount = Math.round(this.pay * (1 - this.damage / 100))
      const express = this.deadline > 0
      const receipt = {
        destination: this.to.name,
        cargo: this.cargo,
        weight: this.weight,
        express,
        gross: this.pay,
        damage: this.damage,
        damageLoss: this.pay - amount,
        paid: amount,
        before: this.earnings,
      }
      this.count++
      post(this, 'income', amount)
      receipt.after = this.earnings
      const last = this.to
      this.prepare(last)
      this.loaded = false
      this.leave(p)
      this.report('paid', (express ? 'Express delivered  +£' : 'Delivered  +£') + amount, receipt)
    }
    this.inBay = false
  }
}
export function resetTruck(p, traffic, world) {
  const { r, s, side } = matchRoad(p.x, p.z, p.a, p.lift)
  const rev = !r.oneway && side > 0
  for (const offset of [0, 12, -12, 24, -24, 36, -36, 48, -48]) {
    const slot = clamp(s + offset, Math.min(5, r.len / 2), Math.max(r.len / 2, r.len - 5))
    const [x, z, a] = along(
      r,
      slot,
      r.motor
        ? laneOffset(r, restriction(r, slot)?.closed === 0 ? 1 : 0)
        : r.oneway
          ? r.ring
            ? r.w * 0.46
            : 0
          : r.w * (rev ? 0.5 : -0.5),
    )
    if (foulsCrossing({ x, z }, 5)) continue
    const lift = liftAt(r, slot)
    if (p.trailer?.coupled) {
      const trailer = aligned({ x, z, a: a + (rev ? Math.PI : 0), lift })
      if (
        traffic.some((b) => overlaps(trailer, b, 0.65)) ||
        world?.obstaclesAt(trailer.x, trailer.z).some((b) => collide(trailer, b)) ||
        foulsCrossing(trailer, 7)
      )
        continue
    }
    if (traffic.some((b) => overlaps({ x, z, a, lift, d: p.d }, b, 0.65))) continue
    if (world?.obstaclesAt(x, z).some((b) => collide({ x, z, a, lift, d: p.d }, b))) continue
    if (p.trailer?.coupled) p.trailer = aligned({ x, z, a: a + (rev ? Math.PI : 0), lift })
    Object.assign(p, {
      x,
      z,
      lift,
      a: a + (rev ? Math.PI : 0),
      v: 0,
      steer: 0,
      steerRate: 0,
      sideLoad: 0,
      strain: 0,
      cruise: 0,
      park: false,
      acc: 0,
      gripLimited: false,
    })
    return true
  }
  return false
}
export function collide(p, b, normal) {
  if (b.pier && p.lift > 0.5) return false
  if (Math.abs((p.lift ?? 0) - (b.lift ?? 0)) > 3.8) return false
  const dx = p.x - b.x,
    dz = p.z - b.z
  if (dx * dx + dz * dz > (b.r + (p.d ?? 4.1) + 0.12) ** 2) return false
  const s = Math.sin(p.a),
    c = Math.cos(p.a)
  for (const l of p.d > 5.5
    ? [-2.91, -2.18, -1.455, -0.728, 0, 0.728, 1.455, 2.18, 2.91]
    : [-2.91, -1.46, 0, 1.46, 2.91]) {
    const arm = (l * ((p.d ?? 4.1) - 1.19)) / 2.91,
      x = dx + arm * s,
      z = dz - arm * c
    const u = Math.max(0, Math.abs(x * b.c - z * b.s) - b.w),
      v = Math.max(0, Math.abs(x * b.s + z * b.c) - b.d)
    if (u * u + v * v < 1.27) {
      if (normal && (u || v)) {
        // Vector from the rounded body sample to the nearest point on the solid.
        const a = -Math.sign(x * b.c - z * b.s) * u,
          bAxis = -Math.sign(x * b.s + z * b.c) * v
        const length = Math.hypot(u, v)
        normal.x = (a * b.c + bAxis * b.s) / length
        normal.z = (bAxis * b.c - a * b.s) / length
      }
      return true
    }
  }
  return false
}
function hitSolid(world, body) {
  return (world.obstaclesAt?.(body.x, body.z) ?? world.solids).find((b) => collide(body, b))
}

// Only run on contact. The shallowest overlap of the two oriented boxes
// approximates the struck face. World solids store sine/cosine instead of yaw.
function impactContact(body, velocity, other) {
  const angle = other.a ?? Math.atan2(other.s, other.c)
  const dx = other.x - body.x,
    dz = other.z - body.z
  const forward = other.shunt?.v ?? other.v ?? 0
  const side = other.shunt?.side ?? 0
  const vx = velocity * Math.sin(body.a) - forward * Math.sin(angle) - side * Math.cos(angle)
  const vz = -velocity * Math.cos(body.a) + forward * Math.cos(angle) - side * Math.sin(angle)
  let depth = Infinity,
    nx = 0,
    nz = 0
  for (const axis of [body.a, body.a + Math.PI / 2, angle, angle + Math.PI / 2]) {
    const x = Math.sin(axis),
      z = -Math.cos(axis)
    const offset = dx * x + dz * z
    const extent = (box, yaw) =>
      (box.d ?? 4.1) * Math.abs(Math.cos(yaw - axis)) + (box.w ?? 1.29) * Math.abs(Math.sin(yaw - axis))
    const overlap = extent(body, body.a) + extent(other, angle) - Math.abs(offset)
    if (overlap < depth) {
      depth = overlap
      nx = Math.sign(offset) * x
      nz = Math.sign(offset) * z
    }
  }
  if (other.c != null) {
    const normal = {}
    collide(body, other, normal)
    if (normal.x != null) {
      nx = normal.x
      nz = normal.z
    }
  }
  // Sliding along a flank still scrapes paint, even with little inward motion.
  const closing = Math.max(0, vx * nx + vz * nz)
  return { nx, nz, depth, closing, speed: Math.max(closing, 0.15 * Math.hypot(vx, vz)) }
}

// Both the original step and any deflection must clear the same hazards.
function collisionAt(p, t, old, job, world, ai) {
  const next = matchRoad(p.x, p.z, p.a, p.lift ?? 0)
  const jackknife = t && Math.abs(wrap(t.a - p.a)) > 1.35
  const strikes = (b) => overlaps(p, b) || (t && overlaps(t, b))
  let parkedHit = false
  if (p.trailer && !t && overlaps(p, p.trailer)) {
    const { gap, side, bend } = clearance(p, p.trailer)
    // The low chassis may slide beneath the nose, but the cab cannot.
    parkedHit = gap < -0.55 || Math.abs(side) > 0.65 || Math.abs(bend) > 0.36
  }
  const gate =
    gateBlocks(p.x, p.z, old[0], old[1]) || (t && gateBlocks(t.x, t.z, p.trailer.x, p.trailer.z))
  if (gate || jackknife) return { gate, jackknife }
  if (parkedHit) return { other: p.trailer }
  const trailerSolid = t && hitSolid(world, t)
  if (trailerSolid) return { other: trailerSolid, trailer: true }
  if (
    p.x < 0 ||
    p.x > width ||
    p.z < 0 ||
    p.z > height ||
    (t && !t.lift && world.submerged?.(t.x, t.z) && matchRoad(t.x, t.z, t.a, t.lift).outside) ||
    ((p.lift ?? 0) > 0.35 && (next.outside || next.d > next.r.w + 0.58)) ||
    (next.d > next.r.w + 2.6 &&
      !job.yards.some((y) => y.inside(p.x, p.z, 4)) &&
      world.submerged?.(p.x, p.z))
  )
    return {}
  const solid = hitSolid(world, p)
  if (solid) return { other: solid }
  const vehicle = ai.cars.find(strikes)
  if (vehicle) return { vehicle, other: vehicle, trailer: !overlaps(p, vehicle) }
  if (ai.people?.some(strikes)) return { pedestrian: true }
  return null
}

// A sustained scrape has one initial impulse, then sliding friction. Keep this
// short-lived state outside saves and forget it once contact is broken.
const contacts = new WeakMap()

function deflect(p, old, contact, repeat, dt, job, world, ai) {
  const { nx, nz, closing } = contact
  const direction = Math.sign(p.v)
  const fx = direction * Math.sin(old[2]),
    fz = -direction * Math.cos(old[2])
  const inward = Math.max(0, fx * nx + fz * nz)
  // Project the relative normal impulse back onto the driven axis. A
  // square-on shunt into moving traffic can retain the lead vehicle's speed.
  const friction = repeat ? dt * (0.35 + inward * 4) : closing * 0.16 * (1 - inward)
  const remaining = Math.abs(p.v) - (repeat && inward < 0.999 ? 0 : closing * inward) - friction
  if (remaining < 0.05) return 0
  const tx = fx - nx * inward,
    tz = fz - nz * inward
  const tangent = Math.hypot(tx, tz)
  // Wait for the moving vehicle to advance before following it.
  if (tangent < 0.001) return direction * remaining
  const distance = Math.min(remaining, Math.abs(p.v) * tangent) * dt
  p.x += (tx * distance) / tangent
  p.z += (tz * distance) / tangent
  // Tyres and body scrub gradually bring the nose parallel with the surface.
  const parallel = Math.atan2(direction * tx, -direction * tz)
  const turn = clamp(wrap(parallel - p.a), -distance * 0.12, distance * 0.12)
  for (const yaw of [turn, 0]) {
    p.a = wrap(old[2] + yaw)
    const t = p.trailer?.coupled ? follow(p, p.trailer, dt) : null
    if (!collisionAt(p, t, old, job, world, ai)) {
      if (t) p.trailer = t
      return direction * remaining
    }
    if (!yaw) break
  }
  // When backing up, free articulation can swing the tail deeper into the
  // wall. Allow lateral tyre slip with the hitch angle held for this step.
  if (p.trailer?.coupled) {
    p.a = old[2]
    const t = aligned(p, p.trailer.a)
    t.lift = p.trailer.lift
    t.v = ((t.x - p.trailer.x) * Math.sin(t.a) - (t.z - p.trailer.z) * Math.cos(t.a)) / dt
    if (!collisionAt(p, t, old, job, world, ai)) {
      p.trailer = t
      return direction * remaining
    }
  }
  ;[p.x, p.z, p.a] = old
  return 0
}

// Blend the existing dry response with the forces available on saturated tarmac.
// Curvature is in 1/m. All three acceleration limits are in m/s².
// Road wheel angle in radians: full lock eases off with speed.
export const wheelAngle = (steer, speed) => steer * (0.72 / (1 + speed ** 2 * 0.0075))
function tyreResponse(speed, steer, weight, wet, braking, throttle, model, health) {
  const curve = Math.tan(wheelAngle(steer, speed)) / (model.artic ? 3.55 : 5.24 + model.extension * 0.6)
  const brakes = (8 * health.brakes) / (1 + weight * 0.022)
  // Net wheel power in W, with chassis-specific tare and a low-speed torque limit.
  const mass = 1000 * (model.tare + weight)
  const engine =
    health.power *
    Math.min(
      ((2.68 - speed * 0.085) * Math.sqrt(((model.kw / 180) * 8.3) / model.tare)) / (1 + weight * 0.051),
      (model.kw * 1000) / (mass * Math.max(1, speed)),
    )

  const load = clamp(weight / model.capacity, 0, 1)
  const maxGrip = brakes * (1 - wet * (0.38 + 0.12 * load))
  const corner = speed * speed * Math.abs(curve)
  // Reserve some lateral force under hard braking. The remaining grip determines
  // how tightly the lorry can turn without running wide.
  const lateralLimit = (5.7 - 1.55 * load) * (1 - 0.4 * wet) * health.grip
  const reserve = Math.min(corner, 0.55 * lateralLimit)
  const brakeForce = braking * maxGrip * Math.sqrt(1 - (reserve / lateralLimit) ** 2)
  const longitudinal = braking ? brakeForce : throttle ? engine : 0
  const available = lateralLimit * Math.sqrt(Math.max(0.07, 1 - (longitudinal / maxGrip) ** 2))
  const slip = Math.max(0, corner - available)
  const actual = Math.min(available, corner)
  return {
    curve: curve * (corner ? actual / corner : 1),
    decel: brakeForce,
    accel: engine * (1 - 0.1 * wet),
    lateral: actual * Math.sign(steer),
    demand: corner,
    scrub: Math.min(4, slip * 0.36 + actual * actual * 0.021),
    limited: speed > 3 && (slip > 0.15 || (braking === 1 && wet > 0.4)),
  }
}
export function drive(dt, p, keys, job, world, ai, report, weather) {
  if (job.failed) return
  const forward = keys.has('w') || keys.has('arrowup'),
    back = keys.has('s') || keys.has('arrowdown')
  const steering =
    Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'))
  const speed = Math.abs(p.v),
    was = p.v,
    prevGear = p.gear
  const road = matchRoad(p.x, p.z, p.a, p.lift),
    rev = !road.r.oneway && Math.cos(p.a - road.e.a) < 0,
    off = road.d > road.r.w + 2.4 && !job.yards.some((y) => y.inside(p.x, p.z))
  if (!off) {
    p.limit = truckLimit(road.r, rev)
    p.posted = road.r.limits[+rev]
    const control = restriction(road.r, road.s)
    if (control) {
      p.posted = Math.min(p.posted, control.limit)
      p.limit = Math.min(p.limit, p.posted)
    }
  }
  p.motorWarning = null
  if (road.r.motor && !off) {
    const index = Math.round((road.side - laneOffset(road.r)) / 3.65)
    if (Math.cos(p.a - road.e.a) < 0) p.motorWarning = 'Wrong way • Stop and recover'
    else if (road.r.control && road.s >= road.r.control.warning - 250 && road.s < road.r.control.end) {
      const e = road.r.control
      const gap = e.start - road.s
      if (index === e.lane)
        p.motorWarning =
          (gap <= 0
            ? 'RED X • Lane closed'
            : e.type + ' • Lane ' + (index + 1) + ' closes in ' + Math.ceil(gap / 10) * 10 + ' m') +
          ' • Move ' +
          (index === 0 ? 'right' : 'left') +
          ' when clear'
      else if (speed > p.limit * mph + 0.2) p.motorWarning = 'Above ' + p.limit + ' mph limit'
      else p.motorWarning = e.type + ' • Lane ' + (e.lane + 1) + (gap > 0 ? ' closes ahead' : ' closed')
    } else if (road.r.mainline && road.r.lanes >= 3 && index >= road.r.lanes - 1)
      p.motorWarning = 'Lorry restricted • Move left when clear'
    else if (road.r.merge && road.r.len - road.s < 180)
      p.motorWarning = 'Joining motorway • Give way to traffic'
  }
  let crossing
  const signalTime = ai.time?.() ?? job.clock ?? 0
  p.signal = null
  for (const c of road.r.controls)
    if (c.rev === rev && c.kind === 'signal' && !off) {
      const gap = (c.s - road.s) * (rev ? -1 : 1) - ((p.d ?? 4.1) - 0.02)
      if (gap < -1 || gap > 55) continue
      const light = signalState(c, signalTime)
      p.signal = { light, gap }
      if (gap > 8 && p.lastLight === c) p.lastLight = null
      if (gap >= 0 && p.lastLight !== c) crossing = { gap, c }
      break
    }
  monitor(dt, p, job, world, ai, weather, off)
  const unsafeCondition = (p.vehicleDamage ?? 0) >= enforcementDamage
  monitorCondition(
    dt,
    p,
    job,
    world,
    ai,
    weather,
    unsafeCondition,
    unsafeCondition && (road.d > road.r.w + 1.5 || job.yards.some((y) => y.inside(p.x, p.z))),
  )
  const health = vehiclePerformance(p)
  const broken = unroadworthy(p)
  // Keyboard input turns the steering wheel at a finite rate. Initial
  // take-up gives small corrections, then sustained input winds on lock.
  const rate = (steering ? 1.04 / (1 + 0.038 * speed) : 1.45) * health.steering
  p.steerRate = toward(p.steerRate ?? 0, steering ? steering * rate : 0, dt * (steering ? 4 : 7))
  p.steer = steering ? clamp(p.steer + p.steerRate * dt, -1, 1) : toward(p.steer, 0, rate * dt)

  const brake = keys.has(' ') || p.park || job.wait > 0 || broken
  const towing = p.trailer?.coupled
  const model = p.trailer && !towing ? { ...spec(job), tare: 8.8 } : spec(job)
  const weight = job.loaded && (!p.trailer || towing) ? job.weight : 0
  const slowing = (forward && p.v < -0.05) || (back && p.v > 0.05)
  if (!back || p.v > 0.05) p.rev = 0
  else p.rev += dt
  if (brake || back || off) p.cruise = 0
  const gas = !broken && p.fuel > 0 && (forward || p.cruise > 0)
  const tyres = tyreResponse(
    speed,
    p.steer,
    weight,
    weather?.wet ?? 0,
    brake ? 1 : slowing ? 0.7 : 0,
    gas && (!p.cruise || p.v < p.cruise),
    model,
    health,
  )
  p.gripLimited = tyres.limited
  p.sideLoad += (tyres.lateral - p.sideLoad) * (1 - Math.exp(-dt * 4.8))
  p.unstable = speed > 7 && tyres.demand > 4.8 - (weight / model.capacity) * 1.164
  p.strain = Math.max(0, (p.strain ?? 0) + dt * (p.unstable ? 1 : -2))
  if (p.strain > 0.72) {
    p.strain = 0
    p.cruise = 0
    if (job.loaded) {
      job.damage = Math.min(75, (job.damage ?? 0) + Math.ceil(1 + weight * 0.3))
      report('bump', 'Load shifted • Cargo ' + (100 - job.damage) + '% intact')
    }
  }
  p.brake = !!(brake || slowing)
  const pose = world.terrain?.vehiclePose?.(p) ?? world.terrain?.pose(p.x, p.z, p.a)
  p.grade = pose?.grade ?? 0
  p.elevation = pose?.y ?? 0
  if (towing && world.terrain?.vehiclePose) {
    const rear = world.terrain.vehiclePose(p.trailer, 5.35, 3.55)
    p.grade += (rear.grade - p.grade) * (1 - 8.8 / (model.tare + weight))
  }
  const pitch = Math.atan(p.grade)
  // Resolve gravity along the road. Mass cancels for gravity, but not
  // for the power-limited driveline, engine drag or service brakes.
  const gravity = -9.81 * Math.sin(pitch)
  const reverse = !broken && p.fuel > 0 && back && p.rev > 0.34
  // A steep descent can outrun the retarder, especially at maximum payload.
  const cruiseRequest = (p.cruise - p.v) * 3 - gravity
  const demand = gas
    ? p.cruise
      ? clamp(cruiseRequest, 0, tyres.accel)
      : tyres.accel
    : reverse
      ? -Math.min(1.65, tyres.accel)
      : 0
  p.engineLoad = 0
  if (p.brake) {
    p.v = toward(was + gravity * dt, 0, tyres.decel * dt)
  } else if (gas || reverse) {
    p.engineLoad = Math.abs(demand) / Math.max(0.1, tyres.accel)
    if (p.engineLoad > 0) p.engineLoad *= 1 + weight * 0.03 + clamp(-Math.sign(demand) * gravity, 0, 1)
    // Cruise can cut power or use engine braking on a descent.
    const drag = p.cruise ? clamp(-cruiseRequest, 0, 0.55 / (1 + weight * 0.08)) : 0
    p.v = clamp(was + dt * (gravity + demand - drag), -4.5, 56 * mph * health.speed)
  } else if (was !== 0) {
    const drag = 0.12 + ((0.21 + speed * 0.024) * 8300) / (model.tare * 1000 + weight * 1000)
    const coast = toward(was + gravity * dt, 0, dt * drag)
    // Automatic hill hold once stopped, including the reverse selection delay.
    p.v = was * coast > 0 ? coast : 0
  }
  if (p.trailer && keys.has('shift') && speed < 5) {
    const limit = Math.max(1, speed - 3 * dt)
    p.v = clamp(p.v, -limit, limit)
  }
  if (speed > 3) p.v = toward(p.v, 0, tyres.scrub * dt)
  if (off && Math.abs(p.v) > 4) p.v = toward(p.v, 0, dt * 5)
  if (p.v === 0 && was !== 0 && p.brake) report('air')
  p.acc = (p.v - was) / dt
  const oldTrailer = towing ? p.trailer : null
  const old = [p.x, p.z, p.a],
    run = p.v * Math.cos(pitch) * dt,
    da = run * tyres.curve
  // Integrate about the rear axle to preserve the front overhang on tight turns.
  const pivot = model.artic ? 1.25 : 2.5
  p.x += Math.sin(p.a) * run + pivot * (Math.sin(p.a + da) - Math.sin(p.a))
  p.z -= Math.cos(p.a) * run + pivot * (Math.cos(p.a + da) - Math.cos(p.a))
  p.a = wrap(p.a + da)
  const last = contacts.get(p)
  // The cab can run parallel a few centimetres clear between touches.
  // Re-arm damage only once the struck body has actually separated.
  if (last) {
    const body = last.trailer ? p.trailer : p
    // A struck car can rebound briefly, then brake back against the bumper.
    const separation = last.other.shunt ? 2 : 0.12
    if (!body || impactContact(body, 0, last.other).depth < -separation) contacts.delete(p)
  }
  let runDistance = Math.abs(p.v) * dt
  if (Math.abs(p.v) > 0.001) {
    const t = towing ? follow(p, p.trailer, dt) : null
    const hit = collisionAt(p, t, old, job, world, ai)
    if (hit?.pedestrian) {
      if (t) p.trailer = t
      job.fail(p)
      return
    }
    if (hit) {
      const { other, trailer, gate, vehicle, jackknife } = hit
      const contact = other && impactContact(trailer ? t : p, trailer ? t.v : was, other)
      const previous = contacts.get(p)
      const repeat =
        contact &&
        previous?.other === other &&
        previous.nx * contact.nx + previous.nz * contact.nz > 0.95
      // Hold the face through small normal changes at a rounded corner.
      if (repeat) {
        contact.nx = previous.nx
        contact.nz = previous.nz
      } else if (contact) contacts.set(p, { other, trailer, nx: contact.nx, nz: contact.nz })
      const loss = !repeat && speed >= mph ? impactDamage((contact?.speed ?? speed) / mph) : 0
      ;[p.x, p.z, p.a] = old
      if (!repeat && speed > 0.5 && (gate || vehicle))
        cite(gate ? 'crossing' : 'collision', p, job, world, ai, weather)
      if (jackknife && speed > 0.3) report('air', 'Jackknife limit • Pull forward')
      else if (loss) {
        const cargoLoss = job.loaded ? cargoImpactDamage((contact?.closing ?? speed) / mph) : 0
        if (cargoLoss) job.damage = Math.min(75, job.damage + cargoLoss)
        damageTruck(p, loss)
        report(
          'bump',
          unroadworthy(p)
            ? 'Lorry unroadworthy • Recovery dispatched'
            : atRisk(p)
              ? 'Another collision could leave your lorry unroadworthy • I for repairs'
              : 'Lorry ' +
                (100 - p.vehicleDamage) +
                '% intact' +
                (cargoLoss ? ' • Cargo ' + (100 - job.damage) + '%' : ''),
          undefined,
          Math.min(1, 0.18 + (contact?.speed ?? speed) / 22),
        )
      }
      // Damage uses the original closing speed. Only the momentum response
      // is shared, using the same gross mass as the power and braking model.
      if (vehicle && !repeat) contact.closing = shunt(vehicle, model.tare + weight, contact)
      p.v = contact && !unroadworthy(p) ? deflect(p, old, contact, repeat, dt, job, world, ai) : 0
      p.cruise = p.acc = 0
      p.gripLimited = false
      runDistance = Math.hypot(p.x - old[0], p.z - old[1])
    } else if (t) p.trailer = t
  }
  if (world.kerbTravel) {
    const thump = kerbStep(dt, p, old, oldTrailer, model, world.kerbTravel)
    if (thump > 0.04) report('kerb', undefined, undefined, thump)
  }
  const travelled = Math.sign(p.v) * runDistance * Math.cos(pitch)
  if (
    crossing &&
    crossing.gap < travelled &&
    signalState(crossing.c, signalTime + (crossing.gap / travelled) * dt) === 'red'
  ) {
    p.lastLight = crossing.c
    report('bump', 'Red light • Stop behind the line')
    cite('light', p, job, world, ai, weather)
  }
  if (towing && !p.v) p.trailer.v = 0
  p.metres += runDistance
  p.serviceKm = (p.serviceKm ?? 0) + runDistance / 1000
  if (broken && Math.abs(p.v) < 0.05) {
    p.v = 0
    p.park = true
  }
  fuelStep(p, job, dt, report)
  const climb = clamp((-gravity * weight) / model.capacity, 0, 1) * p.engineLoad
  // Hold a lower gear under load. Hysteresis prevents hunting at a crest.
  p.lowRange = p.v > 6 && climb > (p.lowRange ? 0.38 : 0.68)
  p.gear = p.v < -0.05 ? -1 : 1 + [2.9, 5.2, 8.1, 11.5, 15, 19].filter((x) => p.v > x).length
  if (p.lowRange) p.gear--
  const rpm =
    620 +
    (speed - [0, 0, 2, 4, 6.6, 10, 13.4, 17][Math.max(1, p.gear)]) * (p.gear <= 1 ? 326 : 231) +
    p.engineLoad * 210
  p.rpm = toward(p.rpm, !p.fuel || p.filling || unroadworthy(p) ? 0 : Math.min(2580, rpm), dt * 2100)
  if (prevGear !== p.gear && p.gear > 1) report('shift')
  const blink = job.clock % 0.72 < 0.36 ? p.indicator : 0
  if (blink !== p.blink && p.indicator) report('tick')
  p.blink = blink
}
