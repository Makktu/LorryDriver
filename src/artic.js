// Metres, clockwise from north. The fifth wheel is over the drive bogie.
// The trailer origin is the box centre, 5.35 m behind its kingpin.
const pin = 5.35,
  hitch = 1.25,
  wheelbase = 8.9
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const ahead = (p, s) => ({ x: p.x + s * Math.sin(p.a), z: p.z - s * Math.cos(p.a) })
export function parked(yard) {
  const [x, z] = yard.pt(0, 24)
  return {
    x,
    z,
    a: angle(yard.a - (yard.side * Math.PI) / 2),
    w: 1.28,
    d: 6.8,
    lift: 0,
    v: 0,
    coupled: false,
  }
}
export function aligned(p, a = p.a) {
  const pivot = ahead(p, -hitch)
  return { ...ahead({ ...pivot, a }, -pin), a, w: 1.28, d: 6.8, lift: p.lift ?? 0, v: 0, coupled: true }
}
export function follow(p, t, dt) {
  // Project kingpin displacement onto the old trailer axle's lateral axis.
  // Midpoint integration reverses the articulation dynamics when backing.
  const q = ahead(p, -hitch),
    old = ahead(t, pin)
  const dx = q.x - old.x,
    dz = q.z - old.z
  const rate = (a) => (dx * Math.cos(a) + dz * Math.sin(a)) / wheelbase
  const mid = t.a + rate(t.a) / 2
  const a = angle(t.a + rate(mid))
  return { ...aligned(p, a), lift: t.lift, v: (dx * Math.sin(mid) - dz * Math.cos(mid)) / dt }
}
export function clearance(p, t) {
  const q = ahead(p, -hitch),
    k = ahead(t, pin)
  const dx = q.x - k.x,
    dz = q.z - k.z
  return {
    distance: Math.hypot(dx, dz),
    side: dx * Math.cos(t.a) + dz * Math.sin(t.a),
    gap: dx * Math.sin(t.a) - dz * Math.cos(t.a),
    bend: angle(p.a - t.a),
  }
}
export function dock(t, y) {
  const [u, v] = y.local(t.x, t.z)
  const bend = angle(t.a - y.a + (y.side * Math.PI) / 2)
  const offset = u - 6.8 * Math.sin(bend) * y.side
  return {
    u,
    offset,
    bend,
    remaining: 24 - v,
    ready:
      Math.abs(u) < 1.05 && Math.abs(offset) < 1.05 && Math.abs(v - 24) < 1 && Math.abs(bend) < 0.13,
  }
}
export function canHook(p, t) {
  const { distance, side, bend } = clearance(p, t)
  return (
    distance < 0.58 &&
    Math.abs(side) < 0.36 &&
    Math.abs(bend) < 0.22 &&
    Math.abs((p.lift ?? 0) - t.lift) < 0.8
  )
}
export function couple(p, job) {
  const t = p.trailer
  if (!t || job.wait) return
  if (Math.abs(p.v) > 0.05) return 'Stop before operating the fifth wheel'
  if (t.coupled) {
    if (!dock(t, job.target).ready) return 'Reverse squarely into the marked bay to release'
    t.coupled = false
    t.v = 0
  } else {
    if (!canHook(p, t)) return 'Line up the fifth wheel under the kingpin'
    Object.assign(t, aligned(p, t.a))
  }
  p.park = true
  p.v = p.cruise = 0
  job.update(0, p)
  job.report(
    'handling',
    t.coupled ? 'Fifth wheel locked • Landing legs raised' : 'Trailer released • Landing legs down',
  )
}
export function guide(p, job) {
  const t = p.trailer
  if (!t) return ''
  const yaw = Math.round((angle(p.a - t.a) * 180) / Math.PI)
  if (!t.coupled) {
    const { distance, side, bend } = clearance(p, t)
    if (job.loaded && job.inBay) return ''
    if (canHook(p, t)) return 'Stop • U to couple trailer'
    if (distance < 35)
      return (
        'Kingpin ' +
        distance.toFixed(1) +
        ' m • ' +
        Math.abs(side).toFixed(1) +
        ' m off line • ' +
        Math.round((Math.abs(bend) * 180) / Math.PI) +
        '°'
      )
    return ''
  }
  if (Math.abs(yaw) > 65) return 'Jackknife risk • Pull forward to straighten'
  const d = dock(t, job.target)
  if (d.ready) return job.loaded ? 'Stop • U to uncouple for unloading' : ''
  if (Math.abs(d.remaining) < 30 && Math.abs(d.u) < 25) {
    const degrees = Math.round((Math.abs(d.bend) * 180) / Math.PI)
    return (
      (d.remaining < 0 ? 'Forward ' : 'Reverse ') +
      Math.abs(d.remaining).toFixed(1) +
      ' m • Rear offset ' +
      Math.abs(d.offset).toFixed(1) +
      ' m • ' +
      degrees +
      '° to bay'
    )
  }
  return ''
}
