// Render mechanical textures once. AudioBufferSource runs the loops on the
// audio thread, so streaming a tile cannot interrupt a passing train.
const rate = 24000
const tau = Math.PI * 2
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi))

// A bank of damped resonators excited by turbulence, steel contact or
// combustion. Each triple specifies centre frequency, bandwidth and level.
function texture(ctx, seconds, bands, excite, loop = true) {
  const n = Math.round(seconds * rate)
  const fade = loop ? Math.min(2400, Math.floor(n / 3)) : 0
  const drive = new Float32Array(n + fade)
  const mix = new Float32Array(drive.length)
  // Repeatable excitation keeps the same balance after a reload and
  // leaves the simulation's random sequence alone.
  let seed = n + Math.round(bands[0][0] * 127)
  for (let i = 0; i < drive.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    drive[i] = excite(i / rate, seed / 2147483648 - 1)
  }
  for (const [hz, width, level] of bands) {
    const r = Math.exp((-Math.PI * width) / rate)
    const w = (tau * hz) / rate
    const a = 2 * r * Math.cos(w),
      b = r * r
    const gain = level * Math.sin(w) * Math.sqrt(1 - b)
    let y = 0,
      z = 0
    for (let i = 0; i < mix.length; i++) {
      const next = gain * drive[i] + a * y - b * z
      z = y
      y = next
      mix[i] += y
    }
  }
  const buffer = ctx.createBuffer(1, n, rate)
  const data = buffer.getChannelData(0)
  let peak = 0
  for (let i = 0; i < n; i++) {
    const t = i / fade
    data[i] = i < fade ? mix[i] * t + mix[n + i] * (1 - t) : mix[i]
    peak = Math.max(peak, Math.abs(data[i]))
  }
  for (let i = 0; i < n; i++) data[i] /= peak || 1
  return buffer
}

function voice(ctx, out, buffer, offset = 0) {
  const source = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter()
  const pan = ctx.createStereoPanner(),
    gain = ctx.createGain()
  source.buffer = buffer
  source.loop = true
  filter.Q.value = -3
  gain.gain.value = 0
  source.connect(filter).connect(pan).connect(gain).connect(out)
  source.start(0, offset)
  let quiet = true
  const set = (time, level, pitch, side, cutoff, lag = 0.055) => {
    if (level < 0.001 && quiet) return
    quiet = level < 0.001
    gain.gain.setTargetAtTime(quiet ? 0 : level, time, lag)
    if (quiet) return
    source.playbackRate.setTargetAtTime(pitch, time, lag)
    pan.pan.setTargetAtTime(clamp(side, -1, 1), time, lag)
    filter.frequency.setTargetAtTime(cutoff, time, lag)
  }
  set.stop = (time) => {
    gain.gain.setTargetAtTime(0, time, 0.012)
    source.stop(time + 0.08)
  }
  return set
}

const noise = (_, x) => x
const rolling = [
  [78, 42, 1],
  [162, 78, 0.84],
  [315, 152, 0.49],
  [725, 360, 0.36],
  [1800, 1200, 0.28],
  [4200, 2500, 0.22],
]
function locomotive(ctx) {
  // Twelve revolutions at 1200 rpm. Unequal firing impulses and a short
  // injection rattle excite the block and exhaust at each cylinder stroke.
  const cylinders = [1, 0.85, 0.96, 0.8, 1, 0.9]
  return texture(
    ctx,
    0.6,
    [
      [62, 33, 1],
      [126, 60, 0.64],
      [232, 64, 0.52],
      [412, 165, 0.38],
      [910, 500, 0.34],
      [2060, 900, 0.21],
    ],
    (t, x) => {
      const phase = t * 60,
        u = phase % 1
      return (
        cylinders[Math.floor(phase) % 6] * (Math.exp(-u * 32) * 5 + x * (0.45 + 3 * Math.exp(-u * 6)))
      )
    },
  )
}

// Acoustic references in fleet order: Atego OM934, Volvo D11, D13,
// D17 and Scania DC16. Values are sound design for fictional vehicles.
// The pulse weights describe one 720-degree firing cycle at the tailpipe.
export const engines = [
  {
    name: 'City 180',
    pulses: [1, 0.74, 0.9, 0.78],
    block: [
      [122, 61, 0.56],
      [173, 64, 1],
      [321, 90, 0.82],
      [534, 158, 0.66],
      [1270, 420, 0.41],
    ],
    exhaust: [
      [81, 43, 1],
      [154, 80, 0.87],
      [365, 114, 0.76],
      [800, 400, 0.46],
    ],
    clatter: 0.37,
    bark: 0.32,
    boost: 0.052,
    spool: 0.11,
    whistle: 1.26,
    brightness: 1.35,
  },
  {
    name: 'Regional 280',
    pulses: [1, 0.95, 0.92, 0.88, 0.97, 0.89],
    block: [
      [74, 31, 0.63],
      [122, 51, 1],
      [240, 50, 0.78],
      [387, 110, 0.55],
      [980, 360, 0.35],
    ],
    exhaust: [
      [100, 52, 0.85],
      [183, 51, 1],
      [369, 63, 0.56],
      [660, 240, 0.38],
    ],
    clatter: 0.23,
    bark: 0.43,
    boost: 0.165,
    spool: 0.19,
    whistle: 1.12,
    brightness: 1.1,
  },
  {
    name: 'Atlas 380',
    pulses: [1, 0.64, 0.99, 0.66, 0.97, 0.68],
    block: [
      [61, 39, 0.9],
      [106, 71, 0.55],
      [176, 62, 0.98],
      [307, 101, 0.84],
      [637, 234, 0.46],
    ],
    exhaust: [
      [70, 38, 0.87],
      [123, 62, 0.7],
      [262, 124, 1],
      [492, 170, 0.62],
    ],
    clatter: 0.27,
    bark: 0.63,
    boost: 0.073,
    spool: 0.24,
    whistle: 0.94,
    brightness: 0.98,
  },
  {
    name: 'Meridian 440',
    pulses: [1, 0.9, 0.97, 0.94, 0.92, 0.96],
    block: [
      [54, 24, 1],
      [108, 42, 0.75],
      [232, 62, 0.37],
      [364, 110, 0.24],
      [760, 380, 0.16],
    ],
    exhaust: [
      [58, 28, 1],
      [119, 39, 0.87],
      [170, 70, 0.43],
      [329, 130, 0.21],
    ],
    clatter: 0.16,
    bark: 0.64,
    boost: 0.11,
    spool: 0.34,
    whistle: 0.79,
    brightness: 0.8,
  },
  {
    // Cross-plane V8. Even crank impulses, uneven groups in each exhaust
    // bank (L R L L R L R R), with different pipe lengths to the outlet.
    name: 'Titan 520',
    pulses: [1, 0.48, 0.97, 1, 0.52, 0.95, 0.49, 0.53],
    block: [
      [58, 32, 1],
      [85, 44, 0.91],
      [164, 58, 0.61],
      [282, 120, 0.4],
      [555, 230, 0.25],
    ],
    exhaust: [
      [43, 31, 1],
      [86, 48, 0.9],
      [147, 83, 0.7],
      [244, 99, 0.67],
      [427, 141, 0.44],
    ],
    clatter: 0.22,
    bark: 0.77,
    boost: 0.09,
    spool: 0.31,
    whistle: 0.89,
    brightness: 0.94,
  },
]

function powerUnit(ctx, out, spec, cache) {
  const { pulses, brightness } = spec
  // 1200 rpm = ten four-stroke cycles per second. Keep the pulse train
  // locked to dashboard rpm even as the load and intake pressure change.
  const firing = 10 * pulses.length
  if (!cache.has(spec)) {
    const block = texture(ctx, 1.2, spec.block, (t, x) => {
      const stroke = t * firing,
        phase = stroke % 1
      const strength = pulses[Math.floor(stroke) % pulses.length]
      return (
        (0.65 + 0.35 * strength) * (4 * Math.exp(-phase * 32) + x * (0.68 + 5 * Math.exp(-phase * 7)))
      )
    })
    const exhaust = texture(ctx, 1.2, spec.exhaust, (t, x) => {
      const stroke = t * firing
      const strength = pulses[Math.floor(stroke) % pulses.length]
      const phase = (stroke % 1) - (strength < 0.6 ? 0.18 : 0)
      return phase < 0
        ? 0
        : strength * (3 * Math.exp(-phase * 13) + x * (0.6 + 7 * Math.exp(-phase * 4)))
    })
    const injectors = texture(
      ctx,
      1.2,
      [
        [435, 152, 1],
        [832, 253, 0.84],
        [1510, 490, 0.9],
        [3100, 1150, 0.55],
      ],
      (t, x) => x * (0.13 + Math.exp(-((t * firing) % 1) * 10)),
    )
    cache.set(spec, [block, exhaust, injectors])
  }
  const [block, exhaust, injectors] = cache.get(spec).map((buffer) => voice(ctx, out, buffer))
  return {
    spec,
    stop(t) {
      for (const layer of [block, exhaust, injectors]) layer.stop(t)
    },
    update(t, rpm, load, cab) {
      const running = clamp(rpm / 540),
        pitch = Math.max(0.1, rpm / 1200)
      const pull = clamp(load / 2),
        lug = pull * clamp((1700 - rpm) / 650)
      const cutoff = (cab ? 660 : 1500) * brightness
      block(t, running * (0.51 + pull * 0.13), pitch, 0, cutoff + 350 * pull)
      exhaust(
        t,
        running * spec.bark * (0.17 + pull + 0.28 * lug),
        pitch,
        -0.08,
        cutoff * (0.52 + 0.56 * pull),
      )
      injectors(
        t,
        running * spec.clatter * (1 + 0.33 * pull),
        pitch,
        0.07,
        brightness * (cab ? 1280 : 3300),
      )
    },
  }
}

export class DrivingAudio {
  constructor(ctx, out) {
    this.ctx = ctx
    this.out = out
    this.engineBuffers = new Map()
    const road = texture(ctx, 2.6, rolling, noise)
    this.tyres = voice(ctx, out, road)
    this.passing = [voice(ctx, out, road, 0.81), voice(ctx, out, road, 1.58)]
    this.turbo = voice(
      ctx,
      out,
      texture(
        ctx,
        1.6,
        [
          [1210, 16, 0.64],
          [1860, 450, 0.42],
          [3200, 2100, 0.6],
        ],
        noise,
      ),
    )
    this.rail = voice(
      ctx,
      out,
      texture(
        ctx,
        3.6,
        [
          ...rolling,
          [103, 27, 0.6],
          [520, 50, 0.5],
          [965, 35, 0.45],
          [1790, 65, 0.32],
          [3160, 180, 0.22],
        ],
        noise,
      ),
    )
    this.rush = voice(
      ctx,
      out,
      texture(
        ctx,
        2.7,
        [
          [270, 145, 0.64],
          [900, 590, 0.68],
          [2000, 1450, 0.66],
          [5100, 2800, 0.4],
        ],
        noise,
      ),
    )
    this.motor = voice(ctx, out, locomotive(ctx), 0.25)
    this.whine = voice(
      ctx,
      out,
      texture(
        ctx,
        2.3,
        [
          [336, 12, 0.35],
          [678, 18, 0.64],
          [1015, 22, 0.24],
          [2290, 64, 0.35],
        ],
        noise,
      ),
    )
    this.joint = texture(
      ctx,
      0.35,
      [
        [83, 32, 1],
        [201, 41, 0.83],
        [488, 53, 0.68],
        [1080, 34, 0.45],
        [2580, 91, 0.38],
      ],
      (t, x) => x * Math.exp(-t * 38),
      false,
    )
    this.resetRail()
  }
  drive(p, cab, vehicles, tier, wet, yaw, t = this.ctx.currentTime) {
    const rpm = p.rpm,
      load = clamp(p.engineLoad, 0, 2.5),
      speed = Math.abs(p.v)
    const spec = engines[tier] ?? engines[0]
    if (this.engine?.spec !== spec) {
      this.engine?.stop(t)
      this.engine = powerUnit(this.ctx, this.out, spec, this.engineBuffers)
    }
    this.engine.update(t, rpm, load, cab)
    const boost = clamp(rpm / 1100) * clamp(load / 1.65)
    this.turbo(
      t,
      boost * spec.boost,
      spec.whistle * (0.54 + rpm / 3300 + boost * 0.23),
      0.1,
      cab ? 2300 : 5100,
      spec.spool,
    )
    const scrub = p.gripLimited ? 0.22 : 0
    this.tyres(t, clamp(speed / 24) * (0.44 + 0.15 * wet + scrub), 0.6 + speed / 52, 0, cab ? 680 : 2200)
    // Two fixed voices represent the nearest moving traffic on each side.
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    for (let i = 0; i < 2; i++) {
      let level = 0,
        pitch = 1,
        pan = 0
      for (const b of vehicles) {
        if (b.idle || b.v < 1) continue
        const x = b.x - p.x,
          z = b.z - p.z,
          d2 = x * x + z * z
        if (d2 > 65 ** 2) continue
        const side = x * cos + z * sin
        if ((side < 0 ? 0 : 1) !== i) continue
        const d = Math.sqrt(d2 + 9 + ((b.lift ?? 0) - (p.lift ?? 0)) ** 2)
        const heavy = b.type === 'bus' || b.type === 'lorry'
        const amp =
          clamp(b.v / 15) *
          (heavy ? 0.52 : 0.31) *
          (1 + wet * 0.42) *
          clamp((65 - d) / 52) *
          Math.min(1, 7 / d)
        if (amp <= level) continue
        level = amp
        const approach =
          (x * (p.v * Math.sin(p.a) - b.v * Math.sin(b.a)) +
            z * (b.v * Math.cos(b.a) - p.v * Math.cos(p.a))) /
          d
        pitch = (heavy ? 0.71 : 1.05) * (1 + approach / 343)
        pan = side / d
      }
      this.passing[i](t, level, pitch, pan, cab ? 950 : 3600)
    }
  }
  resetRail() {
    this.bow = this.bowSide = 0
    this.energy =
      this.side =
      this.shift =
      this.electric =
      this.power =
      this.powerSide =
      this.powerShift =
        0
  }
  // Accumulate energy along the entire rake. The locomotive moves away
  // while the trailing wagons are still passing the listener.
  coach(p, yaw, x, z, dx, dz, speed, length, index, freight, dt, cab, time = this.ctx.currentTime) {
    const rx = x - p.x,
      rz = z - p.z
    const distance = Math.hypot(rx, rz, 5)
    if (distance >= 240 || speed <= 0) return
    const side = (rx * Math.cos(yaw) + rz * Math.sin(yaw)) / distance
    const vx = speed * dx - p.v * Math.sin(p.a),
      vz = speed * dz + p.v * Math.cos(p.a)
    const doppler = 343 / (343 + (rx * vx + rz * vz) / distance)
    const weight = ((clamp((240 - distance) / 140) * 15) / (distance + 7)) ** 2
    this.energy += weight
    this.side += weight * side
    this.shift += (weight * doppler * speed) / 21
    if (!freight) this.electric += weight
    if (index === 0) {
      this.bow += weight
      this.bowSide += weight * side
    }
    if (freight && index === 0) {
      this.power += weight
      this.powerSide += weight * side
      this.powerShift += weight * doppler
    }
    // Trigger a pair of wheel impacts as each bogie passes the closest
    // track point. Use relative motion so pacing a train doesn't chatter.
    if (distance > 65 || dt <= 0 || dt > 0.25) return
    const along = rx * dx + rz * dz,
      travel = (vx * dx + vz * dz) * dt
    for (const end of [-1, 1]) {
      const at = along + end * length * 0.36
      if (travel > 0 ? at >= 0 && at < travel : at <= 0 && at > travel) {
        const gain = clamp((65 - distance) / 45) * Math.sqrt(weight) * (freight ? 0.86 : 0.46)
        const gap = 1.98 / Math.max(10, Math.abs(travel / dt))
        this.strike(time, gain, side, doppler * (freight ? 0.84 : 1.1), cab)
        this.strike(time + gap, gain * 0.78, side, doppler * (freight ? 0.91 : 1.18), cab)
      }
    }
  }
  strike(t, level, side, pitch, cab) {
    const c = this.ctx,
      source = c.createBufferSource(),
      gain = c.createGain(),
      pan = c.createStereoPanner()
    source.buffer = this.joint
    source.playbackRate.value = pitch
    gain.gain.value = level * (cab ? 0.63 : 1)
    pan.pan.value = clamp(side, -1, 1)
    source.connect(pan).connect(gain).connect(this.out)
    source.start(t)
  }
  finishRail(cab, time = this.ctx.currentTime) {
    const e = this.energy || 1,
      power = this.power || 1
    const pan = this.side / e,
      pitch = this.shift / e || 1
    const level = Math.min(1.35, Math.sqrt(this.energy))
    const cutoff = (cab ? 700 : 1500) + level * (cab ? 520 : 3800)
    this.rail(time, level * 0.9, pitch * (0.86 + (0.22 * this.electric) / e), pan, cutoff, 0.094)
    this.rush(
      time,
      Math.min(0.88, this.bow * 0.7 + this.electric * 0.23),
      pitch,
      this.bowSide / (this.bow || 1),
      cutoff,
    )
    this.whine(time, Math.min(0.46, Math.sqrt(this.electric) * 0.4), pitch, pan, cutoff)
    this.motor(
      time,
      Math.min(1.48, Math.sqrt(this.power) * 1.77),
      (this.powerShift / power) * 1.07 || 1,
      this.powerSide / power,
      cutoff,
    )
    this.resetRail()
  }
}
