// Repeatable CPU and heap benchmark for regional routing and streamed traffic.
// Run with node --expose-gc scripts/performance.js.
import { createTraffic } from '../src/traffic.js'
import { makeYards, route, shortest, along } from '../src/map.js'
const yards = makeYards(() => 0.4)
const stops = [
  yards[0],
  ...['Rugby', 'Nuneaton', 'Bedworth', 'Leamington Spa', 'Hinckley'].map((t) =>
    yards.find((y) => y.town === t),
  ),
  yards[0],
]
const stats = (times) => {
  times.sort((a, b) => a - b)
  return {
    samples: times.length,
    median: +times[Math.floor(times.length * 0.5)].toFixed(3),
    p95: +times[Math.floor(times.length * 0.95)].toFixed(3),
    total: +times.reduce((s, v) => s + v, 0).toFixed(1),
  }
}
const memory = () => {
  global.gc?.()
  const m = process.memoryUsage()
  return {
    heapMiB: +(m.heapUsed / 1048576).toFixed(1),
    buffersMiB: +(m.arrayBuffers / 1048576).toFixed(1),
  }
}
const warmTimes = []
for (const y of yards.slice(0, 12)) {
  const t = performance.now()
  shortest(yards[0].r.from, y.r.to, true)
  warmTimes.push(performance.now() - t)
}
console.log('Route trees', stats(warmTimes), memory())
const routeTimes = []
let points = 0
for (let i = 1; i < stops.length; i++) {
  const from = stops[i - 1],
    to = stops[i],
    initial = route(from.x, from.z, to)
  for (let k = 0; k < 60; k++) {
    const [x, z, a] = initial.line[Math.min(k * 2, initial.line.length - 1)]
    const t = performance.now()
    const path = route(x, z, to, a, 0, true, true)
    routeTimes.push(performance.now() - t)
    points += path.line.length
  }
}
console.log('Driving satnav', stats(routeTimes), { points, ...memory() })
const ai = createTraffic()
const aiTimes = []
let maxActive = 0,
  maxOutside = 0,
  activeSum = 0
for (const y of stops) {
  const [x, z, a] = along(y.r, y.s, -y.r.w * 0.5)
  const p = { x, z, a, v: 0, lift: 0 }
  for (let k = 0; k < 360; k++) {
    const t = performance.now()
    ai.update(1 / 20, p, [], { minutes: 495, wet: 0.4, rain: 0.3, fog: 0.1 })
    aiTimes.push(performance.now() - t)
    const active = ai.cars.filter((c) => !c.idle)
    maxActive = Math.max(maxActive, active.length)
    activeSum += active.length
    maxOutside = Math.max(maxOutside, active.filter((c) => Math.hypot(c.x - x, c.z - z) > 480).length)
  }
}
console.log('Regional traffic', stats(aiTimes), {
  maxActive,
  maxOutside,
  meanActive: +(activeSum / aiTimes.length).toFixed(1),
  ...memory(),
})
