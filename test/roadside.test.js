import test from 'node:test'
import assert from 'node:assert/strict'
import { control, roads, along, liftAt, roadEdgesAt } from '../src/map.js'
import { posts, streetPlate, gantrySpan, supportOffset } from '../src/roadside.js'
import { markings } from '../src/markings.js'

function checkClearance(x, z, h, pad) {
  for (const e of roadEdgesAt(x, z)) {
    const k = Math.min(e.len, Math.max(0, (x - e.x) * e.dx + (z - e.z) * e.dz))
    if (Math.abs(liftAt(e.r, e.s + k) - h) >= 3.8) continue
    const gap = Math.hypot(x - e.x - k * e.dx, z - e.z - k * e.dz) - e.r.w
    if (gap < pad - 1e-6) assert.fail(`Only ${gap} m from ${e.r.name} at ${x},${z}`)
  }
}

test('every traffic control post clears adjoining carriageways and faces its approach', () => {
  let count = 0
  for (const r of roads)
    for (const c of r.controls) {
      if (
        !['signal', 'speed', 'stop'].includes(c.kind) &&
        !(c.kind === 'give_way' && (c.circle || c.mini))
      )
        continue
      const p = posts.get(c)
      assert.ok(p, `${r.index} missing ${c.kind}`)
      checkClearance(p.x, p.z, liftAt(r, c.s), 0.5)
      assert.ok(Math.cos(p.yaw + along(r, c.s)[2]) * (c.rev ? -1 : 1) > 0.999)
      count++
    }
  assert.ok(count > 10000)
})

test('street plates run along the pavement and face inwards on both kerbs', () => {
  let central = 0
  for (const r of roads) {
    if (r.ring || r.motor || r.len <= 65) continue
    for (const side of [-1, 1]) {
      const p = streetPlate(r, side)
      if (!p) continue
      if (r.name === 'Central Avenue') central++
      const pos = r.parts.find(
        (e) =>
          Math.abs((p.x - e.x) * e.dx + (p.z - e.z) * e.dz - e.len / 2) <= e.len / 2 + 1e-6 &&
          Math.abs((p.x - e.x) * Math.sin(p.yaw) + (p.z - e.z) * Math.cos(p.yaw) + r.w + 1.96) < 1e-5 &&
          Math.sin(p.yaw + e.a) * side < -0.999,
      )
      assert.ok(pos, `wrong direction on ${r.index}`)
      const h = liftAt(r, pos.s + (p.x - pos.x) * pos.dx + (p.z - pos.z) * pos.dz)
      for (const u of [-1.37, 0, 1.37])
        checkClearance(p.x + u * Math.cos(p.yaw), p.z - u * Math.sin(p.yaw), h, 0.79)
    }
  }
  assert.ok(central >= 2)
})

test('Radford Road draws the signal at its safe post, keeping the original control', () => {
  const r = roads[1798],
    heads = [],
    frames = []
  markings(r, {
    owns: () => true,
    add() {},
    scene: { add() {} },
    heads,
    levelAt: () => 0,
    frame: (...args) => {
      frames.push(args)
      return { box() {}, pt: () => [0, 0] }
    },
    signs: { get: () => null },
  })
  const c = r.controls.find((c) => c.kind === 'signal' && !c.rev)
  assert.ok(heads.some((h) => h.c === c))
  const p = posts.get(c)
  assert.ok(frames.some(([x, z, yaw]) => x === p.x && z === p.z && yaw === p.yaw))
})

test('Ring Road, motorway boards and variable limit gantries keep their supports off the road', () => {
  function check(r, s, u, pad = 0.65) {
    assert.ok(u !== null)
    const [x, z] = along(r, s, u)
    checkClearance(x, z, liftAt(r, s), pad)
  }
  function beam(r, s, w) {
    const { feet, centre, width } = gantrySpan(r, s, w)
    assert.ok(feet.length, `unsupported sign on ${r.index} at ${s}`)
    for (const u of feet) {
      assert.ok(Math.abs(u - centre) <= width / 2 + 0.001)
      check(r, s, u)
    }
  }
  for (const r of roads) {
    if (r.ring && r.exit) beam(r, Math.max(0, r.len - 20), 4.6)
    for (const { s, distance } of r.boards ?? []) {
      if (distance > 40 && distance < 300) check(r, s, supportOffset(r, s, -r.w - 1.35))
      else beam(r, s, r.w + 2.1)
    }
    if (r.slip && r.join && r.len > 95) check(r, 30, supportOffset(r, 30, -r.w - 1.9, 1.9), 1.9)
  }
  for (const { r, centres } of control.sites)
    for (const start of centres) {
      for (const s of [
        Math.max(22, start - 420),
        start,
        ...[120, 185, 300].map((d) => Math.min(r.len - 50, start + d)),
      ])
        beam(r, s, r.w + 1.64)
    }
})
