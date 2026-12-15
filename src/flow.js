import { laneOffset, chooseLane } from './motorways.js'
import { planRules } from './rules.js'
import { towns, along, graph, liftAt, localRoads, wrap } from './map.js'

// Expected vehicles per kilometre. These are gameplay weights, not counts.
export function demand(r, minutes) {
  const hour = minutes / 60
  const peak = Math.max(0, 1 - Math.abs(hour - 8.25) / 2, 1 - Math.abs(hour - 17.25) / 2)
  const day = Math.min(1, Math.max(0, (hour - 5) / 2), Math.max(0, (23 - hour) / 3))
  const rate = r.mainline
    ? 11 * r.lanes
    : r.slip
      ? 12
      : r.ring
        ? 32
        : r.kind.startsWith('trunk')
          ? 22
          : /primary|secondary/.test(r.kind)
            ? 18
            : r.kind === 'tertiary'
              ? 12
              : r.kind === 'living_street'
                ? 2
                : 5
  const [x, z] = r.points[0]
  return (
    rate *
    (0.15 + 0.6 * day + 0.58 * peak) *
    (towns.some(([, u, v]) => Math.hypot(x - u, z - v) < 1200) ? 1.22 : 1)
  )
}
export function catchment(p, minutes) {
  const choices = []
  let total = 0
  for (const r of localRoads(p.x, p.z, 370)) {
    const rate = demand(r, minutes)
    for (const e of r.parts) {
      const dx = p.x - e.x,
        dz = p.z - e.z,
        t = dx * e.dx + dz * e.dz
      const half = Math.sqrt(Math.max(0, 370 ** 2 - (dx * e.dz - dz * e.dx) ** 2))
      const lo = Math.max(0, t - half),
        hi = Math.min(e.len, t + half)
      if (hi <= lo) continue
      total += ((hi - lo) * rate) / 1000
      choices.push({ r, lo: e.s + lo, hi: e.s + hi, total })
    }
  }
  return { choices, total }
}
// Each route grows through legal outgoing edges and discards old segments.
// This also serves short spurs, which can only be reached by turning around.
export function journey(road, start, reverse, random) {
  const events = []
  const record = (part) =>
    planRules(events, part.r, part.rev, (s) => part.s + (part.rev ? part.r.len - s : s))
  const segments = [],
    nodes = []
  const laneSide = random() < 0.75 ? 1 : -1
  let last = { r: road, rev: reverse, s: -(reverse ? road.len - start : start) }
  segments.push(last)
  record(last)
  function extend(s) {
    while (last.s + last.r.len < s) {
      const id = last.rev ? last.r.from : last.r.to
      const at = last.s + last.r.len
      const incoming = along(last.r, last.rev ? 0 : last.r.len)[2] + (last.rev ? Math.PI : 0)
      let options = graph[id].filter(([, r]) => !r.oneway || r.from === id)
      if (options.length > 1) options = options.filter(([, r]) => r !== last.r)
      let best,
        score = -Infinity
      for (const [, r] of options) {
        const rev = r.from !== id
        const turn = wrap(along(r, rev ? r.len : 0)[2] + (rev ? Math.PI : 0) - incoming)
        const weight =
          (last.r.mainline && r.mainline ? 0.72 : 0) +
          random() * 2 +
          Math.cos(turn) +
          (r.ring && last.r.ring ? 0.65 : 0)
        if (weight > score) {
          score = weight
          best = { r, rev, s: at, turn }
        }
      }
      nodes.push({
        id,
        t: at,
        turn: best.turn,
        junction: graph[id].length > 2 && !last.r.mainline && !last.r.merge,
        priority: last.r.circle
          ? 6
          : best.r.circle
            ? 0
            : graph[id].some(([, r]) => r.w > last.r.w)
              ? 0
              : best.turn > 0.45
                ? 2
                : 3,
      })
      segments.push((last = best))
      record(last)
    }
  }
  const cache = new Map()
  let tail = -20
  const zone = road.control
  const initial = zone?.lane === 0 && start > zone.start - 160 && start < zone.end + 10 ? 1 : 0
  let change = { start: -1e4, end: -1e4, from: initial, to: initial }
  const partAt = (s) => segments.find((k) => k.s + k.r.len > s) ?? last
  const ease = (t) => t * t * (3 - 2 * t)
  function position(s) {
    if (s >= change.end) return change.to
    const t = Math.max(0, (s - change.start) / (change.end - change.start))
    return change.from + (change.to - change.from) * ease(t)
  }
  function offset(i) {
    // Blend changes in lane count over the approach. Short OSM segments
    // at a gore would otherwise displace the car sideways in a few metres.
    let sum = 0
    for (let d = -36; d <= 36; d += 6) {
      const part = partAt(i + d),
        r = part.r
      if (r.taper) {
        const back = r.merge ? part.s + r.len - i - d : i + d - part.s
        sum += r.shift * (1 - ease(Math.min(1, Math.max(0, back / r.taper))))
      }
      sum += r.motor ? laneOffset(r, r.mainline ? Math.min(position(i), r.lanes - 1) : 0) : 0
    }
    return sum / 13
  }
  function planLane(c, traffic) {
    // Only committed travel may retire history. Preview samples can reach 200 m ahead.
    const i = Math.floor(c.s)
    if (i > tail + 130) {
      tail = i - 90
      while (segments.length > 1 && segments[1].s < tail) segments.shift()
      while (events.length > 1 && events[1].t < segments[0].s) events.shift()
      while (nodes.length && nodes[0].t < tail) nodes.shift()
      for (const k of cache.keys()) if (k < tail) cache.delete(k)
    }
    const r = partAt(c.s).r
    if (!r.mainline) {
      if (change.to !== 0) {
        change = { start: -1e4, end: -1e4, from: 0, to: 0 }
        cache.clear()
      }
      return
    }
    if (c.s < change.end + 24) return
    extend(c.s + 550)
    const index = change.to
    const leaving = segments.some(
      (k) => k.s > c.s && k.s < c.s + 500 && (!k.r.mainline || k.r.lanes < r.lanes),
    )
    const s = c.s - partAt(c.s).s
    const closed = r.control && s >= r.control.warning && s < r.control.end + 8 ? r.control.lane : -1
    const to = chooseLane(c, r, index, leaving, traffic, closed)
    if (to !== index) {
      change = { start: c.s, end: c.s + Math.max(55, c.v * 3.6), from: index, to }
      cache.clear()
    }
  }
  function raw(i) {
    if (cache.has(i)) return cache.get(i)
    extend(i + 38)
    const part = partAt(i)
    const { r, rev } = part
    const s = rev ? r.len - (i - part.s) : i - part.s
    const [x, z] = along(
      r,
      s,
      r.motor
        ? offset(i)
        : r.oneway
          ? r.ring
            ? r.w * 0.46 * laneSide
            : r.lanes >= 2 && r.w >= 3
              ? -r.w * 0.45
              : 0
          : r.w * (rev ? 0.51 : -0.51),
    )
    const result = { x, z, lift: liftAt(r, s) }
    cache.set(i, result)
    return result
  }
  function sample(s) {
    const i = Math.floor(s)
    let x = 0,
      z = 0,
      dx = 0,
      dz = 0
    for (let j = i - 5; j <= i + 6; j++) {
      const q = raw(j),
        w = Math.max(0, 6 - Math.abs(j - s)) / 36
      x += w * q.x
      z += w * q.z
      dx += w * (raw(j + 1).x - q.x)
      dz += w * (raw(j + 1).z - q.z)
    }
    const lift = raw(i).lift + (raw(i + 1).lift - raw(i).lift) * (s - i)
    return { x, z, a: Math.atan2(dx, -dz), lift }
  }
  function indicator(s) {
    if (s < change.end) return Math.sign(change.to - change.from)
    const road = partAt(s).r
    if (road.merge && partAt(s + 130).r.mainline) return 1
    if (road.mainline && partAt(s + 130).r.slip) return -1
    return 0
  }
  extend(70)
  return { sample, nodes, events, length: 1e9, extend, planLane, position, indicator }
}
