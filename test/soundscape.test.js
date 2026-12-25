import test from 'node:test'
import assert from 'node:assert/strict'
import { fleet } from '../src/fleet.js'
import { DrivingAudio, engines } from '../src/soundscape.js'

const listener = { x: 0, z: 0, v: 0, a: 0 }
function mix() {
  const audio = Object.create(DrivingAudio.prototype)
  audio.resetRail()
  const events = { strike: [], rail: [], motor: [], whine: [], rush: [] }
  for (const [name, rows] of Object.entries(events)) audio[name] = (...args) => rows.push(args)
  return { audio, events }
}

test('wheel strikes follow actual bogies, independent of frame rate', () => {
  for (const fps of [24, 60, 120]) {
    const { audio, events } = mix()
    for (let i = 0; i < fps * 3; i++) {
      const t = i / fps
      audio.coach(listener, 0, -31 + 21 * t, -10, 1, 0, 21, 21, 0, false, 1 / fps, false, t)
      audio.finishRail(false, t)
    }
    const hits = events.strike
    assert.equal(hits.length, 4)
    assert.ok(Math.abs(hits[1][0] - hits[0][0] - 1.98 / 21) < 1e-6)
    assert.ok(hits[0][3] > hits[2][3])
    assert.equal(events.motor[0][1], 0)
    assert.ok(events.whine[0][1] > 0)
    assert.ok(events.rail[0][3] < 0 && events.rail.at(-1)[3] > 0)
    assert.ok(events.rail[fps * 1.5][1] > events.rail[0][1])
  }
})
test('freight power follows the locomotive and streamed-out tracks fade to silence', () => {
  const { audio, events } = mix()
  for (const i of [0, 1]) {
    audio.coach(listener, 0, 0, -8, 1, 0, 20, 18, i, true, 0.05, true, i)
    audio.finishRail(true, i)
  }
  assert.ok(events.motor[0][1] > 0)
  assert.equal(events.motor[1][1], 0)
  assert.equal(events.whine[0][1], 0)
  assert.ok(events.rail[1][1] > 0)
  audio.coach(listener, 0, 0, -8, 1, 0, 0, 18, 0, true, 0.05, true, 2)
  audio.coach(listener, 0, 0, -250, 1, 0, 20, 18, 0, true, 0.05, true, 2)
  audio.finishRail(true, 2)
  for (const name of ['motor', 'rail', 'rush', 'whine']) assert.equal(events[name][2][1], 0)
})

test('each chassis has its own firing pattern and acoustic profile', () => {
  assert.deepEqual(
    engines.map((e) => e.name),
    fleet.map((f) => f.name),
  )
  assert.deepEqual(
    engines.map((e) => e.pulses.length),
    [4, 6, 6, 6, 8],
  )
  for (const key of ['block', 'exhaust', 'pulses', 'spool']) {
    assert.equal(new Set(engines.map((e) => JSON.stringify(e[key]))).size, 5)
  }
})

test('trading in stops the old engine and reuses cached sounds on return', () => {
  const sources = []
  const node = () => ({
    connect(other) {
      return other
    },
    gain: {
      setTargetAtTime(v) {
        this.value = v
      },
    },
    pan: { setTargetAtTime() {} },
    Q: {},
    frequency: { setTargetAtTime() {} },
    playbackRate: {
      setTargetAtTime(v) {
        this.value = v
      },
    },
    start() {},
    stop(t) {
      this.end = t
    },
  })
  const ctx = {
    createBufferSource() {
      const source = node()
      sources.push(source)
      return source
    },
    createGain: node,
    createStereoPanner: node,
    createBiquadFilter: node,
    createBuffer(_, n) {
      const data = new Float32Array(n)
      return { getChannelData: () => data }
    },
  }
  const audio = new DrivingAudio(ctx, node())
  const p = { ...listener, rpm: 1200, engineLoad: 1 }
  const change = (tier, t) => audio.drive(p, true, [], tier, 0, 0, t)
  const base = sources.length
  change(0, 0)
  const initial = sources[base]
  assert.equal(initial.playbackRate.value, 1)
  p.rpm = 1800
  change(0, 1)
  assert.equal(initial.playbackRate.value, 1.5)
  assert.equal(sources.length, base + 3)
  change(4, 2)
  assert.equal(initial.end, 2.08)
  assert.notEqual(sources.at(-3).buffer, initial.buffer)
  change(0, 3)
  assert.equal(sources.at(-3).buffer, initial.buffer)
  assert.equal(audio.engineBuffers.size, 2)
  assert.equal(sources.filter((s) => s.end === undefined).length, base + 3)
})
