import test from 'node:test'
import assert from 'node:assert/strict'
import { Climate, DAY_SECONDS, TOWN_RATE, ROAD_RATE, weatherModes } from '../src/climate.js'

test('one full day lasts 96 minutes on the open road, including across midnight', () => {
  const sky = new Climate()
  assert.equal(DAY_SECONDS, 5760)
  assert.equal(sky.clock, '08:30')
  sky.advance(2880)
  assert.equal(sky.clock, '20:30')
  assert.equal(sky.day, 0)
  assert.equal(sky.lamps, 1)
  assert.equal(sky.headlights, true)
  sky.advance(840)
  assert.equal(sky.clock, '00:00')
  sky.advance(2040)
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
    sky.advance(DAY_SECONDS / 3000)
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
  assert.equal(sky.clock, '20:31')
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

test('urban and motorway rates integrate without jumping or changing manual controls', () => {
  const sky = new Climate()
  sky.advance(60, TOWN_RATE)
  assert.equal(sky.clock, '08:33')
  sky.advance(60, ROAD_RATE)
  assert.equal(sky.clock, '08:48')
  sky.advance(0, TOWN_RATE)
  sky.skip()
  sky.nextWeather()
  assert.equal(sky.clock, '20:48')
  assert.equal(sky.name, 'Rain')
  assert.equal(sky.elapsed, 120)
})
