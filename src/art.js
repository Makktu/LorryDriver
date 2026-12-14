import * as T from 'three'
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
      g.fillStyle = roof ? '#878787' : '#fff'
      g.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 16) {
        for (let x = -(y % 32); x < w; x += 32) {
          let v = 160 + rand() * 60
          g.fillStyle = 'rgb(' + [v, v, v] + ')'
          g.fillRect(x, y, 31, roof ? 14 : 15)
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
      },
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `
  varying vec3 dir;
  uniform vec3 sunDir,horizon;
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
   float coverage=smoothstep(.57-.56*cloudCover,.71-.59*cloudCover,n);
   col=mix(col,cloud,coverage*smoothstep(.003,.117,h));
   col=mix(col,horizon,max(1.-smoothstep(0.,.04,d.y),mist*.79));
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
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
