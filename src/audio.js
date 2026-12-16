// All effects are synthesised locally. The motor follows six combustion pulses per two revolutions.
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
      case 'horn':
        for (const f of [166, 208]) note(f, 1.15, 0.31, 0, 'sawtooth', f - 2)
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
