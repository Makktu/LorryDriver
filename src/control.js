// Distances are metres on one directed motorway section. Sign, AI and
// navigation queries all use the same interval, regardless of tile lifetime.
export const controlModes = ['Auto', 'Roadworks', 'Incident', 'Clear']
export function restriction(r, s) {
  const e = r.control
  if (!e || s < e.warning || s >= e.end) return null
  return { event: e, limit: s < e.start ? e.approach : e.limit, closed: s >= e.start ? e.lane : -1 }
}

export function delay(r, from = 0, to = r.len) {
  const e = r.control
  if (!e || from >= e.end || to <= e.warning) return 0
  const extra = (a, b, v) =>
    Math.max(0, Math.min(to, b) - Math.max(from, a)) * Math.max(0, 1 / (v * 0.44704) - r.cost[0])
  return (
    extra(e.warning, e.start, e.approach) +
    extra(e.start, e.end, e.limit) +
    (from < e.start && to >= e.start ? e.queue : 0)
  )
}

export class MotorwayControl {
  revision = 0
  mode = 'Clear'
  time = 0
  constructor(roads, along, random = Math.random) {
    this.along = along
    this.random = random
    this.sites = []
    for (const r of roads) {
      if (!r.mainline) continue
      // Avoid exits, merge tapers and existing destination boards.
      const centres = r.ref === 'M40' && r.len > 390 ? [225] : []
      for (let s = 580; s < r.len - 370; s += 350) {
        if (r.boards?.some((b) => b.s > s - 550 && b.s < s + 360)) continue
        centres.push(s)
      }
      if (centres.length) this.sites.push({ r, centres, start: centres[0], next: 0 })
    }
  }
  get active() {
    return this.sites.flatMap(({ r }) => (r.control ? [r.control] : []))
  }
  set(mode, p) {
    if (!controlModes.includes(mode)) return
    this.mode = mode
    for (const site of this.sites) {
      delete site.r.control
      site.next = this.time
    }
    this.revision++
    this.advance(0, p)
  }
  advance(dt, p, weather) {
    // Hysteresis keeps gantries stable as rain and fog fade in and out.
    if (weather) {
      const severity = Math.max(weather.rain ?? 0, weather.fog ?? 0)
      this.adverse = severity > (this.adverse ? 0.55 : 0.8)
    }
    this.time += dt
    if (this.mode === 'Clear') return
    for (const site of this.sites) {
      const { r, centres } = site
      const far = (s) => {
        const [x, z] = this.along(r, s)
        return !p || Math.hypot(x - p.x, z - p.z) > 1050
      }
      if (r.control) {
        const active = r.control
        const limit = (active.type === 'Roadworks' ? 50 : 40) - (this.adverse ? 10 : 0)
        if (limit !== active.limit) {
          active.limit = limit
          active.approach = limit + 10
          this.revision++
        }
        if (this.time >= active.until) {
          delete r.control
          site.next = this.time + 55 + this.random() * 100
          this.revision++
        }
        continue
      }
      if (site.next > this.time) continue
      const auto = this.mode === 'Auto'
      if (auto && this.random() < (r.len > 4000 ? 0.2 : 0.65)) {
        site.next = this.time + 80 + this.random() * 100
        continue
      }
      if (auto && this.time > 0 && !far(site.start)) {
        site.next = this.time + 10
        continue
      }
      const options = centres.filter(far)
      if (!options.length) {
        site.next = this.time + 10
        continue
      }
      const start = options[Math.floor(this.random() * options.length)]
      site.start = start
      const type = auto ? (this.random() < 0.5 ? 'Roadworks' : 'Incident') : this.mode
      const works = type === 'Roadworks'
      const lane = !auto || this.random() < 0.65 ? 0 : r.lanes - 1
      this.install(
        r,
        start,
        type,
        lane,
        auto ? this.time + (works ? 420 : 230) + this.random() * 210 : Infinity,
      )
    }
  }
  install(r, start, type, lane, until) {
    const works = type === 'Roadworks'
    const event = {
      r,
      start,
      type,
      lane,
      warning: Math.max(22, start - 420),
      end: Math.min(r.len - 50, start + (r.ref === 'M40' ? 120 : works ? 300 : 185)),
      approach: (works ? 60 : 50) - (this.adverse ? 10 : 0),
      limit: (works ? 50 : 40) - (this.adverse ? 10 : 0),
      queue: works ? 10 : 150,
      until,
    }
    event.points = []
    for (let s = event.warning; s < event.end; s += 15) event.points.push(this.along(r, s))
    event.points.push(this.along(r, event.end))
    r.control = event
    this.revision++
  }
}
