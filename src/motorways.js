// Local legends for mapped diverge nodes. Some OSM slips have neither a
// name nor a destination. Do not advertise a through route past the pack.
const exits = {
  574117: ['1', 'A426', 'Rugby'],
  574181: ['2', 'M69 • A46', 'Leicester / Coventry'],
  14743608: ['2', 'M69 • A46', 'Coventry / Leicester'],
  574192: ['3', 'A444', 'Bedworth / Coventry'],
  19747494: ['1', 'A5', 'Hinckley / Nuneaton'],
  337418: ['M6 J2', 'M6 • A4600', 'Birmingham / Rugby'],
  337449: ['', 'A46', 'Coventry'],
  1660655697: ['14', 'A452', 'Leamington Spa'],
  1597497691: ['15', 'A46', 'Warwick / Stratford'],
  331460: ['1', 'A45', 'Coventry'],
  331665: ['', 'A45', 'Dunchurch / Daventry'],
}
const through = {
  574181: 'Rugby',
  14743608: 'Birmingham',
  337418: 'Coventry',
}
export function configureMotorways(roads, graph, junctions = {}) {
  const next = (r) => graph[r.to].map(([, q]) => q).filter((q) => q.from === r.to && q !== r)
  const prev = (r) => graph[r.from].map(([, q]) => q).filter((q) => q.to === r.from && q !== r)
  for (const r of roads) if (r.motor) r.lanes = Math.round((2 * r.w - 0.7) / 3.65)
  for (const r of roads) {
    if (!r.motor) continue
    const forward = next(r)
    r.merge =
      r.slip &&
      forward.some((q) => q.mainline) &&
      graph[r.to].some(([, q]) => q.to === r.to && q.mainline)
    if (r.slip) {
      const incoming = prev(r).find((b) => b.mainline)
      const mergeInto = incoming && next(incoming).find((b) => b.mainline)
      const approach = r.merge ? prev(forward.find((q) => q.mainline)).find((q) => q.mainline) : null
      // Where the OSM ways converge, blend the left-lane centrelines
      // instead of steering AI across a through lane to reach the node.
      const main = approach ?? mergeInto
      if (main) {
        r.taper = Math.min(r.len, main.len, main.ref === 'M6' ? 175 : 80)
        r.shift = laneOffset(main) - laneOffset(r)
        if (approach) main.mergeLength = r.taper
        else main.splitLength = r.taper
      }
    }
    if (!r.mainline) continue
    const info = exits[r.to]
    if (!info) continue
    const [number, ref, destination] = info
    const j = junctions[r.to]?.[0] ?? number
    r.interchange = { j: j && (j.includes('J') ? j : 'J' + j), ref, destination, through: through[r.to] }
    // Place advance boards by distance along the approach, spanning way
    // boundaries, plus 300/200/100 yard countdown markers.
    for (const distance of [804.672, 402.336, 274.32, 182.88, 91.44, 32]) {
      let q = r,
        back = distance
      while (q && q.len < back) {
        back -= q.len
        q = prev(q).find((b) => b.mainline && b.ref === r.ref)
      }
      if (!q) continue
      ;(q.boards ??= []).push({ s: q.len - back, exit: r.interchange, distance })
    }
  }
  for (const r of roads) {
    if (!r.slip) continue
    let q = r
    const seen = new Set()
    while (q?.slip && !seen.has(q)) {
      seen.add(q)
      const choices = next(q).filter((b) => b.motor)
      q = choices.length === 1 ? choices[0] : null
    }
    if (q?.mainline) {
      const dir =
        q.ref === 'M6'
          ? q.points.at(-1)[0] > q.points[0][0]
            ? 'Rugby'
            : 'Birmingham'
          : q.ref === 'M69'
            ? 'Leicester'
            : q.ref === 'M40'
              ? q.points.at(-1)[0] > q.points[0][0]
                ? 'London'
                : 'Birmingham'
              : 'Coventry'
      r.join = q.ref + ' · ' + dir
      r.label = r.join
    } else r.label = (r.ref || 'Motorway') + ' slip road'
  }
}
export const laneOffset = (r, index = 0) => 3.65 * (index - (r.lanes - 1) / 2)

// The centre of the road is the OSM way. Lane zero is always the left lane.
export function chooseLane(c, road, index, leaving, traffic, closed = -1) {
  const heavy = ['lorry', 'bus'].includes(c.type)
  const max = road.lanes - 1 - (heavy && road.lanes >= 3 ? 1 : 0)
  const clear = Array(road.lanes).fill(true)
  let slower = false
  for (const b of traffic) {
    if (b === c || Math.abs((c.lift ?? 0) - (b.lift ?? 0)) > 3 || Math.cos(b.a - c.a) < 0.75) continue
    const dx = b.x - c.x,
      dz = b.z - c.z
    const d = dx * Math.sin(c.a) - dz * Math.cos(c.a)
    const side = dx * Math.cos(c.a) + dz * Math.sin(c.a)
    const gap = (c.d ?? 4) + (b.d ?? 4) + 7
    const relative = (b.v ?? 0) - c.v
    for (let k = 0; k < clear.length; k++) {
      if (Math.abs(side - (k - index) * 3.65) > 2.85) continue
      if (
        d > -gap - Math.max(0, relative) * 4 &&
        d < gap + Math.max(0, -relative) * 4 + Math.max(0, c.v)
      )
        clear[k] = false
      if (k === index && d > 0 && d < Math.max(52, c.v * 3.5) && b.v < c.desired - 1.2) slower = true
    }
  }
  if (closed >= 0) {
    clear[closed] = false
    if (index === closed) {
      const escape = index === 0 ? 1 : index - 1
      return escape <= max && clear[escape] ? escape : index
    }
  }
  if (!leaving && slower && index < max && clear[index + 1]) return index + 1
  if (index > 0 && clear[index - 1]) return index - 1
  return index
}
