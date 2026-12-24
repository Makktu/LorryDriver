import car from './horns/car.wav?inline'
import bike from './horns/bike.wav?inline'
import city from './horns/city.wav?inline'
import regional from './horns/regional.wav?inline'
import atlas from './horns/atlas.wav?inline'
import meridian from './horns/meridian.wav?inline'
import titan from './horns/titan.wav?inline'

// Fleet order. Tune the sampled electric discs and air trumpets by ear.
// Each clip contains the attack, then a phase-matched loop from 250 ms.
const horns = [
  [city, 0.9, 0.82],
  [regional, 0.96, 0.88],
  [atlas, 0.61, 0.98],
  [meridian, 0.76, 1.04],
  [titan, 0.88, 1.12],
]

// Sample, pitch, gain and typical press length in seconds.
const trafficHorns = {
  bike: [bike, 1.12, 0.62, 0.14],
  car: [car, 1.06, 0.72, 0.2],
  estate: [car, 0.94, 0.78, 0.23],
  van: [city, 0.98, 0.78, 0.24],
  bus: [regional, 0.84, 0.89, 0.31],
  lorry: [titan, 0.92, 0.96, 0.34],
}

export class Sound {
  muted = false
  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume()
      return
    }
    const c = (this.ctx = new AudioContext())
    const master = (this.master = c.createGain())
    master.gain.value = 0
    master.connect(c.destination)
    this.horns = new Map()
    for (const [url] of [...horns, ...Object.values(trafficHorns)]) {
      if (this.horns.has(url)) continue
      const bytes = Uint8Array.from(atob(url.split(',')[1]), (ch) => ch.charCodeAt(0))
      this.horns.set(
        url,
        c.decodeAudioData(bytes.buffer).catch((error) => {
          console.warn('Horn sample unavailable', error)
          return null
        }),
      )
    }
    this.low = c.createBiquadFilter()
    this.low.type = 'lowpass'
    this.low.connect(master)
    this.motor = [1, 2, 3, 4, 6, 8, 11].map((_, i) => {
      const o = c.createOscillator(),
        g = c.createGain()
      g.gain.value = [0.21, 0.125, 0.055, 0.064, 0.03, 0.021, 0.015][i]
      o.connect(g)
      g.connect(this.low)
      o.start()
      return o
    })
    this.buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const data = this.buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const wind = c.createBufferSource(),
      f = c.createBiquadFilter()
    wind.buffer = this.buffer
    wind.loop = true
    f.type = 'lowpass'
    f.frequency.value = 930
    this.wind = c.createGain()
    this.wind.gain.value = 0
    wind.connect(f)
    f.connect(this.wind)
    this.wind.connect(master)
    wind.start()
    // Rain on the roof, plus a higher-frequency spray layer tied to road speed.
    this.rain = [1200, 4800].map((hz) => {
      const src = c.createBufferSource(),
        filter = c.createBiquadFilter(),
        gain = c.createGain()
      src.buffer = this.buffer
      src.loop = true
      filter.type = 'bandpass'
      filter.frequency.value = hz
      filter.Q.value = 0.64
      gain.gain.value = 0
      src.connect(filter)
      filter.connect(gain)
      gain.connect(master)
      src.start()
      return gain
    })
  }
  async trafficHorn(driver, p, cab) {
    if (!this.ctx || this.muted) return
    const [sample, rate, gain, duration] = trafficHorns[driver.type]
    const buffer = await this.horns.get(sample)
    if (!buffer || this.muted) return
    const c = this.ctx
    const dx = driver.x - p.x,
      dz = driver.z - p.z
    const distance = Math.max(1, Math.hypot(dx, dz))
    const pan = c.createStereoPanner()
    pan.pan.value = (dx * Math.cos(p.a) + dz * Math.sin(p.a)) / distance
    const filter = c.createBiquadFilter()
    filter.frequency.value = cab ? 1750 : 6500
    filter.connect(pan).connect(this.master)
    const pitch = rate * (0.95 + (driver.id % 11) * 0.01)
    const level = gain * Math.min(1, 13 / distance)
    const tap = (start, length) => {
      const source = c.createBufferSource()
      const volume = c.createGain()
      source.buffer = buffer
      source.playbackRate.value = pitch
      source.connect(volume).connect(filter)
      volume.gain.setValueAtTime(level, start)
      volume.gain.setTargetAtTime(0, start + length, 0.018)
      source.start(start)
      source.stop(start + length + 0.11)
    }
    const length = duration * (0.7 + Math.random() * 0.65)
    tap(c.currentTime, length)
    if (Math.random() < 0.22) tap(c.currentTime + length + 0.13, length * 0.85)
  }
  async pressHorn(tier = 0) {
    if (this.muted || this.horn) return
    const voice = (this.horn = {})
    const buffer = await this.horns.get(horns[tier][0])
    if (!buffer || voice.cancelled || this.muted) return
    const c = this.ctx
    const [, rate, level] = horns[tier]
    const source = c.createBufferSource()
    const volume = c.createGain()
    source.buffer = buffer
    source.playbackRate.value = rate
    source.loop = true
    source.loopStart = 0.25
    volume.gain.value = level
    source.connect(volume).connect(this.master)
    const start = c.currentTime
    source.start(start)
    voice.stop = (cancel) => {
      const end = cancel ? c.currentTime : Math.max(c.currentTime, start + 0.135)
      volume.gain.setTargetAtTime(0, end, cancel ? 0.005 : 0.025)
      source.stop(end + 0.15)
    }
    if (voice.released) voice.stop(false)
  }
  releaseHorn(cancel = false) {
    const voice = this.horn
    if (!voice) return
    this.horn = null
    voice.cancelled = cancel
    voice.released = true
    voice.stop?.(cancel)
  }
  play(type) {
    if (!this.ctx || this.muted) return
    const c = this.ctx
    const note = (hz, len, amp, delay = 0, wave = 'sine', end = hz) => {
      const t = c.currentTime + delay,
        g = c.createGain(),
        n = wave === 'noise'
      const o = n ? c.createBufferSource() : c.createOscillator()
      if (n) {
        o.buffer = this.buffer
        const f = c.createBiquadFilter()
        f.type = 'bandpass'
        f.frequency.value = hz
        o.connect(f)
        f.connect(g)
      } else {
        o.type = wave
        o.frequency.setValueAtTime(hz, t)
        o.frequency.exponentialRampToValueAtTime(end, t + len)
        o.connect(g)
      }
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(amp, t + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, t + len)
      g.connect(this.master)
      o.start(t)
      o.stop(t + len)
    }
    switch (type) {
      case 'crossing':
        note(920, 0.23, 0.22)
        note(1230, 0.21, 0.19, 0.22)
        break
      case 'rail':
        note(140, 0.39, 0.52, 0, 'noise')
        note(620, 0.15, 0.33, 0.02, 'noise')
        note(450, 0.13, 0.27, 0.14, 'noise')
        break
      case 'swish':
        note(715, 0.49, 0.19, 0, 'noise')
        note(235, 0.19, 0.115, 0.028, 'noise')
        break
      case 'tick':
        note(1450, 0.085, 0.36, 0, 'noise')
        note(699, 0.064, 0.117)
        break
      case 'air':
        note(3700, 0.78, 0.43, 0, 'noise')
        break
      case 'bump':
        note(110, 0.6, 0.9, 0, 'noise')
        note(105, 0.36, 0.72, 0, 'sine', 33)
        break
      case 'handling':
        for (const t of [0, 0.77, 1.51, 1.96]) {
          note(122, 0.49, 0.75, t, 'noise')
          note(441, 0.32, 0.42, t + 0.12, 'noise')
        }
        break
      case 'shift':
        note(332, 0.19, 0.36, 0, 'noise')
        break
      case 'ticket':
        note(870, 0.17, 0.22)
        note(540, 0.29, 0.24, 0.18)
        break
      case 'paid':
      case 'loaded':
        for (const [i, f] of [523, 659, 784].entries()) note(f, 0.54, 0.17, 0.12 * i)
        break
      case 'reverse':
        note(963, 0.48, 0.285)
        break
    }
  }
  update(p, cab, paused, weather) {
    if (!this.ctx) return
    if (paused || this.muted) this.releaseHorn(true)
    const t = this.ctx.currentTime
    this.master.gain.setTargetAtTime(paused || this.muted ? 0 : cab ? 0.21 : 0.38, t, 0.07)
    this.low.frequency.setTargetAtTime((cab ? 220 : 460) + p.engineLoad * 198, t, 0.04)
    this.motor.forEach((o, i) =>
      o.frequency.setTargetAtTime(
        (p.rpm / 20) * [1, 2, 3, 4, 6, 8, 11][i] + Math.sin(t * 17) * 0.34,
        t,
        0.055,
      ),
    )
    if (weather) {
      this.rain[0].gain.setTargetAtTime(
        weather.rain * (cab ? 0.197 : 0.119) * (0.95 + 0.05 * Math.sin(t * 2.3)),
        t,
        0.16,
      )
      this.rain[1].gain.setTargetAtTime(
        weather.rain * 0.069 + weather.wet * Math.abs(p.v) * 0.006,
        t,
        0.12,
      )
    }
    this.wind.gain.setTargetAtTime(Math.abs(p.v) * 0.012, t, 0.1)
    if (p.v < -0.25 && (!this.next || t > this.next)) {
      this.next = t + 1
      this.play('reverse')
    }
  }
}
