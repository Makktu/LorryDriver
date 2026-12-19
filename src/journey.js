import { roads, matchRoad, locality } from './map.js'
import { demand } from './flow.js'
import { TOWN_RATE, ROAD_RATE } from './climate.js'

const cellSize = 80
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const minuteOfDay = (minute) => ((minute % 1440) + 1440) % 1440
const roadRates = new WeakMap()
function clockRate(road) {
  if (!roadRates.has(road)) {
    const [x, z] = road.points[Math.floor(road.points.length / 2)]
    roadRates.set(road, road.motor || locality(x, z) === 'Warwickshire' ? ROAD_RATE : TOWN_RATE)
  }
  return roadRates.get(road)
}

// Record actual speeds and queues by road, direction and short stretches.
// The resident AI covers only the player's neighbourhood; distant roads
// use the same hourly demand forecast as the traffic generator.
export function sampleTraffic(cars) {
  const observations = new Map()
  for (const car of cars) {
    if (car.idle || !Number.isFinite(car.v)) continue
    const m = matchRoad(car.x, car.z, car.a, car.lift)
    if (m.outside) continue
    const rev = !m.r.oneway && Math.cos(car.a - m.e.a) < 0
    const key = m.r.index * 2 + Number(rev)
    const start = Math.floor(m.s / cellSize) * cellSize
    if (!observations.has(key)) observations.set(key, new Map())
    const cells = observations.get(key)
    if (!cells.has(start))
      cells.set(start, {
        start,
        end: Math.min(m.r.len, start + cellSize),
        vehicles: [],
      })
    const cell = cells.get(start)
    cell.vehicles.push({ s: m.s, speed: Math.abs(car.v) })
  }
  return observations
}

function expectedDelay(road, segment, moving, minute) {
  // Demand is vehicles per kilometre over all mapped lanes. The same rate
  // and rush-hour curve drive both the traffic pool and the journey forecast.
  const pressure = Math.min(1.3, demand(road, minuteOfDay(minute)) / (18 * Math.max(1, road.lanes)))
  const congestion = pressure * pressure
  const factor = road.mainline ? 0.18 : road.slip || road.ring ? 0.32 : 0.3
  return moving * factor * congestion + segment.queue * (0.18 * pressure + 0.8 * congestion)
}

function actualDelay(road, segment, moving, forecast, traffic, elapsed) {
  const rev = segment.from > segment.to
  const cells = traffic?.get(road.index * 2 + Number(rev))
  if (!cells) return 0
  const lo = Math.min(segment.from, segment.to),
    hi = Math.max(segment.from, segment.to)
  const length = hi - lo
  const speed = length / Math.max(moving, 0.01)
  let extra = 0
  for (const cell of cells.values()) {
    const start = Math.max(lo, cell.start),
      end = Math.min(hi, cell.end)
    if (end <= start) continue
    let count = 0,
      speeds = 0,
      stopped = 0
    for (const car of cell.vehicles) {
      if (car.s < start || car.s > end) continue
      count++
      speeds += car.speed
      if (car.speed < 1.5) stopped++
    }
    if (!count) continue
    const metres = end - start
    const share = metres / length
    const arrival = elapsed + Math.abs((rev ? end : start) - segment.from) / Math.max(speed, 1)
    const freshness = clamp(1 - arrival / 180, 0, 1)
    if (!freshness) continue
    const observed = Math.max(
      0,
      metres / Math.max(road.motor ? 3.5 : 2.5, speeds / count) - metres / speed,
    )
    const queue = stopped > 1 ? (stopped * 3 * metres) / Math.max(1, cell.end - cell.start) : 0
    // A single stationary car may simply be waiting at a red light. Give
    // more weight to a queue and only add time beyond the existing forecast.
    const confidence = Math.min(1, count / 3)
    const incident =
      road.control && start < road.control.end && end > road.control.warning
        ? segment.waiting - segment.queue
        : 0
    const covered = share * (segment.queue + forecast) + incident
    extra +=
      Math.max(0, Math.min(road.motor ? 80 : 55, observed + queue) - covered) * confidence * freshness
  }
  return extra
}

// All times remain in active simulation seconds, as used by the express
// clock. Forecast the in-game time at each upcoming road section as it is
// reached, including the accelerated clock outside towns.
export function journeyEstimate(timing, weather, weight = 0, artic = false, options = {}) {
  const minute = options.departureMinute ?? weather?.minutes
  if (!timing) return { seconds: 0, trafficDelay: 0, arrivalMinute: minute }
  const visibility = Math.max((weather?.rain ?? 0) * 0.18, (weather?.fog ?? 0) * 0.32)
  const load = Math.min(weight / 200, 0.15) + (artic ? 0.03 : 0)
  const multiplier = 1 + visibility + load
  const base = timing.moving * multiplier + timing.waiting
  if (!Number.isFinite(minute) || !timing.segments?.length)
    return {
      seconds: Math.ceil(base),
      trafficDelay: 0,
      arrivalMinute: Number.isFinite(minute) ? minuteOfDay(minute + (base * TOWN_RATE) / 60) : minute,
    }
  let forecastMinute = minute,
    delay = 0,
    elapsed = options.departureSeconds ?? 0,
    accounted = 0
  for (const segment of timing.segments) {
    const road = roads[segment.road]
    const moving = segment.moving * multiplier
    const time = moving + segment.waiting
    const rate = clockRate(road)
    // Sample near the middle of the section. Its expected delay also
    // influences the time at which the following section is reached.
    const forecast = expectedDelay(road, segment, moving, forecastMinute + (time * rate) / 120)
    const live = actualDelay(road, segment, moving, forecast, options.traffic, elapsed)
    const traffic = forecast + live
    delay += traffic
    elapsed += time + traffic
    accounted += time
    forecastMinute += ((time + traffic) * rate) / 60
  }
  forecastMinute += (Math.max(0, base - accounted) * TOWN_RATE) / 60
  return {
    seconds: Math.ceil(base + delay),
    trafficDelay: Math.round(delay),
    arrivalMinute: minuteOfDay(forecastMinute),
  }
}

export function driveTime(timing, weather, weight = 0, artic = false, options) {
  return journeyEstimate(timing, weather, weight, artic, options).seconds
}

// Allow for positioning and handling at both ends, including trailer work.
export const handlingTime = (artic, loaded = false) => (artic ? (loaded ? 120 : 195) : loaded ? 15 : 30)
export const collectionTime = (artic) => handlingTime(artic) - handlingTime(artic, true)

export function duration(seconds) {
  const s = Math.max(0, Math.ceil(seconds))
  const m = Math.floor(s / 60)
  return m ? m + 'm ' + String(s % 60).padStart(2, '0') + 's' : s + 's'
}
export function margin(seconds) {
  return duration(Math.abs(seconds)) + (seconds < 0 ? ' short' : ' spare')
}
