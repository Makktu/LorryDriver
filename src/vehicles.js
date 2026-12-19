import { fleet } from './fleet.js'
import { busModels } from './buses.js'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cube, panel, canvas, texture, contact, rng, tau } from './art.js'
import { createTraffic, sizes } from './traffic.js'

const stopColour = new T.Color(0xff4932)

function livery(rear) {
  return texture(
    canvas(rear ? 768 : 1536, 768, (g, w, h) => {
      g.fillStyle = '#f3f5f6'
      g.fillRect(0, 0, w, h)
      const poly = (fill, ...coords) => {
        g.fillStyle = fill
        g.beginPath()
        for (const [x, y] of coords) g.lineTo(x * w, y * h)
        g.closePath()
        g.fill()
      }
      poly('#10357b', [0, 0.73], [1, 0.73], [1, 1], [0, 1])
      poly('#1855b4', [0, 0.59], [0.92, 0.59], [0.68, 0.93], [0, 0.93])
      poly('#ff922d', [0, 0.54], [0.88, 0.54], [0.835, 0.61], [0, 0.61])
      if (!rear) {
        poly('#14419b', [0.865, 0], [1, 0], [1, 1], [0.545, 1])
        poly('#102d6a', [0.963, 0], [1, 0], [1, 1], [0.645, 1])
        poly('#ff922d', [0.818, 0], [0.846, 0], [0.526, 1], [0.498, 1])
      }
      g.save()
      g.translate(rear ? 57 : 77, 165)
      g.transform(1, 0, -0.21, 1, 0, 0)
      g.fillStyle = '#124199'
      g.font = '1000 ' + (rear ? 111 : 192) + 'px Arial'
      g.textAlign = 'center'
      g.fillText('WESTWAY', rear ? 338 : 523, 110, rear ? 655 : 1050)
      g.fillStyle = '#102e61'
      g.font = 'bold ' + (rear ? 38 : 50) + 'px Arial'
      g.fillText('L  O  G  I  S  T  I  C  S', rear ? 338 : 510, 182)
      g.restore()
      for (let i = 0; i < 3; i++) {
        const x = (rear ? 0.38 : 0.3) + i * 0.069
        poly(
          i === 2 ? '#ff8a21' : '#1551a6',
          [x, 0.065],
          [x + 0.06, 0.065],
          [x + 0.018, 0.157],
          [x - 0.042, 0.157],
        )
      }
      g.fillStyle = '#fff'
      g.font = 'bold 31px Arial'
      g.fillText('COVENTRY   /   UK', rear ? 59 : 82, 626)
      if (!rear)
        for (let i = 0; i < 150; i++) {
          g.fillStyle = i % 2 ? '#20242809' : '#ffffff09'
          g.fillRect((i * w) / 150, 0, 5, h)
        }
    }),
  )
}
function plate(s) {
  return texture(
    canvas(384, 84, (g) => {
      g.fillStyle = '#ffcf29'
      g.fillRect(0, 0, 384, 84)
      g.fillStyle = '#101923'
      g.font = 'bold 74px Arial'
      g.textAlign = 'center'
      g.fillText(s, 192, 69, 361)
    }),
  )
}
const cyl = new T.CylinderGeometry(1, 1, 1, 24)
function builders(group) {
  const materials = {}
  function part(geo, col, x, y, z, w, h, d, roll = 0, tilt = 0) {
    const mat = col.isMaterial
      ? col
      : (materials[col] ??= new T.MeshPhongMaterial({ color: col, shininess: 23, specular: 0x242627 }))
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    mesh.rotation.set(tilt, 0, roll)
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  return {
    box: (x, y, z, w, h, d, c, tilt = 0) => part(cube, c, x, y, z, w, h, d, 0, tilt),
    soft: (x, y, z, w, h, d, c, r = 0.05) =>
      part(new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z, 1, 1, 1),
    wheel: (x, y, z, r, w, c) => part(cyl, c, x, y, z, r, w, r, Math.PI / 2),
  }
}
export function truck(model = fleet[0]) {
  const extra = model.extension
  const root = new T.Group(),
    body = new T.Group()
  root.add(body)
  const { box, soft, wheel } = builders(body),
    blue = model.colour,
    dark = 0x182029,
    black = 0x111519,
    chrome = 0xc0c9d1,
    glass = 0x253a4d
  const lamps = new T.MeshBasicMaterial({ color: 0xece8d9 })
  const brake = new T.MeshBasicMaterial({ color: 0xc62222 }),
    indicators = [],
    tyres = [],
    steered = [],
    beams = []
  contact(root, 4.8, 12 + extra)
  body.position.z = -extra / 2
  box(0, 0.71, extra / 2, 1.7, 0.38, 7.45 + extra, dark)
  soft(0, 1.26, -2.96, 2.43, 1.74, 2.03, blue, 0.16)
  soft(0, 2.37, -2.89, 2.34, 1.42, 1.88, glass, 0.16)
  soft(0, 3.05, -2.86, 2.46, 0.32, 2.07, blue, 0.15)
  soft(0, 3.31, -2.6, 2.23, 0.46, 1.49, blue, 0.22)
  soft(0, 3.5, -2.35, 2.16, 0.36, 0.95, blue, 0.16)
  box(0, 2.96, -3.89, 2.26, 0.15, 0.18, dark, 0.17)
  box(0, 1.12, -4, 1.68, 0.99, 0.05, black)
  for (let i = 0; i < 6; i++) box(0, 0.76 + i * 0.15, -4.04, 1.59, 0.053, 0.052, 0x4c5a69)
  box(0, 0.41, -3.94, 2.43, 0.29, 0.18, dark)
  if (model.artic) {
    box(0, 1.01, 0.15, 1.55, 0.2, 1.22, black)
    box(0, 1.5, -1.85, 1.85, 0.65, 0.14, chrome)
    for (const k of [-1, 1]) box(k * 0.88, 0.8, 1.85, 0.48, 0.22, 0.12, brake)
  } else {
    box(0, 2.53, 1.09 + extra / 2, 2.5, 2.71, 5.79 + extra, 0xe6e9e7)
    box(0, 1.12, 1.09 + extra / 2, 2.55, 0.19, 5.96 + extra, chrome)
    box(0, 3.91, 1.09 + extra / 2, 2.55, 0.087, 5.96 + extra, 0xe9ecec)
    box(0, 3.945, 1.1 + extra / 2, 2.38, 0.031, 5.66 + extra, 0xc7cdd1)
    for (let i = 0; i < 13 + Math.round(extra / 0.43); i++)
      box(0, 3.966, -1.52 + i * 0.43, 2.33, 0.013, 0.028, 0xa6adb5)
    for (const k of [-1, 1]) {
      box(k * 1.19, 3.99, 4.042 + extra, 0.125, 0.061, 0.04, 0xfb5525)
      box(k * 1.046, 0.604, 3.404, 0.446, 0.093, 0.065, chrome)
      for (let j = 0; j < 4; j++)
        box(k * 1.21, 1.94 + j * 0.38, 4.061 + extra, 0.038, 0.039, 0.028, 0x4a5159)
    }
    panel(body, livery(true), 0, 2.55, 4.003 + extra, 2.44, 2.56)

    box(0, 0.78, 3.94 + extra, 2.46, 0.39, 0.21, dark)
    box(0, 0.39, 3.99 + extra, 2.49, 0.17, 0.18, chrome)
    box(0, 0.8, 4.06 + extra, 0.7, 0.188, 0.05, black)
    panel(body, plate('CV26 WST'), 0, 0.8, 4.09 + extra, 0.637, 0.145)
    box(0, 2.55, 4.017 + extra, 0.023, 2.59, 0.025, 0x535b64)
  }
  const side = model.artic ? null : livery(false)
  for (const s of [-1, 1]) {
    if (!model.artic) {
      panel(body, side, 1.256 * s, 2.55, 1.09 + extra / 2, 5.75 + extra, 2.635, (s * Math.PI) / 2)
      for (const z of [-1.77, 3.974 + extra]) {
        box(s * 1.238, 2.52, z, 0.062, 2.69, 0.093, chrome)
        box(s * 1.23, 3.75, z + 0.041, 0.069, 0.095, 0.024, 0xe6452d)
      }
      for (const u of [0.19, 0.87]) {
        box(s * u, 2.54, 4.04 + extra, 0.033, 2.51, 0.04, chrome)
        for (const h of [1.37, 1.69, 3.7]) box(s * u, h, 4.059 + extra, 0.087, 0.084, 0.04, 0x535b65)
        box(s * (u - 0.07), 1.62, 4.078 + extra, 0.2, 0.04, 0.055, chrome)
      }
      for (const h of [1.46, 2.48, 3.57]) box(s * 1.13, h, 4.052 + extra, 0.21, 0.075, 0.084, chrome)
      for (const y of [1.28, 3.82]) box(s * 0.62, y, 4.026 + extra, 1.19, 0.05, 0.02, 0xf15037)
      box(s * 1.194, 2.54, 4.032 + extra, 0.043, 2.54, 0.02, 0xf15037)
    }
    const amber = new T.MeshBasicMaterial({ color: 0xf38516 })
    indicators.push(amber)
    if (!model.artic) {
      box(s * 0.9, 0.79, 4.062 + extra, 0.59, 0.228, 0.06, black)
      box(s * 0.864, 0.79, 4.099 + extra, 0.22, 0.17, 0.052, brake)
      box(s * 1.077, 0.79, 4.099 + extra, 0.15, 0.17, 0.052, amber)
      box(s * 0.69, 0.79, 4.099 + extra, 0.095, 0.17, 0.051, 0xf6eddf)
      box(s * 0.83, 0.39, 4.091 + extra, 0.48, 0.087, 0.03, 0xe63d30)
      box(s * 0.75, 0.49, 3.97 + extra, 0.089, 0.57, 0.091, dark)
    } else box(s * 0.63, 0.8, 1.85, 0.16, 0.22, 0.12, amber)
    box(s * 1.018, 0.41, model.axles.at(-1) + 0.71, 0.46, 0.52, 0.062, black)
    box(s * 1.18, 2.48, -2.22, 0.132, 1.05, 0.52, blue)
    box(s * 1.125, 2.48, -3.72, 0.145, 1.05, 0.14, blue)
    box(s * 1.214, 1.74, -2.45, 0.12, 0.062, 0.27, black)
    box(s * 1.235, 1.4, -2.96, 0.073, 0.09, 1.81, 0xff9024)
    box(s * 1.38, 2.56, -3.52, 0.49, 0.06, 0.075, dark)
    soft(s * 1.49, 2.33, -3.52, 0.26, 0.651, 0.24, dark)
    box(s * 1.49, 2.33, -3.39, 0.198, 0.56, 0.04, 0x8298aa)
    box(s * 1.019, 0.83, -3.98, 0.29, 0.27, 0.081, lamps)
    box(s * 1.019, 1.02, -3.986, 0.29, 0.062, 0.081, amber)
    const start = model.axles.length === 4 ? -0.88 : -2.78,
      end = model.axles.length === 2 ? 2.48 : model.axles.at(-2),
      gap = end - start - 1.45
    box(s * 1.019, 0.7, (start + end) / 2, 0.42, 0.62, Math.min(1.88, gap), 0x727f88)
    box(s * 1.183, 0.67, (start + end) / 2, 0.13, 0.084, gap, chrome)
    box(s * 1.183, 0.46, (start + end) / 2, 0.13, 0.084, gap, chrome)
    for (let i = 0; i < 6; i++)
      box(s * 1.285, 1.12, i * (1.035 + extra / 5) - 1.55, 0.035, 0.085, 0.165, 0xff971d)
    for (const z of model.axles) {
      // Steered axles (both front axles on the eight-wheeler) turn about a
      // kingpin at the tyre centre; the rest stay fixed to the chassis.
      const steers = z < -0.8,
        hub = steers ? new T.Group() : body,
        [ox, oy, oz] = steers ? [s * 1.032, 0.538, z] : [0, 0, 0],
        part = steers ? builders(hub).wheel : wheel
      if (steers) {
        hub.position.set(ox, oy, oz)
        body.add(hub)
        steered.push({ hub, s, z })
      }
      part(s * 1.032 - ox, 0.538 - oy, z - oz, 0.537, 0.408, black)
      part(s * 1.235 - ox, 0.538 - oy, z - oz, 0.424, 0.022, 0x23272b)
      part(s * 1.248 - ox, 0.538 - oy, z - oz, 0.324, 0.023, chrome)
      part(s * 1.266 - ox, 0.538 - oy, z - oz, 0.245, 0.044, 0x52606b)
      part(s * 1.286 - ox, 0.538 - oy, z - oz, 0.146, 0.08, chrome)
      const spin = new T.Group()
      spin.position.set(s * 1.3 - ox, 0.538 - oy, z - oz)
      tyres.push(spin)
      hub.add(spin)
      for (let j = 0; j < 8; j++) {
        const a = (j * tau) / 8,
          m = wheel(0, 0.187 * Math.sin(a), 0.187 * Math.cos(a), 0.026, 0.032, 0xb6beca)
        spin.add(m)
      }
    }
    const light = new T.SpotLight(0xfff2d6, 0, 56, 0.37, 0.79, 1.3)
    light.position.set(s, 1, -4.05 - extra / 2)
    light.target.position.set(s * 2.3, 0.05, -23)
    root.add(light, light.target)
    beams.push(light)
  }
  const wipers = [-0.4, 0.73].map((x) => {
    const pivot = new T.Group()
    pivot.position.set(x, 2.18, -3.895)
    const blade = box(-0.37, 0, 0, 0.76, 0.035, 0.035, dark)
    pivot.add(blade)
    body.add(pivot)
    return pivot
  })
  // Batch the fixed painted parts. Keep moving wheels, lamps and textured faces separate.
  const fixed = body.children.filter((m) => m.material?.isMeshPhongMaterial)
  body.remove(...fixed)
  body.add(
    painted(fixed, new T.MeshPhongMaterial({ vertexColors: true, shininess: 23, specular: 0x242627 })),
  )
  for (const { hub } of steered) {
    const parts = hub.children.filter((m) => m.material?.isMeshPhongMaterial)
    hub.remove(...parts)
    hub.add(
      painted(parts, new T.MeshPhongMaterial({ vertexColors: true, shininess: 23, specular: 0x242627 })),
    )
  }
  for (const group of tyres) {
    const parts = group.children.slice()
    group.clear().add(painted(parts, new T.MeshLambertMaterial({ vertexColors: true })))
  }
  // The same wheelbase the handling uses, so the wheels match the turn.
  const wheelbase = model.artic ? 3.55 : 5.24 + extra * 0.6
  return {
    root,
    update(dt, v, steer, acc, braking, blink, lights, sweep, wheelAngle = 0) {
      // Ackermann: the inner wheel turns more, and a second steered axle,
      // nearer the rear, less.
      const t = Math.tan(wheelAngle)
      for (const { hub, s, z } of steered)
        hub.rotation.y = -Math.atan(
          ((wheelbase - (z - model.axles[0])) * t) / (wheelbase - s * 1.032 * t),
        )
      for (const arm of wipers) arm.rotation.z = -sweep
      for (const t of tyres) t.rotation.x -= (v * dt) / 0.537
      body.rotation.z = T.MathUtils.damp(
        body.rotation.z,
        steer * Math.min(1, v * v * 0.012) * 0.035,
        5,
        dt,
      )
      body.rotation.x = T.MathUtils.damp(body.rotation.x, acc * 0.0026, 5, dt)
      lamps.color.set(lights ? 0xfffaaf : 0xece8d9)
      brake.color.set(braking ? 0xff5541 : lights ? 0xff1c10 : 0x9e1716)
      indicators.forEach((m, i) => m.color.set(blink === i * 2 - 1 ? 0xffec60 : 0xde670f))
      for (const l of beams) l.intensity = lights ? 221 : 0
    },
  }
}
function markPatrol(c, root) {
  const { box } = builders(root)
  const sign = texture(
    canvas(384, 80, (g, w, h) => {
      g.fillStyle = '#103884'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#fff'
      g.font = 'bold 76px Arial'
      g.textAlign = 'center'
      g.fillText('POLICE', w / 2, 67)
    }),
  )
  const rear = texture(
    canvas(384, 96, (g, w, h) => {
      g.fillStyle = '#efff20'
      g.fillRect(0, 0, w, h)
      g.strokeStyle = '#ff3015'
      g.lineWidth = 26
      for (let y = -96; y < 120; y += 54) {
        g.beginPath()
        g.moveTo(0, y + 98)
        g.lineTo(w / 2, y)
        g.lineTo(w, y + 98)
        g.stroke()
      }
    }),
  )
  panel(root, rear, 0, 0.68, 2.119, 1.64, 0.4)
  panel(root, sign, 0, 1.22, 1.456, 0.89, 0.185)
  panel(root, sign, 0, 0.85, -2.16, 0.7, 0.146, Math.PI)
  box(0, 1.59, 0, 1.21, 0.065, 0.25, 0x1a2230)
  c.blues = [-1, 1].map((k) => {
    panel(root, sign, k * 0.955, 0.813, 0, 1.14, 0.24, (k * Math.PI) / 2)
    return box(k * 0.32, 1.668, 0, 0.61, 0.104, 0.24, new T.MeshBasicMaterial({ color: 0x1046b6 }))
      .material
  })
}
function car(col, estate, police) {
  const g = new T.Group(),
    { box, soft, wheel } = builders(g)
  soft(0, 0.71, 0, 1.85, 0.79, 4.22, col, 0.21)
  soft(0, 1.21, estate ? 0.35 : 0.13, 1.64, estate ? 0.81 : 0.65, estate ? 3.04 : 2.64, 0x263c4f, 0.24)
  soft(0, estate ? 1.59 : 1.505, estate ? 0.36 : 0.16, 1.56, 0.13, estate ? 2.91 : 2.31, col, 0.06)
  for (const k of [-1, 1]) {
    if (police)
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 2; j++) {
          if (!j && (i === 1 || i === 6)) continue
          box(
            k * 0.928,
            0.595 + j * 0.244,
            (i - 3.5) * 0.46,
            0.022,
            0.242,
            0.458,
            (i + j) % 2 ? 0xeaff1b : 0x105bc3,
          )
        }
    if (estate) {
      box(k * 0.6, 1.69, 0.45, 0.05, 0.06, 2.28, 0x35424a)
      box(k * 0.81, 1.29, 1.12, 0.05, 0.5, 0.1, col)
    }
    box(k * 0.841, 1.024, 0.14, 0.044, 0.039, 2.41, 0xb9c1c4)
    for (const door of [-0.1, 1.03]) box(k * 0.933, 0.95, door, 0.03, 0.047, 0.22, 0x92979b)
    box(k * 0.816, 1.26, 0.1, 0.048, 0.46, 0.132, 0x18222d)
    box(k * 0.932, 1.09, -0.89, 0.17, 0.145, 0.24, col)
    for (const z of [-1.34, 1.34]) {
      wheel(k * 0.84, 0.34, z, 0.34, 0.21, 0x16191d)
      wheel(k * 0.95, 0.34, z, 0.211, 0.03, 0xb5b6b4)
    }
    box(k * 0.606, 0.85, 2.101, 0.475, 0.173, 0.052, 0xea3634)
    box(k * 0.606, 0.85, -2.101, 0.475, 0.173, 0.052, 0xfff9dd)
  }
  box(0, 0.64, 2.119, 0.56, 0.144, 0.04, 0xffbc19)
  box(0, 0.63, -2.115, 0.57, 0.144, 0.04, 0xf0f0ed)
  box(0, 0.83, -2.115, 0.61, 0.161, 0.054, 0x151b21)
  return finish(g)
}
const glazingLight = { value: 1 }
function painted(meshes, material) {
  const pieces = meshes.map((m) => {
    const geom = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
    m.updateMatrix()
    geom.applyMatrix4(m.matrix)
    const c = new Float32Array(geom.attributes.position.count * 3)
    for (let i = 0; i < c.length; i += 3) m.material.color.toArray(c, i)
    geom.setAttribute('color', new T.BufferAttribute(c, 3))
    return geom
  })
  // Reflect a light sky and a dark roof line in the vehicle glazing.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glazingLight = glazingLight
    shader.fragmentShader =
      'uniform float glazingLight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(diffuseColor.b > diffuseColor.r * 2.45 && diffuseColor.r < .027 && diffuseColor.b < .09){
        vec3 ray=transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float skyline=.08+.044*sin(ray.x*19.)+.021*sin(ray.z*46.);
        vec3 reflected=mix(vec3(.025,.037,.045),vec3(.31,.45,.59),smoothstep(skyline-.038,skyline+.018,ray.y));
        outgoingLight=mix(outgoingLight,reflected*glazingLight,.47);
      }
      #include <opaque_fragment>
    `,
      )
  }
  const out = new T.Mesh(mergeGeometries(pieces), material)
  out.castShadow = true
  out.receiveShadow = true
  return out
}

function finish(g) {
  return painted(
    g.children,
    new T.MeshPhongMaterial({ vertexColors: true, shininess: 44, specular: 0x393a3e }),
  )
}
function commercial(type, col) {
  const g = new T.Group(),
    { box, soft, wheel } = builders(g)
  const [w, l] = sizes[type],
    van = type === 'van'
  const dark = 0x1c222a,
    glass = 0x233748,
    metal = 0xb3bdc8
  const R = van ? 0.36 : 0.5,
    axle = van ? 1.8 : 2.56
  box(0, 0.58, 0, w * 1.82, 0.46, l * 1.97, dark)
  if (van) {
    soft(0, 1.43, 0.43, 2, 2.17, 4.56, col, 0.15)
    soft(0, 0.88, -2.15, 1.97, 0.99, 1.12, col, 0.15)
    soft(0, 1.69, -1.71, 1.99, 1.01, 1.43, glass, 0.1).rotation.x = -0.28
    box(0, 1.35, 2.72, 0.03, 2, 0.02, dark)
    for (const s of [-1, 1]) box(s * 0.48, 1.87, 2.72, 0.81, 0.73, 0.03, glass)
    box(0, 0.87, -2.72, 0.98, 0.32, 0.05, dark)
  } else {
    soft(0, 1.65, -2.94, 2.37, 2.56, 2.07, col, 0.13)
    soft(0, 2.15, -3.07, 2.38, 1.02, 1.95, glass, 0.11)
    soft(0, 3, -2.69, 2.24, 0.68, 1.47, col, 0.29)
    box(0, 2.4, 1.13, 2.48, 2.68, 5.72, 0xf3f1e8)
    box(0, 1.18, -3.99, 1.52, 0.84, 0.06, dark)
    for (let i = 0; i < 6; i++) box(0, 0.91 + i * 0.12, -4.03, 1.45, 0.042, 0.04, metal)
    for (const x of [-0.84, -0.18, 0.18, 0.84]) box(x, 2.37, 4.014, 0.04, 2.57, 0.034, 0x777e87)
  }
  for (const s of [-1, 1]) {
    const x = s * w
    if (van) {
      box(s * 1.01, 1.02, 0, 0.047, 0.092, 4.99, dark)
      box(s * 1.01, 1.21, -1, 0.04, 0.056, 0.26, dark)
      box(s * 1.008, 1.58, 0.68, 0.025, 0.075, 3.26, 0x3295b0)
      box(s * 1.01, 1.04, -0.83, 0.043, 1.21, 0.025, 0x747b81)
    } else {
      for (const z of [-1.69, 3.935]) box(s * 1.249, 2.41, z, 0.04, 2.7, 0.1, metal)
      box(s * 1.25, 1.63, 1.12, 0.02, 0.72, 5.67, col)
      box(s * 1.25, 2.12, 1.12, 0.02, 0.09, 5.67, 0xe6af47)
      box(s * 1.15, 0.68, 0.02, 0.16, 0.22, 3.75, metal)
    }
    box(x * 1.015, van ? 1.69 : 2.21, -l + 0.54, 0.28, 0.078, 0.09, dark)
    soft(x * 1.107, van ? 1.64 : 2.08, -l + 0.54, 0.161, van ? 0.28 : 0.48, 0.16, dark)
    for (const z of [-axle, axle]) {
      wheel(x * 0.851, R, z, R, w * 0.263, 0x131619)
      wheel(x * 0.988, R, z, R * 0.65, 0.04, metal)
      wheel(x * 1.01, R, z, R * 0.4, 0.04, 0x485261)
      wheel(x * 1.03, R, z, R * 0.24, 0.03, metal)
    }
    box(x * 0.75, 0.85, -l, 0.34, 0.18, 0.052, 0xfff4dc)
    box(x * 0.81, 0.86, l, 0.23, 0.31, 0.05, 0xd42e24)
  }
  box(0, 0.66, -l, 0.55, 0.14, 0.05, 0xf0eee7)
  box(0, 0.667, l, 0.52, 0.134, 0.06, 0xf0b71d)
  return finish(g)
}
function motorcycle(col) {
  const g = new T.Group(),
    { box, wheel, soft } = builders(g)
  for (const z of [-0.775, 0.775]) {
    wheel(0, 0.325, z, 0.323, 0.17, 0x11151a)
    wheel(0, 0.325, z, 0.236, 0.18, 0x818991)
    wheel(0, 0.325, z, 0.178, 0.19, 0x30363f)
  }
  soft(0, 0.64, 0, 0.49, 0.45, 1.3, col, 0.17)
  soft(0, 0.81, 0.43, 0.44, 0.16, 0.89, 0x22222a)
  for (const k of [-1, 1]) {
    box(0.113 * k, 0.57, -0.676, 0.064, 0.63, 0.065, 0xa9b4bc, 0.34)
    soft(0.19 * k, 0.68, -0.05, 0.165, 0.42, 0.3, 0x252932)
    box(0.248 * k, 0.44, 0.027, 0.134, 0.48, 0.165, 0x202127, 0.48)
    box(0.245 * k, 1.22, -0.346, 0.128, 0.5, 0.122, 0x1f2633, 0.85)
  }
  box(0, 1.03, -0.59, 0.84, 0.065, 0.056, 0x171a1e)
  soft(0, 1.136, 0.036, 0.47, 0.61, 0.362, 0x22252d, 0.1).rotation.x = -0.23
  soft(0, 1.24, 0.01, 0.49, 0.14, 0.376, 0xffb825, 0.055)
  soft(0, 1.61, -0.12, 0.37, 0.404, 0.386, 0xfcfaf5, 0.16)
  soft(0, 1.624, -0.233, 0.375, 0.173, 0.24, 0x172539, 0.07)
  soft(0, 0.91, -0.76, 0.326, 0.3, 0.218, 0xfff0ca, 0.089)
  box(0, 0.668, 0.942, 0.286, 0.173, 0.04, 0xffca21)
  return finish(g)
}
export function traffic(scene, terrain, lightScene) {
  const sim = createTraffic(terrain),
    palette = [0x164d81, 0xafaead, 0x1b696b, 0xe6e5dc, 0xc14132, 0x455569, 0x8d2137],
    models = new Map()
  const bus = busModels(builders, finish, lightScene)
  const lens = new T.SphereGeometry(1, 10, 6)
  for (const c of sim.cars) {
    const { id, type, w, d } = c,
      small = type === 'bike'
    const root = (c.mesh = new T.Group())
    if (type === 'bus') {
      c.updateBus = bus(root)
    } else {
      const col = c.police ? 0xfafafa : type === 'van' ? 0xeee9dd : palette[id % palette.length]
      const key = type + col
      if (!models.has(key))
        models.set(
          key,
          small
            ? motorcycle(col)
            : ['car', 'estate'].includes(type)
              ? car(col, type === 'estate', c.police)
              : commercial(type, col),
        )
      const model = models.get(key).clone()
      root.add(model)
      if (c.police) markPatrol(c, root)
      if (type === 'estate') model.scale.z = 1.105
    }
    c.lamps = [0, 1, 2, 3].map(() => new T.MeshBasicMaterial())
    for (const k of [-1, 1]) {
      if (!small || k === 1) {
        if (type === 'bus') {
          for (const [x, y, r] of [
            [0.749, 0.688, 0.051],
            [0.924, 0.758, 0.059],
          ]) {
            const lamp = new T.Mesh(lens, c.lamps[3])
            lamp.position.set(k * x, y, -5.258)
            lamp.scale.set(r, r, 0.019)
            root.add(lamp)
          }
        } else {
          const lamp = new T.Mesh(cube, c.lamps[3])
          lamp.position.set(small ? 0 : k * w * 0.697, small ? 0.91 : 0.85, -d - 0.032)
          lamp.scale.set(small ? 0.23 : 0.32, 0.157, 0.061)
          root.add(lamp)
        }
      }
      const turn = c.lamps[k < 0 ? 0 : 1]
      for (const end of [-1, 1]) {
        const light = new T.Mesh(type === 'bus' ? lens : cube, turn)
        root.add(light)
        if (type === 'bus') {
          light.position.set(k * (end === 1 ? 0.99 : 1.086), end === 1 ? 1.06 : 0.833, end * (d + 0.008))
          light.scale.set(0.056, 0.056, 0.025)
          continue
        }
        light.position.set(k * w * 0.877, small ? 0.84 : 0.86, end * (d + 0.016))
        light.scale.set(small ? 0.065 : 0.094, 0.086, 0.052)
      }
      const stop = new T.Mesh(cube, c.lamps[2])
      stop.scale.set(small ? 0.101 : 0.205, 0.139, 0.061)
      stop.position.set(k * w * (small ? 0.18 : type === 'bus' ? 0.776 : 0.687), 0.851, d + 0.009)
      root.add(stop)
    }
    contact(root, w * 3.6, d * 2.93)
    scene.add(root)
  }
  return {
    ...sim,
    sync(p, weather) {
      glazingLight.value = 0.05 + 0.95 * weather.day * (1 - weather.cloud * 0.6)
      for (const c of sim.cars) {
        c.mesh.visible = !c.idle && (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < 218 ** 2
        if (!c.mesh.visible) continue
        c.updateBus?.(c)
        if (c.police)
          c.blues.forEach((m, i) =>
            m.color.set(
              sim.time() < c.flashUntil && Math.floor(sim.time() * 7) % 2 === i ? 0x72edff : 0x124cc5,
            ),
          )
        const prev = c.visualPose
        if (!prev || prev.x !== c.x || prev.z !== c.z || prev.a !== c.a || prev.lift !== c.lift) {
          const axle = c.d * 0.65
          const pose = terrain.vehiclePose(c, axle, axle, c.w * 0.8)
          c.mesh.position.set(c.x, pose.y + 0.016, c.z)
          c.mesh.rotation.set(pose.pitch, -c.a, pose.roll, 'YXZ')
          c.visualPose = { x: c.x, z: c.z, a: c.a, lift: c.lift }
        }
        c.lamps[3].color.set(weather.autoLights ? 0xfffbe1 : 0xbbbdbb)
        c.lamps[0].color.set(c.blink < 0 ? 0xffdf47 : 0x80411b)
        c.lamps[1].color.set(c.blink > 0 ? 0xffdf47 : 0x80411b)
        c.lamps[2].color.set(0xff1711).lerp(stopColour, c.brakeLevel ?? 0)
      }
    },
  }
}

export function semiTrailer() {
  const root = new T.Group(),
    frame = new T.Group(),
    legs = new T.Group()
  const { box, wheel } = builders(frame)
  const black = 0x1a2230,
    chrome = 0xc5cbd1
  const tails = new T.MeshBasicMaterial(),
    blink = []
  contact(root, 4.8, 17)
  box(0, 2.65, 0, 2.54, 2.88, 13.48, 0xedf0f3)
  box(0, 1.19, 0, 2.55, 0.14, 13.56, chrome)
  box(0, 0.96, 1.31, 1.72, 0.32, 10.9, black)
  box(0, 0.53, 6.65, 2.48, 0.17, 0.21, chrome)
  box(0, 1, -5.35, 0.12, 0.24, 0.12, black)
  const side = livery(false)
  panel(root, livery(true), 0, 2.64, 6.752, 2.46, 2.75)
  for (const k of [-1, 1]) {
    for (const z of [-3.36, 3.36]) panel(root, side, k * 1.276, 2.64, z, 6.69, 2.76, (k * Math.PI) / 2)
    for (const z of [-6.72, 0, 6.72]) box(k * 1.26, 2.65, z, 0.06, 2.91, 0.06, chrome)
    for (let z = -6.4; z < 6.6; z += 1.28) box(k * 1.28, 1.2, z, 0.035, 0.09, 0.16, 0xff9916)
    for (const y of [0.51, 0.77]) box(k * 1.18, y, -0.7, 0.09, 0.105, 4.79, chrome)
    for (const z of [2.17, 3.55, 4.93]) {
      wheel(k * 1.03, 0.53, z, 0.53, 0.44, black)
      wheel(k * 1.256, 0.53, z, 0.35, 0.045, chrome)
      wheel(k * 1.29, 0.53, z, 0.18, 0.07, 0x465260)
    }
    box(k * 0.65, 0.84, 6.74, 0.76, 0.23, 0.085, black)
    box(k * 0.58, 0.84, 6.79, 0.49, 0.17, 0.045, tails)
    const amber = new T.MeshBasicMaterial()
    blink.push(amber)
    box(k * 0.96, 0.84, 6.79, 0.19, 0.17, 0.045, amber)
    for (const x of [0.2, 1.06]) box(k * x, 2.62, 6.776, 0.042, 2.65, 0.042, chrome)
    for (const h of [1.34, 3.98]) box(k * 0.62, h, 6.78, 1.2, 0.06, 0.04, 0xef5432)
    const leg = builders(legs)
    leg.box(k * 0.85, 0.57, -3.1, 0.16, 1.14, 0.18, black)
    leg.box(k * 0.85, 0.06, -3.1, 0.4, 0.1, 0.38, chrome)
  }
  const parts = frame.children.filter((m) => m.material.isMeshPhongMaterial)
  frame.remove(...parts)
  root.add(frame, painted(parts, new T.MeshPhongMaterial({ vertexColors: true, shininess: 25 })), legs)
  return {
    root,
    update(t, p) {
      legs.visible = !t.coupled
      tails.color.set(t.coupled && p.brake ? 0xff3824 : t.coupled && p.lights ? 0xf62422 : 0x861710)
      blink.forEach((m, i) => m.color.set(t.coupled && p.blink === i * 2 - 1 ? 0xffe353 : 0xb45c13))
    },
  }
}
