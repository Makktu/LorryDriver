import * as T from 'three'
import { haze } from './atmosphere.js'
export const tau = Math.PI * 2
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export function rng(seed = 72) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export function canvas(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  draw(g, w, h)
  return c
}
export function texture(c, tile = false) {
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  if (tile) t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
export function noise(base, amp) {
  const rand = rng()
  return texture(
    canvas(512, 512, (g, w, h) => {
      const img = g.createImageData(w, h)
      for (let i = 0; i < w * h * 4; i += 4) {
        const v = base + amp * (rand() + rand() - 1)
        img.data.set([v, v, v, 255], i)
      }
      g.putImageData(img, 0, 0)
      for (let i = 0; i < 5000; i++) {
        g.fillStyle = rand() < 0.5 ? '#ffffff12' : '#00000012'
        g.fillRect(rand() * 512, rand() * 512, rand() * 4, rand() * 3)
      }
    }),
    true,
  )
}
export function wallTex(roof = false) {
  const rand = rng()
  return texture(
    canvas(512, 256, (g, w, h) => {
      g.fillStyle = roof ? '#696972' : '#eee2d2'
      g.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 16) {
        for (let x = -(y % 32); x < w; x += 32) {
          let v = (roof ? 165 : 188) + rand() * 54
          g.fillStyle = 'rgb(' + [v, v, v] + ')'
          g.fillRect(x, y, 31, roof ? 14 : 15)
          g.fillStyle = '#fff2'
          g.fillRect(x, y + 1, 30, 1)
          g.fillStyle = '#25170b25'
          g.fillRect(x, y + 13, 31, 2)
          if (roof) {
            g.fillStyle = '#0003'
            g.fillRect(x, y, 31, 3)
          }
        }
      }
    }),
    true,
  )
}
export function sky(scene) {
  const mesh = new T.Mesh(
    new T.SphereGeometry(710, 40, 24),
    new T.ShaderMaterial({
      uniforms: {
        sunDir: { value: new T.Vector3() },
        horizon: { value: new T.Color() },
        day: { value: 1 },
        dusk: { value: 0 },
        cloudCover: { value: 0 },
        mist: { value: 0 },
        clock: { value: 0 },
        hazeDir: { value: new T.Vector3(0, 1, 0) },
        hazeLight: { value: new T.Color(0) },
      },
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `
  varying vec3 dir;
  uniform vec3 sunDir,horizon,hazeDir,hazeLight;
  uniform float day,dusk,cloudCover,mist,clock;
  float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
  float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<6;i++){v+=noise(p)*a;p=mat2(1.62,1.23,-1.23,1.62)*p;a*=.5;}return v;}
  void main(){
   vec3 d=normalize(dir);
   float h=max(.001,d.y);
   float sun=clamp(dot(d,sunDir),0.,1.),moon=clamp(dot(d,-sunDir),0.,1.);
   float disk=1.-smoothstep(.011,.013,length(d-sunDir));
   vec3 high=mix(vec3(.002,.006,.022),vec3(.047,.287,.701),day);
   vec3 col=mix(horizon,high,smoothstep(0.,.73,pow(h,.67)));
   vec3 peach=vec3(1.,.26,.065);
   col+=dusk*(vec3(.18,.045,.05)+peach*pow(sun,4.)*.76)*exp(-h*7.);
   vec2 stars=d.xz/(1.+h)*590.;
   col+=vec3(.67,.8,1.)*step(.996,hash(floor(stars)))*(1.-smoothstep(.0,.33,length(fract(stars)-.5)))*(1.-day)*smoothstep(.015,.22,h);
   col+=vec3(.55,.75,1.)*(1.-day)*(.12*pow(moon,40.)+.53*pow(moon,900.)+1.-smoothstep(.014,.017,length(d+sunDir)));
   col+=mix(vec3(1.,.94,.75),peach,dusk)*(disk*4.+.45*pow(sun,22.)+1.7*pow(sun,390.))*smoothstep(-.04,.025,sunDir.y);
   vec2 p=d.xz/(h+.067)*1.1+clock*vec2(.014,-.003);
   float n=fbm(p);
   float depth=fbm(p+vec2(.06,.08));
   vec3 cloud=mix(vec3(.022,.033,.065),vec3(.97,.965,.93),day);
   cloud*=mix(.73,1.1,smoothstep(.26,.7,depth))*(1.-cloudCover*.59);
   cloud+=vec3(.55,.144,.05)*dusk*(.3+.7*sun)*smoothstep(.28,.59,depth);
   float rim=smoothstep(.12,.35,n-depth+.12)*(1.-cloudCover);
   cloud+=mix(vec3(.16,.21,.29),vec3(.89,.61,.34),dusk)*rim*(day+0.15)*(.35+pow(sun,6.));
   col+=vec3(.09,.07,.06)*day*pow(sun,7.)*exp(-h*3.);
   float coverage=smoothstep(.57-.56*cloudCover,.71-.59*cloudCover,n);
   col=mix(col,cloud,coverage*smoothstep(.003,.117,h));
   float low=max(1.-smoothstep(0.,.04,d.y),mist*.79);
   col=mix(col,horizon,low);
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
   // The same sunward glow as the fog, added after encoding as the fog is.
   float sunward=max(0.,dot(d,hazeDir));
   gl_FragColor.rgb+=hazeLight*${haze}*low;
  }`,
    }),
  )
  mesh.renderOrder = -20
  mesh.frustumCulled = false
  scene.add(mesh)
  return mesh
}
export function signTex(label, bg = '#f6f4ee', fg = '#172435', size = 512) {
  return texture(
    canvas(size, 128, (g, w, h) => {
      g.fillStyle = bg
      g.fillRect(0, 0, w, h)
      g.strokeStyle = fg
      g.lineWidth = 5
      g.strokeRect(6, 6, w - 12, h - 12)
      g.font = 'bold 72px Arial'
      g.fillStyle = fg
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(label, w / 2, 69, w - 34)
    }),
  )
}
export const cube = new T.BoxGeometry(),
  flat = new T.PlaneGeometry()
export function panel(parent, map, x, y, z, w, h, rot = 0, tilt = 0) {
  const m = new T.Mesh(flat, new T.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.3 }))
  m.position.set(x, y, z)
  m.rotation.set(tilt, rot, 0, 'YXZ')
  m.scale.set(w, h, 1)
  parent.add(m)
  return m
}
export function contact(parent, w, l, x = 0, z = 0) {
  const t = texture(
    canvas(64, 64, (g) => {
      const grad = g.createRadialGradient(32, 32, 10, 32, 32, 32)
      grad.addColorStop(0, '#100f09aa')
      grad.addColorStop(1, '#100f0900')
      g.fillStyle = grad
      g.fillRect(0, 0, 64, 64)
    }),
  )
  const mesh = new T.Mesh(
    flat,
    new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(x, 0.047, z)
  mesh.scale.set(w, l, 1)
  parent.add(mesh)
}

// Overlapping sprays of leaves give each tree a broken silhouette at street level.
// Shared by every tree; lighting.js advances the clock and sets the strength.
export const wind = { windTime: { value: 0 }, windStrength: { value: 0.5 } }
export function canopy() {
  const rand = rng(519)
  const map = texture(
    canvas(512, 512, (g) => {
      const branches = []
      for (let i = 0; i < 108; i++) {
        const a = rand() * tau,
          r = Math.sqrt(rand()) * 181
        branches.push([256 + Math.sin(a) * r, 257 + Math.cos(a) * r, 32 + rand() * 40])
      }
      branches.sort((a, b) => b[1] - a[1])
      for (const [x, y, r] of branches) {
        const light = 180 - y * 0.17 + 65 * rand()
        for (let j = 0; j < 268; j++) {
          const a = rand() * tau,
            b = Math.sqrt(rand()) * r
          const u = Math.sin(a) * b,
            v = Math.cos(a) * b
          const l = Math.min(255, Math.max(34, light + rand() * 86 - v * 0.95 - u * 0.41))
          g.fillStyle = 'rgb(' + [l, l, l * 0.92] + ')'
          g.beginPath()
          g.ellipse(x + u, y + v, 3.4 + rand() * 6, 2.7 + rand() * 3.6, rand() * tau, 0, tau)
          g.fill()
        }
      }
    }),
  )
  const mat = new T.MeshLambertMaterial({ map, side: T.DoubleSide, alphaTest: 0.46 })
  // Avoid filling the follow view with nearby leaves when the camera swings past a tree.
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, wind)
    // Crowns sway about the trunk, out of step with their neighbours, with a
    // faster flutter in the leaves. The trunk end of each clump stays put.
    shader.vertexShader =
      'uniform float windTime, windStrength;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      vec4 mvPosition = instanceMatrix * vec4( transformed, 1.0 );
      vec3 root = instanceMatrix[ 3 ].xyz;
      float phase = dot( root.xz, vec2( .21, .17 ) );
      float reach = clamp( transformed.y * .36 + .5, 0., 1. ) * length( instanceMatrix[ 1 ].xyz );
      float gust = .55 + .45 * sin( windTime * .37 + phase * .11 );
      vec2 sway = vec2( sin( windTime * 1.3 + phase ), cos( windTime * 1.05 + phase * 1.3 ) ) * .035 * gust;
      sway += sin( windTime * 5.3 + dot( position, vec3( 3.1, 2.3, 2.9 ) ) + phase ) * .008;
      mvPosition.xz += sway * reach * windStrength;
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;
    `,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `
      #include <alphatest_fragment>
      if(length(vViewPosition)<5.2)discard;
    `,
    )
  }
  // Curve normals from crown to underside while keeping the foliage mesh inexpensive.
  const vertices = [],
    uv = [],
    normals = []
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI) / 3,
      s = Math.sin(angle),
      c = Math.cos(angle)
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      vertices.push(c * x * 1.39, y * 1.38, s * x * 1.39)
      normals.push(c * x * 0.65 - s * 0.31, y * 0.67, s * x * 0.65 + c * 0.31)
      uv.push((x + 1) / 2, (y + 1) / 2)
    }
  }
  const geo = new T.BufferGeometry()
  for (const [name, values, n] of [
    ['position', vertices, 3],
    ['normal', normals, 3],
    ['uv', uv, 2],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(values, n))
  return [geo, mat]
}
export function windows() {
  return texture(
    canvas(256, 192, (g) => {
      const grad = g.createLinearGradient(0, 0, 0, 192)
      grad.addColorStop(0, '#ffffff')
      grad.addColorStop(0.53, '#a7b3bd')
      grad.addColorStop(0.56, '#687582')
      grad.addColorStop(1, '#394454')
      g.fillStyle = grad
      g.fillRect(0, 0, 256, 192)
      for (let j = 0; j < 9; j++) {
        g.fillStyle = j % 2 ? '#b4ab995e' : '#efead374'
        g.fillRect(j * 5, 0, 5, 192)
        g.fillRect(251 - j * 5, 0, 5, 192)
      }
      const shadow = g.createLinearGradient(0, 0, 0, 44)
      shadow.addColorStop(0, '#081320a1')
      shadow.addColorStop(1, '#08132000')
      g.fillStyle = shadow
      g.fillRect(0, 0, 256, 44)
      g.fillStyle = '#16213061'
      g.beginPath()
      g.moveTo(0, 125)
      g.lineTo(65, 78)
      g.lineTo(126, 116)
      g.lineTo(208, 80)
      g.lineTo(256, 105)
      g.lineTo(256, 192)
      g.lineTo(0, 192)
      g.fill()
    }),
  )
}

// One shared dial for all four sides of each clock, including night illumination.
export function townClock() {
  const face = canvas(256, 256, () => {})
  const map = texture(face)
  const material = new T.MeshLambertMaterial({
    map,
    alphaTest: 0.45,
    side: T.FrontSide,
    emissiveMap: map,
    emissive: 0xffcf81,
  })
  let last
  function update(minutes, night) {
    material.emissiveIntensity = night * 0.82
    if (minutes === last) return
    last = minutes
    const g = face.getContext('2d')
    g.save()
    g.translate(128, 128)
    for (const [r, c] of [
      [127, '#e5be76'],
      [120, '#192435'],
      [108, '#fff2cd'],
    ]) {
      g.fillStyle = c
      g.beginPath()
      g.arc(0, 0, r, 0, tau)
      g.fill()
    }
    g.fillStyle = '#162134'
    for (let i = 0; i < 60; i++) {
      const major = i % 5 === 0
      g.fillRect(major ? -4 : -1, -106, major ? 8 : 2, major ? 22 : 8)
      g.rotate(tau / 60)
    }
    for (const [period, len, width] of [
      [720, 60, 12],
      [60, 92, 7],
    ]) {
      g.save()
      g.rotate((minutes * tau) / period)
      g.fillRect(-width / 2, -len, width, len + 14)
      g.restore()
    }
    g.restore()
    map.needsUpdate = true
  }
  return { material, update }
}
export function gable() {
  const shape = new T.Shape()
  shape.moveTo(-0.5, 0)
  shape.lineTo(0, 1)
  shape.lineTo(0.5, 0)
  shape.closePath()
  return new T.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).center().rotateY(Math.PI / 2)
}

// Tileable colour variation from fine aggregate to broad bands of grass.
export function surfaceGrain(kind) {
  const rand = rng(734),
    grass = kind === 'grass',
    paving = kind === 'paving'
  const t = noise(grass ? 213 : paving ? 229 : 210, grass ? 62 : paving ? 34 : 73)
  const g = t.image.getContext('2d')
  for (let i = 0; i < 110; i++) {
    const x = rand() * 512,
      y = rand() * 512,
      r = rand() * 65 + 16
    const grad = g.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, grass ? (i % 2 ? '#6b772c38' : '#f8dc6533') : i % 2 ? '#21232c20' : '#efceac14')
    grad.addColorStop(1, '#756d5600')
    g.fillStyle = grad
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  if (paving) {
    for (let y = 0; y < 512; y += 64)
      for (let x = -(y % 128); x < 512; x += 128) {
        g.fillStyle = rand() > 0.5 ? '#fff1' : '#372d2010'
        g.fillRect(x, y, 128, 64)
        g.strokeStyle = '#29282869'
        g.lineWidth = 1.6
        g.strokeRect(x, y, 128, 64)
        g.strokeStyle = '#fff7'
        g.lineWidth = 0.85
        g.strokeRect(x + 1.6, y + 1.6, 125, 61)
      }
  } else if (grass) {
    for (let i = 0; i < 18000; i++) {
      const x = rand() * 512,
        y = rand() * 512
      g.strokeStyle = i % 2 ? '#ffffc633' : '#1e391948'
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + rand() * 4 - 2, y - rand() * 5)
      g.stroke()
    }
  }
  return t
}
export function thatch() {
  const rand = rng(332)
  return texture(
    canvas(1024, 256, (g) => {
      g.fillStyle = '#b9a07c'
      g.fillRect(0, 0, 1024, 256)
      for (let i = 0; i < 22000; i++) {
        const x = rand() * 1024,
          y = rand() * 300 - 45
        g.strokeStyle = rand() < 0.55 ? '#4d362a47' : '#ffe9ab67'
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(x + rand() * 4 - 2, y + rand() * 43)
        g.stroke()
      }
    }),
  )
}
