// Store only the raised faces actually emitted by the tile. The apron covers
// a wheel's travel in a physics tick, including a turn about the rear axle.
const key = (x, z) => Math.floor(x / 8) * 100000 + Math.floor(z / 8)
export function indexKerb(grid, a, b, h) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    length = Math.hypot(dx, dz)
  if (length < 1e-5) return
  const sign = dx * a.nz - dz * a.nx > 0 ? 1 : -1
  const edge = {
    x: a.x,
    z: a.z,
    nx: (-dz * sign) / length,
    nz: (dx * sign) / length,
    dx: dx / length,
    dz: dz / length,
    length,
    h,
  }
  for (let i = Math.floor((Math.min(a.x, b.x) - 1) / 8); i * 8 <= Math.max(a.x, b.x) + 1; i++)
    for (let j = Math.floor((Math.min(a.z, b.z) - 1) / 8); j * 8 <= Math.max(a.z, b.z) + 1; j++) {
      const id = i * 100000 + j
      if (!grid.has(id)) grid.set(id, [])
      grid.get(id).push(edge)
    }
}

// Signed travel normal to the kerb. Use the strongest single crossing at
// a shared vertex, with positive motion going from tarmac to pavement.
export function kerbTravel(tiles, x, z, u, v, h) {
  const id = key(x, z)
  let result = 0
  for (const tile of tiles.values()) {
    const edges = tile.kerbs.get(id)
    if (!edges) continue
    for (const e of edges) {
      if (Math.abs(h - e.h) > 2.5) continue
      const motion = u * e.nx + v * e.nz
      if (Math.abs(motion) <= Math.abs(result)) continue
      const a = x - e.x,
        b = z - e.z
      const t = -(a * e.nx + b * e.nz) / motion
      if (t <= 0 || t > 1) continue
      const k = (a + t * u) * e.dx + (b + t * v) * e.dz
      if (k >= -1e-6 && k <= e.length + 1e-6) result = motion
    }
  }
  return result
}

// Transient suspension travel stays out of save files and terrain grades.
const states = new WeakMap()
const rest = { y: 0, pitch: 0, roll: 0, rear: 0, lean: 0 }
export const suspension = (p) => states.get(p) ?? rest
const trailerAxles = [2.17, 3.55, 4.93]
function spring(s, axis, velocity, dt, limit) {
  // Exact damped response, with a brief rebound then rapid settling.
  const y = s[axis],
    v = s[velocity]
  const decay = Math.exp(-9 * dt),
    c = Math.cos(17 * dt),
    b = Math.sin(17 * dt) / 17
  s[axis] = Math.max(-limit, Math.min(limit, decay * (y * c + (v + 9 * y) * b)))
  s[velocity] = decay * (v * c - (9 * v + 370 * y) * b)
}

export function kerbStep(dt, p, old, oldTrailer, model, travel) {
  let state = states.get(p)
  if (!state || state.model !== model.axles || Math.hypot(old[0] - state.x, old[1] - state.z) > 0.1) {
    state = { ...rest, model: model.axles, vy: 0, vp: 0, vr: 0, vt: 0, vl: 0 }
    states.set(p, state)
  }
  state.x = p.x
  state.z = p.z
  let drag = 0,
    thump = 0
  function sweep(body, x, z, a, axles, extension, trailer) {
    if (x === body.x && z === body.z && a === body.a) return
    const sin = Math.sin(a),
      cos = Math.cos(a),
      ds = Math.sin(body.a) - sin,
      dc = Math.cos(body.a) - cos
    for (const axle of axles)
      for (const side of [-1, 1]) {
        const f = extension / 2 - axle,
          l = side * (trailer ? 1.03 : 1.032)
        const u = body.x - x + ds * f + dc * l,
          v = body.z - z - dc * f + ds * l
        const crossing = travel(x + sin * f + cos * l, z - cos * f + sin * l, u, v, body.lift ?? 0)
        if (!crossing) continue
        const normal = Math.abs(crossing) / dt
        const strength = normal / (normal + 5)
        const impulse = Math.sign(crossing) * strength * (crossing > 0 ? 1 : 0.78)
        // Share a wheel strike across the axle group. A trailer kick reaches
        // the tractor through the fifth wheel, behind the driver's seat.
        const kick = (impulse * 2) / axles.length
        thump = Math.max(thump, Math.abs(impulse) * (trailer ? 0.55 : 1))
        if (trailer) {
          state.vt += kick * 1.9
          state.vl += kick * side * 0.65
          state.vy += kick * 0.24
          state.vp -= kick * 0.09
        } else {
          state.vy += kick * 1.25
          state.vp += kick * (f > 0 ? 0.39 : -0.32)
          state.vr += kick * side * 0.67
        }
        drag += Math.abs(kick) * (crossing > 0 ? 0.19 : 0.055) * (trailer ? 0.55 : 1)
      }
  }
  if (dt > 0) {
    sweep(p, ...old, model.axles, model.extension, false)
    if (oldTrailer && p.trailer?.coupled)
      sweep(p.trailer, oldTrailer.x, oldTrailer.z, oldTrailer.a, trailerAxles, 0, true)
  }
  p.v -= Math.sign(p.v) * Math.min(Math.abs(p.v) * 0.08, drag)
  spring(state, 'y', 'vy', dt, 0.093)
  spring(state, 'pitch', 'vp', dt, 0.027)
  spring(state, 'roll', 'vr', dt, 0.033)
  spring(state, 'rear', 'vt', dt, 0.11)
  spring(state, 'lean', 'vl', dt, 0.035)
  return thump
}
