import {
  condition,
  conditionColour,
  enforcementDamage,
  maintenanceQuote,
  serviceInterval,
  towPrice,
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
  const recovery = workshop.recovery
  root.innerHTML = `<section class="panel modal workshop-sheet" role="dialog" aria-modal="true" aria-labelledby="workshop-title">
    <header class="row"><div><small>Westway · Commercial servicing</small><h2 id="workshop-title">${recovery ? 'Roadside recovery' : 'HGV workshop'}</h2></div>
      <button data-key="escape" aria-label="Close">✕</button></header>
    <p class="workshop-location"></p>
    <div class="workshop-condition" style="--condition:${conditionColour(p)};--health:${condition(p)}%">
      <div><small>${spec(job).name} · Vehicle condition</small><strong>${Math.round(condition(p))}%</strong></div>
      <i></i><b>${status}</b><span>${km.toFixed(1)} km since service · Due at ${serviceInterval} km</span>
    </div>
    ${
      recovery
        ? `<p>The lorry cannot continue driving. Recovery transports it to the workshop with any coupled trailer and current load.</p>
         ${choice('tow-garage', 'Recover to workshop', towPrice(workshop.distance), formatDist(workshop.distance) + ' to garage')}`
        : `<div class="workshop-options">
        ${choice('repair-truck', 'Repair damage', repair, 'Restore all collision damage to 100% condition.', damage === 0)}
        ${choice('service-truck', 'Routine service', service, 'Restore engine, steering and brake performance lost through wear.', km === 0)}
        ${choice('both-truck', 'Repair and service', both, 'Full workshop visit.', damage === 0 && km === 0)}
      </div>`
    }
    <div class="workshop-balance"><span>Career balance</span><strong>${money(job.earnings)}</strong></div>
    <p class="workshop-note" role="status">${state.workshopNotice || 'Workshop and recovery costs may take your balance below zero.'}</p>
    <div class="actions row"><button data-key="finance">Bank finance</button><button data-key="escape">${recovery ? 'Cancel' : 'Leave workshop'}</button></div>
  </section>`
  root.querySelector('.workshop-location').textContent = workshop.garage.name
}
