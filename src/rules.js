import { indexCircles, circulatingConflict, setback, miniSetback, nodeDistance } from './roundabouts.js'
import { crossings } from './railway.js'
import data from './rules.json' with { type: 'json' }
import { roads, graph, along, wrap, liftAt, P } from './map.js'

const nodes = new Map(data.nodes.map((n) => [n[0] + ',' + n[1], n]))
const tags = (r) => data.ways[r.id] ?? {}
const atNode = (p) => nodes.get(p.join(','))
const speed = (s) => (s?.endsWith(' mph') ? parseInt(s) : s ? 5 * Math.round(Number(s) / 8.04672) : 0)

export const mph = 0.44704
export const truckLimit = (r, rev) => Math.min(r.limits[+rev], r.oneway ? 60 : 50)
// A push-button crossing rests on green. Some cycles someone presses the
// button: amber, a red for the crossing, then flashing amber on a pelican
// or red + amber on a puffin or toucan. A pure function of time keeps
// traffic, lamps and the player's red-light check in step after a reload.
const press = 75
export function crossingState(type, seed, time) {
  const shifted = time + seed * press
  const cycle = Math.floor(shifted / press)
  const pressed = (Math.sin(cycle * 12.9898 + seed * 7853.1) * 43758.5453) % 1
  const u = shifted - cycle * press
  if (Math.abs(pressed) > 0.5 || u >= 18) return 'green'
  if (u < 3) return 'amber'
  if (u < 12) return 'red'
  return type === 'pelican' ? 'flash' : u < 14 ? 'ready' : 'green'
}
export function signalState(control, time) {
  if (control.crossing) return crossingState(control.crossing, control.seed, time)
  const phase = (time + control.offset + control.axis * 24) % 48
  return phase < 17 ? 'green' : phase < 20 ? 'amber' : phase < 46 ? 'red' : 'ready'
}
export function approachAngle(r, rev, s) {
  return wrap(along(r, s)[2] + (rev ? Math.PI : 0))
}
for (const r of roads) {
  const t = tags(r)
  r.circle = t.junction === 'roundabout' || t.junction === 'circular'
  r.rank = r.mainline
    ? 7
    : r.slip
      ? 4
      : r.circle
        ? 6
        : r.ring
          ? 5
          : r.kind.startsWith('trunk')
            ? 4
            : /primary|secondary/.test(r.kind)
              ? 3
              : r.kind === 'tertiary'
                ? 2
                : 1
  r.controls = []
  r.limits = [speed(t['maxspeed:forward'] || t.maxspeed), speed(t['maxspeed:backward'] || t.maxspeed)]
  if (!r.motor) r.lanes = Math.max(1, Math.min(3, Number(t.lanes) || (r.ring ? 2 : r.oneway ? 1 : 2)))
  r.arrows = [t['turn:lanes:forward'] ?? t['turn:lanes'], t['turn:lanes:backward']]
  if (t.oneway === '-1') r.limits.reverse()
}
indexCircles(roads)
// Fill gaps only from unambiguous mapped neighbours on the same street.
const inferred = roads.map((r) => {
  const limits = new Set()
  for (const id of [r.from, r.to])
    for (const [, o] of graph[id])
      if (o.name === r.name && o.kind === r.kind && o.limits[0]) limits.add(o.limits[0])
  return r.motor
    ? 70
    : r.ring
      ? 40
      : limits.size === 1
        ? [...limits][0]
        : r.kind === 'living_street'
          ? 20
          : r.kind === 'trunk'
            ? 40
            : 30
})
const groups = []
for (const [index, r] of roads.entries()) r.limits = r.limits.map((l) => l || inferred[index])
for (const r of roads) {
  for (const rev of r.oneway ? [false] : [false, true]) {
    const id = rev ? r.from : r.to,
      end = rev ? 0 : r.len
    const direction = rev ? -1 : 1
    const incoming = graph[id],
      junction = incoming.length > 2
    const add = (kind, s, extra = {}) => {
      const c = { kind, s, rev, r, id, ...extra }
      r.controls.push(c)
      return c
    }
    const circle = !r.circle && incoming.some(([, o]) => o.circle)
    const mini = atNode(rev ? r.points[0] : r.points.at(-1))?.[2] === 'mini_roundabout'
    if (mini) (r.minis ??= new Set()).add(id)
    const give =
      !r.circle &&
      (!r.ring || circle) &&
      !r.mainline &&
      !(r.slip && incoming.some(([, o]) => o.mainline)) &&
      junction &&
      (circle || mini || incoming.some(([, o]) => o.rank > r.rank && o.w >= r.w))
    const entry = rev ? r.to : r.from
    const changes = graph[entry].some(
      ([, o]) =>
        o !== r && (!o.oneway || o.to === entry) && o.limits[+(o.from === entry)] !== r.limits[+rev],
    )
    if (!r.circle && r.len > 16 && (changes || (!r.motor && r.len > 240)))
      add('speed', rev ? r.len - 10 : 10)
    for (const [i, p] of r.points.entries()) {
      const tag = atNode(p)
      if (!tag) continue
      const [x, z, kind, dir, use] = tag
      const at = r.parts[i]?.s ?? r.len
      // Fire and ambulance station signals are dark unless an appliance is leaving.
      if ((rev ? at === r.len : at === 0) || kind === 'mini_roundabout' || use === 'emergency') continue
      if (
        (dir === 'forward' || dir === 'backward') &&
        (dir === 'backward') !== (rev !== (tags(r).oneway === '-1'))
      )
        continue
      const gap = Math.abs(end - at)
      const s =
        at -
        direction *
          Math.min(
            at === end && junction ? 6 : kind === 'zebra' ? 3 : 1.8,
            Math.abs(at - (rev ? r.len : 0)) * 0.72,
          )
      if (kind === 'traffic_signals') {
        const a = approachAngle(r, rev, s)
        let group = groups.find(
          (g) => Math.hypot(g.x - x, g.z - z) < 44 && Math.abs(g.h - liftAt(r, s)) < 3,
        )
        if (!group) {
          group = {
            x,
            z,
            h: liftAt(r, s),
            a,
            offset: Math.floor((x * 3 + (z - 11250) * 7 + 48 * 2000) % 48),
          }
          groups.push(group)
        }
        add('signal', s, {
          offset: group.offset,
          axis: Math.abs(Math.cos(a - group.a)) < 0.68 ? 1 : 0,
          group,
          gap,
          use,
          x,
          z,
        })
      } else if (kind === 'zebra') add('zebra', s, { at })
      else add(kind, s)
    }
    if (
      give &&
      !r.controls.some(
        (c) =>
          c.rev === rev && ['signal', 'give_way', 'stop'].includes(c.kind) && Math.abs(end - c.s) < 28,
      )
    )
      add('give_way', end - direction * Math.min(mini ? miniSetback(r) : 6, r.len * 0.7), {
        circle,
        mini,
      })
  }
}
// The OSM extract contains both primary and far-side heads. Treat short
// median links as part of the junction and control only its entrances.
function junctionSignals() {
  const seen = new Set()
  const candidates = []
  const surfaceNode = (id) => !graph[id].some(([, r]) => r.circle || r.mainline)
  const isJunction = (id) => graph[id].length >= 3 && surfaceNode(id)
  for (const id of Object.keys(graph)) {
    if (seen.has(id) || !isJunction(id)) continue
    const nodes = new Set([id])
    for (const n of nodes) {
      seen.add(n)
      for (const [other, r] of graph[n]) {
        // Some crossings have an extra map node inside the stop line.
        if (
          (r.len < 9 && graph[other].length >= 2 && surfaceNode(other)) ||
          (r.oneway && r.len < 22 && isJunction(other) && isJunction(n))
        )
          nodes.add(other)
      }
    }
    const arms = [],
      inside = new Set()
    for (const n of nodes)
      for (const [other, r] of graph[n]) {
        if (nodes.has(other)) {
          inside.add(r)
          continue
        }
        const rev = r.from === n
        const gap = (c) => (rev ? c.s : r.len - c.s)
        const heads = r.controls.filter((c) => c.kind === 'signal' && gap(c) < 35)
        arms.push({ r, n, rev, heads, gap })
      }
    const tagged = arms.filter((a) => a.heads.length)
    if (tagged.length < 2) continue
    candidates.push({ nodes, arms, inside, tagged })
  }
  // Resolve ambiguous heads on short streets in favour of the better
  // evidenced junction. A single pedestrian crossing stays bidirectional.
  const used = new Set()
  for (const { nodes, arms, inside, tagged } of candidates.sort(
    (a, b) => b.tagged.length - a.tagged.length,
  )) {
    const active = tagged.filter((a) => a.heads.some((c) => !used.has(c)))
    if (active.length < 2) continue
    const group = active[0].heads.find((c) => !used.has(c)).group
    for (const r of inside)
      r.controls = r.controls.filter((c) => !['give_way', 'signal', 'stop'].includes(c.kind))
    for (const { r, n, rev, heads, gap } of arms) {
      const local = heads.filter((c) => !used.has(c))
      for (const c of local) used.add(c)
      r.controls = r.controls.filter(
        (c) =>
          !local.includes(c) && !(c.rev === rev && gap(c) < 30 && ['give_way', 'stop'].includes(c.kind)),
      )
      if (rev && r.oneway) continue
      const mapped = local.find((c) => c.rev === rev)
      const width = Math.max(...graph[n].map(([, other]) => other.w))
      const back = Math.min(r.len * 0.85, Math.max(width + 3, mapped ? gap(mapped) : 10))
      const s = rev ? back : r.len - back
      const axis = Math.abs(Math.cos(approachAngle(r, rev, s) - group.a)) < 0.68 ? 1 : 0
      r.controls.push({
        kind: 'signal',
        r,
        id: n,
        s,
        rev,
        axis,
        offset: group.offset,
        group,
        gap: back,
        nodes,
      })
    }
  }
}
junctionSignals()

// Heads that no junction claimed are push-button crossings. Most are tagged
// as such. Untagged ones well clear of any junction are almost always
// crossings too. Heads beside a junction's own stop line keep its timing.
const junctionPoints = Object.keys(graph)
  .filter((id) => graph[id].length >= 3)
  .map((id) => P[id])
for (const r of roads)
  for (const c of r.controls) {
    if (c.kind !== 'signal' || c.nodes) continue
    const beside = r.controls.some(
      (b) => b.kind === 'signal' && b.nodes && b.rev === c.rev && Math.abs(b.s - c.s) < 18,
    )
    const clear = junctionPoints.every(([x, z]) => Math.hypot(x - c.x, z - c.z) > 30)
    if (beside || (!c.use && !clear)) continue
    c.crossing = c.use || 'crossing'
    // Both directions share one set of buttons.
    c.seed = c.group.seed ??= (Math.abs(Math.sin(c.group.x * 0.173 + c.group.z * 0.311)) * 977) % 1
  }

// A mapped crossing and its approach heads often describe the same stop.
for (const r of roads) {
  r.controls.sort((a, b) => a.rev - b.rev || (a.rev ? b.s - a.s : a.s - b.s))
  r.controls = r.controls.filter(
    (c, i, list) =>
      c.kind !== 'signal' ||
      !list.slice(0, i).some((b) => b.kind === 'signal' && c.rev === b.rev && Math.abs(c.s - b.s) < 18),
  )
  for (const c of r.controls)
    if (c.kind === 'give_way' || c.kind === 'signal') {
      c.circle = graph[c.id].some(([, o]) => o.circle) && !r.circle
      if (c.circle) {
        const first = graph[c.id].find(([, o]) => o.circle && o.from === c.id)?.[1]
        if (first) {
          const back = Math.min(r.len * 0.85, setback(first, r, c.rev))
          if (c.kind === 'give_way' || (c.rev ? c.s : r.len - c.s) < back) {
            c.s = c.rev ? back : r.len - back
            if (c.kind === 'signal') c.gap = back
          }
        }
      }
      if (c.kind === 'give_way')
        c.mini = atNode(c.rev ? r.points[0] : r.points.at(-1))?.[2] === 'mini_roundabout'
    }
}
// OSM also tags some barrier lights as ordinary traffic signals. Let
// only the rail interlocking release traffic at those stop lines.
for (const { r, s } of crossings) {
  r.controls = r.controls.filter((e) => e.kind !== 'signal' || Math.abs(e.s - s) > 17)
}
export function planRules(list, r, rev, timeAt) {
  for (const crossing of crossings)
    if (crossing.r === r) {
      const s = crossing.s + (rev ? 10 : -10)
      list.push({ kind: 'barrier', crossing, t: timeAt(s), s, rev, r })
    }
  list.push({ kind: 'limit', t: timeAt(rev ? r.len : 0), r, rev })
  for (const c of r.controls)
    if (c.rev === rev && c.kind !== 'speed' && c.kind !== 'zebra') list.push({ ...c, t: timeAt(c.s) })
}
// Look along the planned exit, including the second carriageway of
// a divided junction. Leave enough space beyond it for the whole vehicle.
function exitBlocked(c, e, p) {
  if (!e.nodes || !c.lane.nodes) return false
  let exit = e.t + e.gap
  for (const node of c.lane.nodes) {
    if (node.t < exit - 0.1) continue
    if (!e.nodes.has(node.id)) break
    exit = node.t
  }
  const queued = [p, p.trailer, ...(c.near ?? [])].filter((b) => b && Math.abs(b.v) < 1)
  if (!queued.length) return false
  for (let s = exit + 4; s <= exit + 9 + 2 * c.d; s += 2) {
    const q = c.lane.sample(s)
    for (const b of queued) {
      const x = b.x - q.x,
        z = b.z - q.z
      if (
        Math.abs((q.lift ?? 0) - (b.lift ?? 0)) < 3 &&
        Math.abs(x * Math.cos(q.a) + z * Math.sin(q.a)) < 1.75 &&
        Math.abs(x * Math.sin(q.a) - z * Math.cos(q.a)) < (b.d ?? 4) + 1
      )
        return true
    }
  }
  return false
}
// Return the maximum speed and the distance the front bumper can travel.
// A driver already committed on amber must clear the crossing.
export function trafficRules(c, p, time, grip) {
  let cap = Infinity,
    stop = Infinity,
    latest = -Infinity,
    current
  const pass = c.lane.roundAt?.(c.s, 60)
  if (pass?.approach) {
    const gap = pass.entry - c.s - c.d - pass.setback
    if (gap >= -0.05) {
      const controlled = c.lane.events.some(
        (e) =>
          e.kind === 'signal' &&
          e.t <= pass.entry &&
          (e.id === pass.first.from || e.t > pass.entry - 28),
      )
      cap = Math.min(cap, Math.sqrt(4.5 ** 2 + 4 * grip * Math.max(0, gap)))
      if (
        gap < 25 &&
        ((!controlled && circulatingConflict(c, pass, p, grip)) ||
          (pass.exit - c.s < 48 && exitBlocked(c, { t: pass.exit, gap: 0, nodes: new Set() }, p)))
      ) {
        stop = Math.max(0, gap - 0.8)
        cap = Math.min(cap, Math.sqrt(5 * grip * stop))
      }
    }
  }
  // Hold vehicles upstream if a separate crossing beyond a side road is queued.
  const node = c.node
  if (
    node?.junction &&
    node.delta >= c.d + 8 &&
    node.delta < c.d + 31 &&
    c.lane.events?.some((e) => e.kind === 'signal' && e.t > node.t && e.t - node.t < 40)
  ) {
    const exit = { t: node.t, gap: 0, nodes: new Set([node.id]) }
    const shortRed = c.lane.events.some(
      (e) =>
        e.kind === 'signal' &&
        e.t > node.t &&
        e.t - node.t < 2 * c.d + 6 &&
        !['green', 'flash'].includes(signalState(e, time)),
    )
    if (shortRed || exitBlocked(c, exit, p)) {
      stop = Math.min(stop, node.delta - c.d - 8)
      cap = Math.min(cap, Math.sqrt(5 * grip * stop))
    }
  }
  for (const e of c.lane.events ?? []) {
    let d = e.t - c.s
    if (c.lane.length < 1e8) {
      if (d > 0 && e.kind === 'limit' && d - c.length > latest) {
        latest = d - c.length
        current = e
      }
      if (d < -c.d - 2 && e.kind !== 'limit') d += c.length
    }
    if (e.kind === 'limit') {
      const zone = e.r.control
      if (zone && -d < zone.end && d + zone.warning < 300) {
        for (const [at, limit] of [
          [zone.warning, zone.approach],
          [zone.start, zone.limit],
        ]) {
          const gap = Math.max(0, d + at - c.d)
          cap = Math.min(cap, Math.sqrt((limit * mph) ** 2 + 4 * grip * gap))
        }
        // A blocked merge must queue upstream of the X. A vehicle
        // already changing lanes can proceed if it will be clear in time.
        const lane = c.lane.position
        if (
          lane &&
          -d < zone.start &&
          Math.abs(lane(c.s) - zone.lane) < 0.86 &&
          Math.abs(lane(c.s + Math.max(0, d + zone.start - c.d)) - zone.lane) < 0.86
        ) {
          const gap = Math.max(0, d + zone.start - c.d - 85)
          stop = Math.min(stop, gap)
          cap = Math.min(cap, Math.sqrt(5 * grip * gap))
        }
      }
      if (d <= 0 && d > latest) {
        latest = d
        current = e
      }
      if (d > 0 && d < (c.v > 14 ? 220 : 75))
        cap = Math.min(cap, Math.sqrt((e.r.limits[+e.rev] * mph) ** 2 + 4 * grip * Math.max(0, d - c.d)))
      continue
    }
    const gap = d - c.d
    // The red + amber phase precedes green. Drivers near the head of
    // the queue may start creeping after their individual reaction delay.
    // Continue at walking pace until green, even just beyond the line.
    if (
      e.kind === 'signal' &&
      gap >= -4 &&
      gap <= 3 &&
      c.v <= 2.4 &&
      c.amberDelay != null &&
      signalState(e, time) === 'ready' &&
      signalState(e, time - c.amberDelay) === 'ready' &&
      (gap < -0.05 || !exitBlocked(c, e, p))
    ) {
      cap = Math.min(cap, 1.8)
      continue
    }
    if (gap < -0.05 || gap > (c.v > 14 ? 220 : 75)) {
      if (c.stoppedAt === e) c.stoppedAt = null
      continue
    }
    if (e.kind === 'barrier') {
      const gate = e.crossing
      if (!gate.closed) {
        // Keep the rails clear when the lane beyond them is queuing.
        const dir = e.rev ? -1 : 1
        const queued = [p, ...(c.near ?? [])].some((b) => {
          const x = b.x - gate.x,
            z = b.z - gate.z
          const ahead = dir * (x * gate.dx + z * gate.dz)
          const left = dir * (x * gate.dz - z * gate.dx)
          return (
            Math.abs(b.v) < 2 &&
            ahead > 0 &&
            ahead < 12 + 2 * c.d + (b.d ?? 4.1) &&
            left > 0 &&
            left < gate.r.w + 0.8
          )
        })
        if (!queued) continue
      }
      cap = Math.min(cap, Math.sqrt(5 * grip * Math.max(0, gap - 0.8)))
    } else if (e.kind === 'signal') {
      const light = signalState(e, time)
      if (
        // Flashing amber: nobody is on the crossing, so carry on.
        light === 'flash' ||
        (light === 'green' && (gap > 22 || !exitBlocked(c, e, p))) ||
        (light === 'amber' && gap < c.v * 0.25 + (c.v * c.v) / (7 * grip))
      )
        continue
    } else if (e.kind === 'stop') {
      if (c.stoppedAt === e) continue
      if (gap < 1.5 && c.v < 0.15) c.stoppedAt = e
    } else {
      if (e.circle && pass?.approach && Math.abs(e.t - pass.entry) < 24) continue
      cap = Math.min(cap, Math.sqrt((e.circle || e.mini ? 4.5 : 6) ** 2 + 4 * grip * gap))
      // At a mini, look for the player crossing the island, not the
      // painted line several metres back on this vehicle's approach.
      const [x, z, a] = along(e.r, e.mini ? (e.rev ? 0 : e.r.len) : e.s)
      const angle = a + (e.rev ? Math.PI : 0)
      const conflict = [p, p.trailer, ...c.near].some((b) => {
        if (!b) return false
        // On short curved links the following driver can still face
        // across our lane. Someone further back in the very same queue
        // cannot claim priority over its head at the next give-way line.
        if (
          !e.circle &&
          !e.mini &&
          b.lane?.events?.some(
            (other) =>
              other.kind === e.kind &&
              other.r === e.r &&
              other.rev === e.rev &&
              other.s === e.s &&
              nodeDistance(b, other) > d + 1 &&
              nodeDistance(b, other) < 45,
          )
        )
          return false
        if (!e.circle && !e.mini && b.move?.lead === c && b.move === c.move) return false
        // Stationary queues defer to the ordinary junction reservation
        // after a mutual wait. Moving traffic and the player retain priority.
        if (
          !e.circle &&
          !e.mini &&
          b.lane &&
          b.still != null &&
          time - b.still > 1.5 &&
          // A negotiated move has already checked its path against
          // stationary bodies and clears the leader's standstill timer.
          ((c.still != null && time - c.still > 1.5) || c.move?.lead === c)
        )
          return false
        if (Math.abs((b.lift ?? 0) - (c.lift ?? 0)) > 3.8) return false
        if (
          e.mini &&
          b !== p &&
          b.lane?.nodes?.some((n) => n.id === e.id && n.mini && Math.abs(nodeDistance(b, n)) < 45)
        )
          return false
        const dx = x - b.x,
          dz = z - b.z
        const ahead = dx * Math.sin(b.a) - dz * Math.cos(b.a)
        const right = -dx * Math.cos(angle) - dz * Math.sin(angle)
        if ((e.circle || e.mini) && right < 0) return false
        if (Math.abs(Math.sin(b.a - angle)) < 0.24 && !e.circle) return false
        return (
          ahead > -5 &&
          ahead < Math.max(7, (b.v ?? 0) * 3 + 5) &&
          Math.abs(dx * Math.cos(b.a) + dz * Math.sin(b.a)) < 12
        )
      })
      if (!conflict) continue
    }
    stop = Math.min(stop, Math.max(0, gap - 0.8))
  }
  if (current) {
    const { r, rev } = current
    cap = Math.min(
      cap,
      (c.type === 'lorry' ? truckLimit(r, rev) : r.limits[+rev]) * mph,
      r.circle ? 7.4 : Infinity,
    )
  }
  return { cap, stop, road: current?.r }
}
