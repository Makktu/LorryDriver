import { journeyEstimate, duration, handlingTime, collectionTime, margin } from './journey.js'
import { expressUntil, countdown } from './express.js'
import { jobBoard } from './jobs.js'
import { deliveryScreen } from './delivery.js'
import { workshopScreen } from './workshop.js'
import { financeScreen } from './finance.js'
import { renderIcons } from './icons.js'
import {
  condition,
  conditionColour,
  enforcementDamage,
  garageAt,
  garages,
  serviceInterval,
  unroadworthy,
} from './maintenance.js'
import { guide, angle } from './artic.js'
import { spec } from './fleet.js'
import { showroom } from './showroom.js'
import { money, offences, losses, outstanding, dailyRepayment } from './career.js'
import busRoutes from './bus-routes.json' with { type: 'json' }
import { saveMenu } from './save-menu.js'
import { pumpAt, fuelColour, price, litres } from './fuel.js'
import { crossings } from './railway.js'
import services from './services.json' with { type: 'json' }
import forecourts from './forecourts.json' with { type: 'json' }
import { controlModes } from './control.js'
import { readChunk } from './stream.js'
import './ui.css'
import { weatherModes, wipeModes, lampModes, TOWN_RATE } from './climate.js'
import {
  Package,
  PackageCheck,
  Save,
  Download,
  FolderOpen,
  Sun,
  Moon,
  CloudRain,
  CloudDrizzle,
  CloudFog,
  Cloud,
  Sunset,
  Camera,
  Volume2,
  VolumeX,
  Pause,
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  CornerDownLeft,
  MapPin,
  Map as MapIcon,
  Navigation,
  X,
  Play,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Truck,
  Lightbulb,
} from 'lucide'
import {
  gradient,
  elevationProfile,
  dial,
  fitCanvas,
  instruction,
  mapDraw,
  formatDist,
  mapScale,
} from './nav.js'
import {
  control,
  locality,
  district,
  nearby,
  origin,
  width,
  height,
  route,
  buildingCount,
  totalMetres,
} from './map.js'

const icons = {
  Package,
  PackageCheck,
  Save,
  Download,
  FolderOpen,
  Sun,
  Moon,
  CloudRain,
  CloudDrizzle,
  CloudFog,
  Cloud,
  Sunset,
  Camera,
  Volume2,
  VolumeX,
  Pause,
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  CornerDownLeft,
  MapPin,
  Map: MapIcon,
  Navigation,
  X,
  Play,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Truck,
  Lightbulb,
}
const icon = (s) => '<i data-lucide="' + s + '"></i>'
const $ = (id) => document.getElementById(id)
const html = (id, val) => {
  if ($(id).dataset.value !== val) {
    $(id).innerHTML = val
    $(id).dataset.value = val
    return true
  }
}
export const bind = [
  ['Accelerate', 'W / ↑'],
  ['Brake, then reverse', 'S / ↓'],
  ['Steer', 'A / D'],
  ['Air brake', 'Space'],
  ['Load or unload', 'E'],
  ['Job board', 'K'],
  ['Route to diesel / cancel', 'N'],
  ['Refuel / stop pump', 'P'],
  ['Workshop / recovery', 'I'],
  ['Finances', 'O'],
  ['Cab / follow', 'C'],
  ['Cab look', 'Mouse'],
  ['Centre view', 'Q'],
  ['Follow camera', 'Drag'],
  ['Route map', 'M'],
  ['Indicators', 'Z / X'],
  ['Headlights', 'L'],
  ['Wipers', 'J'],
  ['Weather', 'G'],
  ['Skip 12 hours', 'T'],
  ['Time & weather', 'Clock'],
  ['Horn', 'H'],
  ['Cruise control', 'F'],
  ['Parking brake', 'B'],
  ['Recover to road', 'R'],
  ['Sound', 'V'],
  ['Pause', 'Esc'],
  ['Couple / release', 'U'],
  ['Artic overhead', 'Y'],
]
export function interfaceUI(state, action) {
  const { p, job, sound, yards, weather } = state
  $('ui').innerHTML = `

 <section id="job" class="panel" title="View job and route (M)" data-key="m"></section>
 <div id="top" class="row">
 <button class="time row panel" data-key="conditions" title="Time and weather" aria-label="Time and weather"><span id="sky"></span><span id="clock"></span><div class="sep"></div><span id="place">Coventry, UK</span><div class="sep"></div><span id="slope" title="Height above sea level and road gradient"></span></button>
 <button class="panel" title="Change camera (C)" aria-label="Change camera" data-key="c">${icon('Camera')}</button>
 <button class="panel" title="Toggle sound (V)" aria-label="Toggle sound" id="sound" data-key="v"></button>
 <button class="panel" title="Pause and controls (Esc)" aria-label="Pause and controls" data-key="escape">${icon('Pause')}</button>
 </div>
 <button id="diesel" class="panel" data-key="n" title="N • Route to diesel or cancel"><span>DIESEL</span><b id="litres"></b><i></i></button><button id="condition" class="panel" data-key="i" title="I • Workshop / recovery"><span>LORRY</span><b id="condition-value"></b><i></i></button><div id="speed"><canvas id="dial"></canvas><div id="gear"></div><div id="limit" class="limit">30</div></div>
 <div id="nav" class="panel" title="Open route map (M)" data-key="m"><div class="row" id="turn"></div><canvas id="mini"></canvas><div id="street" class="row"></div></div>
 <button class="panel" id="help" data-key="escape"><span><kbd>W A S D</kbd> Drive</span><span><kbd>C</kbd> Camera</span><span><kbd>M</kbd> Map</span><span><kbd>Esc</kbd> Menu</span></button>
 <div id="hitch" hidden></div><div id="citation" hidden role="status"></div><div id="loss" aria-hidden="true"></div><div id="message"></div><div id="status"></div>
 <div id="touch"><div class="row"><button data-hold="a">${icon('ChevronLeft')}</button><button data-hold="d">${icon('ChevronRight')}</button></div><button data-key="e">Load</button><div class="row"><button data-hold="s">${icon('ArrowDown')}</button><button data-hold="w">${icon('ArrowUp')}</button></div></div>
 <div id="overlay" hidden></div>`
  const refresh = () => renderIcons($('ui'), icons)
  refresh()
  $('ui').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-key]')
    if (btn) {
      action(btn.dataset.key)
      btn.blur()
    }
  })
  for (const btn of document.querySelectorAll('[data-hold]')) {
    btn.onpointerdown = (e) => {
      sound.start()
      btn.setPointerCapture(e.pointerId)
      state.keys.add(btn.dataset.hold)
    }
    btn.onlostpointercapture = () => state.keys.delete(btn.dataset.hold)
  }
  // Fit the complete pause sheet, including expanded save choices.
  const fit = () => {
    const sheet = $('overlay').querySelector(
      '.pause-sheet,.dealer,.jobs,.delivery-sheet,.workshop-sheet,.finance-sheet',
    )
    if (sheet)
      sheet.style.zoom = Math.min(
        1,
        (innerWidth - 36) / sheet.offsetWidth,
        (innerHeight - 36) / sheet.offsetHeight,
      )
  }
  const changes = new MutationObserver(fit)
  function modal(mode) {
    changes.disconnect()
    const m = $('overlay')
    m.hidden = !mode
    if (!mode) return
    if (mode === 'delivery') {
      deliveryScreen(m, state)
      fit()
      return
    }
    if (mode === 'workshop') {
      workshopScreen(m, state)
      fit()
      return
    }
    if (mode === 'finance') {
      financeScreen(m, state, action)
      fit()
      return
    }
    if (['dealer', 'menu', 'jobs'].includes(mode))
      changes.observe(m, { childList: true, subtree: true, attributeFilter: ['hidden'] })
    if (mode === 'jobs') return jobBoard(m, state)
    if (mode === 'dealer') return showroom(m, state, action)
    if (mode === 'failed') {
      m.innerHTML = `<div class="panel modal" role="alertdialog" aria-modal="true"><small>Contract cancelled</small><h2>Pedestrian collision</h2>
     <p style="margin:16px 0">The job has ended. You lost the delivery fee and incurred a £${job.penalty} penalty.</p>
     <div class="row details"><b>Career balance</b><strong>${job.earnings < 0 ? '−' : ''}£${Math.abs(job.earnings)}</strong></div>
     <div class="actions row"><button class="primary" data-key="enter">Start a new job &nbsp; ↵</button></div></div>`
      return
    }
    if (mode === 'conditions') {
      const options = (key, values) =>
        values
          .map(
            (v) =>
              '<button data-key="set-' +
              key +
              '-' +
              v +
              '" aria-pressed="' +
              ((key === 'traffic' ? control.mode : weather[key]) === v) +
              '">' +
              (key === 'traffic' && v === 'Clear' ? 'Normal traffic' : v) +
              '</button>',
          )
          .join('')
      m.innerHTML = `<div class="panel modal conditions" role="dialog" aria-modal="true">
     <header class="row"><div><small>${locality(p.x, p.z)} &nbsp; / &nbsp; ${weather.clock}</small><h2>Time and weather</h2></div><button data-key="escape" aria-label="Close">${icon('X')}</button></header>
     <p>Clock ×${weather.rate} · Towns and yards ×3 · Open roads and motorways ×15. Choose a setting to resume.</p>
     <h3>Time of day</h3><div class="row"><button data-key="set-time-360">Dawn</button><button data-key="set-time-720">Noon</button><button data-key="set-time-1080">Dusk</button><button data-key="set-time-1320">Night</button></div>
     <h3>Weather &nbsp; <kbd>G</kbd></h3><div class="row">${options('mode', weatherModes)}</div>
     <h3>Motorway conditions</h3><div class="row">${options('traffic', controlModes)}</div>
     <h3>Wipers &nbsp; <kbd>J</kbd></h3><div class="row">${options('wiper', wipeModes)}</div>
     <h3>Headlights &nbsp; <kbd>L</kbd></h3><div class="row">${options('lights', lampModes)}</div>
     <div class="actions row"><button data-key="escape" class="primary">${icon('Play')}Resume</button></div></div>`
      refresh()
      return
    }
    const big = mode === 'map'
    const remaining =
      state.nav.seconds != null
        ? formatDist(state.nav.dist) + ' · ~' + duration(state.nav.seconds)
        : 'All depots'
    m.innerHTML = `<div class="panel modal ${big ? 'large' : 'pause-sheet'}" role="dialog" aria-modal="true">
  <header class="row"><div><small>Westway Logistics &nbsp; / &nbsp; Coventry &amp; Warwickshire</small><h2>${big ? 'Regional route map' : 'Drive paused'}</h2></div><button data-key="escape" title="Close" aria-label="Close">${icon('X')}</button></header>
  ${
    big
      ? `<div class="row details">${job.free ? `<b>Driving empty</b><select id="yard-route" aria-label="Route to depot"></select><strong>${remaining}</strong>` : `<b>${job.from.name} &nbsp; → &nbsp; ${job.to.name}</b><strong>${money(job.pay)} &nbsp; · &nbsp; ${remaining} to ${state.stop ? (state.stop.garage ? 'workshop' : 'diesel') : job.stage}</strong>`}</div>
  <div class="mapview"><canvas id="big" aria-label="Regional street and building map"></canvas>
  <button class="layers" aria-pressed="false">Streets only</button>
  <span class="readout" hidden></span>
  <div class="zoom"><button aria-label="Zoom in">+</button><button aria-label="Zoom out">−</button><button aria-label="Fit whole district">Fit</button></div></div>
  <div class="profile" ${job.free && !state.stop && !job.target ? 'hidden' : ''}><div><b>${job.free ? 'Depot route' : job.loaded ? 'Remaining route' : 'Haul elevation'}</b><span id="relief"></span></div><canvas id="profile" aria-label="Elevation along delivery route"></canvas></div>
  <div class="source"><span>1:1 &nbsp; · &nbsp; ${(totalMetres / 1000).toFixed(1)} km of roads &nbsp; · &nbsp; ${buildingCount.toLocaleString('en-GB')} buildings</span><span><a class="export" download="coventry.json">Map data</a> &nbsp; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors · ODbL</a> &nbsp; <a href="https://environment.data.gov.uk/dataset/13787b9a-26a4-4775-8523-806d13af58fc" target="_blank" rel="noopener" title="© Environment Agency copyright and/or database right 2022. All rights reserved.">LiDAR © Environment Agency 2022 · OGL</a> · Contains OS data © Crown copyright and database right 2026</span></div><p id="haul-status"></p>`
      : `<div class="pause-columns"><div>
  <section class="account">
 <div class="row"><small>Career · Day ${job.career.day}</small><strong>${money(job.earnings)}</strong><button data-key="title">Main menu</button></div>
 <div class="statement">
 <span>Net today<b>${money(job.earnings - job.career.opening)}</b></span>
 <span>Trade-ins<b>${money(-job.career.vehicles)}</b></span>
 <span>Delivery pay<b>${money(job.career.income)}</b></span>
 <span>Fuel &amp; callouts<b>${money(-job.career.fuel)}</b></span>
 <span>Penalties<b>${money(-job.career.penalties)}</b></span>
 <span>Police fines (${job.career.tickets})<b>${money(-job.career.fines)}</b></span>
 <span>Recoveries (${job.career.recoveries ?? 0})<b>${money(-(job.career.recovery ?? 0))}</b></span>
 <span>Maintenance<b>${money(-(job.career.maintenance ?? 0))}</b></span>
 <span>Loan debt<b>${money(outstanding(job))}</b></span>
 <span>Daily loan payments<b>${money(dailyRepayment(job))}</b></span>
 </div>
 ${job.career.last ? '<p>Last ticket · Day ' + job.career.last.day + ' · ' + offences[job.career.last.kind][0] + ' · −' + money(job.career.last.amount) + '</p>' : ''}
 </section>
 <button class="dealer-link" data-key="finance"><b>Finances &amp; bank loans</b><span>${money(job.earnings)}</span>${icon('ChevronRight')}</button>
 <button class="dealer-link" data-key="dealer">${icon('Truck')}<b>Lorry dealership</b><span>${spec(job).name} · ${spec(job).capacity} t</span>${icon('ChevronRight')}</button>
 <button class="dealer-link" data-key="i">${icon('Truck')}<b>Workshop / recovery</b><span>${Math.round(condition(p))}% condition</span>${icon('ChevronRight')}</button>
 <section class="dev-save">
    <div class="row dev-tools"><small>Developer · Save game</small><button data-key="credit">+£100,000</button></div>
    <div class="actions row">
     <button data-save="browser" title="Replace the local save">${icon('Save')}Save in browser</button>
     <button data-save="download">${icon('Download')}Download JSON</button>
     <button data-save="load" aria-expanded="false" aria-controls="save-sources">${icon('FolderOpen')}Load</button>
    </div>
    <div hidden class="save-sources" id="save-sources">
     <small>Replace current drive from</small>
     <div class="actions row"><button data-save="local">Browser save</button><button data-save="file">Choose JSON file…</button></div>
     <input type="file" accept=".json,application/json" hidden>
    </div>
    <p role="status"></p>
  </section>
  <section class="depot-start">
    <small>Developer · Starting depot</small>
    <div class="actions row">
      <select aria-label="Starting town"></select>
      <select aria-label="Starting depot"></select>
      <button class="primary">Start here</button>
    </div>
    <p>Replace the current job and collect here. Your balance stays the same.</p>
  </section>
  </div><aside><small>Driving controls</small><div id="bindings">${bind.map(([s, k]) => '<div class="row">' + s + '<kbd>' + k + '</kbd></div>').join('')}</div>
 <p>${job.free ? 'Choose a depot on the map or drive to any yard. Stop inside and press K for jobs.' : p.trailer ? 'Reverse under the trailer. U couples, E loads. At delivery reverse into the bay, U releases and E unloads.' : 'Follow the yellow route to ' + (state.stop?.name ?? job.target.name) + '. Press E at a loading bay or P beside a diesel pump.'}</p></aside></div>`
  }
  <footer class="drive-footer"><p>${job.count} delivered &nbsp; · &nbsp; ${money(job.earnings)} balance &nbsp; · &nbsp; ${(p.metres / 1000).toFixed(1)} km driven</p>
 <div class="actions row">${
   big
     ? '<select id="garage-route" aria-label="Route to workshop"><option value="">Choose workshop</option>' +
       garages(yards)
         .map(
           (g) =>
             `<option value="${g.depot.i}" ${state.stop === g ? 'selected' : ''}>${g.depot.name}</option>`,
         )
         .join('') +
       '</select>'
     : ''
 }${big && !job.loaded && !job.deadline && !job.wait && (!job.free || job.yardAt(p)) ? '<button class="offer" data-key="k">Job board ' + icon('ChevronRight') + '</button>' : ''}${!big ? '<button data-key="conditions">' + icon('Cloud') + 'Weather</button>' : ''}<button data-key="r">${icon('RotateCcw')}Recover</button>
  <button data-key="${big ? 'menu' : 'm'}">${icon(big ? 'Truck' : 'Map')}${big ? 'Controls' : 'Route map'}</button>
  <button data-key="escape" class="primary">${icon('Play')}Resume</button></div></footer></div>`
    refresh()
    if (big)
      m.querySelector('#garage-route').onchange = (e) => {
        if (e.target.value !== '') action('garage-route', e.target.value)
      }
    if (mode === 'menu') {
      saveMenu(m.querySelector('.dev-save'), state, action)
      const picker = m.querySelector('.depot-start')
      const [town, depot] = picker.querySelectorAll('select')
      const nearest = yards.reduce((best, y) =>
        Math.hypot(y.bay[0] - p.x, y.bay[1] - p.z) < Math.hypot(best.bay[0] - p.x, best.bay[1] - p.z)
          ? y
          : best,
      )
      for (const name of [...new Set(yards.map((y) => y.town))].sort()) town.add(new Option(name, name))
      town.value = nearest.town
      town.onchange = () => {
        depot.replaceChildren()
        const local = yards
          .filter((y) => y.town === town.value)
          .sort((a, b) => a.name.localeCompare(b.name))
        for (const y of local) depot.add(new Option(y.name.replace(y.town + ' · ', ''), String(y.i)))
        if (town.value === nearest.town) depot.value = String(nearest.i)
      }
      town.onchange()
      picker.querySelector('button').onclick = () => action('depot', Number(depot.value))
    }
    if (big) {
      if (job.free) {
        const selector = $('yard-route')
        selector.add(new Option('Choose a depot…', ''))
        for (const town of [...new Set(yards.map((y) => y.town))].sort()) {
          const group = document.createElement('optgroup')
          group.label = town
          for (const yard of yards
            .filter((y) => y.town === town)
            .sort((a, b) => a.name.localeCompare(b.name)))
            group.append(new Option(yard.name, String(yard.i)))
          selector.append(group)
        }
        selector.value = job.target ? String(job.target.i) : ''
        selector.onchange = () => action('waypoint', selector.value)
      }
      const c = $('big'),
        w = c.clientWidth,
        h = c.clientHeight
      const preview =
        job.free || job.loaded || state.stop
          ? null
          : route(job.from.x, job.from.z, job.to, undefined, undefined, true, true)
      const leg = preview ?? state.nav
      const artic = spec(job).artic
      const handling = collectionTime(artic)
      const estimate = preview
        ? journeyEstimate(leg.timing, weather, job.weight, artic, {
            traffic: state.liveTraffic(),
            departureMinute:
              ((state.nav.arrivalMinute ?? weather.minutes) + (handling * TOWN_RATE) / 60) % 1440,
            departureSeconds: (state.nav.seconds ?? 0) + handling,
          })
        : state.nav
      const alert = leg.disruption
      const normal = preview
        ? job.via
        : !state.stop && !job.target
          ? []
          : route(p.x, p.z, state.stop ?? job.target, p.a, p.lift, false, true).motorways
      const bypassed = normal.filter(
        (ref) => !leg.motorways.includes(ref) && control.active.some((e) => e.r.ref === ref),
      )
      const status = $('haul-status')
      if (status) {
        const text = alert
          ? alert.event.r.ref +
            ' · ' +
            alert.event.type +
            ' · Lane ' +
            (alert.event.lane + 1) +
            ' closed · ' +
            alert.event.limit +
            ' mph'
          : bypassed.length
            ? 'Diversion around ' + bypassed.join(' / ') + ' delays'
            : ''
        const dist = formatDist(leg.dist + (preview ? 22 : 0))
        status.textContent = job.free
          ? 'Click a depot to browse jobs. Orange rings mark express loads paying 2.5×.'
          : [
              job.cargo + ' · ' + job.weight + ' t',
              dist +
                (preview ? ' haul' : ' remaining') +
                (estimate.seconds == null ? '' : ' · ~' + duration(estimate.seconds)) +
                (leg.motorways.length ? ' via ' + leg.motorways.join(' / ') : ''),
              estimate.trafficDelay > 0 ? 'Traffic +' + duration(estimate.trafficDelay) : '',
              text,
              job.loaded ? 100 - job.damage + '% intact' : 'Awaiting collection',
            ]
              .filter(Boolean)
              .join('   /   ')
      }
      const view = { x: width / 2, z: height / 2, zoom: 1 },
        base = mapScale(w, h)
      const extent = [[p.x, p.z], ...state.nav.line, ...(preview?.line ?? [])]
      const xx = extent.map((q) => q[0]),
        zz = extent.map((q) => q[1])
      const west = Math.min(...xx),
        north = Math.min(...zz),
        east = Math.max(...xx),
        south = Math.max(...zz)
      view.x = (west + east) / 2
      view.z = (north + south) / 2
      view.zoom = Math.max(
        1,
        Math.min(30, (w - 160) / (east - west + 250) / base, (h - 62) / (south - north + 200) / base),
      )
      if (job.free && !state.stop && !job.target)
        Object.assign(view, { x: width / 2, z: height / 2, zoom: 1 })
      if (state.returnView) {
        Object.assign(view, state.returnView)
        state.returnView = null
      }
      const paint = () =>
        mapDraw(fitCanvas(c, w, h), w, h, p, state.nav, yards, job, true, preview, view)
      $('relief').textContent = 'Loading profile…'
      overview()
        .then((layer) => {
          if (!c.isConnected) return
          view.overview = layer
          paint()
          if (job.free && !state.stop && !job.target) return
          elevationProfile(
            $('profile'),
            $('relief'),
            preview ? [job.from.bay, ...preview.line] : [[p.x, p.z], ...state.nav.line],
            layer,
            preview ? '#58b5ff' : '#ffd14d',
            (point) => {
              view.inspection = point
              paint()
            },
          )
        })
        .catch(() => {
          if (c.isConnected) $('relief').textContent = 'Map detail unavailable'
        })
      const layers = m.querySelector('.layers'),
        readout = m.querySelector('.readout')
      const file = m.querySelector('.export')
      file.onclick = async () => {
        if (file.ariaBusy === 'true') return
        file.ariaBusy = 'true'
        file.textContent = 'Preparing…'
        try {
          const { manifest, pack, ...data } = district
          data.busRoutes = busRoutes
          data.services = services
          data.forecourts = forecourts
          data.buildings = []
          data.countryside = {}
          data.ruralDates = (await readChunk('overview')).ruralDates
          const files = Object.values(manifest)
          while (files.length) {
            for (const t of await Promise.all(files.splice(0, 6).map(readChunk))) {
              data.buildings.push(...t.buildings)
              if (t.rural) data.countryside[t.tile[0] + '-' + t.tile[1]] = t.rural
            }
          }
          const link = document.createElement('a')
          link.download = file.download
          link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
          link.click()
          setTimeout(() => URL.revokeObjectURL(link.href), 30000)
          file.textContent = 'Map data'
        } catch {
          file.textContent = 'Retry download'
        }
        file.ariaBusy = 'false'
      }
      layers.onclick = () => {
        view.streets = !view.streets
        layers.setAttribute('aria-pressed', String(view.streets))
        layers.textContent = view.streets ? 'Show route' : 'Streets only'
        readout.hidden = true
        paint()
      }
      function move(x, z) {
        view.x = Math.max(0, Math.min(width, x))
        view.z = Math.max(0, Math.min(height, z))
        paint()
      }
      function zoom(to, u = 0, v = 0) {
        const last = view.zoom
        view.zoom = Math.max(1, Math.min(280, to))
        const shift = (1 / last - 1 / view.zoom) / base
        if (view.zoom === 1) move(width / 2, height / 2)
        else move(view.x + shift * u, view.z + shift * v)
      }
      m.querySelectorAll('.zoom button').forEach(
        (btn, i) => (btn.onclick = () => zoom([view.zoom * 1.65, view.zoom / 1.65, 1][i])),
      )
      c.onwheel = (e) => {
        e.preventDefault()
        zoom(view.zoom * Math.exp(-0.003 * e.deltaY), e.offsetX - w / 2, e.offsetY - h / 2)
      }
      function hit(e) {
        if (view.streets) return
        const rect = c.getBoundingClientRect()
        let best = 13,
          yard
        for (const y of yards) {
          const d = Math.hypot(
            (y.bay[0] - view.x) * base * view.zoom + w / 2 - ((e.clientX - rect.left) * w) / rect.width,
            (y.bay[1] - view.z) * base * view.zoom + h / 2 - ((e.clientY - rect.top) * h) / rect.height,
          )
          if (d < best) {
            yard = y
            best = d
          }
        }
        return yard
      }
      let drag
      c.onpointerdown = (e) => {
        if (e.button !== 0) return
        drag = { x: e.clientX, y: e.clientY, west: view.x, north: view.z, moved: false }
        c.setPointerCapture(e.pointerId)
      }
      c.onpointerup = (e) => {
        if (!drag) return
        const yard = !drag.moved && hit(e)
        drag = null
        if (yard) action('inspect', { yard, view: { x: view.x, z: view.z, zoom: view.zoom } })
      }
      c.onpointercancel = () => (drag = null)
      c.onpointermove = (e) => {
        if (drag && c.hasPointerCapture(e.pointerId)) {
          const dx = e.clientX - drag.x,
            dy = e.clientY - drag.y
          if (Math.hypot(dx, dy) > 4) drag.moved = true
          if (drag.moved) move(drag.west - dx / base / view.zoom, drag.north - dy / base / view.zoom)
        }
      }
      c.addEventListener('pointermove', (e) => {
        const x = view.x + (e.offsetX - w / 2) / (base * view.zoom),
          z = view.z + (e.offsetY - h / 2) / (base * view.zoom)
        const yard = !drag && hit(e)
        c.style.cursor = yard ? 'pointer' : drag ? 'grabbing' : 'grab'
        if (yard) {
          const until = expressUntil(job, yard)
          readout.hidden = false
          readout.textContent =
            yard.name +
            (until
              ? '  ·  Express ×2.5  ·  ' +
                (job.bookings[yard.i] > job.clock
                  ? 'Accept in ' + countdown(until - job.clock)
                  : 'View offer')
              : '  ·  View jobs')
          return
        }
        readout.hidden = !view.streets || x < 0 || x > width || z < 0 || z > height
        if (!readout.hidden) {
          const n = nearby(x, z)
          readout.textContent =
            (n.d < 20 ? n.r.label + '  ·  ' : '') +
            Math.round(origin[0] + x) +
            ' E  ·  ' +
            Math.round(origin[1] - z) +
            ' N  ·  ' +
            (view.overview?.height(x, z)?.toFixed(1) ?? '…') +
            ' m ODN'
        }
      })
      c.onpointerleave = () => (readout.hidden = true)
      c.ondblclick = () => zoom(1)
      paint()
    }
  }
  let lastDraw = -1,
    prevTarget
  // A charge counts the balance down in red, drops the amount beneath it and
  // jolts the panel, whatever the cause: tickets, recovery or a failed job.
  let drop = null
  losses.listen = (amount) => {
    const now = performance.now()
    const shown = drop ? drop.from + (drop.to - drop.from) * ease((now - drop.start) / 900) : null
    drop = { from: shown ?? job.earnings + amount, to: job.earnings, start: now }
    const panel = $('job'),
      loss = $('loss'),
      figure = panel?.querySelector('.bank b')?.getBoundingClientRect()
    if (!panel || !loss) return
    panel.classList.remove('jolt')
    loss.classList.remove('show')
    void panel.offsetWidth
    panel.classList.add('jolt')
    if (figure?.width) {
      loss.textContent = '−' + money(amount).replace('−', '')
      loss.style.left = figure.right + 'px'
      loss.style.top = panel.getBoundingClientRect().bottom + 4 + 'px'
      loss.classList.add('show')
    }
  }
  const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3
  function bank() {
    let value = job.earnings,
      hit = false
    if (drop) {
      const t = (performance.now() - drop.start) / 900
      if (t > 1.8) drop = null
      else {
        hit = true
        value = Math.round(drop.from + (job.earnings - drop.from) * ease(t))
      }
    }
    return `<div class="bank">Day ${job.career.day} · Balance <b${hit ? ' class="hit"' : ''}>${money(value)}</b></div>`
  }
  function render() {
    const hitch = $('hitch')
    hitch.hidden = !p.trailer
    if (p.trailer) {
      const t = p.trailer
      html(
        'hitch',
        '<b>' +
          (t.coupled
            ? 'Coupled · ' + Math.round((angle(p.a - t.a) * 180) / Math.PI) + '°'
            : 'Uncoupled') +
          '</b> &nbsp; U Hitch · Y View · Shift Creep',
      )
    }
    const citation = $('citation')
    citation.hidden = !(job.clock < state.ticketUntil)
    if (!citation.hidden) html('citation', 'Police • ' + state.ticket)

    const nav = state.nav,
      spd = Math.abs(p.v) * 2.23694,
      gear = p.park ? 'P' : p.gear === -1 ? 'R' : 'A' + p.gear
    html('limit', String(p.limit))
    $('limit').classList.toggle('excess', spd > p.limit + 0.5)
    $('limit').title =
      p.posted > p.limit ? 'Lorry limit · road signed ' + p.posted + ' mph' : 'Current lorry limit'
    const skyIcon = {
      Rain: 'CloudRain',
      Fog: 'CloudFog',
      Drizzle: 'CloudDrizzle',
      Overcast: 'Cloud',
      Clear: weather.dusk > 0.55 ? 'Sunset' : weather.day > 0.5 ? 'Sun' : 'Moon',
    }[weather.name]
    const skyChanged = html('sky', icon(skyIcon))
    $('sky').title = weather.name + ' • ' + weather.mode
    html('clock', weather.clock)
    html(
      'place',
      p.x >= 10000 && p.x <= 11425 && p.z >= 19790 && p.z <= 20920
        ? 'Willenhall, UK'
        : locality(p.x, p.z) + ', UK',
    )
    html('gear', gear)
    const fuel = $('diesel')
    fuel.style.color = fuelColour(p.fuel, job.clock)
    fuel.style.setProperty('--tank', p.fuel + '%')
    fuel.classList.toggle('critical', p.fuel <= 10 && job.clock % 1 < 0.52)
    html('litres', litres(p.fuel))
    const station = pumpAt(p)
    const workshop = garageAt(p, yards)
    const health = $('condition')
    health.style.color = conditionColour(p)
    health.style.setProperty('--tank', condition(p) + '%')
    health.classList.toggle('critical', unroadworthy(p) && job.clock % 1 < 0.52)
    html('condition-value', Math.round(condition(p)) + '%')
    const crossing = crossings.find(
      (c) =>
        c.closed &&
        Math.hypot(c.x - p.x, c.z - p.z) < 100 &&
        Math.abs((p.x - c.x) * c.dz - (p.z - c.z) * c.dx) < 12 &&
        (c.x - p.x) * Math.sin(p.a) - (c.z - p.z) * Math.cos(p.a) > 0,
    )
    html('slope', Math.round(p.elevation) + ' m &nbsp; <b>' + gradient(p.grade) + '</b>')
    const acceptUntil = job.free && job.target ? expressUntil(job, job.target) : 0
    const due = job.deadline || acceptUntil
    const spare =
      due && !state.stop && (acceptUntil || job.loaded)
        ? due -
          job.clock -
          nav.seconds -
          (job.loaded ? job.wait || (job.inBay ? 3 : handlingTime(spec(job).artic, true)) : 0)
        : null
    const timer = due
      ? '<div class="express-clock">Express · ' +
        (job.deadline ? 'Deliver' : 'Accept') +
        ' in ' +
        countdown(due - job.clock) +
        (spare == null ? '' : ` · <b class="${spare < 0 ? 'short' : 'spare'}">${margin(spare)}</b>`) +
        '</div>'
      : ''
    let dirty = html('sound', icon(sound.muted ? 'VolumeX' : 'Volume2')) || skyChanged
    dirty =
      html(
        'job',
        timer +
          (job.free
            ? `<div class="row"><div class="icon">${icon('Truck')}</div><div><small>Driving empty</small><h1>${job.target?.name ?? 'No active job'}</h1></div></div><div id="cargo">M · Find a depot <strong>K · Jobs</strong></div>${bank()}`
            : `<div class="row"><div class="icon">${icon(job.loaded ? 'PackageCheck' : 'Package')}</div><div><small>${job.loaded ? 'Deliver to' : 'Pick up from'}</small><h1>${job.target.name}</h1></div></div><div id="cargo"><span>${job.cargo} &nbsp; · &nbsp; ${job.weight} t</span><strong>£${job.pay}</strong></div>${bank()}`),
      ) || dirty
    $('street').title =
      nav.trafficDelay > 0
        ? 'Includes ' + duration(nav.trafficDelay) + ' estimated traffic delay'
        : 'Estimated driving time'
    const [arrow, name, dist] = instruction(p, nav, job)
    dirty = html('turn', icon(arrow) + '<b>' + dist + '</b><span>' + name + '</span>') || dirty
    dirty =
      html(
        'street',
        '<div>' +
          icon('Navigation') +
          nav.road +
          '</div><span>' +
          (nav.seconds == null
            ? ''
            : formatDist(nav.dist) + ' · <b>~' + duration(nav.seconds) + '</b>') +
          '</span>',
      ) || dirty
    let msg = ''
    const guidance = job.free ? '' : guide(p, job)
    if (job.wait)
      msg =
        (job.loaded ? 'Unloading' : 'Loading') +
        '<progress max="2.4" value="' +
        (2.4 - job.wait) +
        '"></progress>'
    else if (p.filling)
      msg =
        '<kbd>P</kbd> Stop pump • ' +
        p.fuel.toFixed(1) +
        ' L • £' +
        p.fillCost +
        '<progress max="100" value="' +
        p.fuel +
        '"></progress>'
    else if (unroadworthy(p))
      msg = '<kbd>I</kbd> Lorry unroadworthy • ' + (workshop ? 'Repair in workshop' : 'Request recovery')
    else if (workshop)
      msg = spd > 0.1 ? 'Stop in the blue service bay' : '<kbd>I</kbd> Repair and service lorry'
    else if (p.park && ['w', 's', 'arrowup', 'arrowdown'].some((key) => state.keys.has(key)))
      msg = 'Parking brake on • Press <kbd>B</kbd> to release'
    else if (station && p.fuel < 99.99)
      msg =
        spd > 0.1
          ? 'Stop beside the diesel pump'
          : '<kbd>P</kbd> Fill tank • £' + price.toFixed(2) + '/L'
    else if (!p.fuel)
      msg = spd > 0.1 ? 'Out of diesel • Coast to a stop' : '<kbd>P</kbd> Roadside diesel • 15 L • £80'
    else if (crossing)
      msg =
        crossing.warning > 0 && crossing.warning < 2.5
          ? 'Level crossing • Prepare to stop'
          : 'Level crossing • Wait for barriers'
    else if (state.notice && job.clock < state.until) msg = state.notice
    else if (job.free && job.yardAt(p))
      msg =
        spd > 1 ? 'Stop in the yard to browse jobs' : '<kbd>K</kbd> View jobs at ' + job.yardAt(p).name
    else if (guidance)
      msg = p.park && !job.inBay ? '<kbd>B</kbd> Release parking brake • ' + guidance : guidance
    else if (job.inBay)
      msg =
        Math.abs(p.v) > 0.45
          ? '<kbd>Space</kbd> Stop in the bay'
          : '<kbd>E</kbd> ' + (job.loaded ? 'Unload' : 'Load') + ' ' + job.cargo.toLowerCase()
    else if (p.park) msg = '<kbd>B</kbd> Release parking brake'
    else if (nav.stop && nav.dist < 45)
      msg = nav.stop.garage ? 'Pull into the blue service bay' : 'Pull under the green diesel canopy'
    else if ((p.vehicleDamage ?? 0) >= enforcementDamage && !nav.stop?.garage)
      msg = '<kbd>I</kbd> Unsafe lorry • Police fines • Find a workshop'
    else if ((p.serviceKm ?? 0) >= serviceInterval && !nav.stop?.garage)
      msg = '<kbd>I</kbd> Service due • Find a workshop'
    else if (p.fuel <= 10 && !nav.stop) msg = '<kbd>N</kbd> Critical fuel • Find diesel'
    else if (!job.free && nav.dist < 36) msg = 'Stop inside the yellow loading bay'
    else if (p.unstable) msg = 'Excess cornering force • Ease off'
    else if (p.motorWarning) msg = p.motorWarning
    else if (nav.disruption && nav.disruption.d < 1450)
      msg =
        nav.disruption.event.r.ref +
        ' • ' +
        nav.disruption.event.type +
        ' in ' +
        formatDist(nav.disruption.d) +
        ' • Lane ' +
        (nav.disruption.event.lane + 1) +
        ' closed'
    else if (p.signal && p.signal.light !== 'green' && p.signal.gap >= 0)
      msg =
        (p.signal.light === 'ready'
          ? 'Red + amber'
          : p.signal.light === 'amber'
            ? 'Amber'
            : p.signal.light === 'flash'
              ? 'Flashing amber'
              : 'Red light') +
        ' · ' +
        Math.round(p.signal.gap) +
        ' m'
    else if (spd > p.limit + 0.5) msg = 'Above ' + p.limit + ' mph limit'
    html('message', msg)
    dirty =
      html(
        'status',
        (p.blink < 0 ? icon('ArrowLeft') : '') +
          (p.lights ? icon('Lightbulb') : '') +
          (p.gripLimited && !state.cab ? '<span>Low grip</span>' : '') +
          (p.cruise ? 'Cruise ' + Math.round(p.cruise * 2.23694) + ' mph' : '') +
          (p.blink > 0 ? icon('ArrowRight') : ''),
      ) || dirty
    if (dirty) refresh()
    $('ui').classList.toggle('cabin', state.cab)

    $('help').hidden = spd > 4
    document.querySelector('#touch [data-key=e]').textContent =
      station || !p.fuel ? 'Diesel' : job.free ? 'Jobs' : job.loaded ? 'Unload' : 'Load'
    if (!state.cab) {
      const g = fitCanvas($('dial'), 196, 196)
      g.clearRect(0, 0, 196, 196)
      dial(g, 98, 98, 97, spd, 60, 10, 'MPH')
      if (
        job.clock - lastDraw >= 1 / 30 - 0.001 ||
        job.clock < lastDraw ||
        lastDraw < 0 ||
        prevTarget !== job.target
      ) {
        prevTarget = job.target
        const c = $('mini'),
          w = c.clientWidth,
          h = c.clientHeight
        mapDraw(fitCanvas(c, w, h), w, h, p, nav, yards, job, false, null, {
          buildings: state.world.buildings,
          corridors: state.world.corridors,
        })
        lastDraw = job.clock
      }
    }
  }
  return { render, modal }
}

let mapLayer
function overview() {
  return (mapLayer ??= readChunk('overview')
    .then(({ paths, names, heights, step, corridors }) => {
      const data = new Int16Array(Uint8Array.from(atob(heights), (c) => c.charCodeAt(0)).buffer)
      const stride = width / step + 1
      return {
        names,
        corridors,
        paths: new Map(paths),
        pathCache: new Map(),
        height(x, z) {
          const i = Math.min(stride - 2, Math.floor(x / step)),
            j = Math.min(height / step - 1, Math.floor(z / step))
          const k = j * stride + i,
            u = x / step - i,
            v = z / step - j
          return (
            ((data[k] * (1 - u) + data[k + 1] * u) * (1 - v) +
              (data[k + stride] * (1 - u) + data[k + stride + 1] * u) * v) /
            100
          )
        },
      }
    })
    .catch((e) => {
      mapLayer = null
      throw e
    }))
}
