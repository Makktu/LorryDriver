import { planCircle, roundSignal, roundOffset } from './roundabouts.js'
import { laneOffset, chooseLane } from './motorways.js'
import { planRules } from './rules.js'
import { towns, along, graph, liftAt, localRoads, wrap } from './map.js'

// Expected vehicles per kilometre. These are gameplay weights, not counts.
export function demand(r, minutes) {
  const hour = minutes / 60
  const peak = Math.max(0, 1 - Math.abs(hour - 8.25) / 2, 1 - Math.abs(hour - 17.25) / 2)
  const day = Math.min(1, Math.max(0, (hour - 5) / 2), Math.max(0, (23 - hour) / 3))
  const rate = r.mainline
    ? 12 * r.lanes
    : r.slip
      ? 13
      : r.ring
        ? 32
        : r.kind.startsWith('trunk')
          ? 32
          : r.kind.startsWith('primary')
            ? 28
            : r.kind.startsWith('secondary')
              ? 22
              : r.kind === 'tertiary'
                ? 15
                : r.kind === 'living_street'
                  ? 2
                  : 5
  const [x, z] = r.points[0]
  const night = r.motor ? 0.32 : 0.18
  return (
    rate *
    (night + (0.75 - night) * day + 0.58 * peak) *
    (towns.some(([, u, v]) => Math.hypot(x - u, z - v) < 1200) ? 1.22 : 1)
  )
}
const arterial = (r) => r && !r.motor && /^(trunk|primary|secondary)/.test(r.kind)
export function catchment(p, minutes, focus) {
  const choices = []
  const corridorChoices = []
  const motorway = focus?.motor
  const corridor = (r) =>
    arterial(focus) && arterial(r) && (focus.ref && r.ref ? focus.ref === r.ref : focus.name === r.name)
  let total = 0,
    corridorTotal = 0
  for (const r of localRoads(p.x, p.z, 370)) {
    // A driver on a motorway should experience the through traffic on
    // that corridor even where a town's local streets surround it.
    const through = corridor(r)
    const rate = demand(r, minutes) * (motorway ? (r.motor ? 1.15 : 0.65) : through ? 1.1 : 1)
    for (const e of r.parts) {
      const dx = p.x - e.x,
        dz = p.z - e.z,
        t = dx * e.dx + dz * e.dz
      const half = Math.sqrt(Math.max(0, 370 ** 2 - (dx * e.dz - dz * e.dx) ** 2))
      const lo = Math.max(0, t - half),
        hi = Math.min(e.len, t + half)
      if (hi <= lo) continue
      const weight = ((hi - lo) * rate) / 1000
      total += weight
      choices.push({ r, lo: e.s + lo, hi: e.s + hi, total })
      if (through) {
        corridorTotal += weight
        corridorChoices.push({ r, lo: e.s + lo, hi: e.s + hi, total: corridorTotal })
      }
    }
  }
  return { choices, total, corridorChoices, corridorTotal, corridor }
}
// Some streets are split into opposing one-way ways which share both
// endpoints. Their mapped centrelines can be closer than two bus mirrors.
function paired(r) {
  return (
    r.oneway &&
    !r.motor &&
    !r.circle &&
    r.lanes === 1 &&
    graph[r.to].some(([n, o]) => n === r.from && o.from === r.to && o !== r && o.oneway && !o.circle)
  )
}

// Where a two-way road forks into separate carriageways the centre
// lines meet at a point. Blend the two approach lanes into the fork.
function forkOffset(r, s) {
  if (r.lanes !== 1) return 0
  const fork = (id) =>
    graph[id].some(([, o]) => !o.oneway) &&
    graph[id].some(([, o]) => o !== r && o.oneway && (o.from === id) !== (r.from === id))
  const distance = Math.min(
    s < 18 && fork(r.from) ? s : 18,
    r.len - s < 18 && fork(r.to) ? r.len - s : 18,
  )
  return -Math.min(1.65, r.w - 1) * (1 - Math.max(0, distance) / 18)
}

// Carry the same nearside line used at minis through narrow links.
// Cutting back towards the centre costs opposing buses 17 cm between them.
export function leftTrack(r, rev) {
  return (rev ? 1 : -1) * (r.w < 3 ? r.w * 0.59 : r.w * 0.51)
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
  const passes = []
  function enter(part, approach) {
    const pass = planCircle(part.r, part.s, approach, random)
    if (pass) passes.push(pass)
  }
  if (road.circle) enter(last)
  function roundAt(s, look = 0) {
    return passes.find((q) => s >= q.entry - look && s < q.exit)
  }
  segments.push(last)
  record(last)
  function extend(s) {
    while (last.s + last.r.len < s) {
      const id = last.rev ? last.r.from : last.r.to
      const at = last.s + last.r.len
      const incoming = along(last.r, last.rev ? 0 : last.r.len)[2] + (last.rev ? Math.PI : 0)
      let options = graph[id].filter(([, r]) => !r.oneway || r.from === id)
      if (options.length > 1) options = options.filter(([, r]) => r !== last.r)
      // Keep through traffic out of tiny turning heads when a continuing
      // road exists. Vehicles spawned in a cul-de-sac can still drive out.
      if (options.length > 1 && !last.r.circle) {
        const through = options.filter(
          ([n, r]) => n !== (last.rev ? last.r.to : last.r.from) && (r.len >= 30 || graph[n].length > 1),
        )
        if (through.length) options = through
      }
      const pass = last.r.circle && passes.at(-1)
      if (pass && pass.island === last.r.island) {
        const planned = options.filter(([, r]) => (last.r === pass.last ? r === pass.out : r.circle))
        if (planned.length) options = planned
      }
      let best,
        score = -Infinity
      for (const [, r] of options) {
        const rev = r.from !== id
        const turn = wrap(along(r, rev ? r.len : 0)[2] + (rev ? Math.PI : 0) - incoming)
        const weight =
          (last.r.mainline && r.mainline ? 0.72 : 0) +
          (arterial(last.r) && last.r.ref && r.ref === last.r.ref ? 0.9 : 0) +
          random() * 2 +
          Math.cos(turn) +
          (r.ring && last.r.ring ? 0.65 : 0)
        if (weight > score) {
          score = weight
          best = { r, rev, s: at, turn }
        }
      }
      if (best.r.circle && !last.r.circle) enter(best, last)
      const mini = last.r.minis?.has(id)
      nodes.push({
        mini,
        arm: last.r,
        entering: !last.r.circle && best.r.circle,
        circulating: !!last.r.circle,
        id,
        t: at,
        turn: best.turn,
        junction:
          graph[id].length > 2 &&
          !last.r.mainline &&
          !last.r.merge &&
          !(graph[id].length === 3 && (paired(last.r) || paired(best.r))),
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
    const centre = partAt(i)
    if (!centre.r.taper && partAt(i - 36) === centre && partAt(i + 36) === centre) {
      const r = centre.r
      return r.motor ? laneOffset(r, r.mainline ? Math.min(position(i), r.lanes - 1) : 0) : 0
    }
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
      while (passes.length && passes[0].exit < tail) passes.shift()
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
    // Plan the lane before caching the first sample of a long approach.
    const flare =
      r.oneway &&
      !r.circle &&
      !r.motor &&
      r.lanes > 1 &&
      r.len >= 50 &&
      part.s + r.len - i <= 64 &&
      graph[r.to].some(([, o]) => o.circle)
    if (flare) extend(i + 65)
    const pass = passes.length && roundAt(i, flare ? 64 : 35)
    // Short paired one-way arms share a node at the splitter tip.
    // Keep left there, including when a bus straddles both links.
    const mini = nodes.some((n) => n.mini && Math.abs(n.t - i) < 32)
    const split =
      r.oneway &&
      !r.circle &&
      r.len < 38 &&
      (pass?.approach?.r === r || passes.some((q) => q.out === r && i >= q.exit && i < q.exit + r.len))
    const [x, z] = along(
      r,
      s,
      r.motor
        ? offset(i)
        : paired(r)
          ? -Math.min(1.7, r.w - 0.95)
          : split && (r.lanes === 1 || r.w < 2.45)
            ? -r.w * 0.44
            : pass && r.oneway
              ? roundOffset(pass, r, i)
              : r.oneway
                ? r.ring
                  ? r.w * 0.46 * laneSide
                  : r.lanes >= 2 && r.w >= 3
                    ? -r.w * 0.45
                    : forkOffset(r, s)
                : mini || pass || passes.some((q) => i >= q.exit && i < q.exit + 26)
                  ? (rev ? 1 : -1) * r.w * 0.59
                  : leftTrack(r, rev),
    )
    const result = { x, z, lift: liftAt(r, s) }
    cache.set(i, result)
    return result
  }
  // The mapped lanes meet at a point where streets join at right angles.
  // Round those corners off over a longer stretch so vehicles take a
  // drivable radius instead of swinging about their centre.
  function reach(s) {
    let h = 6
    for (const n of nodes) {
      const d = Math.abs(n.t - s)
      if (d > 16 || n.mini || n.entering || n.circulating || Math.abs(n.turn) < 0.9) continue
      h = Math.max(h, 6 + 5 * (1 - d / 16) * Math.min(1, (Math.abs(n.turn) - 0.9) / 0.6))
    }
    return h
  }
  function sample(s) {
    const i = Math.floor(s)
    extend(i + 40)
    const h = partAt(s).r.motor ? 6 : reach(s)
    let x = 0,
      z = 0,
      dx = 0,
      dz = 0,
      total = 0
    for (let j = i - Math.ceil(h) + 1; j <= i + Math.ceil(h); j++) {
      const w = Math.max(0, h - Math.abs(j - s))
      if (w) total += w
    }
    let q = raw(i - Math.ceil(h) + 1)
    for (let j = i - Math.ceil(h) + 1; j <= i + Math.ceil(h); j++) {
      const next = raw(j + 1),
        w = Math.max(0, h - Math.abs(j - s)) / total
      x += w * q.x
      z += w * q.z
      dx += w * (next.x - q.x)
      dz += w * (next.z - q.z)
      q = next
    }
    return { x, z, a: Math.atan2(dx, -dz), lift: sampleLift(s) }
  }
  // Body position comes from the two axle samples. The centre only needs
  // the deck elevation, so avoid recomputing its full smoothed path.
  function sampleLift(s) {
    const i = Math.floor(s)
    extend(i + 40)
    const lift = raw(i).lift
    return lift + (raw(i + 1).lift - lift) * (s - i)
  }
  function indicator(s) {
    if (s < change.end) return Math.sign(change.to - change.from)
    const pass = roundAt(s, 30)
    if (pass) return roundSignal(pass, s)
    if (passes.some((q) => s >= q.exit && s < q.exit + 5)) return 0
    const road = partAt(s).r
    if (road.merge && partAt(s + 130).r.mainline) return 1
    if (road.mainline && partAt(s + 130).r.slip) return -1
    return null
  }
  extend(70)
  return {
    sample,
    sampleLift,
    nodes,
    events,
    roundAt,
    length: 1e9,
    extend,
    planLane,
    position,
    indicator,
  }
}
