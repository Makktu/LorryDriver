import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { district, nearby, origin, makeYards } from '../src/map.js'
import { Terrain } from '../src/terrain.js'
import { footprintIndex } from '../src/buildings.js'
import { frontage, remembrance, terrace, precinct } from '../src/remembrance.js'
import { parkingSite, carPark, driveway } from '../src/precinct-parking.js'
import { rng } from '../src/art.js'

test('Remembrance Road models fit their plots and leave the road clear', () => {
  const terrain = new Terrain(origin, district.pack)
  const buildings = []
  for (let i = 42; i <= 43; i++)
    for (let j = 80; j <= 81; j++) {
      const file = district.manifest[[i, j]]
      const tile = JSON.parse(gunzipSync(readFileSync('public/coventry/' + file + '.bin')))
      buildings.push(...tile.buildings)
      terrain.register(tile.tile)
    }
  const { shared } = footprintIndex(buildings)
  const counts = {}
  const frame = (x, z, a) => {
    const pt = (u, v) => [x + Math.cos(a) * u + Math.sin(a) * v, z - Math.sin(a) * u + Math.cos(a) * v]
    return {
      pt,
      box(u, y, v, w, h, d) {
        assert([u, y, v, w, h, d].every(Number.isFinite) && Math.min(w, h, d) > 0)
        assert(nearby(...pt(u, v)).d > 4)
      },
      obstacle(u, v, w, d) {
        const near = nearby(...pt(u, v))
        assert(near.d > near.r.w + Math.hypot(w, d) / 2)
      },
    }
  }
  for (const [id, , , , ring] of buildings) {
    const [x, z] = [0, 1].map((i) => ring.reduce((s, p) => s + p[i], 0) / ring.length)
    const kind = remembrance(id, x, z)
    if (!kind) continue
    if (kind === 'hall') assert.equal(id, 527917036)
    if (kind === 'cottages') assert.equal(id, 527917037)
    counts[kind] = (counts[kind] ?? 0) + 1
    const pts = ring.slice()
    if (!T.ShapeUtils.isClockWise(pts.map((p) => new T.Vector2(...p)))) pts.reverse()
    const faces = pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length],
        dx = q[0] - p[0],
        dz = q[1] - p[1]
      return {
        p,
        q,
        a: -Math.atan2(dz, dx),
        cx: p[0] + dx / 2,
        cz: p[1] + dz / 2,
        w: Math.hypot(dx, dz),
        party: shared.has([p, q].sort().join('/')),
      }
    })
    const front = frontage(kind, faces, x, z)
    assert(!front.party && front.w >= 3.8, String(id))
    const retail = kind === 'heron' || kind === 'parade'
    const build = retail ? precinct : terrace
    build({
      kind,
      id,
      terrain,
      datum: terrain.height(x, z),
      frame,
      front,
      faces,
      h: kind === 'hall' ? 3.18 : retail ? 4.48 : kind === 'service' ? 2.78 : 5.62,
      inYard: () => false,
      rand: rng(id),
      sign({ pt }, index, u, y, v, w, h) {
        assert(w > 0 && h > 0 && Number.isFinite(y))
        assert(nearby(...pt(u, v)).d > 6)
      },
    })
  }
  assert.deepEqual(counts, {
    parade: 1,
    heron: 1,
    clinic: 1,
    cottages: 1,
    hall: 1,
    service: 1,
    house: 68,
  })
})

test('Heron Foods parking only occupies the unused depot plot and keeps the road clear', () => {
  const yards = makeYards(() => 0)
  const owns = () => true
  assert.equal(parkingSite(owns, yards), undefined)
  const pt = parkingSite(
    owns,
    yards.filter((y) => y.name !== 'Remembrance Goods'),
  )
  assert(driveway(...pt(17, 4.11)))
  assert(!driveway(...pt(0, 4.11)))
  let shelters = 0,
    cars = 0
  carPark(
    (x, z, a) => ({
      box() {},
      obstacle(u, v, w, d) {
        const near = nearby(x + Math.cos(a) * u + Math.sin(a) * v, z - Math.sin(a) * u + Math.cos(a) * v)
        assert(near.d > near.r.w + Math.hypot(w, d) / 2)
        if (w > 5) shelters++
        if (d > 4) cars++
      },
    }),
    pt,
  )
  assert.equal(shelters, 2)
  assert(cars > 0 && cars < 42)
})
