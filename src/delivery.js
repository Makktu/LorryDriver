import { money } from './career.js'

const signed = (value) => (value > 0 ? '+' : '') + money(value)
const row = (label, amount, style = '') =>
  `<div class="delivery-line ${style}"><span>${label}</span><b>${amount}</b></div>`

export function deliveryScreen(root, state) {
  const r = state.delivery
  const perfect = !r.damage
  root.innerHTML = `<section class="panel modal delivery-sheet" role="dialog" aria-modal="true" aria-labelledby="delivery-title">
    <div class="delivery-banner">
      <div class="delivery-rating ${perfect ? 'perfect' : ''}">${perfect ? '<span aria-hidden="true">★ ★ ★</span> Perfect!' : `<span aria-hidden="true">✓</span> ${100 - r.damage}% cargo intact`}</div>
      <small>${r.express ? 'Express delivery' : 'Delivery complete'}</small>
      <h2 id="delivery-title"></h2>
      <p id="delivery-cargo"></p>
    </div>
    <div class="delivery-breakdown">
      ${row('Contract fee', signed(r.gross))}
      ${row(`Cargo damage · ${r.damage}%`, money(-r.damageLoss), r.damageLoss ? 'deduction' : '')}
      ${row('Net delivery earnings', signed(r.paid), 'net')}
    </div>
    <div class="delivery-bank">
      <div class="delivery-bank-top">
        <small>Career balance</small>
        <b class="delivery-credit">${signed(r.paid)} credited</b>
      </div>
      <strong id="delivery-balance" aria-hidden="true">${money(state.deliverySettled ? r.after : r.before)}</strong>
      <span class="delivery-accessible">New balance ${money(r.after)}</span>
      <span class="delivery-previous">Previous balance ${money(r.before)}</span>
      <div class="delivery-progress" aria-hidden="true"><i></i></div>
    </div>
    <button class="primary delivery-continue" data-key="next-jobs" ${state.deliverySettled ? '' : 'disabled'}>Continue to jobs <span aria-hidden="true">→</span></button>
  </section>`
  const sheet = root.firstElementChild
  sheet.querySelector('#delivery-title').textContent = r.destination
  sheet.querySelector('#delivery-cargo').textContent = r.cargo + ' · ' + r.weight + ' t delivered'
  const balance = sheet.querySelector('#delivery-balance')
  const progress = sheet.querySelector('.delivery-progress i')
  const button = sheet.querySelector('.delivery-continue')
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const countTime = 2600
  function animate(now) {
    // Resizing rebuilds the modal. Only the current sheet owns the timer.
    if (!sheet.isConnected || state.pause !== 'delivery') return
    state.deliveryStarted ??= now
    const elapsed = Math.max(0, now - state.deliveryStarted)
    const t = reducedMotion || state.deliverySettled ? 1 : Math.min(1, elapsed / countTime)
    const eased = 1 - (1 - t) ** 3
    balance.textContent = money(Math.round(r.before + (r.after - r.before) * eased))
    sheet.classList.toggle('settled', t === 1)
    progress.style.transform = `scaleX(${t})`
    if (t === 1) {
      state.deliverySettled = true
      button.disabled = false
    } else requestAnimationFrame(animate)
  }
  requestAnimationFrame(animate)
}
