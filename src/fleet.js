import { parked } from './artic.js'
import { post, money } from './career.js'

// Fictional chassis. Power is net kW at the wheels, masses in tonnes.
export const fleet = [
  {
    name: 'City 180',
    kw: 180,
    tare: 8.3,
    capacity: 9.7,
    extension: 0,
    colour: 0x1052bd,
    price: 18000,
    credit: 12000,
    axles: [-2.78, 2.48],
    loads: [
      ['Palletised goods', 6.4],
      ['Timber packs', 8.2],
      ['Fresh produce', 4.5],
      ['Machine parts', 9.7],
      ['Parcel cages', 2.8],
      ['Ceramic tiles', 7.6],
    ],
  },
  {
    name: 'Regional 280',
    kw: 280,
    tare: 10.5,
    capacity: 15.5,
    extension: 1.2,
    colour: 0xc82f20,
    price: 24000,
    credit: 18000,
    axles: [-2.78, 2.19, 3.61],
    loads: [
      ['Bottled drinks', 12.6],
      ['Steel fittings', 15.5],
      ['Paper reels', 14.2],
      ['Building stone', 13.8],
    ],
  },
  {
    name: 'Atlas 380',
    kw: 380,
    tare: 12,
    capacity: 20,
    extension: 2.4,
    colour: 0x008378,
    price: 48000,
    credit: 35000,
    axles: [-2.78, -0.88, 3.1, 4.52],
    loads: [
      ['Steel coils', 20],
      ['Precast blocks', 18.4],
      ['Industrial presses', 19.5],
      ['Packed cement', 17.8],
    ],
  },
  {
    name: 'Meridian 440',
    artic: true,
    kw: 440,
    tare: 15,
    capacity: 25,
    extension: -2.2,
    colour: 0x682bb5,
    price: 88000,
    credit: 66000,
    axles: [-2.78, -0.55, 0.79],
    loads: [
      ['Crated engines', 23],
      ['Concrete beams', 25],
      ['Sheet steel', 24.2],
    ],
  },
  {
    name: 'Titan 520',
    artic: true,
    kw: 520,
    tare: 15,
    capacity: 29,
    extension: -2.2,
    colour: 0xef8a12,
    price: 142000,
    credit: 102000,
    axles: [-2.78, -0.55, 0.79],
    loads: [
      ['Forged axles', 27.6],
      ['Rail sections', 29],
      ['Steel billets', 28.4],
    ],
  },
]
export const spec = (job) => fleet[job.tier ?? 0]
export const tradeCredit = (job, p) =>
  Math.round(spec(job).credit * (1 - (0.65 * (p.vehicleDamage ?? 0)) / 100))
export function quote(job, p, tier) {
  const target = fleet[tier]
  if (!target || !Number.isInteger(tier) || tier === job.tier) return { reason: 'Choose another lorry' }
  const cost = target.price - tradeCredit(job, p)
  let reason = ''
  if (p.trailer?.coupled) reason = 'Release your trailer first'
  else if (job.deadline) reason = 'Finish your express job first'
  else if (job.loaded || job.wait) reason = 'Finish the current load first'
  else if (p.filling) reason = 'Finish refuelling first'
  else if (Math.abs(p.v) > 0.01) reason = 'Stop the lorry first'
  else if (cost > 0 && job.earnings < cost) reason = money(cost - job.earnings) + ' more needed'
  return { cost, reason }
}
export function trade(job, p, tier) {
  const { cost, reason } = quote(job, p, tier)
  if (reason) return false
  post(job, 'vehicles', -cost)
  job.tier = tier
  p.vehicleDamage = 0
  p.serviceKm = 0
  p.d = 4.1 + spec(job).extension / 2
  p.trailer = spec(job).artic && !job.free ? parked(job.from) : null
  p.park = true
  p.v = p.cruise = 0
  if (!job.free) job.select(job.from)
  job.update(0, p)
  return true
}
