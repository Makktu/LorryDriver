import { kerbTravel } from './kerbs.js'
import { posts, streetPlate, clearKerb, freeOfPosts, gantrySpan } from './roadside.js'
import { barrierBatch, barrierEdge, barrierSpans, clearBarrier } from './barriers.js'
import { ironBridge, approachWalls, schoolFence } from './st-james.js'
import { parkingSite, carPark, site, driveway } from './precinct-parking.js'
import { deckLift, deckRoads, deckPoint } from './decks.js'
import { stations } from './fuel.js'
import { forecourt } from './forecourt.js'
import { garageFor, workshopOffset } from './maintenance.js'
import { groundCover, coverAt, countryside, railTexture, verges, hedgeLeaves } from './countryside.js'
import { clearFront } from './heritage.js'
import { gantries } from './gantries.js'
import { motorwayFurniture } from './motorway-art.js'
import { roundel, markings, signalHeads, clearPaint } from './markings.js'
import * as T from 'three'
import {
  cube,
  flat,
  canvas,
  texture,
  noise,
  surfaceGrain,
  rng,
  tau,
  wallTex,
  signTex,
  panel,
  canopy,
  windows,
  townClock,
  thatch,
  gable,
} from './art.js'
import { footprintIndex, wooded, town } from './buildings.js'
import { surfaces, surfaceMaterials } from './surfaces.js'
import { createStream, home, size } from './stream.js'
import { pedestrians } from './people.js'
import { liftAt, width, height, graph, localRoads, nearby, along, distance } from './map.js'

export function buildWorld(root, allYards, load, lightScene = () => {}) {
  const mat = (map) => new T.MeshLambertMaterial({ map })
  const stone = noise(228, 33),
    grass = surfaceGrain('grass')
  const normal = mat(null),
    brick = mat(wallTex()),
    tiles = mat(wallTex(true)),
    grain = mat(stone)
  const houseBricks = wallTex()
  houseBricks.repeat.set(2, 2)
  const clock = townClock()
  const ruralUniforms = { rippleTime: { value: 0 }, skyTint: { value: new T.Color() } }
  const shapes = {
    shelterGlass: [
      cube,
      new T.MeshPhongMaterial({ transparent: true, opacity: 0.29, depthWrite: false }),
    ],
    glow: [cube, new T.MeshBasicMaterial()],
    spray: [
      flat,
      new T.MeshLambertMaterial({ map: hedgeLeaves(), side: T.DoubleSide, alphaTest: 0.45 }),
    ],
    ballast: [cube, mat(railTexture())],
    silo: [new T.CylinderGeometry(0.5, 0.5, 1, 14), grain],
    bush: [new T.IcosahedronGeometry(0.65, 0), mat(grass)],
    thatch: [cube, mat(thatch())],
    clock: [flat, clock.material],
    gable: [gable(), normal],
    dome: [new T.SphereGeometry(0.5, 16, 10), normal],
    facade: [cube, mat(houseBricks)],
    box: [cube, normal],
    brick: [cube, brick],
    roof: [cube, tiles],
    path: [cube, grain],
    leaf: canopy(),
    litWindow: [
      cube,
      new T.MeshLambertMaterial({
        map: windows(),
        emissiveMap: windows(),
        emissive: 0xffb45c,
        emissiveIntensity: 0,
      }),
    ],
    glass: [cube, new T.MeshPhongMaterial({ map: windows(), specular: 0x535c6b, shininess: 34 })],
    spire: [new T.ConeGeometry(0.5, 1, 8), normal],
    round: [new T.CylinderGeometry(0.5, 0.5, 1, 8), normal],
    hedge: [cube, mat(grass)],
  }
  // Wear along the wheel tracks, slight discolouration by the gutter.
  const wearMap = texture(
    canvas(512, 8, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, w, 0)
      for (const [k, a] of [
        [0, 0.3],
        [0.055, 0.08],
        [0.11, 0],
        [0.155, 0.116],
        [0.22, 0.014],
        [0.28, 0.014],
        [0.345, 0.116],
        [0.4, 0],
        [0.5, 0.03],
        [0.6, 0],
        [0.655, 0.116],
        [0.72, 0.014],
        [0.78, 0.014],
        [0.845, 0.116],
        [0.89, 0],
        [0.945, 0.08],
        [1, 0.3],
      ])
        grad.addColorStop(k, 'rgba(25,22,20,' + a + ')')
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
    }),
  )
  const surfacesKit = surfaceMaterials(
    grass,
    stone,
    surfaceGrain('asphalt'),
    wearMap,
    surfaceGrain('paving'),
  )
  const buildingsKit = {
    stucco: new T.MeshLambertMaterial({ map: stone, vertexColors: true, side: T.DoubleSide }),
    brick: new T.MeshLambertMaterial({ map: wallTex(), vertexColors: true, side: T.DoubleSide }),
    tile: new T.MeshLambertMaterial({ map: wallTex(true), vertexColors: true, side: T.DoubleSide }),
  }
  const signs = new Map(
    ['give_way', 'stop', 5, 10, 15, 20, 30, 40, 50, 60, 70].map((v) => [v, roundel(v)]),
  )
  const railMaterial = new T.MeshLambertMaterial({ vertexColors: true })
  const shared = new Set([
    railMaterial,
    cube,
    flat,
    ...signs.values(),
    ...Object.values(shapes).flat(),
    ...Object.values(surfacesKit),
    ...Object.values(buildingsKit),
  ])
  for (const resource of shared)
    if (resource.isMaterial)
      for (const value of Object.values(resource)) if (value?.isTexture) shared.add(value)
  const ground = [],
    lamps = [],
    people = [],
    corridors = [],
    buildings = []
  function create(tile, raw, terrain) {
    const scene = new T.Group()
    const iterator = populate(tile, raw, terrain, scene)
    function dispose() {
      equipment.release(tile.id)
      iterator.return()
      scene.removeFromParent()
      const resources = new Set()
      scene.traverse((o) => {
        if (o.isInstancedMesh) o.dispose()
        if (o.geometry) resources.add(o.geometry)
        for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
          if (!material || shared.has(material)) continue
          resources.add(material)
          for (const value of Object.values(material)) if (value?.isTexture) resources.add(value)
        }
      })
      for (const r of resources) if (!shared.has(r)) r.dispose()
      scene.clear()
    }
    return {
      id: tile.id,
      scene,
      dispose,
      cancel: dispose,
      step() {
        const step = iterator.next()
        if (step.done) {
          Object.assign(this, step.value)
          lightScene(scene)
          root.add(scene)
        }
        return step.done
      },
    }
  }
  function* populate(tile, raw, terrain, scene) {
    const owns = (x, z) => home(x, z) === tile.id
    const roads = localRoads(tile.cx, tile.cz, size / 2 + 16)
    const parking = parkingSite(owns, allYards)
    const pumps = stations.filter((y) => owns(...y.bay))
    const yards = allYards.filter((y) => owns(...y.bay))
    const { buildings, rural = [] } = raw.get(tile.id)
    const cover = (x, z, pad) => coverAt(rural, x - tile.x, z - tile.z, pad)
    const fields = rural.some(([k]) => k === 'crop' || k === 'meadow')
    const country = fields && buildings.length < 24
    const water = rural.some(([k]) => ['canal', 'water', 'river', 'stream'].includes(k))
    const context = footprintIndex(
      tile.needs.flatMap((k) => raw.get(k).buildings),
      tile,
    )
    const { built } = context
    yield
    const heads = [],
      cells = [],
      lamps = [],
      ground = [],
      solids = [],
      batches = new Map()
    const o = new T.Object3D(),
      color = new T.Color()
    const rand = rng(106 + tile.i * 3391 + (tile.j - 45) * 53353),
      pick = (a) => a[Math.floor(rand() * a.length)]
    const grassMat = groundCover(surfacesKit.grassMat, tile, rural, ruralUniforms)
    const localYards = pads.filter((y) => Math.abs(y.x - tile.cx) < 230 && Math.abs(y.z - tile.cz) < 230)
    const inYard = (x, z, pad = 0) => localYards.some((y) => y.inside(x, z, pad))
    const kerbs = new Map()
    yield* surfaces(
      scene,
      terrain,
      ground,
      cells,
      { ...surfacesKit, grassMat },
      [...yards, ...pumps],
      roads,
      tile,
      owns,
      country,
      parking,
      inYard,
      kerbs,
    )
    const rails = barrierBatch()
    let current
    function rise(x, z) {
      if (!deckRoads.has(current)) return 0
      let best = Infinity,
        h = 0
      for (const e of current.parts) {
        const dx = x - e.x,
          dz = z - e.z,
          k = Math.min(e.len, Math.max(0, dx * e.dx + dz * e.dz))
        const d = (dx - k * e.dx) ** 2 + (dz - k * e.dz) ** 2
        if (d < best) {
          best = d
          h = liftAt(current, e.s + k)
        }
      }
      return deckLift(x, z, h)
    }
    function levelAt(x, z) {
      return terrain.height(x, z) + rise(x, z)
    }
    function add(type, x, y, z, w, h, d, c, a = 0, tilt = 0, roll = 0, level) {
      if ((level === undefined && h <= 0.1 && type === 'box') || type === 'path') {
        const pose = terrain.pose(x, z, -a, d / 2, d / 2, w / 2)
        tilt = pose.pitch
        roll = pose.roll
        level = pose.y + rise(x, z)
        if (deckRoads.has(current))
          tilt += Math.atan(
            (rise(x - (Math.sin(a) * d) / 2, z - (Math.cos(a) * d) / 2) -
              rise(x + (Math.sin(a) * d) / 2, z + (Math.cos(a) * d) / 2)) /
              d,
          )
      }
      const key = type + ':' + Math.floor(x / 115) + ':' + Math.floor(z / 115)
      if (!batches.has(key)) batches.set(key, { type, list: [] })
      o.position.set(x, y + (level ?? levelAt(x, z)), z)
      o.rotation.set(tilt, a, roll, 'YXZ')
      o.scale.set(w, h, d)
      o.updateMatrix()
      batches.get(key).list.push([o.matrix.clone(), color.set(c).clone()])
    }
    function solid(x, z, w, d, a = 0) {
      solids.push({
        lift: rise(x, z),
        x,
        z,
        w: w / 2,
        d: d / 2,
        c: Math.cos(a),
        s: Math.sin(a),
        r: Math.hypot(w, d) * 0.5,
      })
    }
    function frame(x, z, a, level = levelAt(x, z)) {
      const c = Math.cos(a),
        s = Math.sin(a)
      const pt = (u, v) => [x + c * u + s * v, z - s * u + c * v]
      function box(u, y, v, w, h, d, col, shape = 'box', tilt = 0, roll = 0) {
        const [X, Z] = pt(u, v)
        add(shape, X, y, Z, w, h, d, col, a, tilt, roll, level)
      }
      return { box, pt, obstacle: (u, v, w, d) => solid(...pt(u, v), w, d, a) }
    }
    const sightLines = []
    for (const r of roads)
      for (const c of r.controls)
        if (c.kind === 'signal') {
          const post = posts.get(c)
          if (post) sightLines.push([post.x, post.z])
        }
    const avoid = []
    function lamp(x, z, a, side) {
      const { box, pt } = frame(x, z, -a),
        metal = 0x535f65
      box(0, 3.75, 0, 0.105, 7.5, 0.105, metal, 'round')
      box(0, 0.65, 0, 0.175, 1.3, 0.175, 0x434c50, 'round')
      box(-side * 0.62, 7.48, 0, 1.45, 0.094, 0.105, metal, 'box', 0, -side * 0.21)
      box(-side * 1.52, 7.63, 0, 0.89, 0.145, 0.34, 0x46515a)
      box(-side * 1.52, 7.55, 0, 0.72, 0.032, 0.28, 0xfff9d9)
      box(0, 1.55, 0, 0.115, 0.17, 0.115, 0xfade41)
      const [lx, lz] = pt(-side * 1.52, 0)
      lamps.push({ lift: rise(x, z), x: lx, z: lz, y: levelAt(x, z) + 7.52, a, side })
      avoid.push([x, z])
      solid(x, z, 0.12, 0.12)
    }
    for (const r of roads) {
      yield
      current = r
      if (r.id === 43184426) schoolFence(r, frame, owns)
      if (r.id === 4309428) {
        if (owns(...r.points[0])) ironBridge(r, frame, levelAt)
      } else if (r.profile && (r.id === 28754265 || r.id === 8030389)) {
        if (owns(...r.points[0])) approachWalls(r, frame, levelAt)
      } else if (r.profile) {
        const level = (x, z, s) => terrain.height(x, z) + deckLift(x, z, liftAt(r, s))
        const base = rails.beam(0.47, -0.05, 0.53, 0xb0ada4)
        const top = rails.beam(0.14, 0.9, 1.06, 0x78858b)
        for (const side of [-1, 1]) {
          const edge = barrierEdge(r, side, 1.87, level)
          const clear = (s) => {
            if (liftAt(r, s) < 0.3) return false
            const { x, z } = edge(s)
            const [ex, ez, h] = deckPoint(r, s, x, z)
            if (Math.hypot(ex - x, ez - z) > 0.05) return false
            return clearBarrier(r, x, z, h)
          }
          for (const { a, b, x, z, y, yaw } of barrierSpans(r, 3, owns, edge, clear)) {
            base(a, b)
            top(a, b)
            frame(x, z, yaw, y).box(0, 0.7, 0, 0.12, 0.65, 0.13, 0x667275)
          }
        }
        for (let s = 2; s < r.len; s += 24) {
          const h = liftAt(r, s)
          const [x, z, a] = along(r, s)
          if (!owns(x, z)) continue
          if (
            h > 1.5 &&
            nearby(x, z, r).d > (r.railRamp ? 6.5 : 9) &&
            !built(x, z, 2) &&
            !cover(x, z, 5)
          ) {
            const { box } = frame(x, z, -a)
            box(0, -h / 2 - 0.35, 0, 2.4, h - 0.3, 1.45, 0x999689)
            box(0, -1, 0, r.w * 1.75, 0.65, 1.7, 0xb7b4aa)
            current = null
            solid(x, z, 2.4, 1.45, -a)
            solids.at(-1).pier = true
            current = r
          }
        }
      }
      if (water && !r.profile) {
        const cap = rails.beam(0.51, 0.71, 0.87, 0xc7bda6)
        const top = rails.beam(0.09, 1.195, 1.305, 0x46575a)
        for (const side of [-1, 1]) {
          const edge = barrierEdge(r, side, country && !r.motor ? 0.61 : 1.82, levelAt)
          const clear = (s, x, z) => {
            if (cover(x, z, 2) !== 'water' || inYard(x, z, 5)) return false
            const p = edge(s)
            return clearBarrier(r, p.x, p.z, 0)
          }
          for (const { a, b, x, z, y, yaw, length } of barrierSpans(r, 3, owns, edge, clear)) {
            const { box } = frame(x, z, yaw, y)
            box(
              0,
              0.31,
              0,
              0.42,
              0.86,
              Math.hypot(length, b.y - a.y) + 0.04,
              0x927665,
              'brick',
              Math.atan2(a.y - b.y, length),
            )
            cap(a, b)
            top(a, b)
            box(0, 1.05, 0, 0.075, 0.42, 0.075, 0x46575a)
          }
        }
      }
      markings(r, { owns, add, frame, heads, scene, levelAt, signs })
      if (r.motor) {
        motorwayFurniture(r, { owns, scene, levelAt, frame, rails, solid })
        continue
      }
      if (country && !r.profile && !r.ring) {
        verges(tile, rural, r, { frame, solid, terrain, cover, owns, built, inYard })
        continue
      }
      const major = r.name === 'St James Lane'
      if (r.ring) {
        if (r.exit) {
          const [x, z, a] = along(r, Math.max(0, r.len - 20))
          if (owns(x, z)) {
            const { box, pt } = frame(x, z, -a)
            const { feet, centre, width } = gantrySpan(r, Math.max(0, r.len - 20), 4.6)
            const size = feet.length === 1 ? 0.42 : 0.19
            for (const u of feet) box(u, 3.25, 0, size, 6.8, size, 0x596369)
            box(centre, 6.3, 0, width + 0.4, 0.32, 0.3, 0x545d62)
            box(-1.65, 6.35, 0.18, 5.45, 1.46, 0.16, 0x273434)
            const [u, v] = pt(-1.65, 0.28)
            panel(
              scene,
              signTex(
                r.exit === '1' ? 'J1   Foleshill Rd' : '↖  Exit   J' + r.exit,
                '#075540',
                '#fffdf4',
              ),
              u,
              levelAt(x, z) + 6.35,
              v,
              5.35,
              1.38,
              -a,
            )
          }
        }
      }
      const clear = (s) =>
        (graph[r.from].length < 3 || s > 6) && (graph[r.to].length < 3 || s < r.len - 6)
      for (const side of [-1, 1]) {
        for (let s = 2.15; s < r.len; s += 2.15) {
          const [x, z, a] = along(r, s, side * (r.w + 1.18))
          if (owns(x, z) && clear(s) && nearby(x, z, r).d > 7 && !inYard(x, z, 1)) {
            add('box', x, -0.017, z, 1.99, 0.008, 0.019, 0x8a8985, -a)
            if (Math.round(s / 2.15) % 14 === 5) {
              const [u, v] = along(r, s, side * (r.w - 0.17))
              add('box', u, 0.022, v, 0.29, 0.012, 0.49, 0x2c3034, -a)
              for (let j = -2; j <= 2; j++)
                add(
                  'box',
                  u + j * 0.08 * Math.sin(a),
                  0.031,
                  v - j * 0.08 * Math.cos(a),
                  0.29,
                  0.006,
                  0.029,
                  0x767877,
                  -a,
                )
            }
          }
        }
        if (major)
          for (let s = 0.5; s < r.len; s += 1) {
            if (!clear(s)) continue
            const [x, z, a] = along(r, s, side * (r.w + 0.11))
            if (!owns(x, z) || nearby(x, z, r).d < 5.3 || inYard(x, z)) continue
            if (!clearPaint(r, s, x, z, a, 0.225, 1)) continue
            if (parking && driveway(x, z)) continue
            if (clearPaint(r, s, ...along(r, s, side * (r.w - 0.45)), 0.3, 1.02)) {
              for (const k of [0.36, 0.55]) {
                const [X, Z] = along(r, s, side * (r.w - k))
                add('box', X, 0.014, Z, 0.09, 0.008, 1.02, 0xffcd50, -a)
              }
            }
          }
        for (let s = side === -1 ? 16 : 35; s < r.len - 6; s += 52) {
          const [x, z, a] = along(r, s, side * (r.w + 0.89))
          if (!owns(x, z) || inYard(x, z, 1) || built(x, z, 0.65) || nearby(x, z, r).d < 7) continue
          const h = liftAt(r, s)
          if (!clearKerb(x, z, h, 0.23) || !freeOfPosts(x, z, h, 1)) continue
          lamp(x, z, a, side)
        }
        if (!r.ring && r.len > 65) {
          const plate = streetPlate(r, side)
          if (!plate) continue
          const { x, z, yaw } = plate
          if (owns(x, z) && !inYard(x, z, 2) && !built(x, z, 1.4)) {
            const { box } = frame(x, z, yaw)
            for (const u of [-1, 1]) box(u, 0.48, 0, 0.063, 0.98, 0.065, 0x393c40)
            box(0, 1, 0, 2.73, 0.46, 0.07, 0x34373c)
            panel(
              scene,
              signTex(r.name.toUpperCase()),
              x + 0.04 * Math.sin(yaw),
              levelAt(x, z) + 1,
              z + 0.04 * Math.cos(yaw),
              2.7,
              0.43,
              yaw,
            )
          }
        }
      }
    }
    current = null
    for (const site of pumps) forecourt(scene, site, frame, terrain)
    yield* countryside(tile, raw, terrain, { frame, solid, inYard, built })
    yield* town(scene, cells, frame, solid, inYard, terrain, buildings, context, buildingsKit, cover)
    if (parking) carPark(frame, parking)
    const greens = [0x61903d, 0x729a41, 0x467444, 0x688747, 0x859d45, 0x407650, 0x798f41, 0x9fa94c]
    function tree(x, z, s) {
      if (
        clearFront(x, z) ||
        (x > 11415 && x < 11458 && z > 20105 && z < 20156) ||
        (parking && Math.abs(x - site.x - 8) < 33 && z > 20070 && z < 20131) ||
        (x > 10720 && x < 10762 && z > 20153 && z < 20189) ||
        cover(x, z, 2) ||
        sightLines.some(([u, v]) => Math.hypot(u - x, v - z) < 6)
      )
        return
      const root = pick(greens)
      // Vary tree habits without changing the placement seed.
      const habit = Math.sin(x * 1.2 + z * 0.79)
      const breadth = habit > 0.76 ? 0.64 : habit < -0.65 ? 1.13 : 1
      const height = habit > 0.76 ? 1.32 : habit < -0.65 ? 0.86 : 1
      solid(x, z, 0.32 * s, 0.32 * s)
      add('round', x, 2.18 * s, z, 0.47 * s, 4.5 * s, 0.47 * s, 0x604632)
      for (const k of [-1, 1])
        add(
          'round',
          x + k * 0.69 * s,
          3.94 * s,
          z,
          0.176 * s,
          2.62 * s,
          0.176 * s,
          0x564233,
          0,
          0,
          -k * 0.599,
        )
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4,
          b = i === 0 ? 0 : (1.1 + rand() * 0.9) * s,
          y = (i === 0 ? 7.4 : 4.5 + i * 0.34) * s
        const r = (1.7 + rand() * 0.95) * s
        const col = new T.Color(root).multiplyScalar(0.76 + rand() * 0.45 + (i === 0 ? 0.29 : 0))
        add(
          'leaf',
          x + breadth * b * Math.sin(a),
          4 * s + (y - 4 * s) * height,
          z + breadth * b * Math.cos(a),
          r * breadth,
          r * height * (1 + rand() * 0.45),
          r * breadth,
          col,
          a,
          (rand() - 0.5) * 0.5,
          (rand() - 0.5) * 0.45,
        )
      }
    }
    for (let i = 0; i < 365; i++) {
      if (i % 40 === 0) yield
      const x = tile.x + rand() * size,
        z = tile.z + rand() * size
      if (x < -90 || z < -90 || x > width + 90 || z > height + 90) continue
      const forest = wooded(x, z)
      if (!forest && rand() > 0.16) continue
      const n = nearby(x, z)
      if ((n.r && n.d < n.r.w + (n.r.motor ? 8 : 4)) || inYard(x, z, 4) || built(x, z, 3.6)) continue
      tree(x, z, forest ? 0.95 + rand() * 0.84 : 0.71 + rand() * 0.7)
    }
    for (const r of roads) {
      if (r.motor) continue
      const verge = rng(r.id)
      for (let s = 8; s < r.len; s += 18 + verge() * 15) {
        const [x, z] = along(r, s, (verge() < 0.5 ? -1 : 1) * (r.w + 2.85))
        if (
          owns(x, z) &&
          !built(x, z, 2.6) &&
          !inYard(x, z, 4) &&
          nearby(x, z, r).d > 7 &&
          avoid.every((p) => distance(p, [x, z]) > 4)
        )
          tree(x, z, 0.65 + rand() * 0.4)
      }
    }
    for (const y of yards) {
      const service = garageFor(y)
      const a = -y.a - (y.side * Math.PI) / 2
      // Local +Z faces the road.
      const wall = y.span - 1,
        gate = wall - 1,
        shed = (y.span - 4) * 2
      const [x, z] = y.pt(0, 39),
        { box, pt } = frame(x, z, a)
      const accent = pick([0x2678ae, 0xc9592a, 0x297171, 0x2e4d74])
      const base = terrain.height(x, z)
      const back = y.compact ? 3 : 0
      box(0, 3.76, back, shed, 7.55, 13 - 2 * back, 0xb2bfc6)
      solid(...pt(0, back), shed, 13 - 2 * back, a)
      box(0, 7.52, back, shed + 0.7, 0.63, 13.5 - 2 * back, accent)
      for (let j = 1 - shed / 2; j < shed / 2; j++) box(j, 3.4, 6.56, 0.084, 7, 0.09, 0x88979d)
      box(0, 6, 6.71, shed, 0.4, 0.3, accent)
      const [sx, sz] = pt(0, 6.94)
      panel(
        scene,
        signTex(y.name.toUpperCase(), '#172a41', '#fffcf1', 864),
        sx,
        base + 6.45,
        sz,
        14,
        1.77,
        a,
      )
      for (const slot of y.compact ? [-10, 0, 10] : [-20, -10, 0, 10, 20]) {
        const u = service && slot === -y.side * 10 ? -y.side * workshopOffset : slot
        const [dx, dz] = pt(u, 6.94)
        if (y.compact || Math.abs(slot) !== 10 || u !== slot) {
          box(u, 5.64, 7.08, 1.24, 0.121, 0.4, 0x545c60)
          const [lx, lz] = pt(u, 7.32)
          lamps.push({ x: lx, y: base + 5.6, z: lz, a, side: 0, yard: true })
        }
        panel(
          scene,
          signTex('0' + (slot / 10 + (y.compact ? 2 : 3)), '#ffbb26', '#1d2839', 150),
          dx,
          base + 5.26,
          dz,
          0.85,
          0.61,
          a,
        )
        box(u, 2.43, 6.74, 5, 4.86, 0.26, 0x30383e)
        box(u, 2.23, 6.9, 4.4, 4.43, 0.15, 0x707a82)
        for (let j = 0; j < 13; j++) box(u, 0.25 + j * 0.34, 7, 4.4, 0.04, 0.1, 0x43474c)
        for (const pane of [-1, 0, 1]) {
          box(u + pane * 1.32, 2.55, 7.07, 1.14, 0.45, 0.08, 0x1f2d3a)
          box(u + pane * 1.32, 2.55, 7.12, 0.99, 0.31, 0.035, 0x526c79)
        }
        for (const k of [-1, 1]) {
          box(u + k * 2.73, 0.63, 7.33, 0.22, 1.28, 0.22, 0xffba22, 'round')
          box(u + k * 2.73, 0.85, 7.33, 0.226, 0.25, 0.226, 0x252938, 'round')
        }
      }
      if (service) {
        const [gx, gz] = y.pt(workshopOffset, 31.73)
        panel(
          scene,
          signTex('WESTWAY HGV SERVICE', '#174a73', '#e9f6ff', 512),
          gx,
          base + 5.93,
          gz,
          4.8,
          0.67,
          a,
        )
        // The blue service apron is beside the yellow loading bay.
        for (const u of [workshopOffset - 3, workshopOffset + 3])
          for (let v = 15; v <= 29; v++) {
            const [X, Z] = y.pt(u, v)
            add('box', X, 0.023, Z, 0.14, 0.016, 1.02, 0x62bcea, a)
          }
        for (const v of [15, 29]) {
          const [X, Z] = y.pt(workshopOffset, v)
          add('box', X, 0.023, Z, 6, 0.016, 0.14, 0x62bcea, a)
        }
        const [bx, bz] = y.pt(workshopOffset, 27.6)
        const { box: paint } = frame(bx, bz, a)
        paint(0, 0.032, 0, 2.5, 0.025, 0.18, 0x62bcea)
        paint(0, 0.032, 0, 0.18, 0.025, 1.65, 0x62bcea)
      }
      for (const k of [-1, 1]) {
        solid(...pt(wall * k, 13 + back), 0.18, 38 - 2 * back, a)
        for (let j = -6 + back * 2; j < 32; j++) {
          const [wx, wz] = pt(wall * k, j + 0.5)
          add('box', wx, 0.93, wz, 0.18, 2.14, 1.01, 0x626b77, a)
        }
        const [gx, gz] = pt(gate * k, 32.4)
        const gateBox = frame(gx, gz, a).box
        for (const t of [-1, 1]) gateBox(t * 0.64, 1.38, 0, 0.115, 2.76, 0.115, 0x424950)
        panel(
          scene,
          signTex('GOODS IN', '#ffcd42', '#192b3c'),
          gx,
          terrain.height(gx, gz) + 2.5,
          gz,
          2.15,
          0.61,
          a,
        )
        gateBox(0, 0.7, -0.6, 0.27, 1.42, 0.27, 0xffbd19, 'round')
        for (const top of [0.52, 1.11]) gateBox(0, top, -0.6, 0.28, 0.23, 0.28, 0x282929, 'round')
        for (let j = y.compact ? 1 : 0; j < 8; j++)
          frame(...pt(wall * k, j * 5 - 4), a).box(0, 1, 0, 0.25, 2.3, 0.25, 0x363c44)
        for (let j = 0; j < 4; j++) {
          const u =
              k * (service && y.compact && k === -y.side ? wall - 3 + (j % 2) : wall - 6 + (j % 2) * 2),
            v = 10 + Math.floor(j / 2) * 2
          solid(...pt(u, v), 1.8, 1.8, a)
          box(u, 0.8, v, 1.8, 1.5, 1.8, 0xbf8a62)
          for (const band of [-0.56, 0.56]) box(u + band, 0.84, v, 0.064, 1.48, 1.81, 0x464c49)
          box(u, 1.11, v + 0.91, 0.52, 0.31, 0.03, 0xe6e1d5)
          box(u, 0.12, v, 1.9, 0.24, 1.9, 0x84552e)
        }
      }
    }

    const railGeometry = rails.finish()
    if (railGeometry) {
      const railMesh = new T.Mesh(railGeometry, railMaterial)
      railMesh.castShadow = railMesh.receiveShadow = true
      railMesh.boundingSphere = railGeometry.boundingSphere
      scene.add(railMesh)
      cells.push(railMesh)
    }
    for (const { type, list } of batches.values()) {
      yield
      const [geo, material] = shapes[type],
        m = new T.InstancedMesh(geo, material, list.length)
      list.forEach(([matrix, c], i) => {
        m.setMatrixAt(i, matrix)
        m.setColorAt(i, c)
      })
      m.castShadow = true
      m.receiveShadow = true
      m.computeBoundingSphere()
      scene.add(m)
      cells.push(m)
    }
    batches.clear()
    // Register each obstacle with the 24 m cells a lorry could touch it from.
    const grid = new Map()
    const cellId = (x, z) => Math.floor(x / 24) + 100000 * Math.floor(z / 24)
    for (const b of solids) {
      const r = b.r + 7
      for (let x = b.x - r; x <= b.x + r + 24; x += 24)
        for (let z = b.z - r; z <= b.z + r + 24; z += 24) {
          const id = cellId(x, z)
          if (!grid.has(id)) grid.set(id, [])
          grid.get(id).push(b)
        }
    }
    const walkers = pedestrians(scene, localYards, terrain, roads, built, owns)
    const corridors = rural
      .filter(([k]) => ['rail', 'river', 'canal'].includes(k))
      .map(([k, , line]) => [k, '', line.map(([x, z]) => [x + tile.x, z + tile.z])])
    return {
      cells,
      lamps,
      ground,
      buildings,
      walkers,
      kerbs,
      grid,
      built,
      cover,
      corridors,
      lights: signalHeads(scene, heads),
    }
  }
  const pads = [...allYards, ...stations]
  const stream = createStream(pads, create, load)
  const equipment = gantries(stream, lightScene)
  let revision = -1
  function refresh() {
    equipment.refresh()
    const token = stream.stats.built + stream.stats.released
    if (token === revision) return
    revision = token
    corridors.length = ground.length = lamps.length = people.length = buildings.length = 0
    for (const c of stream.active.values()) {
      ground.push(...c.ground)
      lamps.push(...c.lamps)
      people.push(...c.walkers.people)
      corridors.push(...c.corridors)
      buildings.push(...c.buildings)
    }
  }
  return {
    ...stream,
    reloadYards() {
      pads.splice(0, pads.length, ...allYards, ...stations)
      stream.reset()
      refresh()
    },
    corridors,
    ruralUniforms,
    clearView(a, b) {
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2)
      for (let i = 1; i < steps; i++) {
        const x = a.x + ((b.x - a.x) * i) / steps,
          z = a.z + ((b.z - a.z) * i) / steps
        if (stream.active.get(home(x, z))?.built(x, z, 0)) return false
      }
      return true
    },
    submerged(x, z) {
      return stream.active.get(home(x, z))?.cover(x, z) === 'water'
    },
    signals(time) {
      equipment.flash(time)
      for (const t of stream.active.values()) t.lights(time)
    },
    stream,
    lamps,
    ground,
    buildings,
    clock,
    windows: shapes.litWindow[1],
    roadMaterial: surfacesKit.road,
    async warm(x, z, progress) {
      await stream.warm(x, z, { progress })
      refresh()
    },
    kerbTravel: (x, z, u, v, h) => kerbTravel(stream.active, x, z, u, v, h),
    obstaclesAt(x, z) {
      const out = []
      equipment.obstacles(out)
      const id = Math.floor(x / 24) + 100000 * Math.floor(z / 24)
      for (const c of stream.active.values()) {
        const list = c.grid.get(id)
        if (list) out.push(...list)
      }
      return out
    },
    walkers: {
      people,
      update(dt, p, cars) {
        for (const c of stream.active.values()) c.walkers.update(dt, p, cars)
      },
      sync(p, time) {
        for (const c of stream.active.values()) c.walkers.sync(p, time)
      },
    },
    update(x, z) {
      const ready = stream.update(x, z)
      refresh()
      for (const chunk of stream.active.values())
        for (const cell of chunk.cells) {
          const { center: c, radius: r } = cell.boundingSphere
          cell.visible = (c.x - x) ** 2 + (c.z - z) ** 2 < (r + 245) ** 2
        }
      return ready
    },
  }
}
