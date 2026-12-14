import test from 'node:test'
import assert from 'node:assert/strict'
import { Climate, DAY_SECONDS, weatherModes } from '../src/climate.js'

test('one full day lasts 300 seconds of play, including across midnight', () => {
  const sky = new Climate()
  assert.equal(DAY_SECONDS, 300)
  assert.equal(sky.clock, '08:30')
  sky.advance(150)
  assert.equal(sky.clock, '20:30')
  assert.equal(sky.day, 0)
  assert.equal(sky.lamps, 1)
  assert.equal(sky.headlights, true)
  sky.advance(43.75)
  assert.equal(sky.clock, '00:00')
  sky.advance(106.25)
  assert.equal(sky.clock, '08:30')
  assert.equal(sky.day, 1)
  assert.equal(sky.headlights, false)
})

test('the rolling forecast covers all conditions with rain at night and morning fog', () => {
  const sky = new Climate(),
    seen = new Set()
  let rainyNight = false,
    foggyDawn = false
  for (let i = 0; i < 3000; i++) {
    sky.advance(0.1)
    seen.add(sky.name)
    if (sky.name === 'Rain' && sky.day === 0 && sky.autoLights) rainyNight = true
    if (sky.fog > 0.7 && sky.minutes < 450 && sky.autoLights) foggyDawn = true
    assert(sky.wet >= 0 && sky.wet <= 1)
  }
  assert.deepEqual(seen, new Set(weatherModes.slice(1)))
  assert(rainyNight && foggyDawn)
})
test('the clock can skip independently and wet tarmac dries gradually', () => {
  const sky = new Climate()
  sky.nextWeather()
  sky.advance(5)
  assert(sky.wet > 0.95 && sky.headlights)
  const wet = sky.wet
  sky.skip()
  assert.equal(sky.clock, '20:54')
  assert.equal(sky.wet, wet)
  assert.equal(sky.name, 'Rain')
  sky.nextWeather()
  sky.advance(2)
  assert.equal(sky.name, 'Fog')
  assert(sky.wet > 0.7 && sky.wet < wet)
  sky.mode = 'Clear'
  sky.advance(90)
  assert(sky.wet < 0.005)
})
test('automatic headlights and manual overrides work in daylight and at night', () => {
  const sky = new Climate()
  for (const auto of [false, true]) {
    assert.equal(sky.headlights, auto)
    sky.nextLights()
    assert.equal(sky.headlights, !auto)
    assert.equal(sky.autoLights, auto)
    sky.nextLights()
    assert.equal(sky.headlights, auto)
    sky.nextLights()
    assert.equal(sky.lights, 'Auto')
    sky.skip()
  }
})
test('blades sweep, finish their stroke when switched off, and pause between intermittent wipes', () => {
  const sky = new Climate()
  sky.nextWeather()
  assert.equal(sky.speed, 'Fast')
  for (let i = 0; i < 4; i++) sky.wipe(0.1)
  assert(sky.sweep > 2)
  sky.nextWiper()
  assert.equal(sky.speed, 'Off')
  sky.wipe(0.05)
  assert(sky.sweep > 0)
  for (let i = 0; i < 20; i++) sky.wipe(0.1)
  assert.equal(sky.sweep, 0)
  sky.nextWiper()
  sky.wipe(0.1)
  assert(sky.sweep > 0)
  for (let i = 0; i < 17; i++) sky.wipe(0.1)
  assert.equal(sky.sweep, 0)
  for (let i = 0; i < 16; i++) sky.wipe(0.1)
  assert(sky.sweep > 0)
})
