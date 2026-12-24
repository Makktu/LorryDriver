import { along, graph, wrap } from './map.js'

// Follow the clockwise road graph once. All arms of the same roundabout
// share a capacity budget, even when the ring is split at every entrance.
export function indexCircles(roads) {
  for (const r of roads) {
    if (!r.circle || r.island) continue
    const island = { length: 0 }
    const links = new Set([r])
    for (const link of links) {
      link.island = island
      island.length += link.len
      for (const id of [link.from, link.to]) for (const [, o] of graph[id]) if (o.circle) links.add(o)
    }
    let arc = 0
    let next = [...links].find((o) => !graph[o.from].some(([, b]) => b.circle && b.to === o.from)) ?? r
    while (next && next.arc === undefined) {
      next.arc = arc
      arc += next.len
      next = graph[next.to].find(([, o]) => o.circle && o.from === next.to)?.[1]
    }
  }
}

export function laneCount(r) {
  return r.oneway ? Math.max(1, Math.min(r.lanes, Math.floor((2 * r.w) / 2.45))) : 1
}

export function setback(first, road, rev) {
  const angle = heading(first, false, 0) - heading(road, rev, road.len)
  // At a short splitter island, queuing too far back puts the nose
  // of a right-turning car in the path of traffic leaving the roundabout.
  const flare =
    road.oneway &&
    graph[road.from].some(
      ([, o]) =>
        o.oneway &&
        o.to === road.from &&
        o !== road &&
        graph[o.from].some(([, b]) => b.island === first.island),
    )
  const back = Math.max(10, first.w + 6) + 9 * Math.max(0, 1 - 1.5 * Math.abs(Math.sin(angle)))
  return flare ? Math.min(road.len * 0.5, back) : back
}

function heading(r, rev, at) {
  return along(r, rev ? r.len - at : at)[2] + (rev ? Math.PI : 0)
}

// Choose a reachable exit before committing to an approach lane. A vehicle
// spawned partway around the island starts with the remaining arc.
export function planCircle(first, entry, approach, random) {
  const options = [],
    seen = new Set()
  let r = first,
    t = entry,
    previous = entry
  while (r && !seen.has(r)) {
    seen.add(r)
    t += r.len
    let next
    for (const [, o] of graph[r.to]) {
      if (o.oneway && o.from !== r.to) continue
      if (o.circle) next = o
      else options.push({ out: o, rev: o.from !== r.to, exit: t, previous, last: r })
    }
    if (options.at(-1)?.exit === t) previous = t
    r = next
  }
  if (!options.length) return
  const through = options.filter(
    (o) => o.out !== approach?.r && o.exit - entry < first.island.length * 0.88,
  )
  const choices = through.length ? through : options
  const pick = choices[Math.floor(random() * choices.length)]
  const incoming = approach
    ? heading(approach.r, approach.rev, Math.max(0, approach.r.len - 18))
    : heading(first, false, 0)
  const outgoing = heading(pick.out, pick.rev, Math.min(18, pick.out.len))
  const turn = wrap(outgoing - incoming)
  const arc = (pick.exit - entry) / first.island.length
  const right = approach && (arc > 0.58 || (turn > 0.76 && arc > 0.26))
  const left = pick.previous === entry && !right && turn < -0.4
  return {
    ...pick,
    first,
    approach,
    setback: approach ? setback(first, approach.r, approach.rev) : 0,
    island: first.island,
    entry,
    turn: right ? 1 : left ? -1 : 0,
  }
}

export function roundSignal(pass, s) {
  if (s >= pass.exit) return 0
  if (s < pass.entry) return pass.turn
  return s >= pass.previous ? -1 : pass.turn
}

function markedLane(r, turn, count) {
  const arrows = r.arrows[0]?.split('|')
  if (!arrows) return
  const target = turn < 0 ? 'left' : turn > 0 ? 'right' : 'through'
  const matches = (a) => a.includes(target)
  const lane = turn > 0 ? arrows.findLastIndex(matches) : arrows.findIndex(matches)
  if (lane < 0) return
  return Math.min(count - 1, Math.floor(((lane + 0.5) * count) / arrows.length))
}
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
export function roundOffset(pass, r, s) {
  const n = laneCount(r)
  if (n === 1) return 0
  const outer = r.w * (1 / n - 1)
  const turn = pass.turn
  const marked = markedLane(r, turn, n)
  const lane = marked ?? (turn > 0 ? n - 1 : turn === 0 && n === 3 ? 1 : 0)
  const lateral = outer + (2 * r.w * lane) / n
  if (s < pass.entry) {
    // Leave space for the front overhang and the smoothing samples
    // either side of the axles. A driver queuing at the give-way line
    // should already be parallel with the lane, even on a long flare.
    if (pass.approach?.r === r && r.len >= 50) {
      const end = pass.entry - pass.setback - 10
      const run = Math.min(28, r.len - pass.setback - 10)
      return outer + (lateral - outer) * ease(1 + (s - end) / run)
    }
    const run = Math.min(35, r.len)
    return outer + (lateral - outer) * ease((s - pass.entry + run) / (run * (run < 28 ? 1 : 0.67)))
  }
  if (s >= pass.exit) return outer
  // Spiral towards the outside only once the preceding exit has passed.
  const start = Math.max(pass.previous, pass.exit - 24)
  return lateral + (outer - lateral) * ease((s - start) / (pass.exit - start))
}

// Time for the approaching nose to reach the merge, starting from
// its current speed. A long vehicle needs longer to pull away.
function mergeTime(c, pass, grip) {
  const nose = Math.max(0, pass.entry - c.s - c.d)
  const acceleration = (c.d > 3 ? 1.55 : 2.4) * grip
  return (2 * nose) / (c.v + Math.sqrt(c.v * c.v + 2 * acceleration * nose) || 1)
}
function clearing(c, pass, b, distance, grip) {
  // Only rely on a short projection of a moving tail. Leave room
  // for braking and keep checking until our front crosses the line.
  return b.v > 2 && distance + b.d + 3 < b.v * Math.min(1.35, mergeTime(c, pass, grip) - 0.55)
}

// Compare chainage at the actual merge. A car still on the next approach
// or leaving by an earlier exit must not hold the entry indefinitely.
export function circulatingConflict(c, pass, p, grip = 1) {
  const merge = pass.entry
  const point = c.lane.sample(merge)
  for (const b of c.near) {
    if (Math.abs((b.lift ?? 0) - point.lift) > 3.8) continue
    const other = b.lane?.roundAt?.(b.s, b.d + 2)
    if (other?.island !== pass.island) continue
    const hit = b.lane.nodes.find(
      (n) => n.id === pass.first.from && n.circulating && n.t > b.s - b.d - 3 && n.t <= other.exit + 0.1,
    )
    if (!hit) continue
    const distance = hit.t - b.s
    // A departing tail can clear the merge while we roll up to it.
    // A stopped vehicle occupying the merge still holds the line.
    if (clearing(c, pass, b, distance, grip)) continue
    const arrival = mergeTime(c, pass, grip)
    // Include time to accelerate from rest and clear the conflict point.
    const margin = (c.d > 3 ? 1.8 : 1.15) / Math.sqrt(grip)
    if (distance < b.d + 2 + b.v * (Math.min(arrival, 4) + margin)) return true
  }
  // The player is free-steering. Check the incoming arc as well as the
  // immediate merge, including an articulated trailer still crossing it.
  const approach = heading(pass.approach.r, pass.approach.rev, pass.approach.r.len)
  for (const b of [p, p.trailer]) {
    if (!b || Math.abs((b.lift ?? 0) - point.lift) > 3.8) continue
    const x = b.x - point.x,
      z = b.z - point.z
    // On a tight curve a straight projection misses the merge. Match
    // heading and distance along the circulating road behind this entry.
    const reach = 7 + Math.abs(b.v ?? 0) * 3
    if (x * x + z * z < (reach + 10) ** 2) {
      let id = pass.first.from,
        travel = 0
      while (travel < Math.min(reach, pass.island.length)) {
        const r = graph[id].find(([, o]) => o.circle && o.to === id)?.[1]
        if (!r || !r.len) break
        for (let back = 0; back < r.len && travel + back < reach; back += 3) {
          const [u, v, a] = along(r, r.len - back)
          if (Math.cos(b.a - a) > 0.76 && Math.hypot(b.x - u, b.z - v) < r.w + 0.6) return true
        }
        id = r.from
        travel += r.len
      }
    }
    const ahead = -x * Math.sin(b.a) + z * Math.cos(b.a)
    const right = x * Math.cos(approach) + z * Math.sin(approach)
    if (
      right > -2 &&
      ahead > -(b.d ?? 4) &&
      ahead < reach &&
      Math.abs(x * Math.cos(b.a) + z * Math.sin(b.a)) < 6 &&
      Math.cos(b.a - approach) < 0.85
    )
      return true
  }
  return false
}

// Reserve enough unoccupied arc for a bus to clear its exit. Meter new
// arrivals only; a vehicle past its line must always be allowed to clear.
export function meterEntries(cars, grip) {
  const islands = new Map()
  for (const c of cars) {
    if (c.idle) continue
    const pass = c.lane.roundAt?.(c.s, 36)
    if (!pass) continue
    if (!islands.has(pass.island)) islands.set(pass.island, { active: [], waiting: [] })
    const group = islands.get(pass.island)
    const gap = pass.entry - c.s - c.d - pass.setback
    const at = pass.first.arc
    if (gap < -0.05) group.active.push({ at: at + c.s - pass.entry, c, pass })
    else if (gap <= 18 && c.rules.stop > gap) group.waiting.push({ c, gap, at, pass })
  }
  for (const [island, group] of islands) {
    const length = island.length
    // Preserve following distance even if the lead vehicle is temporarily
    // in the other lane. Their lines can converge at the next exit.
    for (const { at, c, pass } of group.active)
      for (const { at: pos, c: b, pass: other } of group.active) {
        if (b === c || (b.s < other.entry && other.first !== pass.first)) continue
        const ahead = (pos - at + 2 * length) % length
        // Before the merge, the approach and ring are separate roads.
        // A red queue on the ring behind the merge is not our leader.
        if (
          c.s < pass.entry &&
          other.first !== pass.first &&
          ahead < pass.entry - c.s &&
          b.rules.stop + b.d < pass.entry - c.s - ahead
        )
          continue
        if (ahead > 30 || (ahead === 0 && c.id < b.id)) continue
        const gap = Math.max(0, ahead - c.d - b.d - 3)
        c.rules.cap = Math.min(c.rules.cap, Math.sqrt(b.v * b.v + 5 * grip * gap), b.v + gap * 0.5)
      }
    group.waiting.sort((a, b) => a.gap - b.gap || a.c.arrival - b.c.arrival || a.c.id - b.c.id)
    for (const { c, gap, at, pass } of group.waiting) {
      const busy = group.active.some(({ at: pos, c: b, pass: other }) => {
        const ahead = (pos - at + 2 * length) % length
        const behind = length - ahead
        // Simultaneous entry claims are sorted by proximity to the line.
        if (!b) return ahead < 17 || behind < 30
        // The following-speed and swept-path checks handle our own queue.
        if (other.first === pass.first && other.approach) {
          // Two approach lanes can narrow to one. Give the front of a
          // long vehicle room to finish turning before the lanes converge.
          return b.s - other.entry + pass.setback < b.d + 1.4
        }
        const space = c.d + b.d + 3
        // Until the other arm reaches the ring its approach distance
        // is not circulating space. Protect the converging paths.
        if (b.s < other.entry) {
          const arc = (other.first.arc - at + length) % length
          return arc < 16 || length - arc < 28
        }
        const distance = behind < ahead ? behind : -ahead
        if (b.rules.stop > distance + b.d + 3 && clearing(c, pass, b, distance, grip)) return false
        // Predict when the tail ahead will have moved clear.
        if (ahead < space + 5 && ahead + b.v * 1.3 < space + 4) return true
        if (behind > 48 || other.exit - b.s < behind - b.d - 5) return false
        if (b.rules.stop + b.d < behind - 3) return false
        const launch = (c.d > 3 || b.d > 3 ? 5 : 3.85) / Math.sqrt(grip)
        // Allow slower traffic to accelerate, without assuming a
        // stationary queue will immediately be travelling at ring speed.
        const speed = Math.max(b.v, Math.min(5, b.v + 0.8 * grip * launch))
        return behind < space + speed * launch
      })
      if (!busy) {
        group.active.push({ at })
        continue
      }
      c.rules.stop = Math.min(c.rules.stop, Math.max(0, gap - 0.8))
      c.rules.cap = Math.min(c.rules.cap, Math.sqrt(5 * grip * c.rules.stop))
    }
  }
}

export function miniSetback(road) {
  return Math.min(11, road.len * 0.4)
}

// Local Willenhall traffic also uses fixed, repeating circuits. A node
// just across the lap boundary is still immediately ahead.
export function nodeDistance(c, n) {
  const d = n.t - c.s
  if (!c.length || c.length >= 1e8) return d
  return d > c.length / 2 ? d - c.length : d < -c.length / 2 ? d + c.length : d
}

// A mini-roundabout has one shared junction node rather than a ring.
// Once the front crosses the line, keep the junction until the tail clears.
// Resolve a complete cycle of right-hand claims by arrival order.
export function meterMinis(cars, owners, clock, grip) {
  const groups = new Map()
  for (const c of cars) {
    if (c.idle) continue
    const node = c.lane.nodes.find(
      (n) => n.mini && nodeDistance(c, n) >= -c.d - 5 && nodeDistance(c, n) < 42,
    )
    if (!node) {
      c.miniNode = null
      continue
    }
    if (!groups.has(node.id)) groups.set(node.id, [])
    const gap = nodeDistance(c, node) - c.d - miniSetback(node.arm)
    if (c.miniNode !== node) {
      c.miniNode = node
      c.miniArrival = clock
    }
    groups.get(node.id).push({ c, gap, node })
  }
  for (const [id, group] of groups) {
    const front = group.filter(
      ({ gap, node }) => !group.some((b) => b.node.arm === node.arm && b.gap < gap),
    )
    const eligible = front.filter(({ c, gap }) => gap < 0 || c.rules.stop > gap)
    const inside = eligible.find((o) => o.gap < -0.05)
    let winner = inside ?? eligible.find((o) => o.c.id === owners.get(id) && o.gap < 3)
    if (!winner) {
      const ready = eligible.filter(({ c, gap }) => gap < Math.max(6, c.v * 2.5))
      const clear = ready.filter(({ c }) => !ready.some((b) => Math.sin(c.a - b.c.a) > 0.35))
      winner = (clear.length ? clear : ready).sort(
        (a, b) => a.c.miniArrival - b.c.miniArrival || a.gap - b.gap || a.c.id - b.c.id,
      )[0]
    }
    if (winner) owners.set(id, winner.c.id)
    else owners.delete(id)
    for (const o of group) {
      const { c, gap } = o
      if (gap < -0.05) continue
      c.rules.cap = Math.min(c.rules.cap, Math.sqrt(4.5 ** 2 + 4 * grip * gap))
      if (o === winner) continue
      // Let a queue follow through an uncontested mini. Retain the
      // single winner when two or more arms are contesting the centre.
      if (inside && front.length === 1 && inside.c.v > 1) continue
      c.rules.stop = Math.min(c.rules.stop, Math.max(0, gap - 0.8))
      c.rules.cap = Math.min(c.rules.cap, Math.sqrt(5 * grip * c.rules.stop))
    }
  }
}
