import { slot, snapshot, decode, maxSize } from './save.js'

export function saveMenu(section, state, action) {
  const find = (name) => section.querySelector('[data-save="' + name + '"]')
  const status = section.querySelector('p')
  const sources = section.querySelector('.save-sources')
  const file = section.querySelector('input')
  const say = (message, error = false) => {
    status.textContent = message
    status.classList.toggle('error', error)
  }
  const show = (open) => {
    sources.hidden = !open
    find('load').setAttribute('aria-expanded', String(open))
  }
  function read() {
    try {
      return localStorage.getItem(slot)
    } catch {
      return undefined
    }
  }
  function describe(text) {
    if (text === undefined) return 'Browser storage unavailable. Use JSON instead.'
    if (!text) return 'No browser save yet. Manual saves only.'
    try {
      const date = new Date(JSON.parse(text).savedAt)
      return (
        'Browser save · ' + date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'medium' })
      )
    } catch {
      return 'Unreadable browser save. You can replace it.'
    }
  }
  say(describe(read()))
  find('browser').onclick = () => {
    show(false)
    try {
      const text = snapshot(state)
      localStorage.setItem(slot, text)
      say('Saved in this browser · ' + new Date().toLocaleTimeString('en-GB'))
    } catch {
      say('Browser save failed. Try Download JSON instead.', true)
    }
  }
  find('download').onclick = () => {
    show(false)
    const a = document.createElement('a')
    try {
      const text = snapshot(state)
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
      a.download = 'Westway-' + new Date().toISOString().slice(0, 19).replaceAll(':', '-') + '.json'
      document.body.append(a)
      a.click()
      say('JSON download requested. Browser save unchanged.')
    } catch {
      say('Could not create the save file.', true)
    } finally {
      a.remove()
      if (a.href) setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    }
  }
  find('load').onclick = () => {
    const text = read()
    find('local').disabled = !text
    show(sources.hidden)
    say(describe(text))
  }
  function load(text) {
    if (!section.isConnected || state.pause !== 'menu') return
    let save
    try {
      save = decode(text, state)
    } catch {
      say('Invalid or incompatible save. Current drive unchanged.', true)
      return
    }
    action('restore', save)
  }
  find('local').onclick = () => load(read())
  find('file').onclick = () => file.click()
  file.onchange = async () => {
    const chosen = file.files[0]
    file.value = ''
    if (!chosen) return
    if (chosen.size > maxSize) return say('File too large for a Westway save.', true)
    let text
    try {
      text = await chosen.text()
    } catch {
      return say('Could not read this file.', true)
    }
    load(text)
  }
}
