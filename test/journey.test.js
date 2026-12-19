import test from 'node:test'
import assert from 'node:assert/strict'
import { roads, along, makeYards, route } from '../src/map.js'
import { journeyEstimate, sampleTraffic } from '../src/journey.js'
import { allowance, bookingTime } from '../src/express.js'
import { Dispatch, start } from '../src/sim.js'

const yards = makeYards(() => 0)

test('regional travel times account for traffic forecast at the expected time of departure', () => {
  const from = yards[0],
    to = yards.find((y) => y.town === 'Rugby')
  const { timing } = route(...from.bay, to)
  const night = journeyEstimate(timing, { minutes: 120 })
  const midday = journeyEstimate(timing, { minutes: 720 })
  const rush = journeyEstimate(timing, { minutes: 495 })
  assert(rush.seconds > midday.seconds && midday.seconds > night.seconds)
  assert(rush.trafficDelay > night.trafficDelay + 60)
  assert(rush.arrivalMinute > 495)
  assert.deepEqual(journeyEstimate(timing, { minutes: 120 }, 0, false, { departureMinute: 495 }), rush)
  assert(journeyEstimate(timing, { minutes: 495, rain: 1 }, 20, true).seconds > rush.seconds)
})

test('a live queue adds time to the affected direction only and expires from a distant forecast', () => {
  const road = roads.find(
    (r) => r.name === 'Kenilworth Road' && !r.oneway && r.kind === 'primary' && r.len > 550,
  )
  const from = 120,
    to = 420,
    moving = (to - from) * road.cost[0]
  const segment = { road: road.index, from, to, moving, waiting: 0, queue: 0 }
  const timing = { moving, waiting: 0, segments: [segment] }
  const opposite = { ...timing, segments: [{ ...segment, from: to, to: from }] }
  const cars = [150, 160, 170, 180].map((s) => {
    const [x, z, a] = along(road, s, -road.w * 0.5)
    return { x, z, a, v: 0, lift: 0 }
  })
  const traffic = sampleTraffic(cars)
  const weather = { minutes: 495 }
  const clear = journeyEstimate(timing, weather)
  const queued = journeyEstimate(timing, weather, 0, false, { traffic })
  assert(queued.seconds >= clear.seconds + 20)
  assert.deepEqual(
    journeyEstimate(opposite, weather, 0, false, { traffic }),
    journeyEstimate(opposite, weather),
  )
  const pastQueue = { ...timing, segments: [{ ...segment, from: 190 }] }
  assert.deepEqual(
    journeyEstimate(pastQueue, weather, 0, false, { traffic }),
    journeyEstimate(pastQueue, weather),
  )
  assert.deepEqual(journeyEstimate(timing, weather, 0, false, { traffic, departureSeconds: 240 }), clear)
  const movingTraffic = sampleTraffic(cars.map((c) => ({ ...c, v: 20 })))
  assert.deepEqual(journeyEstimate(timing, weather, 0, false, { traffic: movingTraffic }), clear)
})

test('express collection and delivery quotes include traffic and their handling buffers', () => {
  const depot = yards[1]
  const job = new Dispatch(yards, () => {})
  const night = job.board(depot, { minutes: 120 }).cards.find((c) => c.until)
  const rush = job.board(depot, { minutes: 495 }).cards.find((c) => c.until)
  assert.equal(rush.to, night.to)
  assert.equal(rush.pay, night.pay)
  assert(rush.driving > night.driving && rush.seconds > night.seconds)
  assert.equal(rush.seconds, allowance(rush.driving, false))
  const p = start()
  assert(job.leave(p))
  const approach = route(p.x, p.z, depot, p.a, p.lift)
  const eta = journeyEstimate(approach.timing, { minutes: 495 })
  const board = job.board(depot, { minutes: 495 }, eta.seconds, {
    departureMinute: eta.arrivalMinute,
    departureSeconds: eta.seconds,
  })
  const card = board.cards.find((c) => c.until)
  assert.equal(card.until - job.clock, bookingTime(eta.seconds))
  ;[p.x, p.z] = depot.bay
  assert(job.accept(p, board, card.index))
  assert.equal(job.deadline - job.clock, allowance(card.driving, false))
})
