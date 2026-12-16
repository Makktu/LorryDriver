import test from 'node:test'
import assert from 'node:assert/strict'
import { updateStopLamps } from '../src/traffic.js'

test('Cruise corrections do not flash the stop lamps and intermittent braking gives one sustained glow', () => {
  const c = { v: 10, target: 9.98 }
  for (let i = 0; i < 60; i++) updateStopLamps(c, 1 / 60, i % 2 ? 9.98 : 10, false)
  assert.equal(c.brakeLevel, 0)
  for (let i = 0; i < 60; i++) {
    c.target = i % 12 ? 10 : 7
    updateStopLamps(c, 1 / 60, i % 12 ? 10 : 9.9, false)
    if (i > 6) assert(c.brakeLevel > 0.95)
  }
  for (let i = 0; i < 60; i++) updateStopLamps(c, 1 / 60, 10, false)
  assert(c.brakeLevel < 0.01)
  for (let i = 0; i < 60; i++) updateStopLamps(c, 1 / 60, 0, false)
  assert(c.brakeLevel > 0.99)
})
