import { post } from './career.js'
import data from './forecourts.json' with { type: 'json' }
import { roads, along, distance, route } from './map.js'

// A 100 litre usable tank keeps the existing percentage-based gauges.
export const litres = (fuel) => (fuel < 10 ? fuel.toFixed(1) : Math.round(fuel)) + ' L'
export const price = 1.55
export const fuelColour = (fuel, clock) =>
  fuel <= 10 ? (clock % 1 < 0.52 ? '#ff4949' : '#9c262a') : fuel <= 25 ? '#ffda48' : '#5ce3a1'
export const stations = data.map(([id, s, side, brand]) => {
  const r = roads[id],
    [x, z, a] = along(r, s),
    c = Math.cos(a),
    f = Math.sin(a)
  const pt = (u, v) => [x + f * u + c * side * v, z - c * u + f * side * v]
  const local = (X, Z) => [(X - x) * f - (Z - z) * c, ((X - x) * c + (Z - z) * f) * side]
  const depth = r.w + 15,
    span = 16
  const inside = (X, Z, pad = 0) => {
    const [u, v] = local(X, Z)
    return Math.abs(u) < span + pad && v > r.w - pad && v < depth + pad
  }
  return {
    name: 'Diesel • ' + r.name,
    brand,
    x,
    z,
    a,
    side,
    r,
    s,
    span,
    depth,
    local,
    pt,
    inside,
    bay: pt(0, r.w + 8),
  }
})
export function pumpAt(p) {
  return stations.find((y) => {
    if (Math.abs(p.x - y.x) > 30 || Math.abs(p.z - y.z) > 30 || p.lift > 1) return false
    const [u, v] = y.local(p.x, p.z)
    return Math.abs(u) < 8 && Math.abs(v - y.r.w - 8) < 3.4
  })
}
export function nearestPump(p) {
  const here = [p.x, p.z]
  const options = stations
    .map((site) => ({ site, d: distance(site.bay, here) }))
    .sort((a, b) => a.d - b.d)
  let best = Infinity,
    result
  for (const { site, d } of options.slice(0, 4)) {
    if (d > best) break
    const nav = route(p.x, p.z, site, p.a, p.lift, true, true)
    if (nav.dist < best) {
      best = nav.dist
      result = site
    }
  }
  return result
}
export function refuel(p, job, report) {
  if (job.wait || job.failed) return
  if (p.filling) {
    p.filling = false
    report('air', 'Pump stopped')
    return
  }
  if (Math.abs(p.v) > 0.05) return report('', 'Stop before refuelling')
  if (!pumpAt(p)) {
    if (p.fuel > 0) return report('', 'Press N for directions to a diesel pump')
    p.park = true
    p.fuel = 15
    post(job, 'fuel', -80)
    report('air', 'Roadside diesel • 15 L • £80')
    return
  }
  if (p.fuel >= 99.99) return report('', 'Tank full')
  p.park = true
  p.cruise = p.v = 0
  p.filling = true
  p.fillStart = p.fuel
  p.fillCost = 0
  report('air')
}
export function fuelStep(p, job, dt, report) {
  if (p.filling) {
    if (!p.park || !pumpAt(p)) {
      p.filling = false
      return
    }
    p.fuel = Math.min(100, p.fuel + dt * 10)
    const litres = p.fuel - p.fillStart,
      cost = Math.round(litres * price)
    post(job, 'fuel', p.fillCost - cost)
    p.fillCost = cost
    if (p.fuel >= 100) {
      p.filling = false
      report('paid', 'Tank full • ' + litres.toFixed(1) + ' L • £' + cost)
    }
    return
  }
  if (!p.fuel) {
    p.cruise = 0
    return
  }
  const old = p.fuel
  const mass = (job.loaded && (!p.trailer || p.trailer.coupled) ? job.weight : 0) + (job.tier ?? 0) * 2
  const burn =
    0.00023 + 0.00019 * p.engineLoad + 0.000009 * mass + 0.0004 * Math.max(0, p.grade * Math.sign(p.v))
  p.fuel = Math.max(0, old - dt * (Math.abs(p.v) * burn + 0.00045))
  if (!p.fuel) {
    p.cruise = 0
    report('air', 'Out of diesel • Coast to a stop')
  } else if ((old > 10 && p.fuel <= 10) || (old > 25 && p.fuel <= 25))
    report('reverse', 'Low diesel • N routes to fuel')
}
