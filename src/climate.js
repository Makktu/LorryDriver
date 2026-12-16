import { clamp, tau } from './art.js'

export const TOWN_RATE = 3,
  ROAD_RATE = 15
export const DAY_SECONDS = 86400 / ROAD_RATE
export const weatherModes = ['Auto', 'Rain', 'Fog', 'Overcast', 'Drizzle', 'Clear']
export const wipeModes = ['Auto', 'Off', 'Intermittent', 'Normal', 'Fast']
export const lampModes = ['Auto', 'On', 'Off']
const skies = {
  Clear: [0.08, 0, 0],
  Overcast: [0.97, 0, 0.085],
  Drizzle: [0.91, 0.32, 0.17],
  Rain: [1, 1, 0.28],
  Fog: [0.84, 0, 1],
}
// Seconds into the repeating forecast. The weather can be overridden independently of the clock.
const forecast = [
  [0, 'Clear'],
  [16, 'Clear'],
  [29, 'Overcast'],
  [38, 'Drizzle'],
  [53, 'Rain'],
  [65, 'Drizzle'],
  [81, 'Overcast'],
  [97, 'Clear'],
  [115, 'Clear'],
  [129, 'Drizzle'],
  [148, 'Rain'],
  [179, 'Rain'],
  [193, 'Drizzle'],
  [205, 'Overcast'],
  [220, 'Clear'],
  [233, 'Clear'],
  [251, 'Fog'],
  [268, 'Fog'],
  [285, 'Overcast'],
  [300, 'Clear'],
]
function smooth(x) {
  x = clamp(x, 0, 1)
  return x * x * (3 - 2 * x)
}
function automatic(t) {
  const i = forecast.findIndex(([at]) => at > t)
  const [a, first] = forecast[i - 1],
    [b, next] = forecast[i],
    f = smooth((t - a) / (b - a))
  return skies[first].map((v, j) => v + (skies[next][j] - v) * f)
}
export class Climate {
  elapsed = 0
  offset = 0
  rate = ROAD_RATE
  dayNumber = 1
  gameSeconds = 0
  mode = 'Auto'
  lights = 'Auto'
  wiper = 'Auto'
  wet = 0
  phase = 0
  sweep = 0
  interval = 0
  constructor() {
    this.advance(0)
  }
  skip() {
    if (this.minutes >= 720) this.dayNumber++
    this.offset = (this.offset + 720) % 1440
    this.advance(0)
  }
  nextWeather() {
    this.mode = weatherModes[(weatherModes.indexOf(this.mode) + 1) % weatherModes.length]
    this.advance(0)
  }
  nextWiper() {
    this.wiper = wipeModes[(wipeModes.indexOf(this.wiper) + 1) % wipeModes.length]
    this.interval = 0
    this.advance(0)
  }
  nextLights() {
    // First press always changes the beam, even when automatic lights are already on.
    const order = this.autoLights ? ['Auto', 'Off', 'On'] : lampModes
    this.lights = order[(order.indexOf(this.lights) + 1) % order.length]
    this.advance(0)
  }
  advance(dt, rate = this.rate) {
    this.rate = rate
    const seconds = (510 * 60 + this.offset * 60 + this.gameSeconds) % 86400
    this.dayNumber += Math.floor((seconds + dt * rate) / 86400)
    this.gameSeconds = (this.gameSeconds + dt * rate) % 86400
    this.elapsed += dt
    const t = (this.gameSeconds / 86400) * 300
    const minute = (510 + this.offset + this.gameSeconds / 60) % 1440
    this.minutes = Math.floor(minute)
    this.clock = [Math.floor(this.minutes / 60), this.minutes % 60]
      .map((x) => String(x).padStart(2, '0'))
      .join(':')
    this.angle = (minute / 1440 - 0.25) * tau
    this.height = Math.sin(this.angle)
    this.day = smooth((this.height + 0.153) / 0.35)
    this.dusk = 1 - smooth(Math.abs(this.height) / 0.36)
    const [cloud, rain, fog] = skies[this.mode] ?? automatic(t)
    Object.assign(this, { cloud, rain, fog })
    this.name =
      fog > 0.46
        ? 'Fog'
        : rain > 0.53
          ? 'Rain'
          : rain > 0.05
            ? 'Drizzle'
            : cloud > 0.53
              ? 'Overcast'
              : 'Clear'
    this.lamps = Math.max(1 - smooth((this.height + 0.07) / 0.27), smooth((fog - 0.41) / 0.55) * 0.82)
    this.autoLights = this.lamps > 0.25 || rain > 0.15 || fog > 0.28
    this.headlights = this.lights === 'Auto' ? this.autoLights : this.lights === 'On'
    const target = Math.max(Math.sqrt(rain), fog * 0.13)
    this.wet += (target - this.wet) * (1 - Math.exp(-dt * (target > this.wet ? 1.12 : 0.071)))
    this.speed =
      this.wiper === 'Auto'
        ? rain > 0.7
          ? 'Fast'
          : rain > 0.35
            ? 'Normal'
            : rain > 0.045
              ? 'Intermittent'
              : 'Off'
        : this.wiper
  }
  // A disabled or intermittent pair finishes its return stroke before parking.
  wipe(dt) {
    this.interval = Math.max(0, this.interval - dt)
    this.swish = false
    if (
      this.phase === 0 &&
      (this.speed === 'Off' || (this.interval > 0 && this.speed === 'Intermittent'))
    )
      return
    const old = this.phase
    this.phase += dt / (this.speed === 'Fast' ? 0.82 : 1.34)
    this.swish = old === 0 || (old < 0.5 && this.phase >= 0.5)
    if (this.phase >= 1) {
      this.phase = 0
      if (this.speed === 'Intermittent') this.interval = 1.65
    }
    this.sweep = 1.04 * (1 - Math.cos(tau * this.phase))
  }
}
