import { crossings } from './railway.js'
import data from './rules.json' with { type: 'json' }
import { roads, graph, along, wrap, liftAt } from './map.js'

const nodes = new Map(data.nodes.map((n) => [n[0] + ',' + n[1], n]))
const tags = (r) => data.ways[r.id] ?? {}
const atNode = (p) => nodes.get(p.join(','))
const speed = (s) => (s?.endsWith(' mph') ? parseInt(s) : s ? 5 * Math.round(Number(s) / 8.04672) : 0)

export const mph = 0.44704
export const truckLimit = (r, rev) => Math.min(r.limits[+rev], r.oneway ? 60 : 50)
export function signalState(control, time) {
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
    const give =
      !r.circle &&
      !r.ring &&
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
      const [x, z, kind, dir] = tag
      const at = r.parts[i]?.s ?? r.len
      if ((rev ? at === r.len : at === 0) || kind === 'mini_roundabout') continue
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
      add('give_way', end - direction * Math.min(6, r.len * 0.7), { circle, mini })
  }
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
    if (c.kind === 'give_way') {
      c.circle = graph[c.id].some(([, o]) => o.circle) && !r.circle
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
// Return the maximum speed and the distance the front bumper can travel.
// A driver already committed on amber must clear the crossing.
export function trafficRules(c, p, time, grip) {
  let cap = Infinity,
    stop = Infinity,
    latest = -Infinity,
    current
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
      if (light === 'green' || (light === 'amber' && gap < c.v * 0.25 + (c.v * c.v) / (7 * grip)))
        continue
    } else if (e.kind === 'stop') {
      if (c.stoppedAt === e) continue
      if (gap < 1.5 && c.v < 0.15) c.stoppedAt = e
    } else {
      cap = Math.min(cap, Math.sqrt((e.circle || e.mini ? 4.5 : 6) ** 2 + 4 * grip * gap))
      const [x, z, a] = along(e.r, e.s)
      const angle = a + (e.rev ? Math.PI : 0)
      const conflict = [p, ...c.near].some((b) => {
        if (Math.abs((b.lift ?? 0) - (c.lift ?? 0)) > 3.8) return false
        const dx = x - b.x,
          dz = z - b.z
        const ahead = dx * Math.sin(b.a) - dz * Math.cos(b.a)
        const right = -dx * Math.cos(angle) - dz * Math.sin(angle)
        if ((e.circle || e.mini) && right < 0) return false
        if (Math.abs(Math.sin(b.a - angle)) < 0.24 && !e.circle) return false
        return (
          ahead > -5 &&
          ahead < Math.max(7, b.v * 3 + 5) &&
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
