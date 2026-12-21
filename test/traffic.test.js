import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createTraffic, overlaps, sizes } from '../src/traffic.js'
import { makeWalkers } from '../src/people.js'
import { makeYards, nearest, wrap, along, opening, roads, shortest, liftAt } from '../src/map.js'
import { start, Dispatch, drive } from '../src/sim.js'
const empty = () => {}
test('regional traffic retires old journeys when the player streams into another town', () => {
  const traffic = createTraffic()
  const yards = makeYards(() => 0.4)
  const weather = { minutes: 495, wet: 0, rain: 0, fog: 0 }
  for (const town of ['Coventry', 'Rugby', 'Nuneaton', 'Leamington Spa', 'Coventry']) {
    const y = yards.find((yard) => yard.town === town)
    const [x, z, a] = along(y.r, y.s, -y.r.w * 0.5)
    const p = { x, z, a, v: 0, lift: 0 }
    for (let i = 0; i < 40; i++) traffic.update(0.05, p, [], weather)
    const active = traffic.cars.filter((c) => !c.idle)
    assert(active.length > 5)
    assert(active.every((c) => c.lane && Math.hypot(c.x - x, c.z - z) < 500))
    assert(traffic.cars.filter((c) => c.idle).every((c) => !c.lane && !c.move && !c.near.length))
  }
})
test('motorways retain substantial overnight traffic while the morning peak remains busier', () => {
  for (const ref of ['M6', 'M69']) {
    const r = roads.filter((road) => road.mainline && road.ref === ref).sort((a, b) => b.len - a.len)[0]
    const density = (minutes) => {
      const ai = createTraffic()
      let count = 0
      for (let i = 0; i < 360; i++) {
        const [x, z, a] = along(r, r.len / 2 + i * 1.1, -r.w * 0.5)
        ai.update(0.05, { x, z, a, v: 22, lift: 0 }, [], { minutes })
        if (i < 100) continue
        const active = ai.cars.filter((c) => !c.idle)
        assert(active.every((c) => Math.hypot(c.x - x, c.z - z) < 500))
        const visible = active.filter((c) => Math.hypot(c.x - x, c.z - z) < 218)
        count += visible.length
        if (i % 10 === 0)
          for (let j = 0; j < visible.length; j++)
            for (let k = 0; k < j; k++)
              assert(!overlaps(visible[j], visible[k]), ref + ' traffic collided')
      }
      return count / 260
    }
    const night = density(120)
    const rush = density(495)
    assert(night >= 4.5, ref + ' overnight traffic is too sparse')
    assert(rush >= 12 && rush > night * 1.5, ref + ' morning peak is too sparse')
  }
})
test('the A426 and nearby Leicester Road sustain daytime traffic during a continuous drive', () => {
  const paths = [
    ['A426', shortest('27128721', '15827157').path],
    [
      'B4065',
      [roads.find((r) => r.ref === 'B4065' && r.name === 'Leicester Road' && r.len > 1000)].map((r) => ({
        r,
        from: r.from,
      })),
    ],
  ]
  for (const [ref, path] of paths) {
    const ai = createTraffic()
    let distance = 0,
      samples = 0,
      visible = 0,
      opposing = 0,
      gap = 0,
      longestGap = 0
    for (const { r, from } of path) {
      const rev = r.from !== from
      const speed = r.circle ? 7 : Math.min(20, r.limits[+rev] * 0.44704)
      for (let s = 0; s < r.len; s += speed * 0.05) {
        const u = rev ? r.len - s : s
        const [x, z, heading] = along(r, u, (rev ? 1 : -1) * r.w * 0.5)
        const a = heading + (rev ? Math.PI : 0)
        ai.update(0.05, { x, z, a, v: speed, lift: liftAt(r, u) }, [], { minutes: 900 })
        distance += speed * 0.05
        if (distance < 80 || r.ref !== ref) continue
        const local = ai.cars.filter(
          (c) => !c.idle && Math.hypot(c.x - x, c.z - z) < 218 && c.rules?.road?.ref === ref,
        )
        visible += local.length
        opposing += local.filter((c) => Math.cos(c.a - a) < -0.6).length
        samples++
        gap = local.length ? 0 : gap + speed * 0.05
        longestGap = Math.max(longestGap, gap)
      }
    }
    assert(samples > 500 && visible / samples >= 5, ref + ' traffic is too sparse')
    assert(opposing / samples >= 1.5, ref + ' has too little oncoming traffic')
    assert(longestGap < 100, ref + ' was empty for ' + longestGap.toFixed(0) + ' metres')
  }
})
test('Traffic passes a parked lorry on the left, queues behind it and never overlaps', () => {
  const traffic = createTraffic(),
    p = start(),
    walk = makeWalkers(makeYards(() => 0))
  assert.deepEqual(new Set(traffic.cars.map((c) => c.type)), new Set(Object.keys(sizes)))
  let stopped = false,
    passed = false,
    crossing = false
  for (let i = 0; i < 1800; i++) {
    walk.update(1 / 30, p, traffic.cars)
    traffic.update(1 / 30, p, walk.people)
    if (walk.people.some((b) => b.crossing && Math.abs(b.u) < 1)) crossing = true
    for (const c of traffic.cars) {
      assert(!overlaps(c, p), 'AI made contact with player')
      if (Math.hypot(c.x - p.x, c.z - p.z) > 14) continue
      const n = nearest(c.x, c.z)
      if (c.v < 0.1 && Math.abs(wrap(c.a - p.a)) < 0.5) stopped = true
      if (c.v > 3 && Math.abs(wrap(c.a - p.a)) > 2.9 && n.side > 0) passed = true
    }
  }
  assert(stopped && passed && crossing)
})
test('Vehicle yields when the player blocks a turn, then continues once it clears', () => {
  const ai = createTraffic(),
    c = ai.cars[0]
  ai.cars.splice(1)
  const turn = c.lane.nodes.find((n) => n.id === 'rem')
  c.s = turn.t - 27
  Object.assign(c, c.lane.sample(c.s))
  c.v = 10
  const p = { ...c.lane.sample(turn.t + 3), v: 0 }
  for (let i = 0; i < 240; i++) {
    ai.update(1 / 60, p)
    assert(!overlaps(c, p))
  }
  assert.equal(c.v, 0)
  assert(c.s < turn.t)
  p.x += 100
  for (let i = 0; i < 420; i++) ai.update(1 / 60, p)
  assert(c.s > turn.t + 5)
})
test('opposing stopped vehicles can negotiate a narrow road without a nearby junction', () => {
  const ai = createTraffic()
  ai.cars.splice(2)
  ai.reset(10)
  const [car, van] = ai.cars
  for (const [i, body] of ai.cars.entries()) {
    // Both paths deliberately lack junction nodes, reproducing a meeting
    // on a long road section outside the junction look-ahead window.
    const lane = {
      length: 1e9,
      nodes: [],
      events: [],
      sample: (s) => ({ x: 2000, z: i ? 1963 + s : 2030 - s, a: i ? Math.PI : 0, lift: 0 }),
    }
    const [w, d, max] = sizes[i ? 'van' : 'car']
    Object.assign(body, lane.sample(30), {
      lane,
      length: lane.length,
      s: 30,
      type: i ? 'van' : 'car',
      w,
      d,
      max,
      v: 0,
      still: 0,
      idle: false,
      retry: 0,
    })
  }
  const away = { x: 0, z: 0, a: 0, v: 0 }
  for (let i = 0; i < 100; i++) {
    ai.update(0.05, away)
    assert.equal(car.node, undefined)
    assert.equal(van.node, undefined)
    assert(!overlaps(car, van), 'deadlock recovery must retain collision clearance')
  }
  assert(car.s > 30 && van.s < 30, 'one vehicle should make room for the other')
})
test('Live crossing and moving queue keep clear of one another', () => {
  const ai = createTraffic(),
    p = { x: 0, z: 0, a: 0, v: 0 },
    walk = makeWalkers(makeYards(() => 0.2))
  for (let i = 0; i < 1500; i++) {
    walk.update(1 / 30, p, ai.cars)
    ai.update(1 / 30, p, walk.people)
    if (i % 5 === 0)
      for (const c of ai.cars) {
        assert(!c.near.some((b) => overlaps(c, b)))
        assert(!walk.people.some((b) => overlaps(c, b)))
      }
  }
  assert(ai.cars.filter((c) => c.v > 1).length > ai.cars.length * 0.5)
})
test('A pedestrian collision cancels collection or delivery, charges once and requires a fresh job', () => {
  for (const loaded of [false, true]) {
    const p = { ...start(), a: 0, v: 3 },
      job = new Dispatch(
        makeYards(() => 0),
        empty,
      )
    const ai = { cars: [], people: [{ x: p.x, z: p.z - 4.33, a: 1, w: 0.27, d: 0.21 }] }
    job.loaded = loaded
    job.earnings = 160
    for (let i = 0; i < 5; i++) drive(1 / 60, p, new Set(['w']), job, { solids: [] }, ai, empty)
    assert(job.failed)
    assert.equal(p.v, 0)
    assert.equal(job.earnings, -90)
    assert(!job.loaded)
    assert(!job.interact(p))
    assert.equal(job.count, 0)
    const from = job.from
    job.restart()
    assert(!job.failed)
    assert.notEqual(job.from, from)
    assert.equal(job.earnings, -90)
  }
})

test('Remembrance Road bike and St James Lane police car clear the turn with a distant player', () => {
  const traffic = createTraffic()
  const [car, bike] = ['car', 'bike'].map((type) =>
    traffic.cars.find(
      (c) =>
        c.type === type &&
        (type === 'bike' ? true : c.police) &&
        c.lane.nodes.some(
          (n) => n.id === 'rem' && (type === 'bike' ? n.turn > 1 : Math.abs(n.turn) < 0.1),
        ),
    ),
  )
  traffic.cars.splice(0, traffic.cars.length, car, bike)
  const [x, z, a] = along(opening, opening.len - 27, -2)
  for (const [dc, db] of [
    [32, 18],
    [24, 14],
    [18, 11],
    [13, 7],
    [10, 7],
    [7, 5],
  ]) {
    traffic.reset(0)
    const p = { x, z, a, v: 0 }
    for (const c of traffic.cars) {
      const turn = c.lane.nodes.find((n) => n.id === 'rem')
      const s = (turn.t - (c === car ? dc : db) + c.length) % c.length
      Object.assign(c, c.lane.sample(s), { s, v: c === car ? 9 : 5, idle: false, node: null })
    }
    for (let step = 0; step < 240; step++) {
      if (step === 120) p.x += 150
      traffic.update(0.05, p)
      assert(!overlaps(car, bike))
      assert(!overlaps(car, p) && !overlaps(bike, p))
    }
    for (const c of traffic.cars) {
      const turn = c.lane.nodes.find((n) => n.id === 'rem')
      const passed = (c.s - turn.t + c.length) % c.length
      assert(passed > 10 && passed < 200, c.type + ' blocked at ' + dc + '/' + db)
    }
  }
})
