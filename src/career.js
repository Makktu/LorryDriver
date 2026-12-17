const pounds = new Intl.NumberFormat('en-GB')
export const money = (amount) => (amount < 0 ? '−' : '') + '£' + pounds.format(Math.abs(amount))
export const offences = {
  speed: ['Speeding', 65],
  light: ['Red light', 120],
  collision: ['Traffic collision', 180],
  wrongWay: ['Wrong way', 150],
  crossing: ['Closed crossing', 150],
}
export function newCareer() {
  return {
    day: 1,
    opening: 0,
    vehicles: 0,
    income: 0,
    fuel: 0,
    penalties: 0,
    fines: 0,
    tickets: 0,
    recovery: 0,
    recoveries: 0,
    last: null,
  }
}
export function advanceDay(job, day) {
  const c = job.career
  if (day > c.day) {
    c.opening = job.earnings
    c.day = day
  }
}
// The interface listens for charges a player incurs, to flag them on the balance.
export const losses = { listen: null }
const charges = new Set(['penalties', 'fines', 'recovery'])
export function post(job, category, amount) {
  job.earnings += amount
  if (job.career) job.career[category] += category === 'vehicles' ? -amount : Math.abs(amount)
  if (amount < 0 && charges.has(category)) losses.listen?.(-amount)
}
// Recovering to a clear lane costs a tenth of whatever is in the bank.
export const recoveryCharge = (balance) => Math.floor(Math.max(0, balance) * 0.1)
export function fineAmount(kind, balance) {
  return offences[kind][1] + Math.floor(Math.max(0, balance) * 0.02)
}
// Sample the sight line only when an offence is pending. Use loaded building
// footprints and intervening high-sided traffic, including a separate deck check.
export function witness(p, world, cars, weather) {
  for (const car of cars) {
    if (!car.police || car.idle || Math.abs((p.lift ?? 0) - (car.lift ?? 0)) > 2.8) continue
    const dx = p.x - car.x,
      dz = p.z - car.z,
      d = Math.hypot(dx, dz)
    if (d > 78 * (1 - 0.58 * (weather?.fog ?? 0) - 0.18 * (weather?.rain ?? 0))) continue
    if (d > 24 && dx * Math.sin(car.a) - dz * Math.cos(car.a) < -0.32 * d) continue
    if (world.clearView && !world.clearView(car, p)) continue
    if (
      cars.some((b) => {
        if (
          b.idle ||
          !['van', 'bus', 'lorry'].includes(b.type) ||
          Math.abs((b.lift ?? 0) - (p.lift ?? 0)) > 3
        )
          return false
        const x = b.x - car.x,
          z = b.z - car.z,
          t = (x * dx + z * dz) / (d * d || 1)
        return t > 0 && t < 1 && Math.abs(x * dz - z * dx) < b.w * d
      })
    )
      continue
    return car
  }
}
export function cite(kind, p, job, world, ai, weather) {
  const c = job.career
  if (!c || job.clock < (job.fineUntil?.[kind] ?? 0)) return
  const car = witness(p, world, ai.cars, weather)
  if (!car) return
  const amount = fineAmount(kind, job.earnings)
  post(job, 'fines', -amount)
  c.tickets++
  c.last = { kind, amount, day: c.day }
  ;(job.fineUntil ??= {})[kind] = job.clock + (kind === 'collision' ? 10 : 5)
  car.flashUntil = (ai.time?.() ?? 0) + 4
  job.report('ticket', offences[kind][0] + ' • −' + money(amount))
  return true
}
export function monitor(dt, p, job, world, ai, weather, off) {
  if (!job.career) return
  const mph = Math.abs(p.v) * 2.236936
  const kind = off
    ? null
    : p.motorWarning?.startsWith('Wrong way') && p.v > 2
      ? 'wrongWay'
      : mph > p.limit + 0.5
        ? 'speed'
        : null
  if (!kind) {
    job.legalTime = (job.legalTime ?? 0) + dt
    if (job.legalTime >= 2) job.charged = null
    job.observed = 0
    return
  }
  job.legalTime = 0
  if (job.charged === kind) return
  job.observed = (job.observed ?? 0) + dt
  if (job.observed < 0.25) return
  job.observed = 0
  if (cite(kind, p, job, world, ai, weather)) job.charged = kind
}
