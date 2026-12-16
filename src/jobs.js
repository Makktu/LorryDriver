import { money } from './career.js'
import { spec } from './fleet.js'
import { formatDist } from './nav.js'
import { roads } from './map.js'

// Share the background road geometry across all cards. Only draw while paused.
let network
function routeSketch(canvas, from, card) {
  const g = canvas.getContext('2d')
  const line = [from.bay, ...card.line]
  const w = canvas.width,
    h = canvas.height
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (const [x, z] of line) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, z)
    bottom = Math.max(bottom, z)
  }
  const scale = Math.min((w - 80) / Math.max(1, right - left), (h - 64) / Math.max(1, bottom - top))
  g.translate(w / 2 - ((left + right) / 2) * scale, h / 2 - ((top + bottom) / 2) * scale)
  g.scale(scale, scale)
  if (!network) {
    network = new Path2D()
    for (const r of roads) {
      if (!r.ref && !r.motor && !['primary', 'secondary', 'tertiary'].includes(r.kind)) continue
      network.moveTo(...r.points[0])
      for (const pt of r.points) network.lineTo(...pt)
    }
  }
  g.lineWidth = 3 / scale
  g.strokeStyle = '#394e65'
  g.stroke(network)
  g.lineJoin = 'round'
  g.beginPath()
  for (const [x, z] of line) g.lineTo(x, z)
  g.strokeStyle = '#071321'
  g.lineWidth = 12 / scale
  g.stroke()
  g.strokeStyle = '#ffce46'
  g.lineWidth = 6 / scale
  g.stroke()
  for (const [pt, col] of [
    [from.bay, '#fff'],
    [card.to.bay, '#ffd14d'],
  ]) {
    g.beginPath()
    g.arc(pt[0], pt[1], 11 / scale, 0, 2 * Math.PI)
    g.fillStyle = col
    g.fill()
    g.strokeStyle = '#071321'
    g.lineWidth = 4 / scale
    g.stroke()
  }
}
export function jobBoard(root, state) {
  const { board, job } = state
  const { cards, from } = board
  const truck = spec(job)
  const options = cards
    .map(({ to, index, metres, cargo, weight, pay, via }) => {
      const range = metres < 5000 ? 'Local' : metres < 14000 ? 'Medium' : 'Long distance'
      return `<article>
 <small>${range}</small>
 <h3>${to.name.replace(to.town + ' · ', '')}</h3>
 <span>${to.town}</span>
 <canvas width="520" height="254" aria-label="Route to ${to.name}"></canvas>
 <div class="row"><b>${formatDist(metres)}</b><span>${via.join(' / ') || 'A & B roads'}</span></div>
 <div class="row"><span>${cargo}</span><b>${weight} t</b></div>
 <div class="row fee">Delivery pay<strong>${money(pay)}</strong></div>
 <button class="primary" data-key="book-${index}">Take job</button></article>`
    })
    .join('')
  root.innerHTML = `<section class="panel modal jobs" role="dialog" aria-modal="true" aria-label="Job board" style="width:${Math.max(620, 48 + cards.length * 254)}px">
 <header class="row"><div><small>Job board &nbsp; / &nbsp; ${from.town}</small><h2>${from.name}</h2></div><div class="rig">${truck.name} · ${truck.capacity} t<br><strong>${money(job.earnings)}</strong></div><button data-key="escape" aria-label="Close">✕</button></header>
 <div class="contracts">${options}</div>
 <footer class="row"><p id="board-note" role="status">${state.receipt || 'Choose a delivery or find work at another depot.'}</p><button data-key="empty">Drive empty</button></footer></section>`
  root.querySelectorAll('canvas').forEach((c, i) => routeSketch(c, from, cards[i]))
}
