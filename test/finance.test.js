import test from 'node:test'
import assert from 'node:assert/strict'
import {
  advanceDay,
  availableCredit,
  borrow,
  creditLimit,
  dailyRepayment,
  loanPlans,
  loanQuote,
  nextPayment,
  newCareer,
  outstanding,
  post,
  repayLoan,
} from '../src/career.js'
import { trade } from '../src/fleet.js'
import { Dispatch, start } from '../src/sim.js'
import { control, makeYards } from '../src/map.js'
import { Climate } from '../src/climate.js'
import { snapshot, decode, restore } from '../src/save.js'

const job = () => ({ career: newCareer(), earnings: 0 })

test('credit is based on freight revenue with a starter allowance, and loans credit cash once', () => {
  const j = job()
  assert.equal(creditLimit(j), 18000)
  assert.equal(borrow(j, 3), null)
  post(j, 'developer', 100000)
  assert.equal(availableCredit(j), 18000)
  const first = borrow(j, 1)
  assert(first)
  assert.equal(j.earnings, 115000)
  assert.equal(outstanding(j), 15000)
  assert.equal(availableCredit(j), 3000)
  assert(borrow(j, 0))
  assert.equal(borrow(j, 0), null)
  assert.equal(j.career.loanBorrowed, 17500)
  assert.equal(j.career.daily.loanBorrowed, 17500)
  post(j, 'income', 80000)
  assert(availableCredit(j) >= 35000)
  assert(borrow(j, 2))
  assert.equal(borrow(j, 0), null) // Three active loans.
})

test('every loan pays down exactly to zero over its advertised term and cannot be charged twice in a day', () => {
  for (let index = 0; index < loanPlans.length; index++) {
    const j = job()
    post(j, 'income', 200000)
    const plan = loanPlans[index]
    const quote = loanQuote(plan)
    const loan = borrow(j, index)
    const startCash = j.earnings
    assert.equal(dailyRepayment(j), quote.instalment)
    for (let n = 1; n <= plan.term; n++) {
      const payment = nextPayment(loan)
      const before = j.earnings
      advanceDay(j, n + 1)
      assert.equal(j.earnings, before - payment.total)
      const after = j.earnings
      advanceDay(j, n + 1)
      assert.equal(j.earnings, after)
    }
    assert.equal(j.earnings, startCash - quote.total)
    assert.equal(outstanding(j), 0)
    assert.equal(j.career.loanPrincipal, plan.amount)
    assert.equal(j.career.loanInterest, quote.interest)
    advanceDay(j, plan.term + 2)
    assert.equal(j.earnings, startCash - quote.total)
  }
})

test('multiple skipped days collect mandatory repayments and overdraft interest regardless of cash', () => {
  const j = job()
  const loan = borrow(j, 0)
  post(j, 'maintenance', -3000)
  const before = j.earnings
  const first = nextPayment(loan)
  advanceDay(j, 2)
  assert.equal(j.career.opening, before)
  assert.equal(j.earnings, before - first.total - Math.ceil(-before / 200))
  assert.equal(j.career.daily.loanPrincipal, -first.principal)
  assert.equal(j.career.daily.loanInterest, -first.interest)
  assert.equal(j.career.daily.overdraftInterest, -3)
  const comparison = job()
  borrow(comparison, 0)
  post(comparison, 'maintenance', -3000)
  advanceDay(comparison, 4)
  advanceDay(j, 3)
  advanceDay(j, 4)
  assert.equal(j.earnings, comparison.earnings)
  assert.deepEqual(j.career, comparison.career)
  assert(j.earnings < 0)
})

test('extra repayments reduce interest, never exceed cash or principal, and release credit', () => {
  const j = job()
  const loan = borrow(j, 1)
  assert(!repayLoan(j, loan.id, -10))
  assert(!repayLoan(j, loan.id, 15001))
  const before = nextPayment(loan).interest
  assert(repayLoan(j, loan.id, 1000))
  assert(nextPayment(loan).interest < before)
  assert.equal(availableCredit(j), 4000)
  assert(repayLoan(j, loan.id, loan.remaining))
  assert.equal(outstanding(j), 0)
  assert.equal(j.earnings, 0)
  assert.equal(j.career.loanPrincipal, 15000)
  advanceDay(j, 2)
  assert.equal(j.career.loanInterest, 0)
})

function session() {
  const yards = makeYards(() => 0.4),
    j = new Dispatch(
      yards,
      () => {},
      () => 0.4,
    )
  return {
    job: j,
    p: start(),
    yards,
    weather: new Climate(),
    control,
    cab: false,
    sound: { muted: false },
    ai: { time: () => 0, reset() {} },
    world: { reloadYards() {} },
  }
}
test('starter upgrade can be funded by a loan, with repayments and statements preserved across save and reload', () => {
  const a = session(),
    b = session()
  const loan = borrow(a.job, 1)
  assert(loan)
  assert(trade(a.job, a.p, 1))
  assert.equal(a.job.earnings, 3000)
  advanceDay(a.job, 2)
  const text = snapshot(a)
  restore(b, decode(text, b))
  assert.equal(b.job.earnings, a.job.earnings)
  assert.equal(b.weather.dayNumber, 2)
  assert.deepEqual(b.job.career, a.job.career)
  advanceDay(b.job, 2)
  assert.equal(b.job.earnings, a.job.earnings)
  advanceDay(a.job, 3)
  advanceDay(b.job, 3)
  assert.equal(b.job.earnings, a.job.earnings)
  assert.deepEqual(b.job.career, a.job.career)
  const malformed = JSON.parse(text)
  malformed.job.career.loans[0].remaining = -5
  assert.throws(() => decode(JSON.stringify(malformed), b))
})
