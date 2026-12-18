import {
  money,
  loanPlans,
  maxLoans,
  loanQuote,
  outstanding,
  availableCredit,
  creditLimit,
  dailyRepayment,
  nextPayment,
  statementRows,
} from './career.js'

const signed = (amount) => (amount > 0 ? '+' : '') + money(amount)
const tone = (amount) => (amount < 0 ? 'negative' : amount > 0 ? 'positive' : '')
const rate = (basis) => (basis / 100).toFixed(2).replace(/0$/, '').replace(/\.0$/, '') + '%'

function offers(job) {
  return loanPlans
    .map((plan, index) => {
      const quote = loanQuote(plan)
      const reason =
        job.career.loans.length >= maxLoans
          ? 'Loan limit reached'
          : plan.amount > availableCredit(job)
            ? 'More credit needed'
            : ''
      return `<article class="loan-offer">
      <small>${plan.name}</small><h3>${money(plan.amount)}</h3>
      <div class="loan-terms"><span>Daily repayment <b>${money(quote.instalment)}</b></span>
      <span>Term <b>${plan.term} days</b></span><span>Interest / day <b>${rate(plan.rate)}</b></span>
      <span>Total if held to term <b>${money(quote.total)}</b></span></div>
      <button class="primary" data-key="borrow-${index}" ${reason ? 'disabled' : ''}>${reason || 'Take loan'}</button>
    </article>`
    })
    .join('')
}

function activeLoans(job) {
  const c = job.career
  if (!c.loans.length)
    return `<div class="loan-empty"><h3>No outstanding loans</h3>
    <p>Borrow for a workshop visit or vehicle upgrade. The credit limit grows with delivery revenue.</p>
    <p>Repayments are drawn automatically at midnight, even if your account goes into debt.</p></div>`
  return c.loans
    .map((loan) => {
      const payment = nextPayment(loan)
      const affordable = Math.min(loan.remaining, Math.max(0, job.earnings))
      return `<article class="active-loan">
      <header class="row"><div><small>Loan #${loan.id} · ${money(loan.amount)} advanced</small>
      <h3>${money(loan.remaining)} <span>remaining</span></h3></div><span class="loan-days">Up to ${loan.term - loan.paidDays} days left</span></header>
      <div class="loan-track"><i style="width:${(100 * (loan.amount - loan.remaining)) / loan.amount}%"></i></div>
      <div class="loan-payment"><span>Next payment · Day ${c.day + 1}</span><strong>${money(payment.total)}</strong>
        <small>${money(payment.principal)} principal + ${money(payment.interest)} interest · ${rate(loan.rate)}/day</small></div>
      <form data-repay="${loan.id}" class="loan-extras">
        <label>Extra repayment<input aria-label="Extra repayment for loan ${loan.id}" type="number" min="1" max="${affordable}" step="1" value="${affordable}" ${affordable ? '' : 'disabled'}></label>
        <button type="submit" ${affordable ? '' : 'disabled'}>Repay</button>
      </form>
    </article>`
    })
    .join('')
}

function statement(job) {
  const c = job.career
  const net = job.earnings - c.opening
  const known = Object.values(c.daily).reduce((sum, n) => sum + n, 0)
  const adjustment = net - known
  const runningCosts = ['fuel', 'maintenance', 'penalties', 'fines', 'recovery']
  const operatingToday =
    (c.daily.income ?? 0) + runningCosts.reduce((sum, key) => sum + (c.daily[key] ?? 0), 0)
  const operatingCareer = c.income - runningCosts.reduce((sum, key) => sum + (c[key] ?? 0), 0)
  const rows = statementRows
    .map(([key, label, sign]) => {
      const today = c.daily[key] ?? 0
      const lifetime = sign * (c[key] ?? 0)
      return `<tr><th scope="row">${label}</th><td class="${tone(today)}">${signed(today)}</td><td class="${tone(lifetime)}">${signed(lifetime)}</td></tr>`
    })
    .join('')
  const history = c.history.slice().reverse().slice(0, 7)
  return `<div class="finance-columns">
    <section class="finance-section"><h3>Cash flow</h3><table class="finance-table">
      <thead><tr><th>Category</th><th>Today</th><th>Career</th></tr></thead>
      <tbody>${rows}${adjustment ? `<tr><th>Earlier balance adjustments</th><td class="${tone(adjustment)}">${signed(adjustment)}</td><td>—</td></tr>` : ''}</tbody>
      <tfoot><tr><th>Net today</th><td class="${tone(net)}">${signed(net)}</td><td></td></tr></tfoot></table></section>
    <section class="finance-section">
      <h3>Daily balance</h3>
      <div class="finance-day"><span>Day ${c.day} · Opening</span><b>${money(c.opening)}</b></div>
      <div class="finance-day"><span>Current balance</span><b>${money(job.earnings)}</b></div>
      <div class="finance-day"><span>Change today</span><b class="${tone(net)}">${signed(net)}</b></div>
      <div class="finance-day"><span>Operating result today</span><b class="${tone(operatingToday)}">${signed(operatingToday)}</b></div>
      <div class="finance-day"><span>Operating result · Career</span><b class="${tone(operatingCareer)}">${signed(operatingCareer)}</b></div>
      <p>Delivery earnings less running costs, before financing and vehicle purchases.</p>
      <h3 class="history-title">Recent days</h3>
      ${history.length ? `<table class="finance-table"><thead><tr><th>Day</th><th>Net</th><th>Closing</th></tr></thead><tbody>${history.map((d) => `<tr><th>${d.day}</th><td class="${tone(d.closing - d.opening)}">${signed(d.closing - d.opening)}</td><td>${money(d.closing)}</td></tr>`).join('')}</tbody></table>` : '<p>Completed days will appear here at midnight.</p>'}
    </section></div>`
}

export function financeScreen(root, state, action) {
  const { job } = state
  const c = job.career
  const debt = outstanding(job)
  const overdraft = Math.ceil(Math.max(0, -job.earnings) / 200)
  const due = dailyRepayment(job)
  const selected = state.financeTab === 'statement'
  root.innerHTML = `<section class="panel modal finance-sheet" role="dialog" aria-modal="true" aria-labelledby="finance-title">
    <header class="row"><div><small>Westway · Career banking · Day ${c.day}</small><h2 id="finance-title">Finances</h2></div><button data-key="escape" aria-label="Close finances">✕</button></header>
    <div class="finance-summary">
      <div><small>Cash balance</small><strong class="${tone(job.earnings)}">${money(job.earnings)}</strong><span>Cash less loan debt · ${money(job.earnings - debt)}</span></div>
      <div><small>Outstanding loans</small><strong>${money(debt)}</strong><span>${c.loans.length} of ${maxLoans} active</span></div>
      <div><small>Available credit</small><strong>${money(availableCredit(job))}</strong><span>Limit ${money(creditLimit(job))}</span></div>
      <div><small>Next midnight</small><strong>${money(due + overdraft)}</strong><span>${money(due)} repayments${overdraft ? ' + ' + money(overdraft) + ' overdraft' : ''}</span></div>
    </div>
    <div class="finance-tabs row"><button data-key="finance-loans" aria-pressed="${!selected}">Loans</button><button data-key="finance-statement" aria-pressed="${selected}">Statement</button></div>
    ${
      selected
        ? statement(job)
        : `<div class="finance-columns"><section class="finance-section"><h3>Available loans</h3><div class="loan-offers">${offers(job)}</div></section>
      <section class="finance-section"><h3>Your loans</h3><div class="active-loans">${activeLoans(job)}</div></section></div>`
    }
    <footer class="finance-footer"><p id="finance-notice" role="status">${state.financeNotice || 'Interest is charged per game day. Extra repayments reduce future interest. Overdrawn balances attract 0.5% daily interest.'}</p><button class="primary" data-key="escape">Back</button></footer>
  </section>`
  for (const form of root.querySelectorAll('[data-repay]'))
    form.onsubmit = (e) => {
      e.preventDefault()
      action('pay-loan', {
        id: Number(form.dataset.repay),
        amount: Number(form.querySelector('input').value),
      })
    }
}
