import { isBusRoad } from './bus-services.js'
import { foulsCrossing, updateCrossings } from './railway.js'
import { restriction } from './control.js'
import { planRules, trafficRules } from './rules.js'
import { catchment, journey } from './flow.js'
import { graph, distance, along, wrap, P, shortest, spawn } from './map.js'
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
      r.oneway ? (r.ring ? r.w * 0.46 : 0) : r.w * (rev ? 0.51 : -0.51),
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
      priority: road.circle ? 6 : parts[i].r.circle ? 0 : (side ? 0 : 2) + (turn > 0.45 ? 0 : 1),
      junction: graph[id].length > 2,
    }
  })
  return { sample, length: total, nodes, events }
}

function upcoming(c) {
  let best
  for (const node of c.lane.nodes) {
    const delta = ((node.t - c.s + c.length + 19) % c.length) - 19
    if (delta > 42 || delta < -c.d - 4) continue
    if (!best || delta < best.delta) best = { ...node, delta }
  }
  return best
}
function yieldAt(c, near, p) {
  const m = c.node
  if (!m?.junction || m.delta < 11 + c.d) return false
  if (m.priority === 6 || m.owner === undefined) return false
  const [x, z] = P[m.id],
    dx = x - p.x,
    dz = z - p.z
  const forward = dx * Math.sin(p.a) - dz * Math.cos(p.a),
    across = dx * Math.cos(p.a) + dz * Math.sin(p.a)
  if (
    Math.abs((c.lift ?? 0) - (p.lift ?? 0)) < 3.8 &&
    Math.abs(across) < 7 &&
    forward >= -7 &&
    forward < Math.max(9, p.v * 2.8 + 7) &&
    (m.priority < 3 || (Math.abs(wrap(c.a - p.a)) > 1 && Math.abs(wrap(c.a - p.a)) < 2.7))
  )
    return true
  const lead = near.find((b) => b.id === m.owner)
  if (
    lead &&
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
    if (!n?.junction) continue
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
    let owner = eligible.find((c) => c.id === owners.get(id) && c.node.delta < 14 + c.d)
    if (!owner) {
      // Only the lead vehicle on each approach competes. Age prevents starvation.
      const lead = eligible.filter(
        (c) =>
          !group.some((b) => c !== b && b.node.delta < c.node.delta && Math.abs(wrap(b.a - c.a)) < 0.44),
      )
      function score(c) {
        const n = c.node
        return n.delta < 11 + c.d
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
  if (yieldAt(c, near, p)) clearance = Math.min(clearance, Math.max(0, node.delta - c.d - 12))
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
  if (obstacles.length)
    for (let d = 0; d < Math.min(clearance + 2 + extraGap, horizon); d += 1.15) {
      const q = { ...c.lane.sample(c.s + d), w: c.w, d: c.d }
      const t = clamp(d / Math.max(3, c.v), 0, 2.2)
      for (const b of obstacles) {
        const gap = b.walker ? 0.52 : 0.38
        if (overlaps(q, b, gap)) {
          clearance = Math.min(clearance, Math.max(0, d - 1.8 - extraGap))
          break
        }
        if (motorway || b === p || b.walker) {
          const future = { ...b, x: b.x + Math.sin(b.a) * b.v * t, z: b.z - Math.cos(b.a) * b.v * t }
          if (overlaps(q, future, gap)) clearance = Math.min(clearance, Math.max(0, d - 2.25 - extraGap))
        }
      }
    }
  return Math.min(target, Math.sqrt(7 * grip * clearance))
}

export function createTraffic(terrain) {
  const cars = [],
    random = rng(321),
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
  function populate(p, minutes, initial) {
    const here = [p.x, p.z]
    if (!origin || distance(here, origin) > 36 || Math.abs(minutes - minute) > 8) {
      area = catchment(p, minutes)
      origin = here
      minute = minutes
    }
    const dist = (c) => Math.hypot(c.x - p.x, c.z - p.z)
    const target = Math.min(cars.length - 3, Math.ceil(80 * (1 - Math.exp(-area.total / 145))))
    const local = cars.filter((c) => dist(c) < 370)
    // Retire traffic at the edge of the view, never in front of the cab.
    if (local.length > target) {
      const leave = local.find((c) => dist(c) > 245)
      if (leave) {
        leave.x = -1000 - 30 * leave.id
        leave.z = -1000
        leave.idle = true
        leave.v = 0
      }
      return
    }
    if (local.length === target || !area.choices.length) return
    const far = cars.filter((c) => dist(c) > 400)
    if (!far.length) return
    for (let n = 0; n < 18; n++) {
      const u = random() * area.total
      const { r, lo, hi } = area.choices.find((o) => o.total >= u)
      const s = lo + (hi - lo) * random()
      const pos = along(r, s)
      const d = distance(pos, here)
      if (d < (initial ? 45 : 232) || d > 370) continue
      // Bias traffic at the far perimeter towards the visible area.
      const inbound = (p.x - pos[0]) * Math.sin(pos[2]) - (p.z - pos[1]) * Math.cos(pos[2]) < 0
      const rev = !r.oneway && (initial ? random() < 0.5 : random() < (inbound ? 0.75 : 0.25))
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
      Object.assign(c, q, {
        flashUntil: 0,
        idle: false,
        s: 0,
        v: r.mainline ? Math.min(c.desired * 0.85, (restriction(r, s)?.limit ?? r.limits[0]) * 0.43) : 5,
        length: lane.length,
        lane,
        node: null,
      })
      break
    }
  }
  const owners = new Map()
  let clock = 0,
    think = 0
  let conditions
  function update(dt, p, people = [], weather) {
    clock += dt
    updateCrossings(clock, dt, p, cars)
    think -= dt
    if (think <= 0) {
      if (clock >= replenish) {
        if (Number.isFinite(weather?.minutes)) {
          const initial = !origin || distance([p.x, p.z], origin) > 230
          for (let i = 0; i < (initial ? 32 : 3); i++) populate(p, weather.minutes, initial)
        }
        replenish = clock + 0.22
      }
      conditions = drivingConditions(weather)
      for (const c of cars) {
        if (c.idle) {
          c.node = null
          c.near = []
          continue
        }
        c.lane.extend?.(c.s + (c.v > 13 ? 250 : 80))
        const node = upcoming(c)
        if (c.node?.id !== node?.id) c.arrival = clock
        c.node = node
        c.near = cars.filter(
          (b) =>
            b !== c &&
            (b.x - c.x) ** 2 + (b.z - c.z) ** 2 < (c.v > 13 || c.rules?.road?.motor ? 180 : 48) ** 2,
        )
      }
      for (const c of cars) if (!c.idle) c.rules = trafficRules(c, p, clock, conditions.grip)
      reserve(cars, owners, clock)
      for (const c of cars) {
        if (c.idle) {
          c.target = 0
          continue
        }
        const walkers = people.filter((b) => (b.x - c.x) ** 2 + (b.z - c.z) ** 2 < 40 ** 2)
        c.grade = 0
        if (terrain && Math.hypot(c.x - p.x, c.z - p.z) < 225) {
          const axle = c.d * 0.65
          c.grade = terrain.vehiclePose(c, axle, axle, c.w * 0.8).grade
        }

        c.lane.planLane?.(c, [p, ...c.near])
        c.target = safeSpeed(c, c.near, p, walkers, conditions)
      }
      think = 0.1
    }
    for (const c of cars) {
      if (c.idle) continue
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
      const travel = Math.min(dt * v, c.rules.stop)
      c.rules.stop -= travel
      const s = (c.s + travel) % c.length,
        pose = { ...c.lane.sample(s), w: c.w, d: c.d }
      const blocked =
        overlaps(pose, p, 0.12) ||
        (p.trailer && overlaps(pose, p.trailer, 0.12)) ||
        c.near.some((b) => overlaps(pose, b, 0.11)) ||
        people.some((b) => overlaps(pose, b, 0.18))
      c.braking = blocked || v < c.v - 0.001 || v < 0.15
      c.v = blocked || travel < dt * v ? 0 : Math.min(v, c.rules.cap)
      if (!blocked) {
        Object.assign(c, pose)
        c.s = s
      }
      c.blink =
        clock % 0.72 < 0.36 && c.lane.indicator?.(c.s)
          ? c.lane.indicator(c.s)
          : c.node &&
              Math.abs(c.node.turn) > 0.47 &&
              c.node.delta < 26 &&
              c.node.delta > -4 &&
              clock % 0.72 < 0.36
            ? Math.sign(c.node.turn)
            : 0
    }
  }
  function reset(time) {
    clock = time
    replenish = think = 0
    origin = undefined
    owners.clear()
    for (const c of cars) {
      c.flashUntil = 0
      c.idle = true
      c.x = -1000 - 30 * c.id
      c.z = -1000
      c.v = 0
      c.stoppedAt = null
    }
  }
  return { cars, update, reset, time: () => clock }
}
