import routes from './bus-routes.json' with { type: 'json' }
import { district, nearby } from './map.js'

// Namespaced keys distinguish unrelated routes with the same public number.
const services = {
  3: ['Arena Park', 'Binley', 'City Centre'],
  6: ['Tile Hill', 'Victoria Farm', 'City Centre'],
  '6A': ['Tile Hill', 'Little Heath', 'City Centre'],
  7: ['Bell Green', 'Brownshill Green', 'City Centre'],
  '7A': ['Bell Green', 'Coundon', 'City Centre'],
  8: ['Allesley Park', 'Walsgrave', 'Ansty Road'],
  9: ['Green Lane', 'University Hospital', 'Rail Station'],
  11: ['Coventry', 'Leamington Spa', 'Kenilworth'],
  '12X': ['City Centre', 'University of Warwick', 'Rail Station'],
  13: ['Willenhall', 'Whitmore Park', 'Binley'],
  '13A': ['Willenhall', 'Whitmore Park', 'Binley Business Park'],
  14: ['City Centre', 'University of Warwick', 'Eastern Green & Tile Hill'],
  15: ['City Centre', 'Whitmore Park', 'Radford'],
  17: ['Fenside', 'University Hospital', 'City Centre'],
  '17A': ['Fenside', 'University Hospital', 'City Centre'],
  20: ['City Centre', 'Bedworth', 'Foleshill Road'],
  '20A': ['Rail Station', 'University Hospital', 'Bell Green'],
  21: ['Willenhall', 'Wood End', 'City Centre'],
  22: ['City Centre', 'Victoria Farm', 'Little Heath'],
  '22A': ['City Centre', 'Longford', 'Little Heath'],
  51: ['City Centre', 'University Hospital', 'Coundon & Longford'],
  60: ['University of Warwick', 'Arena Park', 'University Hospital'],
  703: ['University Hospital', 'Arena Park', 'Bell Green'],
  82: ['Coventry', 'Solihull', 'Meriden'],
  87: ['Coventry', 'Solihull', 'Balsall Common'],
  X1: ['Coventry', 'Birmingham', 'Birmingham Airport'],
  X30: ['Rail Station', 'Ansty Park', 'Ansty Road'],
  56: ['Coventry', 'Nuneaton', 'Ash Green & Bedworth'],
  148: ['Coventry', 'Nuneaton', 'Bedworth'],
  '48C': ['Coventry', 'Nuneaton', 'Bedworth'],
  '48L': ['Nuneaton', 'Leicester', 'Hinckley'],
  N1: ['Nuneaton', 'Attleborough', 'George Eliot Hospital'],
  10: ['Nuneaton', 'Stockingford', 'Grove Farm'],
  R1: ['Coton Park', 'Hillmorton', 'Rugby Rail Station'],
  R2: ['Coton Park', 'Houlton School', 'Rugby Town Centre'],
  R9: ['Rugby', 'Clifton-upon-Dunsmore', 'Rail Station'],
  85: ['Coventry', 'Rugby', 'Brinklow & Newbold'],
  '85A': ['Coventry', 'Rugby', 'University Hospital'],
  '85B': ['Coventry', 'Rugby', 'Brinklow'],
  86: ['Coventry', 'Rugby', 'Binley'],
  63: ['Rugby', 'Leamington Spa', 'Southam'],
  '67A': ['Leamington Spa', 'Cubbington', 'Lillington'],
  L1: ['Warwick', 'Whitnash', 'Leamington Spa'],
  X17: ['Coventry', 'Warwick', 'Kenilworth & Leamington'],
  X18: ['Coventry', 'Stratford-upon-Avon', 'Leamington & Warwick'],
  U1: ['University of Warwick', 'Leamington Spa', 'University Interchange'],
  U2: ['University of Warwick', 'Leamington Spa', 'University Interchange'],
  H7: ['Burbage', 'Nuneaton', 'Hinckley'],
  158: ['Leicester', 'Nuneaton', 'Hinckley'],
  X6: ['Coventry', 'Leicester', 'Hinckley'],
}
const places = new Map(district.places.map(([n, x, z]) => [n, [x, z]]))
Object.entries({
  Coventry: [7410, 18030],
  'City Centre': [7410, 18030],
  'Rail Station': [7350, 18700],
  'Wood End': [10555, 14457],
  'University Hospital': [12300, 16500],
  'Arena Park': [8800, 13400],
  'Victoria Farm': [9880, 13030],
  'Little Heath': [9120, 14600],
  'Green Lane': [6200, 21100],
  'University of Warwick': [3690, 21200],
  'Leamington Spa': [5717, 30987],
  'Ansty Park': [14600, 14600],
  Birmingham: [-17000, 11000],
  Solihull: [-10500, 17600],
  'Stratford-upon-Avon': [-6400, 44500],
  Leicester: [32600, -7600],
  'Coton Park': [24800, 19300],
  'Houlton School': [28500, 22200],
}).forEach(([key, p]) => places.set(key, p))

// A mapped way takes priority. The nearest sector fills in residential streets
// and towns where route relations are sparse or incomplete.
const sectors = [
  ['City Centre', '3 7 8 9 12X 13 17 20 21 X1'],
  ['Willenhall', '21 13 13A 60'],
  ['Binley', '3 13 13A 86'],
  ['Walsgrave', '8 9 17 703'],
  ['University Hospital', '9 17 20A 51 703'],
  ['Wood End', '21 703 7'],
  ['Bell Green', '7 7A 20A 703'],
  ['Longford', '20 22A 148'],
  ['Arena Park', '3 60 703'],
  ['Foleshill', '20 20A 22'],
  ['Holbrooks', '56 15 51'],
  ['Whitmore Park', '13 13A 15'],
  ['Radford', '13 15'],
  ['Coundon', '7 7A 51'],
  ['Allesley Park', '8 82 X1'],
  ['Tile Hill', '6 6A 14'],
  ['University of Warwick', '11 12X 14 60'],
  ['Earlsdon', '11 51'],
  ['Fenside', '17 17A 9'],
  ['Cheylesmore', '17 60'],
  ['Ansty Park', 'X30 85'],
  ['Bedworth', '56 48C 148 20'],
  ['Bedworth Heath', '56 48C'],
  ['Bulkington', '56 148 X6'],
  ['Nuneaton', 'N1 10 48C 48L 56 148 158'],
  ['Stockingford', '10 N1'],
  ['Attleborough', 'N1 48L H7'],
  ['Hinckley', '158 H7 48L X6'],
  ['Burbage', 'H7 158 X6'],
  ['Kenilworth', '11 X17'],
  ['Warwick', 'L1 X17 X18'],
  ['Leamington Spa', 'L1 X17 X18 U1 U2 63 67A'],
  ['Cubbington', '67A L1'],
  ['Whitnash', 'L1 U1 U2'],
  ['Brinklow', '85 85A 85B'],
  ['Wolston', '86'],
  ['Rugby', 'R1 R2 R9 85 86 63'],
  ['Coton Park', 'R1 R2 85'],
  ['Hillmorton', 'R1 R2'],
  ['Clifton-upon-Dunsmore', 'R9 R2'],
  ['Bilton', '63 86'],
].map(([name, refs]) => [...places.get(name), refs.split(' ')])

const byWay = new Map()
for (const [key, ways] of Object.entries(routes.ways)) {
  for (const id of ways) {
    if (!byWay.has(id)) byWay.set(id, [])
    byWay.get(id).push(key)
  }
}
export function isBusRoad(road) {
  return byWay.has(road.id)
}
export function fleetAt(x, z) {
  if (Math.hypot(x - 16625, z - 3126) < 3800) return 'hinckley'
  if (z < 10000 || z > 25000 || x > 16000) return 'county'
  let inside = false
  const ring = routes.city
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [u, v] = ring[j]
    if (b > z !== v > z && x < a + ((u - a) * (z - b)) / (v - b)) inside = !inside
  }
  return inside ? 'coventry' : 'county'
}
export function serviceAt({ x, z, a, id }, fleet = fleetAt(x, z)) {
  const road = nearby(x, z).r
  let refs = byWay.get(road?.id)
  // Some older relations extend the Coventry services beyond their termini.
  if (refs)
    refs = refs.filter(
      (k) => !((k === '20' && z < 9500) || (k === '13' && z > 21200) || (k === '148' && z < 5000)),
    )
  if (!refs?.length) {
    let best = Infinity
    for (const [u, v, choices] of sectors) {
      const d = (x - u) ** 2 + (z - v) ** 2
      if (d < best) {
        refs = choices
        best = d
      }
    }
  }
  const key = refs[(Math.floor(id / 12) + (id % 12)) % refs.length]
  const [from, to, via] = services[key]
  const score = (name) => {
    const [u, v] = places.get(name)
    return ((u - x) * Math.sin(a) - (v - z) * Math.cos(a)) / Math.max(1, Math.hypot(u - x, v - z))
  }
  const dest = score(to) > score(from) ? to : from
  return { fleet, key, number: key.replace(/^[HLNR]/, ''), dest, via }
}
