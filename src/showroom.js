import { fleet, quote, spec, tradeCredit } from './fleet.js'
import { money } from './career.js'
import meridian from './rig3.png?inline'
import titan from './rig4.png?inline'
import city from './rig0.png?inline'
import regional from './rig1.png?inline'
import atlas from './rig2.png?inline'

export function showroom(root, { job, p }, action) {
  const current = spec(job)
  const cards = fleet
    .map((model, i) => {
      const { cost, reason } = quote(job, p, i)
      const owned = i === job.tier
      return `<article class="${owned ? 'owned' : ''}">
 <small>${model.artic ? 'Artic · 6 axles · 16.4 m' : model.axles.length + ' axles · ' + (8.2 + model.extension).toFixed(1) + ' m'}</small>
 <h2>${model.name}</h2><img alt="" src="${[city, regional, atlas, meridian, titan][i]}">
 <p>Power <b>${model.kw} kW</b></p>
 <p>Payload <b>${model.capacity} t</b></p>
 <p>Freight premium <b>+${45 * i}%</b></p>
 <p>List price <b>${money(model.price)}</b></p>
 <div>${owned ? 'Trade-in credit' : cost < 0 ? 'Cash back' : 'Cost to change'} <strong>${owned ? money(tradeCredit(job, p)) : money(Math.abs(cost))}</strong></div>
 <button data-tier="${i}" ${reason ? 'disabled' : 'class="primary"'}>${owned ? 'Your lorry' : reason || 'Trade in'}</button>
 </article>`
    })
    .join('')
  root.innerHTML = `<div class="panel modal dealer" role="dialog" aria-modal="true">
 <header class="row"><div><small>Westway · Commercial vehicles</small><h2>Lorry dealership</h2></div><strong>Balance &nbsp; ${money(job.earnings)}</strong><button data-key="menu">Back</button></header>
 <div class="trucks">${cards}</div>
 <div class="deal-footer"><p id="deal-status" role="status">${'Exchange amounts include your ' + current.name + ' trade-in, adjusted for damage. Stop with an empty lorry to exchange.'}</p><button data-key="finance">Bank finance</button><button hidden id="cancel">Cancel</button><button hidden class="primary" id="purchase">Confirm trade</button></div></div>`
  const status = root.querySelector('#deal-status'),
    confirm = root.querySelector('#purchase'),
    cancel = root.querySelector('#cancel')
  cancel.onclick = () => showroom(root, { job, p }, action)
  for (const button of root.querySelectorAll('[data-tier]'))
    button.onclick = () => {
      const tier = Number(button.dataset.tier)
      const { cost } = quote(job, p, tier)
      for (const card of root.querySelectorAll('article'))
        card.classList.toggle('selected', card.contains(button))
      status.textContent =
        'Exchange ' +
        current.name +
        ' for ' +
        fleet[tier].name +
        '? Balance after trade ' +
        money(job.earnings - cost) +
        (job.free
          ? '. Choose a load at any depot.'
          : fleet[tier].artic
            ? '. Collect your trailer at ' + job.from.name + ' with U.'
            : '. Your pickup changes to match the new lorry.')
      cancel.hidden = confirm.hidden = false
      confirm.onclick = () => action('buy', tier)
    }
}
