import test from 'node:test'
import assert from 'node:assert/strict'
import { streetGrid, streetLightFalloff } from '../src/streetlights.js'

function sources(grid, x, z) {
  const i = Math.floor((x - grid.x) / 16),
    j = Math.floor((z - grid.z) / 16)
  if (i < 0 || i >= grid.cols || j < 0 || j >= grid.rows) return []
  const [offset, count] = grid.data.subarray((j * grid.cols + i) * 4)
  return Array.from({ length: count }, (_, k) =>
    Array.from(grid.data.subarray((offset + k) * 4, (offset + k + 1) * 4)),
  )
}

test('all streetlights within range contribute, including crowded junctions', () => {
  const lamps = Array.from({ length: 14 }, (_, i) => ({ x: 100 + i, y: 87, z: 100 }))
  const grid = streetGrid(lamps)
  assert.equal(sources(grid, 107, 100).length, 14)
  assert.equal(sources(grid, 500, 500).length, 0)
})

test('streaming changes and cell boundaries preserve the lighting of a fixed world position', () => {
  const lamps = [
    { x: 36, y: 87, z: 30 },
    { x: 55, y: 92, z: 30, yard: true },
  ]
  const before = streetGrid(lamps)
  const after = streetGrid([...lamps, { x: -120, y: 80, z: -145 }, { x: 400, y: 91, z: 200 }])
  assert.deepEqual(sources(before, 48, 30), sources(after, 48, 30))
  assert.deepEqual(sources(before, 47.99, 30), sources(before, 48.01, 30))
  assert.equal(streetLightFalloff(23), 0)
  assert(streetLightFalloff(22.99) < 0.00001)
  assert(streetLightFalloff(5) > streetLightFalloff(10))
})
