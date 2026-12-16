import test from 'node:test'
import assert from 'node:assert/strict'
import { fleetAt, serviceAt, isBusRoad } from '../src/bus-services.js'
import { nearby, district } from '../src/map.js'
import routes from '../src/bus-routes.json' with { type: 'json' }
const at = (name) => district.places.find(([n]) => n === name).slice(1)
test('Coventry double deckers follow the city boundary, including the eastern edge', () => {
  for (const town of ['Willenhall', 'Tile Hill', 'Earlsdon', 'Longford', 'Binley', 'Walsgrave'])
    assert.equal(fleetAt(...at(town)), 'coventry', town)
  for (const town of [
    'Bedworth',
    'Nuneaton',
    'Kenilworth',
    'Rugby',
    'Royal Leamington Spa',
    'Warwick',
    'Binley Woods',
  ])
    assert.equal(fleetAt(...at(town)), 'county', town)
  for (const town of ['Hinckley', 'Burbage']) assert.equal(fleetAt(...at(town)), 'hinckley', town)
})
test('mapped routes take priority and reversing direction selects the other terminus', () => {
  const x = 10860,
    z = 20364
  const { r } = nearby(x, z)
  assert.equal(r.name, 'St James Lane')
  assert(isBusRoad(r))
  for (const id of [7, 15, 19, 31, 43, 55, 67, 79]) {
    const out = serviceAt({ x, z, a: -1.99, id })
    const back = serviceAt({ x, z, a: Math.PI - 1.99, id })
    assert(routes.ways[out.key].includes(r.id))
    assert.equal(out.number, back.number)
    assert.notEqual(out.dest, back.dest)
  }
})
test('local services are available in each sector and use public numbers', () => {
  for (const [town, number] of Object.entries({
    Willenhall: '21',
    Longford: '20',
    Coundon: '7A',
    'Tile Hill': '6',
    Bedworth: '56',
    Nuneaton: '10',
    Kenilworth: 'X17',
    Rugby: '86',
    Hinckley: '158',
    Cubbington: '67A',
  })) {
    const [x, z] = at(town)
    const signs = Array.from({ length: 8 }, (_, i) => serviceAt({ x, z, id: 7 + i * 12, a: 0 }))
    assert(
      signs.some((s) => s.number === number),
      town,
    )
    for (const s of signs) assert.match(s.number, /^[UX]?\d+[A-Z]?$/)
  }
})
