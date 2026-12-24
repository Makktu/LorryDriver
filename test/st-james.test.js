import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { district, roads, nearby, liftAt } from '../src/map.js'
import { footprintIndex } from '../src/buildings.js'
import { approachWalls, jamesPlot, jamesBuilding, ironBridge, schoolFence } from '../src/st-james.js'
import { remembrance } from '../src/remembrance.js'
import { rng } from '../src/art.js'

const terrain = { height: () => 0 }
function frame(x, z, a, level = 0) {
  const pt = (u, v) => [x + Math.cos(a) * u + Math.sin(a) * v, z - Math.sin(a) * u + Math.cos(a) * v]
  return {
    pt,
    box(u, y, v, w, h, d) {
      assert([u, y, v, w, h, d, level].every(Number.isFinite) && Math.min(w, h, d) > 0)
    },
    obstacle(u, v, w, d) {
      for (const i of [-0.5, 0.5])
        for (const j of [-0.5, 0.5]) {
          const p = pt(u + w * i, v + d * j),
            near = nearby(...p)
          assert(near.d > near.r.w, 'obstruction at ' + p)
        }
    },
  }
}

test('St James Lane plots retain all landmarks and place obstacles outside traffic lanes', () => {
  const buildings = []
  for (let i = 40; i <= 45; i++)
    for (let j = 80; j <= 82; j++) {
      const file = district.manifest[[i, j]]
      buildings.push(
        ...JSON.parse(gunzipSync(readFileSync('public/coventry/' + file + '.bin'))).buildings,
      )
    }
  const { shared } = footprintIndex(buildings)
  const counts = {}
  for (const [id, type, l, , ring] of buildings) {
    const [x, z] = [0, 1].map((k) => ring.reduce((a, p) => a + p[k], 0) / ring.length)
    if (remembrance(id, x, z)) continue
    if (!T.ShapeUtils.isClockWise(ring.map((p) => new T.Vector2(...p)))) ring.reverse()
    const faces = ring.map((p, i) => {
      const q = ring[(i + 1) % ring.length],
        dx = q[0] - p[0],
        dz = q[1] - p[1]
      return {
        cx: p[0] + dx / 2,
        cz: p[1] + dz / 2,
        a: -Math.atan2(dz, dx),
        w: Math.hypot(dx, dz),
        party: shared.has([p, q].sort().join('/')),
      }
    })
    const plot = jamesPlot(id, type, l, x, z, faces)
    if (!plot) continue
    counts[plot.kind] = (counts[plot.kind] ?? 0) + 1
    jamesBuilding({
      ...plot,
      id,
      frame,
      terrain,
      datum: 0,
      rand: rng(id),
      inYard: () => false,
      faces,
      sign(f, i, u, y, v, w, h) {
        assert(w > 0 && h > 0 && Number.isFinite(y))
      },
    })
  }

  for (const key of ['school', 'office', 'anne', 'post', 'marina', 'local', 'market', 'news', 'chicken'])
    assert.equal(counts[key], 1, key)
  assert.equal(counts.home, 178)
  assert.equal(counts.old, 3)
  assert.equal(counts.bungalow, 10)
  schoolFence(
    roads.find((r) => r.id === 43184426),
    frame,
    () => true,
  )
})
test('Willenhall Lane footbridge flanks the raised road and leaves both lanes clear', () => {
  const r = roads.find((r) => r.id === 4309428)
  assert(r.railRamp)
  let walls = 0
  ironBridge(
    r,
    (x, z, a, y) => {
      const f = frame(x, z, a, y)
      return {
        ...f,
        obstacle(...args) {
          walls++
          f.obstacle(...args)
        },
      }
    },
    (x, z) => liftAt(r, nearby(x, z).s),
  )
  assert.equal(walls, 16)
  for (const id of [28754265, 8030389])
    approachWalls(
      roads.find((r) => r.id === id && r.railRamp),
      frame,
      () => 0,
    )
})
