const pounds = new Intl.NumberFormat('en-GB')
export const money = (amount) => (amount < 0 ? '−' : '') + '£' + pounds.format(Math.abs(amount))
export const offences = {
  speed: ['Speeding', 95],
  light: ['Red light', 180],
  collision: ['Traffic collision', 275],
  wrongWay: ['Wrong way', 225],
  crossing: ['Closed crossing', 250],
  breakdown: ['Unroadworthy lorry', 1500],
  condition: ['Unsafe vehicle condition', 300],
}
// Rates are fictional game-day rates in basis points, with fixed daily
// instalments. Interest is rounded to the whole-pound career currency.
export const loanPlans = [
  { name: 'Workshop loan', amount: 2500, rate: 180, term: 6 },
  { name: 'Regional upgrade', amount: 15000, rate: 135, term: 10 },
  { name: 'Fleet expansion', amount: 35000, rate: 110, term: 14 },
  { name: 'Artic finance', amount: 75000, rate: 95, term: 18 },
]
export const maxLoans = 3
export const statementRows = [
  ['income', 'Delivery earnings', 1],
  ['fuel', 'Diesel & callouts', -1],
  ['vehicles', 'Vehicle purchases & trade-ins', -1],
  ['maintenance', 'Repairs & servicing', -1],
  ['penalties', 'Contract penalties', -1],
  ['fines', 'Police fines', -1],
  ['recovery', 'Road recovery', -1],
  ['loanBorrowed', 'Loan advances', 1],
  ['loanPrincipal', 'Loan principal repaid', -1],
  ['loanInterest', 'Loan interest', -1],
  ['overdraftInterest', 'Overdraft interest', -1],
  ['developer', 'Developer funds', 1],
]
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
    maintenance: 0,
    loanBorrowed: 0,
    loanPrincipal: 0,
    loanInterest: 0,
    overdraftInterest: 0,
    developer: 0,
    loans: [],
    loanSequence: 1,
    daily: {},
    history: [],
    last: null,
  }
}
export const outstanding = (job) => job.career.loans.reduce((sum, loan) => sum + loan.remaining, 0)
// Credit grows with earned freight revenue; borrowing and developer funds
// do not increase the limit. A negative cash balance does not block repairs.
export const creditLimit = (job) =>
  Math.min(150000, 18000 + Math.floor((job.career.income * 0.8) / 1000) * 1000)
export const availableCredit = (job) => Math.max(0, creditLimit(job) - outstanding(job))
export function nextPayment(loan) {
  const interest = Math.ceil((loan.remaining * loan.rate) / 10000)
  const principal =
    loan.paidDays + 1 >= loan.term
      ? loan.remaining
      : Math.min(loan.remaining, Math.max(1, loan.instalment - interest))
  return { principal, interest, total: principal + interest }
}
export function loanQuote(plan) {
  const r = plan.rate / 10000
  const instalment = Math.ceil((plan.amount * r) / (1 - (1 + r) ** -plan.term))
  const balance = { ...plan, remaining: plan.amount, instalment, paidDays: 0 }
  let total = 0
  while (balance.remaining > 0) {
    const payment = nextPayment(balance)
    balance.remaining -= payment.principal
    balance.paidDays++
    total += payment.total
  }
  return { instalment, total, interest: total - plan.amount }
}
export const dailyRepayment = (job) =>
  job.career.loans.reduce((sum, loan) => sum + nextPayment(loan).total, 0)
export function borrow(job, index) {
  const plan = loanPlans[index],
    c = job.career
  if (
    !Number.isInteger(index) ||
    !plan ||
    c.loans.length >= maxLoans ||
    plan.amount > availableCredit(job)
  )
    return null
  const loan = {
    id: c.loanSequence++,
    amount: plan.amount,
    remaining: plan.amount,
    term: plan.term,
    rate: plan.rate,
    instalment: loanQuote(plan).instalment,
    openedDay: c.day,
    paidDays: 0,
  }
  c.loans.push(loan)
  post(job, 'loanBorrowed', loan.amount)
  return loan
}
export function repayLoan(job, id, amount) {
  const c = job.career
  const loan = c.loans.find((l) => l.id === id)
  if (
    !loan ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > loan.remaining ||
    amount > job.earnings
  )
    return false
  post(job, 'loanPrincipal', -amount)
  loan.remaining -= amount
  if (!loan.remaining) c.loans = c.loans.filter((l) => l !== loan)
  return true
}
function settleDay(job) {
  const c = job.career
  const before = job.earnings
  // The previous day's closing overdraft is charged at 0.5% per day.
  if (before < 0) post(job, 'overdraftInterest', -Math.ceil(-before / 200))
  for (const loan of c.loans) {
    const payment = nextPayment(loan)
    post(job, 'loanInterest', -payment.interest)
    post(job, 'loanPrincipal', -payment.principal)
    loan.remaining -= payment.principal
    loan.paidDays++
  }
  c.loans = c.loans.filter((loan) => loan.remaining > 0)
  return before - job.earnings
}
export function advanceDay(job, day) {
  const c = job.career
  let paid = 0
  while (day > c.day) {
    c.history.push({ day: c.day, opening: c.opening, closing: job.earnings })
    if (c.history.length > 14) c.history.shift()
    c.opening = job.earnings
    c.daily = {}
    c.day++
    paid += settleDay(job)
  }
  if (paid) job.report?.('air', 'Bank daily charges • −' + money(paid))
}
// The interface listens for charges a player incurs, to flag them on the balance.
export const losses = { listen: null }
const charges = new Set([
  'penalties',
  'fines',
  'recovery',
  'maintenance',
  'loanPrincipal',
  'loanInterest',
  'overdraftInterest',
])
export function post(job, category, amount) {
  job.earnings += amount
  if (job.career) {
    const c = job.career
    c[category] = (c[category] ?? 0) + (category === 'vehicles' ? -amount : Math.abs(amount))
    ;(c.daily ??= {})[category] = (c.daily[category] ?? 0) + amount
  }
  if (amount < 0 && charges.has(category)) losses.listen?.(-amount)
}
// Recovering to a clear lane costs a tenth of whatever is in the bank.
export const recoveryCharge = (balance) => Math.floor(Math.max(0, balance) * 0.1)
export function fineAmount(kind, balance) {
  return offences[kind][1] + Math.floor(Math.max(0, balance) * 0.02)
}
// Sample the sight line only when an offence is pending. Use loaded building
// footprints and intervening high-sided traffic, including a separate deck check.
function canWitness(car, p, world, cars, weather) {
  if (!car.police || car.idle || Math.abs((p.lift ?? 0) - (car.lift ?? 0)) > 2.8) return false
  const dx = p.x - car.x,
    dz = p.z - car.z,
    d = Math.hypot(dx, dz)
  if (d > 78 * (1 - 0.58 * (weather?.fog ?? 0) - 0.18 * (weather?.rain ?? 0))) return false
  if (d > 24 && dx * Math.sin(car.a) - dz * Math.cos(car.a) < -0.32 * d) return false
  if (world.clearView && !world.clearView(car, p)) return false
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
    return false
  return true
}
export function witness(p, world, cars, weather) {
  return cars.find((car) => canWitness(car, p, world, cars, weather))
}
export function recordFine(kind, job) {
  const c = job.career
  const amount = fineAmount(kind, job.earnings)
  post(job, 'fines', -amount)
  c.tickets++
  c.last = { kind, amount, day: c.day }
  return amount
}
function issue(kind, car, job, ai) {
  const amount = recordFine(kind, job)
  car.flashUntil = (ai.time?.() ?? 0) + 4
  job.report('ticket', offences[kind][0] + ' • −' + money(amount))
}
export function cite(kind, p, job, world, ai, weather) {
  if (!job.career || job.clock < (job.fineUntil?.[kind] ?? 0)) return
  const car = witness(p, world, ai.cars, weather)
  if (!car) return
  ;(job.fineUntil ??= {})[kind] = job.clock + (kind === 'collision' ? 10 : 5)
  issue(kind, car, job, ai)
  return true
}
// A visibly unsafe truck is cited once per patrol encounter. A different
// patrol may ticket it immediately, even while the first is still nearby.
export function monitorCondition(dt, p, job, world, ai, weather, unsafe, offRoad) {
  if (!job.career) return
  const seen = (job.conditionPatrols ??= new Map())
  if (!unsafe) {
    seen.clear()
    job.conditionCheck = 0
    return
  }
  job.conditionCheck = (job.conditionCheck ?? 0) + dt
  if (job.conditionCheck < 0.25) return
  job.conditionCheck = 0
  for (const [car, lane] of seen)
    if (
      car.idle ||
      car.lane !== lane ||
      !ai.cars.includes(car) ||
      Math.hypot(car.x - p.x, car.z - p.z) > 105
    )
      seen.delete(car)
  if (offRoad) return
  for (const car of ai.cars)
    if (!seen.has(car) && canWitness(car, p, world, ai.cars, weather)) {
      seen.set(car, car.lane)
      issue('condition', car, job, ai)
    }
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
