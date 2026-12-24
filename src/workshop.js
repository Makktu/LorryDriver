import {
  condition,
  conditionColour,
  enforcementDamage,
  maintenanceQuote,
  serviceInterval,
  unroadworthy,
} from './maintenance.js'
import { money } from './career.js'
import { spec } from './fleet.js'
import { formatDist } from './nav.js'

export function workshopScreen(root, state) {
  const { p, job, workshop } = state
  const damage = p.vehicleDamage ?? 0
  const km = p.serviceKm ?? 0
  const status = unroadworthy(p)
    ? 'Unroadworthy'
    : damage >= enforcementDamage
      ? 'Police enforcement'
      : damage
        ? 'Repair advised'
        : 'Roadworthy'
  const { repair, service, both } = maintenanceQuote(p, job)
  const choice = (key, title, price, note, disabled = false) => `<div class="workshop-option">
    <div><h3>${title}</h3><p>${note}</p></div>
    <button data-key="${key}" ${disabled ? 'disabled' : ''} class="primary">${money(price)}</button>
  </div>`
  const recovery = state.pause === 'recovery'
  const locked = unroadworthy(p)
  const receipt = workshop.tow
    ? `<div class="tow-receipt">
    <b>${workshop.lostPay ? 'Job cancelled · ' + money(workshop.lostPay) + ' forfeited' : 'Driving empty · No active job'}</b>
    <div><span>Police fine · Unroadworthy lorry</span><strong>${money(-workshop.fine)}</strong></div>
    <div><span>Compulsory recovery · ${formatDist(workshop.distance)}</span><strong>${money(-workshop.tow)}</strong></div>
  </div>`
    : ''
  root.innerHTML = `<section class="panel modal workshop-sheet" role="dialog" aria-modal="true" aria-labelledby="workshop-title">
    <header class="row"><div><small>Westway · Commercial servicing</small><h2 id="workshop-title">${recovery ? 'Lorry unroadworthy' : 'HGV workshop'}</h2></div>
      ${locked ? '' : '<button data-key="escape" aria-label="Close">✕</button>'}</header>
    <p class="workshop-location"></p>
    <div class="workshop-condition" style="--condition:${conditionColour(p)};--health:${condition(p)}%">
      <div><small>${spec(job).name} · Vehicle condition</small><strong>${Math.round(condition(p))}%</strong></div>
      <i></i><b>${status}</b><span>${km.toFixed(1)} km since service · Due at ${serviceInterval} km</span>
    </div>
    ${receipt}
    ${
      recovery
        ? '<div class="tow-progress"></div>'
        : `<div class="workshop-options">
        ${choice('repair-truck', 'Repair damage', repair, 'Restore all collision damage to 100% condition.', damage === 0)}
        ${locked ? '' : choice('service-truck', 'Routine service', service, 'Restore engine, steering and brake performance lost through wear.', km === 0)}
        ${choice('both-truck', 'Repair and service', both, 'Full workshop visit.', damage === 0 && km === 0)}
      </div>`
    }
    <div class="workshop-balance"><span>Career balance</span><strong>${money(job.earnings)}</strong></div>
    <p class="workshop-note" role="status">${recovery ? 'Recovery in progress. You’ll be taken to the workshop automatically.' : state.workshopNotice || (locked ? 'Repair required before leaving. You can pay even with a negative balance.' : 'Workshop costs may take your balance below zero.')}</p>
    ${recovery ? '' : `<div class="actions row"><button data-key="finance">Bank finance</button>${locked ? '' : '<button data-key="escape">Leave workshop</button>'}</div>`}
  </section>`
  root.querySelector('.workshop-location').textContent = workshop.garage.name
}
