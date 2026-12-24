import { meterEntries, meterMinis, nodeDistance } from './roundabouts.js'
import { isBusRoad } from './bus-services.js'
import { foulsCrossing, gateBlocks, updateCrossings } from './railway.js'
import { restriction } from './control.js'
import { planRules, trafficRules } from './rules.js'
import { catchment, journey, leftTrack } from './flow.js'
import { graph, distance, along, wrap, P, shortest, spawn, matchRoad } from './map.js'
import { rng, clamp } from './art.js'

// Half-width, half-length and cruising speed in metres and seconds.
export const sizes = {
  car: [0.95, 2.16, 12.2],
  estate: [0.97, 2.4, 11.7],
  van: [1.06, 2.78, 11.6],
  lorry: [1.28, 4.04, 10.7],
  bus: [1.28, 5.25, 10.4],
  bike: [0.48, 1.13, 11.4],
}
// Expand each circuit through the real intervening OSM intersections.
const circuits = [
  'start rem school hub wood middle glade',
  'rem school robin care may mem',
  'dun robin care stret ave',
  'cross knight ave',
  'west cross ave stret loop',
  'mem mead 252730003 599551887',
  'rise bottom hub school robin',
  'loop north may care stret',
].map((path) => {
  const stops = path.split(' ')
  return stops.flatMap((id, i) => shortest(id, stops[(i + 1) % stops.length]).path.map((e) => e.from))
})
// Separating axes of both vehicles. x/z are the body centre and a is clockwise from north.
export function overlaps(a, b, pad = 0) {
  if (Math.abs((a.lift ?? 0) - (b.lift ?? 0)) > 3.8) return false
  const x = b.x - a.x,
    z = b.z - a.z
  if (x * x + z * z > ((a.d ?? 4.1) + (b.d ?? 4.1) + pad + 2) ** 2) return false
  const aw = a.w ?? 1.29,
    ad = a.d ?? 4.1,
    bw = b.w ?? 1.29,
    bd = b.d ?? 4.1
  const c = Math.abs(Math.cos(a.a - b.a)),
    s = Math.abs(Math.sin(a.a - b.a))
  for (const [h, w, d] of [
    [a.a, aw + bw * c + bd * s, ad + bd * c + bw * s],
    [b.a, bw + aw * c + ad * s, bd + ad * c + aw * s],
  ]) {
    const cos = Math.cos(h),
      sin = Math.sin(h)
    if (Math.abs(x * cos + z * sin) >= w + pad || Math.abs(x * sin - z * cos) >= d + pad) return false
  }
  return true
}
function lane(ids) {
  let length = 0
  const parts = ids.map((id, i) => {
    const [, r] = graph[id].find(
      ([k, r]) => k === ids[(i + 1) % ids.length] && (!r.oneway || r.from === id),
    )
    const s = length
    length += r.len
    return { id, r, s, rev: r.from !== id }
  })
  const raw = (d) => {
    const s = (d + length) % length
    const item = parts.find((p) => s < p.s + p.r.len) || parts.at(-1)
    const { r, rev } = item
    return along(
      r,
      rev ? r.len - (s - item.s) : s - item.s,
      r.oneway ? (r.ring ? r.w * 0.46 : 0) : leftTrack(r, rev),
    )
  }
  // Filter the two lane offsets at each corner, then reparameterise by the distance
  // actually travelled. The outside lane has a longer arc than the inside lane.
  const pts = []
  let total = 0
  for (let i = 0; i <= Math.ceil(length); i++) {
    const s = Math.min(i, length)
    let x = 0,
      z = 0
    for (let j = -7; j <= 7; j++) {
      const [u, v] = raw(s + j)
      x += (u * (8 - Math.abs(j))) / 64
      z += (v * (8 - Math.abs(j))) / 64
    }
    if (i) total += Math.hypot(x - pts.at(-1).x, z - pts.at(-1).z)
    pts.push({ x, z, t: total })
  }
  const lookup = []
  let j = 0
  for (let i = 0; i < total; i += 0.5) {
    while (pts[j + 1].t < i) j++
    const a = pts[j],
      b = pts[j + 1],
      f = (i - a.t) / (b.t - a.t)
    lookup.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f })
  }
  const n = lookup.length
  lookup.forEach((q, i) => {
    const before = lookup[(i + n - 4) % n],
      after = lookup[(i + 4) % n]
    q.a = Math.atan2(after.x - before.x, before.z - after.z)
  })
  const sample = (s) => {
    const u = (((s + total) % total) * n) / total,
      i = Math.floor(u),
      f = u - i,
      b = lookup[(i + 1) % n],
      a = lookup[i]
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, a: a.a + wrap(b.a - a.a) * f }
  }
  const events = []
  for (const { s, r, rev } of parts)
    planRules(events, r, rev, (d) => pts[Math.round(s + (rev ? r.len - d : d))].t)
  const nodes = parts.map(({ id, s }, i) => {
    const t = pts[Math.round(s)].t,
      turn = wrap(sample(t + 10).a - sample(t - 10).a)
    const road = parts[(i + parts.length - 1) % parts.length].r
    const side = graph[id].some(([, r]) => r.w > road.w)
    return {
      id,
      t,
      turn,
      mini: road.minis?.has(id),
      arm: road,
      priority: road.circle ? 6 : parts[i].r.circle ? 0 : (side ? 0 : 2) + (turn > 0.45 ? 0 : 1),
      junction: graph[id].length > 2,
    }
  })
  return { sample, length: total, nodes, events }
}

function ordinaryJunction(n) {
  return n?.junction && !n.mini && !n.entering && !n.circulating
}
function sameJunction(a, b) {
  // Two absent junction assignments do not identify a shared junction.
  return a.node?.id != null && a.node.id === b?.node?.id
}
function upcoming(c) {
  let best, next
  for (const node of c.lane.nodes) {
    const delta = ((node.t - c.s + c.length + 19) % c.length) - 19
    if (delta > 42 || delta < -c.d - 4) continue
    if (!best || delta < best.delta) best = { ...node, delta }
    if (delta > 0 && node.junction && (!next || delta < next.delta)) next = { ...node, delta }
  }
  // On short links the next give-way point may already be within
  // braking distance as the rear clears the previous junction.
  if (
    best &&
    (!best.junction || best.delta < -c.d) &&
    next?.delta < c.d + 18 &&
    !best.mini &&
    !best.entering &&
    !best.circulating &&
    ordinaryJunction(next)
  )
    return next
  return best
}
function yieldAt(c, near, p) {
  const m = c.node
  if (!m?.junction || m.delta < 4) return false
  if (m.priority === 6 || m.owner === undefined) return false
  const [x, z] = P[m.id],
    dx = x - p.x,
    dz = z - p.z
  const forward = dx * Math.sin(p.a) - dz * Math.cos(p.a),
    across = dx * Math.cos(p.a) + dz * Math.sin(p.a)
  if (
    m.delta >= c.d + 5 &&
    Math.abs((c.lift ?? 0) - (p.lift ?? 0)) < 3.8 &&
    Math.abs(across) < 7 &&
    forward >= -7 &&
    forward < Math.max(9, p.v * 2.8 + 7) &&
    (m.priority < 3 || (Math.abs(wrap(c.a - p.a)) > 1 && Math.abs(wrap(c.a - p.a)) < 2.7))
  )
    return true
  if (c.move?.lead === c) return false
  if (m.wait) return true
  const lead = near.find((b) => b.id === m.owner)
  // The booking protects a movement from conflicting arms. Followers
  // on the same green can use it while their own signal and exit allow.
  if (
    sameJunction(c, lead) &&
    m.arm &&
    m.arm === lead.node.arm &&
    lead.node.delta < m.delta &&
    !lead.node.wait &&
    c.lane.events.some(
      (e) =>
        e.kind === 'signal' &&
        !e.crossing &&
        (e.id === m.id || e.nodes?.has(m.id)) &&
        e.t <= m.t &&
        m.t - e.t < 35,
    )
  )
    return false
  if (
    sameJunction(c, lead) &&
    Math.abs(lead.node.turn) < 0.35 &&
    Math.abs(m.turn) < 0.35 &&
    Math.abs(wrap(c.a - lead.a)) > 2.75
  )
    return false
  return m.owner !== c.id
}
function reserve(cars, owners, clock) {
  const groups = new Map()
  for (const c of cars) {
    const n = c.node
    if (!ordinaryJunction(n)) continue
    if (!groups.has(n.id)) groups.set(n.id, [])
    groups.get(n.id).push(c)
  }
  for (const [id, group] of groups) {
    // A vehicle held by a give-way line or red signal must not reserve
    // the junction against the very approach it is waiting to clear.
    const eligible = group.filter(
      (c) => c.node.delta < c.d + 4 || c.rules.stop > Math.max(1, c.node.delta - c.d),
    )
    if (!eligible.length) {
      owners.delete(id)
      continue
    }
    let owner =
      eligible.filter((c) => c.node.delta < c.d + 4).sort((a, b) => a.node.delta - b.node.delta)[0] ??
      eligible.find((c) => c.id === owners.get(id) && c.node.delta < 14 + c.d)
    if (!owner) {
      // Only the lead vehicle on each approach competes. Age prevents starvation.
      const lead = eligible.filter(
        (c) =>
          !group.some((b) => c !== b && b.node.delta < c.node.delta && Math.abs(wrap(b.a - c.a)) < 0.44),
      )
      function score(c) {
        const n = c.node
        return n.delta < 5 + c.d
          ? -100 + n.delta
          : Math.max(0, n.delta - 12 - c.d) / Math.max(3, c.v) -
              0.66 * n.priority -
              0.17 * (clock - c.arrival)
      }
      owner = lead.sort((a, b) => score(a) - score(b))[0] || eligible[0]
    }
    owners.set(id, owner.id)
    for (const c of group) c.node.owner = owner.id
  }
  // Book short connecting links atomically. Two drivers can each own
  // their first junction yet need the other one's exit to complete a turn.
  const booked = new Set()
  const contenders = cars.filter(
    (c) => ordinaryJunction(c.node) && c.node.owner === c.id && c.node.delta < c.d + 25,
  )
  const rank = (c) => c.node.delta - c.d - Math.min(12, (clock - c.arrival) * 0.5)
  contenders.sort((a, b) => rank(a) - rank(b) || a.id - b.id)
  for (const c of contenders) {
    const m = c.node
    const links = [m.id]
    for (const n of c.lane.nodes) {
      const d = nodeDistance(c, n)
      if (ordinaryJunction(n) && d > m.delta + 0.01 && d < m.delta + 23) links.push(n.id)
    }
    if (m.delta > c.d + 4 && links.some((id) => booked.has(id))) m.wait = true
    else for (const id of links) booked.add(id)
  }
}
// Visibility changes cruising speed immediately. Residual water keeps braking
// distances and following gaps longer as the road dries.
function drivingConditions({ wet = 0, rain = 0, fog = 0 } = {}) {
  const visibilityLoss = Math.max(0.23 * rain, 0.4 * clamp((fog - 0.15) / 0.85, 0, 1))
  return {
    pace: 1 - visibilityLoss - 0.08 * wet,
    grip: 1 - 0.35 * wet,
    extraGap: 2 * wet + 5 * visibilityLoss,
  }
}
// At walking pace a long body can need a few inches more clearance on
// the outside of a bend. Move towards the nearside and blend back only
// once the tail has passed. Never displace the vehicle on the spot.
function poseAt(c, d) {
  // Only the fixed circuits wrap. Journeys are open-ended.
  const at = (t) => (c.length < 1e8 ? (t + c.length) % c.length : t),
    s = c.s + d,
    q = c.lane.sampleLift ? { lift: c.lane.sampleLift(s % c.length) } : c.lane.sample(s % c.length)
  // Both axles follow the lane and the body lies along the line between
  // them. Heading from the tangent at the centre alone pivots the whole
  // body about its roof at a tight right-angle turn.
  const axle = c.d * 0.58,
    rear = c.lane.sample(at(s - axle)),
    front = c.lane.sample(at(s + axle))
  q.x = (rear.x + front.x) / 2
  q.z = (rear.z + front.z) / 2
  q.a = Math.atan2(front.x - rear.x, rear.z - front.z)
  const shift = c.edge ?? 0
  if (shift) {
    q.x -= shift * Math.cos(q.a)
    q.z -= shift * Math.sin(q.a)
  }
  return { ...q, w: c.w, d: c.d }
}
function squeeze(c, clock) {
  if (
    c.slow != null &&
    (c.prompted || clock - c.slow > 5) &&
    !c.rules.road?.oneway &&
    c.near.some((b) => {
      if (b.v > 0.4 || Math.cos(b.a - c.a) > -0.1) return false
      const side = (b.x - c.x) * Math.cos(c.a) + (b.z - c.z) * Math.sin(c.a)
      return side > 1 && (overlaps(c, b, 0.5) || overlaps(poseAt(c, 1), b, 0.35))
    })
  ) {
    c.edgeUntil = c.s + 2 * c.d + 4
    // A pinch that persists, typically two long bodies meeting on a bend,
    // needs a little more room than the ordinary walking-pace allowance.
    c.edgeWant = clock - c.slow > 14 ? 0.6 : 0.28
  }
}

// A bus can need space beyond its own junction, including part of the
// next approach. Only negotiate after a standstill. Check the whole turn
// against stationary bodies before asking anyone to make room.
function negotiate(cars, clock, p, people) {
  const waiting = []
  for (const c of cars) {
    if (c.idle) continue
    if (c.v > 3 || c.rules.road?.motor || c.node?.circulating || c.node?.mini || c.node?.entering)
      c.slow = null
    else {
      c.slow ??= clock
      if (c.v < 0.3) squeeze(c, clock)
    }
    if (
      c.move &&
      (clock > c.move.until ||
        c.move.lead.lane !== c.move.route ||
        c.move.lead.idle ||
        c.move.lead.s >= c.move.end)
    ) {
      if (c.move.lead === c && clock > c.move.until) c.retry = clock + 5
      c.move = null
    }
    if (
      c.v > 0.15 ||
      c.move ||
      c.rules.road?.motor ||
      c.node?.circulating ||
      c.node?.entering ||
      c.node?.mini
    ) {
      c.still = null
      continue
    }
    c.still ??= clock

    if ((c.prompted || clock - c.still > 1.6) && clock >= (c.retry ?? 0)) waiting.push(c)
  }
  if (!waiting.length) return
  const outside = [p, ...people]
  if (p.trailer) outside.push(p.trailer)
  const pose = poseAt
  // Prefer the driver already in the junction. Never move a queue
  // through a red light, a closed crossing or an occupied exit.
  const score = (c) => (c.node?.owner === c.id ? -40 : 0) + (c.node?.delta ?? 20)
  waiting.sort((a, b) => score(a) - score(b) || a.id - b.id)
  for (const c of waiting) {
    if (c.move) continue
    c.retry = clock + 1
    const peers = c.near.filter((b) => !b.idle && Math.hypot(b.x - c.x, b.z - c.z) < 23)
    if (c.near.some((b) => !b.idle && (b.move || (b.v > 0.25 && Math.hypot(c.x - b.x, c.z - b.z) < 30))))
      continue
    if (!peers.some((b) => b.still != null && clock - b.still > 1)) continue
    // At a staggered junction clearing the first conflict can be a
    // prerequisite for the second. Try a shorter manoeuvre in that case.
    // A long enough first attempt to carry a long body through a turn.
    for (const span of [20 + c.d, 6, 3]) {
      if (span < 9 + c.d && !c.prompted && clock - c.still < 6) break
      const path = []
      const reach = Math.min(span, c.rules.stop)
      if (reach < 2) continue
      for (let d = 0.03; d <= reach; d += 0.2) path.push(pose(c, d))
      const fouls = (b) => path.some((q) => overlaps(q, b, 0.111))
      if (outside.some(fouls)) continue
      const retreats = new Map()
      const swept = []
      const clear = peers.every((b) => {
        if (!fouls(b)) return true
        if (
          b.still == null ||
          clock - b.still < 1 ||
          (Math.cos(c.a - b.a) > 0.8 && (b.x - c.x) * Math.sin(c.a) - (b.z - c.z) * Math.cos(c.a) > 0) ||
          foulsCrossing(b, b.d + 1) ||
          // Never push a driver that is already leaving back into the
          // junction this one is waiting to enter. That only trades places.
          (sameJunction(c, b) && b.node.delta < -b.d && c.node.delta > 0)
        )
          return false
        // Back along already travelled road only, with room behind. A
        // neighbour already alongside only needs the physical clearance.
        const alongside = new Set(b.near.filter((o) => overlaps(b, o, 0.45)))
        for (let d = 0.4; d <= Math.min(12, b.s); d += 0.4) {
          const q = pose(b, -d)
          if (
            b.lane.events?.some(
              (e) =>
                ['signal', 'barrier', 'stop'].includes(e.kind) &&
                nodeDistance(b, e) > -d - b.d - 1 &&
                nodeDistance(b, e) < 0,
            )
          )
            return false
          if (
            swept.some((o) => overlaps(q, o, 0.16)) ||
            outside.some((o) => overlaps(q, o, 0.65)) ||
            b.near.some((o) => overlaps(q, o, o === c || alongside.has(o) ? 0.11 : 0.2))
          )
            return false
          if (!fouls(q)) {
            for (let i = 0.4; i <= d; i += 0.4) swept.push(pose(b, -i))
            retreats.set(b, d)
            return true
          }
        }
        return false
      })
      if (!clear) continue
      const move = {
        lead: c,
        route: c.lane,
        end: c.s + reach - 0.1,
        until: clock + 9 + Math.max(0, ...retreats.values()),
      }
      c.back = 0
      c.move = move
      for (const b of peers)
        if (
          b.still != null &&
          (retreats.has(b) || path.some((q) => overlaps(q, b, 1.9)) || sameJunction(c, b))
        ) {
          b.move = move
          b.back = retreats.get(b) ?? 0
        }
      break
    }
  }
}

function behind(c, b) {
  return (b.x - c.x) * Math.sin(c.a) - (b.z - c.z) * Math.cos(c.a) < -c.d
}
function safeSpeed(c, near, p, people, conditions) {
  const { pace, grip, extraGap } = conditions
  const road = c.rules.road
  const motorway = road?.motor
  let target =
    (road?.mainline ? c.desired : road?.slip ? (road.merge ? 22 : 16) : c.max) *
    pace *
    Math.max(0.65, 1 - Math.max(0, c.grade ?? 0) * (c.type === 'lorry' || c.type === 'bus' ? 3 : 1))
  const node = c.node
  if (node && Math.abs(node.turn) > 0.4) {
    const turnSpeed = Math.max(3.6, 7 - Math.abs(node.turn) * 1.65) * Math.sqrt(pace)
    target = Math.min(target, Math.sqrt(turnSpeed ** 2 + 5 * grip * Math.max(0, node.delta - 6)))
  }
  target = Math.min(target, c.rules.cap)
  let clearance = c.rules.stop
  if (yieldAt(c, near, p)) {
    clearance = Math.min(clearance, Math.max(0, node.delta - c.d - 12))
    // A late conflict can appear inside the normal braking buffer.
    // Keep the losing approach outside the turn until the winner clears.
    c.rules.stop = Math.min(c.rules.stop, Math.max(0, node.delta - c.d - 9))
  }
  let obstacles = [p, ...near, ...people]
  if (p.trailer) obstacles.push(p.trailer)
  if (motorway) {
    // Look ahead for slip bends and avoid treating a moving convoy as
    // stationary obstacles. Test lateral conflicts on the planned path.
    for (const d of [35, 75, 125, 185]) {
      const a = c.lane.sample(c.s + d - 14),
        b = c.lane.sample(c.s + d + 14)
      const curvature = Math.abs(wrap(b.a - a.a)) / 28
      if (curvature > 0.002)
        target = Math.min(target, Math.sqrt((2.15 * grip) / curvature + 4 * grip * Math.max(0, d - 28)))
    }
    obstacles = obstacles.filter((b) => {
      if (b.walker) return true
      if (Math.abs((b.lift ?? 0) - (c.lift ?? 0)) > 3.8) return false
      const dx = b.x - c.x,
        dz = b.z - c.z
      const along = dx * Math.sin(c.a) - dz * Math.cos(c.a)
      if (road.merge && !b.rules?.road?.slip && Math.cos(b.a - c.a) > 0.75) {
        const distance =
          c.lane.events.find((e) => e.kind === 'limit' && e.t > c.s && e.r.mainline)?.t - c.s
        const conflict = distance - road.taper * 0.67
        const arrival = Math.max(0, conflict) / Math.max(9, c.v)
        const separation = along + arrival * (b.v - c.v)
        if (
          conflict > 0 &&
          conflict < 125 &&
          Math.abs(separation) < Math.max(17, b.v * 1.4) &&
          along > -80 &&
          Math.abs(dx * Math.cos(c.a) + dz * Math.sin(c.a)) < 19
        )
          clearance = Math.min(clearance, Math.max(0, conflict - c.d - 12))
      }
      if (along <= 0 || along > 165 || Math.cos(b.a - c.a) < 0.93) return true
      const q = c.lane.sample(c.s + along)
      if (Math.hypot(q.x - b.x, q.z - b.z) > 2.75) return true
      const free = Math.max(0, along - c.d - (b.d ?? 4) - 3 - extraGap)
      target = Math.min(
        target,
        Math.sqrt(Math.max(0, b.v) ** 2 + 6 * grip * free),
        Math.max(0, b.v + (free - c.v * (1.8 + extraGap * 0.2)) * 0.45),
      )
      return false
    })
  }
  // Test the whole swept path including changes in heading, rather than just a forward ray.
  const horizon = 8 + extraGap + c.v * 1.25 + (c.v * c.v) / (8 * grip)
  // Only bodies that can reach the swept path during the prediction
  // window need expensive lane and overlap sampling. Include a generous
  // allowance for vehicle lengths, lane changes and curved paths.
  const candidates = []
  for (const b of obstacles) {
    // An impact can leave the bumpers inside the usual planning margin.
    // Let the front vehicle move off, still checking actual body clearance.
    if (c.pullClear > 0 && !b.walker && behind(c, b)) continue
    const predicts = motorway || b === p || b.walker
    const speed = predicts ? (b.v ?? 0) : 0
    const reach = horizon + 2.2 * Math.abs(speed) + c.d + (b.d ?? 4.1) + 24
    if ((b.x - c.x) ** 2 + (b.z - c.z) ** 2 > reach ** 2) continue
    // Follow a moving leader along our lane instead of repeatedly
    // braking for the space it occupied at the last decision. Keep
    // cross traffic, pedestrians and the free-steering player in the
    // swept-path check. The per-frame body check still applies to all.
    if (
      !motorway &&
      b.lane &&
      b.v > 0.2 &&
      !b.shunt &&
      !b.move &&
      Math.abs((c.lift ?? 0) - (b.lift ?? 0)) < 3.8
    ) {
      const dx = b.x - c.x,
        dz = b.z - c.z
      const along = dx * Math.sin(c.a) - dz * Math.cos(c.a)
      const distance = Math.hypot(dx, dz)
      if (distance < Math.min(38, horizon + c.d + b.d)) {
        // On tight turns the straight-line chord can undershoot the
        // leader by several metres. Align both plans at their common
        // junction and measure progress around the corner.
        const turn =
          node?.arm &&
          ordinaryJunction(node) &&
          Math.abs(node.turn) > 0.4 &&
          b.lane.nodes.find(
            (n) =>
              n.id === node.id &&
              n.arm === node.arm &&
              Math.abs(n.turn - node.turn) < 0.1 &&
              Math.abs(nodeDistance(b, n)) < 28,
          )
        const offset = turn ? node.delta - nodeDistance(b, turn) : distance
        const q = (turn || along > c.d) && c.lane.sample(c.s + offset)
        if (q && offset > c.d && Math.hypot(q.x - b.x, q.z - b.z) < 1.45 && Math.cos(q.a - b.a) > 0.94) {
          const free = distance - c.d - b.d - 1.65 - extraGap
          // Use path distance for pacing and physical separation for braking.
          const progress = turn ? Math.max(0, Math.min(2.5, offset - distance)) : 0
          const headway = (c.d > 3 ? 1.55 : 1.2) + extraGap * 0.2
          target = Math.min(
            target,
            Math.sqrt(Math.max(0, b.v * b.v + 7 * grip * free)),
            Math.max(0, b.v + (free + progress - headway * c.v) * 0.65),
          )
          continue
        }
      }
    }
    // An admitted vehicle can pull away from a stationary neighbour
    // alongside or behind it at a shared entrance. Check the whole path at the hard
    // clearance so the front can't cut across an occupied lane.
    const pullingAway =
      c.node?.entering &&
      b.node?.entering &&
      sameJunction(c, b) &&
      b.lane &&
      b.v < 0.2 &&
      c.v < 2.5 &&
      Math.cos(c.a - b.a) > 0.8 &&
      (b.x - c.x) * Math.sin(c.a) - (b.z - c.z) * Math.cos(c.a) < 0
    candidates.push({
      pullingAway,
      b,
      predicts,
      vx: Math.sin(b.a) * speed,
      vz: -Math.cos(b.a) * speed,
      future: { a: b.a, w: b.w, d: b.d, lift: b.lift },
    })
  }
  if (candidates.length)
    for (let d = 0; d < Math.min(clearance + 2 + extraGap, horizon); d += 1.15) {
      const q = poseAt(c, d)
      const t = clamp(d / Math.max(3, c.v), 0, 2.2)
      for (const { b, predicts, vx, vz, future, pullingAway } of candidates) {
        // Opposing traffic passing a long vehicle at a narrow exit can
        // creep past with less side clearance. Keep the hard body check.
        const passing = b.lane && Math.cos(q.a - b.a) < -0.8 && c.v < 3 && b.v < 3
        const tight = pullingAway || (c.move?.lead === c && b.move === c.move && b.v < 0.4 && c.v < 2.5)
        // A prompted driver may creep past a stationary neighbour, or
        // away from a bumper close behind. Keep the normal forward gap,
        // pedestrian checks, predicted conflicts and hard body clearance.
        const edging =
          c.prompted &&
          !b.walker &&
          Math.abs(b.v ?? 0) < 0.15 &&
          (behind(c, b) ||
            (b.lane && Math.abs((b.x - c.x) * Math.cos(c.a) + (b.z - c.z) * Math.sin(c.a)) > c.w + b.w))
        if (edging && overlaps(q, b, 0.38)) target = Math.min(target, 1.5)
        const gap = b.walker ? 0.52 : tight ? 0.11 : edging ? 0.16 : passing ? 0.14 : 0.38
        if (overlaps(q, b, gap)) {
          clearance = Math.min(clearance, Math.max(0, d - (tight ? 0.65 : 1.8 + extraGap)))
          break
        }
        if (predicts) {
          future.x = b.x + vx * t
          future.z = b.z + vz * t
          if (overlaps(q, future, gap)) clearance = Math.min(clearance, Math.max(0, d - 2.25 - extraGap))
        }
      }
    }
  if (c.move) {
    const ready = c.move.lead === c && !near.some((b) => b.move === c.move && b.back > 0)
    target = ready ? Math.min(target, 2.35) : 0
  }
  return Math.min(target, Math.sqrt(7 * grip * clearance))
}

// Speed targets update less often than the physics. Ignore tiny tracking
// corrections and bridge the gaps between successive braking commands.
export function updateStopLamps(c, dt, speed, blocked) {
  const braking = blocked || speed < 0.15 || (c.v - speed > 0.6 * dt && c.v - c.target > 0.2)
  c.brakeHold = braking ? 0.38 : Math.max(0, (c.brakeHold ?? 0) - dt)
  c.braking = c.brakeHold > 0
  const level = c.brakeLevel ?? 0
  c.brakeLevel = level + ((c.braking ? 1 : 0) - level) * (1 - Math.exp(-dt * (c.braking ? 30 : 9)))
}

// Approximate running masses in tonnes, including occupants and cargo.
const trafficMass = { bike: 0.32, car: 1.35, estate: 1.75, van: 2.8, lorry: 13, bus: 15 }
const massOf = (c) => trafficMass[c.type] ?? trafficMass.car

// Inelastic collision with a small rebound. Split the normal impulse by
// mass, retaining the signed motion separately from the AI's forward speed.
export function shunt(c, mass, { nx, nz, closing }) {
  if (!c.lane || closing < 0.1) return closing
  const impulse = (1.08 * closing * mass * massOf(c)) / (mass + massOf(c))
  const kick = impulse / massOf(c)
  const sin = Math.sin(c.a),
    cos = Math.cos(c.a)
  const v = (c.shunt?.v ?? c.v) + kick * (nx * sin - nz * cos)
  const side = (c.shunt?.side ?? 0) + kick * (nx * cos + nz * sin)
  // A small tap at cruising speed should only shed the added speed.
  const resume = kick < 4 && v > 0 ? Math.min(v, c.shunt?.resume ?? c.v) : 0
  c.shunt = { v, side, resume, hold: Math.min(1.8, kick * 0.1) }
  c.v = Math.max(0, v)
  c.move = null
  c.back = 0
  return impulse / mass
}

function slideTraffic(c, dt, grip, cars, p, people, world) {
  const motion = c.shunt
  const brake = (v, rate) => Math.sign(v) * Math.max(0, Math.abs(v) - rate * grip * dt)
  // Sample short steps even if the caller is running at a low frame rate.
  const steps = Math.max(1, Math.ceil((Math.hypot(motion.v, motion.side) * dt) / 0.35))
  for (let i = 0; i < steps && (motion.v || motion.side); i++) {
    const travel = (motion.v * dt) / steps
    const edge = c.edge ?? 0
    const offset = clamp(edge - (motion.side * dt) / steps, -1.25, 1.25)
    const q = poseAt(c, travel)
    q.x -= (offset - edge) * Math.cos(q.a)
    q.z -= (offset - edge) * Math.sin(q.a)
    // Physical obstructions still apply even if momentum carries us over a stop line.
    if (
      overlaps(q, p) ||
      (p.trailer && overlaps(q, p.trailer)) ||
      people.some((b) => overlaps(q, b, 0.18)) ||
      gateBlocks(q.x, q.z, c.x, c.z) ||
      world?.obstaclesAt?.(q.x, q.z).some((b) => overlaps(q, { ...b, a: Math.atan2(b.s, b.c) }))
    ) {
      motion.v = motion.side = 0
      break
    }
    const next = cars.find((b) => b !== c && !b.idle && overlaps(q, b))
    if (next) {
      // Pass a rear-end shunt down a queue without stepping into the next car.
      const sign = Math.sign(motion.v)
      const nx = sign * Math.sin(c.a),
        nz = -sign * Math.cos(c.a)
      const ahead = (next.x - c.x) * nx + (next.z - c.z) * nz
      const closing =
        Math.abs(motion.v) - (next.shunt?.v ?? next.v) * (nx * Math.sin(next.a) - nz * Math.cos(next.a))
      if (ahead > c.d && closing > 0.2) {
        const lost = shunt(next, massOf(c), { nx, nz, closing })
        motion.v = sign * Math.max(0, Math.abs(motion.v) - lost)
      } else motion.v = 0
      motion.side = 0
      break
    }
    Object.assign(c, q)
    c.edge = offset
    c.s = c.length < 1e8 ? (c.s + travel + c.length) % c.length : c.s + travel
    if (Math.abs(offset) >= 1.25) motion.side = 0
  }
  motion.v = brake(motion.v, 6.8)
  motion.side = brake(motion.side, 9)
  updateStopLamps(c, dt, Math.abs(motion.v), true)
  c.v = Math.max(0, motion.v)
  c.blink = 0
  if (!motion.side && Math.abs(motion.v) <= motion.resume && (motion.v || (motion.hold -= dt) <= 0)) {
    c.shunt = null
    c.pullClear = 1.5
  }
}

export function createTraffic(terrain, hornRandom = Math.random) {
  const cars = [],
    random = rng(321),
    driverRandom = rng(84721),
    types = [
      'car',
      'van',
      'car',
      'bike',
      'estate',
      'lorry',
      'car',
      'bus',
      'estate',
      'bike',
      'van',
      'car',
    ]
  // Most drivers anticipate green by a fraction of a second. Give each
  // driver a stable reaction time, rerolled when the vehicle is recycled.
  function amberDelay() {
    const reaction = driverRandom()
    return reaction < 0.15 ? null : 0.05 + ((reaction - 0.15) / 0.85) * 0.85
  }
  for (const path of circuits)
    for (const rev of [false, true]) {
      const ids = path.slice(),
        track = lane(rev ? ids.reverse() : ids)
      const n = Math.ceil(track.length / 225)
      for (let i = 0; i < n; i++) {
        const id = cars.length
        let type = types[id % types.length]
        let s = ((i + 0.2 + 0.43 * random()) * track.length) / n
        // A van ahead and oncoming bus at the opening stretch of St James Lane.
        if (path === circuits[0] && i === 1 && !rev) {
          s = 62
          type = 'van'
        }
        if (path === circuits[0] && i === n - 1 && rev) {
          s = track.nodes.find((n) => n.id === 'start').t - 41
          type = 'bus'
        }
        const [w, d, speed] = sizes[type]
        const c = {
          id,
          type,
          w,
          d,
          s,
          v: 7,
          desired:
            { car: 31, estate: 30, van: 28, lorry: 25, bus: 24, bike: 30 }[type] - (id % 5) * 0.52,
          max: speed - random() * 1.4,
          amberDelay: amberDelay(),
          lane: track,
          length: track.length,
          arrival: 0,
        }
        for (let j = 0; j < 12; j++) {
          Object.assign(c, track.sample(c.s))
          if (
            !cars.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < 13) &&
            Math.hypot(c.x - spawn[0], c.z - spawn[1]) > 23
          )
            break
          c.s = (c.s + 21) % track.length
        }
        if (!cars.some((b) => overlaps(c, b, 4)) && Math.hypot(c.x - spawn[0], c.z - spawn[1]) > 23)
          cars.push(c)
      }
    }
  // Spread marked patrols through the recycled traffic pool.
  cars
    .filter((c) => c.type === 'car')
    .forEach((c, i) => {
      c.police = i % 12 === 5
    })
  let replenish = 0,
    area,
    origin,
    minute = -1
  function retire(c, releaseRoute = true) {
    if (c === follower) follower = undefined
    c.complaint = null
    c.horn = null
    c.prompted = false
    c.shunt = null
    c.pullClear = 0
    c.idle = true
    c.x = -1000 - 30 * c.id
    c.z = -1000
    c.v = c.target = 0
    c.node = c.miniNode = c.move = c.rules = c.visualPose = null
    c.near = []
    c.back = 0
    c.slow = c.mark = c.still = c.stoppedAt = null
    if (releaseRoute) c.lane = null
    c.updateBus?.(c)
  }
  function populate(p, minutes, initial) {
    const here = [p.x, p.z]
    if (!origin || distance(here, origin) > 36 || Math.abs(minutes - minute) > 8) {
      const road = matchRoad(p.x, p.z, p.a, p.lift)
      area = catchment(p, minutes, road.outside ? null : road.r)
      origin = here
      minute = minutes
    }
    const dist = (c) => Math.hypot(c.x - p.x, c.z - p.z)
    const local = cars.filter((c) => !c.idle && dist(c) < 370)
    const onCorridor = (c) => area.corridor(c.rules?.road ?? c.seedRoad)
    const through = local.filter(onCorridor).length
    // The regional pool also contains local streets. Reserve a reasonable
    // share for the A/B road the player is driving, so those cars cannot
    // exhaust the population budget and leave a busy corridor empty.
    const corridorTarget = Math.min(30, Math.ceil(area.corridorTotal * 0.85))
    const target = Math.min(
      cars.length - 3,
      Math.max(
        Math.ceil(88 * (1 - Math.exp(-area.total / 145))),
        corridorTarget + Math.min(18, Math.ceil((area.total - area.corridorTotal) * 0.45)),
      ),
    )
    const needCorridor = through < corridorTarget
    let replacement
    // Retire traffic at the edge of the view, never in front of the cab.
    if (local.length > target || (local.length >= target && needCorridor)) {
      const edge = local.filter((c) => dist(c) > 245 && (!onCorridor(c) || through > corridorTarget))
      const leave =
        edge.find((c) => (c.x - p.x) * Math.sin(c.a) - (c.z - p.z) * Math.cos(c.a) > 0) ?? edge[0]
      if (!needCorridor) {
        if (leave) retire(leave)
        return
      }
      if (!leave && local.length >= target + 3) return
      // Keep the side-road vehicle until a replacement can actually be
      // placed on the corridor, which may be impossible at a junction.
      replacement = leave
    }
    if ((local.length === target && !needCorridor) || !area.choices.length) return
    // Reuse parked pool entries first so traffic approaching from just
    // outside the catchment remains on its way into view.
    const idle = cars.filter((c) => c.idle)
    const far = idle.length ? idle : cars.filter((c) => dist(c) > 400)
    if (!far.length && replacement) far.push(replacement)
    if (!far.length) return
    for (let n = 0; n < 18; n++) {
      const prefer = needCorridor && n < 14
      const u = random() * (prefer ? area.corridorTotal : area.total)
      const { r, lo, hi } = (prefer ? area.corridorChoices : area.choices).find((o) => o.total >= u)
      if (replacement && !area.corridor(r)) continue
      const s = lo + (hi - lo) * random()
      const pos = along(r, s)
      const d = distance(pos, here)
      if (d < (initial ? 45 : 232) || d > 370) continue
      // Bias traffic at the far perimeter towards the visible area.
      const away = (p.x - pos[0]) * Math.sin(pos[2]) - (p.z - pos[1]) * Math.cos(pos[2]) < 0
      if (!initial && r.mainline && away && random() < 0.55) continue
      const rev = !r.oneway && (initial ? random() < 0.5 : random() < (away ? 0.75 : 0.25))
      const lane = journey(r, s, rev, random)
      const q = lane.sample(0)
      if (foulsCrossing(q, 6) || (p.trailer && overlaps(q, p.trailer, 5))) continue
      if (
        cars.some((c) => Math.hypot(q.x - c.x, q.z - c.z) < 17 && Math.abs(q.lift - (c.lift ?? 0)) < 4)
      )
        continue
      let c = far[Math.floor(random() * far.length)]
      // Favour mapped corridors while still serving places with sparse route data.
      if (c.type === 'bus' && (r.motor || (!isBusRoad(r) && random() < 0.64))) {
        c = far.find((v) => v.type !== 'bus')
        if (!c) continue
      }
      if (replacement) retire(replacement)
      if (!c.idle) retire(c)
      Object.assign(c, q, {
        amberDelay: amberDelay(),
        slow: null,
        edge: 0,
        edgeUntil: 0,
        edgeWant: 0.28,
        mark: null,
        move: null,
        still: null,
        retry: 0,
        flashUntil: 0,
        brakeHold: 0,
        brakeLevel: 0,
        braking: false,
        idle: false,
        s: 0,
        v: r.mainline ? Math.min(c.desired * 0.85, (restriction(r, s)?.limit ?? r.limits[0]) * 0.43) : 5,
        length: lane.length,
        lane,
        seedRoad: r,
        rules: null,
        node: null,
      })
      break
    }
  }
  // Last resort for a gridlock negotiation cannot untangle, such as long
  // vehicles interlocked on a bend. Once the player is well away, quietly
  // retire anything that has made no progress for 90 seconds. Signals and
  // level crossings can legitimately hold traffic for that long.
  function stranded(c, p) {
    if (c.mark == null || Math.abs(c.s - c.mark) > 3) {
      c.mark = c.s
      c.markAt = clock
      return false
    }
    return (
      clock - c.markAt > 90 &&
      Math.hypot(c.x - p.x, c.z - p.z) > 200 &&
      !c.lane.events.some(
        (e) => (e.kind === 'signal' || e.kind === 'barrier') && e.t > c.s && e.t - c.s < 50,
      )
    )
  }
  const owners = new Map(),
    claims = new Set()
  let clock = 0,
    think = 0
  // Only the nearest driver in our path hears this as a personal cue.
  // One decision per stop, including refusals. Repeated toots can't reroll it.
  function honk(p) {
    let first,
      gap = 18
    for (const c of cars) {
      if (c.idle || Math.abs((c.lift ?? 0) - (p.lift ?? 0)) > 3.8) continue
      const dx = c.x - p.x,
        dz = c.z - p.z
      const ahead = dx * Math.sin(p.a) - dz * Math.cos(p.a)
      const side = dx * Math.cos(p.a) + dz * Math.sin(p.a)
      const distance = ahead - (p.d ?? 4.1) - c.d
      if (ahead > 0 && distance < gap && Math.abs(side) < 1.65) {
        first = c
        gap = distance
      }
    }
    prompt(first, p)
  }
  function prompt(first, sender) {
    if (
      !first ||
      first.horn ||
      first.shunt ||
      first.move ||
      first.v > 0.15 ||
      Math.cos(first.a - sender.a) < 0.72
    )
      return
    first.horn = {
      at: hornRandom() < 0.6 ? clock + 0.3 + hornRandom() * 0.95 : Infinity,
      s: first.s,
    }
  }
  // Only the immediate follower can complain. Measure from the trailer
  // when coupled, but check the road beyond the tractor for a real queue.
  let follower,
    due,
    quietUntil = 0,
    trafficQuietUntil = 0
  function waitingBehind(active, p, people, player) {
    const rear = p.trailer?.coupled ? p.trailer : p
    let next,
      nearest = 9
    if (Math.abs(p.v) < 0.25) {
      const sin = Math.sin(rear.a),
        cos = Math.cos(rear.a)
      for (const c of active) {
        if (c.idle || Math.abs((c.lift ?? 0) - (rear.lift ?? 0)) > 3.8) continue
        const dx = rear.x - c.x,
          dz = rear.z - c.z
        const gap = dx * sin - dz * cos - (rear.d ?? 4.1) - c.d
        if (gap >= -0.3 && gap < nearest && Math.abs(dx * cos + dz * sin) < 1.65) {
          next = c
          nearest = gap
        }
      }
    }
    const c = next
    if (c) {
      const front = (p.x - c.x) * Math.sin(c.a) - (p.z - c.z) * Math.cos(c.a) + (p.d ?? 4.1) - c.d
      // The follower's lane plan already includes signals, yield conflicts,
      // blocked exits and railway gates. Don't count time spent waiting for them.
      if (
        c.shunt ||
        c.move ||
        c.v > 0.25 ||
        c.target > 0.25 ||
        Math.cos(c.a - rear.a) < 0.8 ||
        c.rules.stop < front + 6
      )
        next = null
      else {
        const reach = (p.d ?? 4.1) + 5
        const space = {
          x: p.x + reach * Math.sin(p.a),
          z: p.z - reach * Math.cos(p.a),
          a: p.a,
          d: 5,
          w: 1.25,
          lift: p.lift,
        }
        if (
          c.near.some((b) => b !== p && !b.idle && overlaps(space, b, 0.3)) ||
          (player !== p &&
            (overlaps(space, player, 0.3) ||
              (player.trailer && overlaps(space, player.trailer, 0.3)))) ||
          people.some((b) => overlaps(space, b, 0.6)) ||
          (p.trailer && !p.trailer.coupled && overlaps(space, p.trailer, 0.3))
        )
          next = null
      }
    }
    return next
  }
  function impatientDriver(active, p, people) {
    const next = waitingBehind(active, p, people, p)
    if (next !== follower) {
      follower = next
      due = next && hornRandom() < 0.45 ? clock + 2.5 + 6 * hornRandom() : Infinity
    }
    if (next && clock >= due && clock >= quietUntil) {
      due = Infinity
      quietUntil = clock + 15
      return next
    }
  }
  // Use the leader’s existing neighbourhood, not another all-pairs scan.
  // Hold the patience choice through brief interruptions to the clear gap.
  function trafficComplaint(active, p, people, playerToot) {
    let sender
    if (playerToot) trafficQuietUntil = clock + 10
    for (const lead of active) {
      if (lead.idle || lead.shunt || lead.v > 0.15 || lead.horn) {
        lead.complaint = null
        continue
      }
      const driver =
        !lead.move &&
        lead.rules.stop >= 6 &&
        lead.target <= 0.25 &&
        waitingBehind(lead.near, lead, people, p)
      if (!driver || driver === follower || Math.cos(lead.a - driver.a) < 0.8) {
        if (lead.complaint) lead.complaint.since = clock
        continue
      }
      if (lead.complaint?.driver !== driver) {
        lead.complaint = {
          driver,
          since: clock,
          patience: hornRandom() < 0.35 ? 3 + 6 * hornRandom() : Infinity,
        }
      }
      const { since, patience } = lead.complaint
      if (clock < trafficQuietUntil || clock - since < patience) continue
      prompt(lead, driver)
      trafficQuietUntil = clock + 12
      // Distant drivers still react outside earshot.
      if ((driver.x - p.x) ** 2 + (driver.z - p.z) ** 2 < 95 ** 2) sender = driver
    }
    return sender
  }
  let conditions
  function update(dt, p, people = [], weather, world) {
    let toot
    clock += dt
    updateCrossings(clock, dt, p, cars)
    think -= dt
    if (think <= 0) {
      if (clock >= replenish) {
        if (Number.isFinite(weather?.minutes)) {
          for (const c of cars) if (!c.idle && (c.x - p.x) ** 2 + (c.z - p.z) ** 2 > 480 ** 2) retire(c)
          const initial = !origin || distance([p.x, p.z], origin) > 230
          for (let i = 0; i < (initial ? 32 : 3); i++) populate(p, weather.minutes, initial)
        }
        replenish = clock + 0.22
      }
      conditions = drivingConditions(weather)
      const active = cars.filter((c) => !c.idle)
      for (const c of active) {
        if (c.horn && (c.shunt || c.v > 1.6 || Math.abs(c.s - c.horn.s) > 3)) c.horn = null
        c.prompted = !!c.horn && clock >= c.horn.at && clock < c.horn.at + 3
        c.lane.extend?.(c.s + (c.v > 13 ? 250 : 80))
        const node = upcoming(c)
        if (c.node?.id !== node?.id) c.arrival = clock
        c.node = node
        c.near = active.filter(
          (b) =>
            b !== c &&
            (b.x - c.x) ** 2 + (b.z - c.z) ** 2 < (c.v > 13 || c.rules?.road?.motor ? 180 : 48) ** 2,
        )
      }
      for (const c of active) c.rules = trafficRules(c, p, clock, conditions.grip)
      meterEntries(active, conditions.grip)
      meterMinis(active, owners, clock, conditions.grip)
      reserve(active, owners, clock)
      negotiate(active, clock, p, people)
      claims.clear()
      for (const c of active) {
        if (stranded(c, p)) {
          retire(c, Number.isFinite(weather?.minutes))
          continue
        }
        if (c.node) claims.add(c.node.id)
        if (c.miniNode) claims.add(c.miniNode.id)
        const walkers = people.filter((b) => (b.x - c.x) ** 2 + (b.z - c.z) ** 2 < 40 ** 2)
        c.grade = 0
        if (terrain && Math.hypot(c.x - p.x, c.z - p.z) < 225) {
          const axle = c.d * 0.65
          c.grade = terrain.vehiclePose(c, axle, axle, c.w * 0.8).grade
        }

        if (!c.shunt) c.lane.planLane?.(c, [p, ...c.near])
        c.target = safeSpeed(c, c.near, p, walkers, conditions)
      }
      for (const id of owners.keys()) if (!claims.has(id)) owners.delete(id)
      toot = impatientDriver(active, p, people)
      const nearby = trafficComplaint(active, p, people, toot)
      toot ??= nearby
      think = 0.1
    }
    for (const c of cars) {
      if (c.idle) continue
      if (c.shunt) {
        slideTraffic(c, dt, conditions.grip, cars, p, people, world)
        if (!c.shunt) think = 0
        continue
      }
      const gravity = -9.81 * (c.grade ?? 0)
      const power = c.type === 'lorry' || c.type === 'bus' ? 1.55 : 2.4
      const v = Math.max(
        0,
        c.v +
          clamp(
            c.target - c.v,
            (-6.2 * conditions.grip + gravity) * dt,
            (power * conditions.grip + gravity) * dt,
          ),
      )
      const back = c.move && c.move.lead !== c && c.back > 0
      const travel = back ? -Math.min(dt * 1.25, c.back) : Math.min(dt * v, c.rules.stop)
      if (!back) c.rules.stop -= travel
      const s = (c.s + travel) % c.length,
        pose = poseAt(c, travel)
      const desired = c.edgeUntil > c.s ? (c.edgeWant ?? 0.28) : 0
      let change = clamp(desired - (c.edge ?? 0), -dt * 0.14, dt * 0.16)
      // Keep the nearside offset while blending back would close on
      // anything still alongside, such as a bus that has just been passed.
      if (
        change < 0 &&
        c.near.some((b) =>
          overlaps(
            { ...pose, x: pose.x - change * Math.cos(pose.a), z: pose.z - change * Math.sin(pose.a) },
            b,
            0.4,
          ),
        )
      )
        change = 0
      pose.x -= change * Math.cos(pose.a)
      pose.z -= change * Math.sin(pose.a)
      const blocked =
        overlaps(pose, p, c.pullClear > 0 && behind(c, p) ? 0 : 0.12) ||
        (p.trailer && overlaps(pose, p.trailer, c.pullClear > 0 && behind(c, p.trailer) ? 0 : 0.12)) ||
        c.near.some((b) => overlaps(pose, b, c.pullClear > 0 && behind(c, b) ? 0 : 0.11)) ||
        people.some((b) => overlaps(pose, b, 0.18))
      updateStopLamps(c, dt, v, blocked || travel < dt * v)
      c.v = blocked || travel < dt * v ? 0 : Math.min(v, c.rules.cap)
      if (!blocked) {
        Object.assign(c, pose)
        if (back) c.back += travel
        c.edge = (c.edge ?? 0) + change
        c.s = s
        if (c.pullClear > 0) c.pullClear -= Math.abs(travel)
      }
      const normal =
        c.node && Math.abs(c.node.turn) > 0.47 && c.node.delta < 26 && c.node.delta > -4
          ? Math.sign(c.node.turn)
          : 0
      c.blink = clock % 0.72 < 0.36 ? (c.lane.indicator?.(c.s) ?? normal) : 0
    }
    return toot
  }
  function reset(time) {
    follower = undefined
    quietUntil = trafficQuietUntil = 0
    clock = time
    replenish = think = 0
    origin = undefined
    owners.clear()
    for (const c of cars) {
      c.flashUntil = 0
      retire(c, c.length >= 1e8)
      c.edge = c.edgeUntil = 0
      c.edgeWant = 0.28
      c.move = c.still = null
      c.retry = 0
      c.stoppedAt = null
    }
  }
  return { cars, update, reset, honk, time: () => clock }
}
