import { post, recordFine } from './career.js'
import { route, wrap } from './map.js'

export const enforcementDamage = 40
export const breakdownDamage = 50
// Reserve the persistent warning for when even a town-speed crash can end the job.
export const atRisk = (p) => (p.vehicleDamage ?? 0) >= breakdownDamage - 12

export function impactDamage(closingMph) {
  if (closingMph < 1) return 0
  const loss = Math.round(closingMph * (0.15 + 0.0145 * closingMph))
  return Math.min(breakdownDamage - 1, Math.max(1, loss))
}

// Restraints absorb minor contacts. Use only the inward component of
// relative velocity, never the paint-scrape allowance in impactDamage.
export function cargoImpactDamage(normalMph) {
  if (normalMph <= 12) return 0
  return Math.min(25, Math.max(1, Math.round(0.011 * (normalMph - 12) ** 2)))
}

export const serviceInterval = 150
export const condition = (p) => 100 - (p.vehicleDamage ?? 0)
export const unroadworthy = (p) => (p.vehicleDamage ?? 0) >= breakdownDamage
export const conditionColour = (p) =>
  atRisk(p)
    ? '#ff7770'
    : (p.vehicleDamage ?? 0) >= 15 || (p.serviceKm ?? 0) >= serviceInterval
      ? '#ffcf58'
      : '#66e4ae'

export function performance(p) {
  const damage = (p.vehicleDamage ?? 0) / 100
  const wear = Math.min(1, (p.serviceKm ?? 0) / serviceInterval)
  return {
    power: 1 - 0.7 * damage - 0.12 * wear,
    speed: 1 - 0.58 * damage - 0.08 * wear,
    steering: 1 - 0.46 * damage - 0.08 * wear,
    brakes: 1 - 0.43 * damage - 0.1 * wear,
    grip: 1 - 0.4 * damage - 0.1 * wear,
  }
}

export function damageTruck(p, loss) {
  p.vehicleDamage = Math.min(100, (p.vehicleDamage ?? 0) + loss)
}

// Independent workshops occupy a signed side bay at existing, cleared
// freight yards. The central cargo bay is always kept separate.
const workshopNames = new Set([
  'St James Freight',
  'Binley Exchange',
  'Progress Freight',
  'Wheler Road Works',
  'Corporation Street Stores',
  'Arena Distribution',
  'Tile Hill Goods',
  'Allesley Garden Supplies',
  'Keresley Freight',
  'Deedmore Distribution',
  'Finham Logistics',
  'Canley Engineering',
  'Rugby · Tech Park',
  'Rugby · Brownsover',
  'Rugby · West',
  'Leamington Spa · Queensway',
  'Leamington Spa · North',
  'Nuneaton · Tuttle Hill',
  'Nuneaton · Eastboro',
  'Bedworth · Colliery',
  'Bedworth · Mill Lane',
  'Hinckley · Rugby Rd',
  'Hinckley · Watling',
])
const sites = new WeakMap()
export const workshopOffset = 12.5
export function garageFor(depot) {
  if (!depot || !workshopNames.has(depot.name)) return null
  if (!sites.has(depot))
    sites.set(depot, {
      ...depot,
      garage: true,
      depot,
      name: depot.name + ' · HGV service',
      bay: depot.pt(workshopOffset, 24),
    })
  return sites.get(depot)
}
export const garages = (yards) => yards.map(garageFor).filter(Boolean)

export function garageAt(p, yards) {
  if ((p.lift ?? 0) > 1) return null
  for (const depot of yards) {
    if (Math.hypot(depot.x - p.x, depot.z - p.z) > 45) continue
    const garage = garageFor(depot)
    if (!garage) continue
    const [u, v] = depot.local(p.x, p.z)
    if (Math.abs(u - workshopOffset) < 3 && v >= 16 && v <= 27) {
      // An articulated outfit must be fully clear of the carriageway.
      if (p.trailer?.coupled && !depot.inside(p.trailer.x, p.trailer.z)) continue
      return garage
    }
  }
  return null
}

export function nearestGarage(p, yards) {
  const options = garages(yards)
    .map((garage) => ({ garage, distance: Math.hypot(p.x - garage.bay[0], p.z - garage.bay[1]) }))
    .sort((a, b) => a.distance - b.distance)
  let best
  for (const { garage, distance } of options.slice(0, 6)) {
    if (best && distance > best.distance) break
    const length = route(p.x, p.z, garage, p.a, p.lift, true, true).dist
    if (!best || length < best.distance) best = { garage, distance: length }
  }
  return best
}

export function maintenanceQuote(p, job) {
  const tier = job.tier ?? 0
  const repair = Math.ceil((p.vehicleDamage ?? 0) * (26 + tier * 15))
  const service = 220 + tier * 100
  return { repair, service, both: repair + service }
}

export function maintain(p, job, kind, yards) {
  if (job.failed || job.wait || p.filling || Math.abs(p.v) > 0.05 || !garageAt(p, yards)) return false
  const quote = maintenanceQuote(p, job)
  if (!['repair', 'service', 'both'].includes(kind)) return false
  if (kind === 'repair' && !quote.repair) return false
  if (kind === 'service' && (unroadworthy(p) || !(p.serviceKm > 0))) return false
  post(job, 'maintenance', -quote[kind])
  if (kind !== 'service') p.vehicleDamage = 0
  if (kind !== 'repair') p.serviceKm = 0
  p.park = true
  p.v = p.cruise = p.acc = 0
  return true
}

export const towPrice = (distance) => 850 + Math.ceil(distance / 1000) * 75

// Settle once, before the recovery animation. The freight and trailer return
// to dispatch. No delivery income was credited, so don't debit the lost quote.
export function breakdown(p, job) {
  if (!unroadworthy(p) || job.failed) return null
  const { garage, distance } = nearestGarage(p, job.yards)
  const lostPay = job.free ? 0 : job.pay
  p.trailer = null
  p.park = true
  p.filling = false
  p.v = p.cruise = p.acc = 0
  job.wait = 0
  job.loaded = false
  job.leave(p)
  const fine = recordFine('breakdown', job)
  const tow = towPrice(distance)
  post(job, 'recovery', -tow)
  job.career.recoveries++
  return { garage, distance, fine, tow, lostPay }
}

export function towToGarage(p, garage) {
  const [x, z] = garage.bay
  Object.assign(p, {
    x,
    z,
    a: wrap(garage.a + (garage.side * Math.PI) / 2),
    lift: 0,
    park: true,
    v: 0,
    cruise: 0,
    acc: 0,
    steer: 0,
    steerRate: 0,
    sideLoad: 0,
    strain: 0,
    signal: null,
    lastLight: null,
    motorWarning: null,
  })
}
