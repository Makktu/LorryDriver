import hero from './title.jpg?inline'
import { Play, FolderOpen, Keyboard, ArrowRight, ArrowLeft, Upload, MapPin, Save } from 'lucide'
import { renderIcons } from './icons.js'
import { decode, maxSize, slot } from './save.js'
import { money } from './career.js'
import './title.css'

export function titleMenu(state, action, bindings) {
  const root = document.createElement('main')
  root.id = 'title'
  root.innerHTML = `<img alt="" src="${hero}"><section></section><footer><i data-lucide="map-pin"></i> Coventry &amp; Warwickshire</footer>`
  document.body.append(root)
  const panel = root.querySelector('section')
  const btn = (key, icon, label, primary = false, disabled = false) =>
    `<button data-choice="${key}" class="${primary ? 'go' : ''}" ${disabled ? 'disabled' : ''}><i data-lucide="${icon}"></i>${label}<i data-lucide="arrow-right"></i></button>`
  const back = btn('home', 'arrow-left', 'Back')
  let pending, page
  function render(next = 'home') {
    page = next
    const inGame = state.started
    if (page === 'home') {
      pending = null
      panel.innerHTML = `<div class="brand"><i></i>WESTWAY</div><div class="strap">Lorry simulator</div>
 ${inGame ? btn('resume', 'play', 'Resume', true) : ''}
 ${btn('new', 'play', 'New Game', !inGame)}
 ${btn('load', 'folder-open', 'Load Game')}
 ${btn('controls', 'keyboard', 'Controls')}
 <p>${inGame ? 'Day ' + state.job.career.day + ' · ' + money(state.job.earnings) + ' in your account' : 'Manual saves only · Press Esc to save in game'}</p>`
    } else if (page === 'controls') {
      panel.innerHTML =
        '<h2>Driving controls</h2><div class="keys">' +
        bindings.map(([a, b]) => `<div>${a}<kbd>${b}</kbd></div>`).join('') +
        '</div>' +
        back
    } else if (page === 'confirm') {
      panel.innerHTML =
        '<h2>Leave current drive?</h2><p>Unsaved progress will be lost. Your browser save will stay intact.</p>' +
        btn('yes', 'play', pending ? 'Load saved game' : 'Start new career', true) +
        back
    } else {
      let summary = 'No browser save yet.',
        saved
      try {
        const raw = localStorage.getItem(slot)
        if (raw) {
          saved = decode(raw, state)
          const j = saved.job
          summary =
            new Date(JSON.parse(raw).savedAt).toLocaleString('en-GB', {
              dateStyle: 'medium',
              timeStyle: 'short',
            }) +
            '<br>Day ' +
            j.career.day +
            ' · ' +
            money(j.earnings) +
            ' · ' +
            j.count +
            ' delivered'
        }
      } catch {
        summary = 'Browser save unavailable. Choose a JSON file.'
      }
      panel.innerHTML =
        '<h2>Load Game</h2><p>' +
        summary +
        '</p>' +
        btn('local', 'save', 'Browser save', true, !saved) +
        btn('file', 'upload', 'Import JSON') +
        '<input hidden type="file" accept=".json,application/json">' +
        back +
        '<p role="alert"></p>'
      const input = panel.querySelector('input')
      input.onchange = async () => {
        const file = input.files[0]
        input.value = ''
        if (!file) return
        try {
          if (file.size > maxSize) throw Error()
          const save = decode(await file.text(), state)
          if (input.isConnected && !root.hidden) begin(save)
        } catch {
          panel.querySelector('[role=alert]')?.replaceChildren('Invalid or incompatible save file.')
        }
      }
      pending = saved
    }
    renderIcons(root, { Play, FolderOpen, Keyboard, ArrowRight, ArrowLeft, Upload, MapPin, Save })
    root.scrollTop = 0
  }
  function begin(save) {
    pending = save
    if (state.started) render('confirm')
    else start()
  }
  function start() {
    action(pending ? 'restore' : 'new-game', pending)
    pending = null
  }
  root.onclick = (e) => {
    const k = e.target.closest('button')?.dataset.choice
    if (k === 'new') begin(null)
    else if (k === 'local') begin(pending)
    else if (k === 'file') panel.querySelector('input').click()
    else if (k === 'yes') start()
    else if (k === 'resume') action('resume')
    else if (k) render(k)
  }
  return {
    open() {
      root.hidden = false
      document.getElementById('ui').inert = true
      render()
    },
    close() {
      root.hidden = true
      document.getElementById('ui').inert = false
    },
    back() {
      if (page !== 'home') render()
      else if (state.started) action('resume')
    },
  }
}
