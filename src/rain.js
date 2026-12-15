import * as T from 'three'
import { canvas, rng, clamp } from './art.js'

export function rainfall(scene) {
  const uniforms = { time: { value: 0 }, light: { value: 1 }, drift: { value: new T.Vector2() } }
  const geo = new T.BufferGeometry(),
    random = rng(758)
  const count = 11500,
    points = new Float32Array(count * 6)
  for (let i = 0; i < count; i++) {
    const x = random() * 44,
      y = random() * 18,
      z = random() * 44
    points.set([x, y, z, x, y, z], i * 6)
  }
  geo.setAttribute('position', new T.BufferAttribute(points, 3))
  const lines = new T.LineSegments(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: `
    uniform float time,light;
    uniform vec2 drift;
    varying float opacity;
    void main(){
      float speed=11.+fract(position.x*1.733)*6.;
      vec3 flow=vec3(2.8,-speed,1.3);
      vec3 p=position+flow*time;
      p.xz=mod(p.xz-cameraPosition.xz+22.,44.)-22.;
      p.y=mod(p.y-cameraPosition.y+9.,18.)+cameraPosition.y-9.;
      float d=length(p.xz);
      float tip=float(gl_VertexID%2);
      p.xz+=cameraPosition.xz;
      p-=(flow-vec3(drift.x,0.,drift.y))*tip*.018;
      opacity=(1.-smoothstep(12.,22.,d))*smoothstep(1.3,3.1,d)*(.4+.6*tip)*(.24+.12*light);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
      fragmentShader: `
    varying float opacity;
    void main(){gl_FragColor=vec4(.76,.845,.93,opacity);}
  `,
    }),
  )
  lines.frustumCulled = false
  lines.renderOrder = 6
  scene.add(lines)
  return {
    lines,
    update(w, p) {
      lines.visible = w.rain > 0.005
      geo.setDrawRange(0, 2 * Math.floor(w.rain * count))
      uniforms.time.value = w.elapsed
      uniforms.light.value = w.day
      uniforms.drift.value.set(Math.sin(p.a) * p.v, -Math.cos(p.a) * p.v)
    },
  }
}

// Each bead stores a refracting normal, highlights and opacity. The canvas is fixed
// to the windscreen, so drops remain on the glass when looking through a side window.
const width = 1536,
  height = 448,
  scale = width / 2.18
export const pivots = [-0.867, 0.11]
export function windscreen(scene) {
  const rand = rng(101)
  const bead = canvas(48, 48, (g, w, h) => {
    const img = g.createImageData(w, h)
    for (let i = 0; i < w * h; i++) {
      const u = (((i % w) + 0.5) / w) * 2 - 1,
        v = ((Math.floor(i / w) + 0.5) / h) * 2 - 1,
        r = Math.hypot(u, v)
      const shine =
        Math.exp(-((u + 0.28) ** 2 + (v + 0.59) ** 2) * 32) +
        0.5 * Math.exp(-((u - 0.17) ** 2 + (v - 0.77) ** 2) * 37)
      img.data.set([128 + u * 115, 128 - v * 115, shine * 255, clamp((1 - r) * 6, 0, 1) * 243], i * 4)
    }
    g.putImageData(img, 0, 0)
  })
  const water = canvas(width, height, () => {}),
    g = water.getContext('2d')
  const film = new T.CanvasTexture(water)
  film.minFilter = T.LinearFilter
  film.generateMipmaps = false
  const size = new T.Vector2()
  let frame,
    prev = 0,
    last = -1,
    moisture = 0
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      drops: { value: film },
      street: { value: null },
      size: { value: size },
      power: { value: 1 },
    },
    vertexShader:
      'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `
   uniform sampler2D drops,street;uniform vec2 size;uniform float power;varying vec2 v;
   void main(){
    vec4 drop=texture2D(drops,v);if(drop.a<.024)discard;
    vec2 n=drop.rg*2.-1.;
    vec3 image=texture2D(street,gl_FragCoord.xy/size-n*vec2(.015,.039)).rgb;
    vec3 col=image*(1.09-dot(n,n)*.58)+power*(drop.b*.88+vec3(.052,.073,.098));
    gl_FragColor=vec4(col,drop.a*.93);
   }`,
  })
  const glass = new T.Mesh(new T.PlaneGeometry(2.18, height / scale), mat)
  glass.position.set(-0.59, -0.231 + height / scale / 2, -1.046)
  glass.renderOrder = 4
  scene.add(glass)
  const trails = []
  function advance(w, speed) {
    if (w.elapsed < last) {
      last = -1
      moisture = 0
      trails.length = 0
    }
    const dt = last < 0 ? 0.1 : Math.min(0.18, w.elapsed - last)
    if (last >= 0 && dt < 0.013) return
    if (w.rain > 0.005) moisture = 1
    else moisture = Math.max(0, moisture - (w.elapsed - last) / 10)
    last = w.elapsed
    if (!moisture) {
      if (!glass.visible) return
      glass.visible = false
      g.clearRect(0, 0, width, height)
      prev = w.sweep
      trails.length = 0
      return
    }
    glass.visible = true
    g.globalCompositeOperation = 'destination-out'
    g.fillStyle = 'rgba(0,0,0,' + (1 - Math.exp(-dt * (w.rain < 0.01 ? 0.72 : 0.136))) + ')'
    g.fillRect(0, 0, width, height)
    g.globalCompositeOperation = 'source-over'
    for (let j = 0; j < Math.floor((1440 + Math.abs(speed) * 62) * dt * w.rain); j++) {
      const x = rand() * width,
        y = rand() * height,
        r = 1.7 + Math.pow(rand(), 3.2) * 10.5
      g.drawImage(bead, x, y, r, r * (0.96 + rand() * 0.43))
      if (r > 11.1 && rand() > 0.86) trails.push({ x, y, r, life: rand() * 1.6 + 0.45 })
    }
    for (let i = trails.length - 1; i >= 0; i--) {
      const d = trails[i]
      d.life -= dt
      d.x += (rand() - 0.5) * 1.8
      d.y += dt * (22 + 37 * d.life)
      g.drawImage(bead, d.x, d.y, d.r, d.r * 1.55)
      d.r *= 1 - 0.28 * dt
      if (d.y > height || d.life <= 0) trails.splice(i, 1)
    }
    // Remove the entire swept sector, even when a slow frame skips part of a stroke.
    if (prev !== w.sweep) {
      const a = Math.min(prev, w.sweep) - 0.021,
        b = Math.max(prev, w.sweep) + 0.022
      g.globalCompositeOperation = 'destination-out'
      g.fillStyle = '#000'
      for (const x of pivots) {
        const cx = (x + 1.68) * scale
        g.beginPath()
        g.arc(cx, height, 0.615 * scale, Math.PI + a, Math.PI + b)
        g.arc(cx, height, 0.047 * scale, Math.PI + b, Math.PI + a, true)
        g.closePath()
        g.fill()
        for (let i = trails.length - 1; i >= 0; i--) {
          const t = trails[i],
            angle = Math.atan2(height - t.y, cx - t.x)
          if (angle >= a && angle <= b && Math.hypot(t.x - cx, t.y - height) < 0.619 * scale)
            trails.splice(i, 1)
        }
      }
      prev = w.sweep
    }
    film.needsUpdate = true
  }
  return (renderer, w, p) => {
    advance(w, p.v)
    if (!glass.visible) return
    renderer.getDrawingBufferSize(size)
    if (!frame || frame.image.width !== size.x || frame.image.height !== size.y) {
      frame?.dispose()
      frame = new T.FramebufferTexture(size.x, size.y)
      mat.uniforms.street.value = frame
    }
    renderer.copyFramebufferToTexture(frame)
    mat.uniforms.power.value = 0.58 + 0.42 * w.day
  }
}
