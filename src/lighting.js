import * as T from 'three'
import { flat, clamp, wind } from './art.js'
import { wetRoad } from './road.js'
import { streetLightFalloff } from './streetlights.js'

const mix = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t)
const distance = (point, p) => (point.x - p.x) ** 2 + (point.z - p.z) ** 2
// Batch bulbs, glow and diffuse pools. Bulbs face the active camera, including
// mirrors and water reflections. Pools stay on the road even on sharp turns.
function halos(scene, ground = null, capacity = 640) {
  const mat = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { mirrored: { value: false }, haze: { value: 0.005 } },
    vertexShader: `
  varying vec2 st;varying vec3 radiance;uniform float haze;uniform bool mirrored;
  void main(){
   st=uv*2.-1.;
   vec4 eye=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
   float range=length(eye.xyz);
   radiance=instanceColor*exp(-range*range*haze*haze*.61);
   ${
     ground
       ? 'eye=modelViewMatrix*instanceMatrix*vec4(position,1.);'
       : `
   eye.xy+=position.xy*vec2(instanceMatrix[0][0],instanceMatrix[1][1])*(1.+range*.006);
   if(mirrored){eye.y+=position.y*instanceMatrix[1][1]*2.9;radiance*=1.48;}
   `
   }
   gl_Position=projectionMatrix*eye;
  }`,
    fragmentShader: `
  varying vec2 st;varying vec3 radiance;
  void main(){
   float r=dot(st,st);
   if(r>1.)discard;
   float brightness=${
     ground
       ? 'pow(1.-r,3.)'
       : `3.8*exp(-r*730.)+.62*exp(-r*76.)+.18*exp(-r*6.8)
      +.15*exp(-abs(st.y)*96.-abs(st.x)*4.7)`
   };
   gl_FragColor=vec4(radiance,brightness);
   #include <colorspace_fragment>
  }`,
  })
  const group = new T.InstancedMesh(flat, mat, capacity)
  group.frustumCulled = false
  group.renderOrder = ground ? 2 : 4
  const dummy = new T.Object3D(),
    tint = new T.Color()
  group.setColorAt(0, tint)
  group.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(group)
  let count = 0
  return {
    group,
    add(x, y, z, w, h, col, power, angle = 0) {
      if (power < 0.004 || count >= capacity) return
      if (ground) {
        const pose = ground.pose(x, z, -angle, h * 0.2, h * 0.2, w * 0.2)
        dummy.position.set(x, ground.height(x, z) + y, z)
        dummy.rotation.set(pose.pitch, angle, pose.roll, 'YXZ')
        dummy.rotateX(-Math.PI / 2)
      } else {
        dummy.position.set(x, y, z)
        dummy.rotation.set(0, 0, 0)
      }
      dummy.scale.set(w, h, 1)
      dummy.updateMatrix()
      group.setMatrixAt(count, dummy.matrix)
      group.setColorAt(count++, tint.set(col).multiplyScalar(power))
    },
    finish(density) {
      group.visible = count > 0
      group.count = count
      count = 0
      group.instanceMatrix.needsUpdate = group.instanceColor.needsUpdate = true
      mat.uniforms.haze.value = density
    },
  }
}
export function lighting(scene, world, sun, ambient, dome, streets) {
  const wet = wetRoad(world)
  const globes = halos(scene),
    streetGlobes = halos(scene, null, 4096),
    pools = halos(scene, world.terrain)
  // A fixed light budget avoids recompiling every material as vehicles pass.
  const dipped = Array.from({ length: 2 }, () => new T.SpotLight(0xfff4d7, 0, 30, 0.49, 0.71, 1.33))
  scene.add(...dipped, ...dipped.map((s) => s.target))
  const u = dome.material.uniforms
  const tomorrow = new T.Vector3()
  function update(state, camera, cars) {
    const { p, weather: w } = state
    const { day, dusk, cloud, rain, fog, angle, height, elapsed, wet: water } = w
    const angular = Math.cos(angle)
    tomorrow.set(angular, height * 0.93, 0.31 + height * 0.32).normalize()
    u.sunDir.value.copy(tomorrow)
    u.day.value = day
    u.dusk.value = dusk
    u.clock.value = elapsed
    u.cloudCover.value = cloud
    u.mist.value = fog
    const horizon = mix(0x23334c, 0xd3e0e9, day)
    horizon.lerp(mix(0x25303e, 0x929eaa, day), cloud * 0.9)
    horizon.lerp(mix(0x3c4657, 0xc2c9ce, day), fog * 0.84)
    horizon.lerp(new T.Color(0xf39467), dusk * (1 - cloud) * 0.58)
    scene.fog.color.copy(horizon)
    u.horizon.value.copy(horizon)
    scene.fog.density = 0.00395 + fog * 0.025 + cloud * 0.0014 + (1 - day) * 0.0017
    ambient.color.copy(mix(0x698dd2, 0xdceaff, day))
    ambient.groundColor.copy(mix(0x595370, 0xbba895, day))
    ambient.intensity = 0.49 + day * (1.04 + cloud * 0.33)
    sun.color.copy(mix(0x88baff, 0xffebd6, day)).lerp(new T.Color(0xff9163), dusk * 0.93)
    sun.intensity = (0.32 + day * 2.65) * (1 - dusk * 0.48) * (1 - cloud * 0.93)
    const sunSide = height >= 0 ? 1 : -1
    sun.position
      .set(sunSide * angular, Math.max(0.17, Math.abs(height) * 0.96), sunSide * 0.47)
      .normalize()
      .multiplyScalar(117)
      .add(sun.target.position)
    u.hazeDir.value.copy(sun.position).sub(sun.target.position).normalize()
    u.hazeLight.value.copy(sun.color).multiplyScalar(sun.intensity)
    wind.windTime.value = elapsed
    wind.windStrength.value = 0.55 + cloud * 0.45 + rain * 0.9
    world.ruralUniforms.rippleTime.value = elapsed
    world.ruralUniforms.skyTint.value.copy(horizon)
    world.clock.update(w.minutes, w.lamps)
    world.windows.emissiveIntensity = (1 - day) * 1.07 + w.lamps * 0.11
    const night = w.lamps
    streets.update(world.lamps, world.stats.built + world.stats.released, night)
    let cabinLight = 0
    for (const l of world.lamps) {
      const tint = l.yard ? 0xd8edff : 0xffa256
      streetGlobes.add(l.x, l.y - 0.035, l.z, 6.8, 5.65, tint, night * (0.94 + fog * 0.94))
      streetGlobes.add(l.x, l.y - 0.05, l.z, 1.54, 0.53, 0xffefcd, night * 1.36)
      const range = Math.hypot(l.x - p.x, l.y - 0.29 - (p.elevation + 2.6), l.z - p.z)
      if (range < 23) cabinLight += (l.yard ? 68 : 116) * streetLightFalloff(range)
    }
    w.cabGlow = night * (1 - Math.exp(-cabinLight * 0.13))
    const nearby = cars
      .filter((c) => c.mesh.visible && distance(c, p) < 135 ** 2)
      .sort((a, b) => distance(a, p) - distance(b, p))
    const lights = (c, player = false) => {
      const { x, z, a } = c,
        d = c.d ?? 4.08,
        offset = player ? 1 : c.w * 0.697
      const s = Math.sin(a),
        co = Math.cos(a)
      const enabled = player ? p.lights : w.autoLights
      const facing = clamp(
        ((camera.position.x - x) * s - (camera.position.z - z) * co) /
          Math.max(1, Math.hypot(camera.position.x - x, camera.position.z - z)),
        -1,
        1,
      )
      const proximity = player ? 1 : 1 - T.MathUtils.smoothstep(Math.sqrt(distance(c, p)), 110, 135)
      const shine = ((1 - day) * 0.74 + 0.26 + fog * 0.42) * proximity
      if (enabled) {
        pools.add(
          x + s * (d + 7),
          (c.lift ?? 0) + 0.061,
          z - co * (d + 7),
          9,
          16,
          0xfff1cb,
          0.078 * shine,
          -a,
        )
      }
      for (const k of [-1, 1]) {
        const off = c.type === 'bike' ? 0 : k * offset
        if (enabled && facing > 0.08 && (off || k === 1)) {
          const glare = shine * facing * T.MathUtils.smoothstep(facing, 0.08, 0.28)
          const fx = x + s * (d + 0.13) + co * off,
            fz = z - co * (d + 0.13) + s * off
          globes.add(
            fx,
            world.terrain.height(fx, fz) + (c.lift ?? 0) + 0.87,
            fz,
            3.05,
            2.55,
            0xfff4d5,
            glare * 1.82,
          )
          globes.add(
            fx,
            world.terrain.height(fx, fz) + (c.lift ?? 0) + 0.87,
            fz,
            1.68,
            0.55,
            0xfffcf0,
            glare * 1.32,
          )
        }
        if (facing < -0.12 && (!player || enabled || c.brake)) {
          const tx = x - s * (d + 0.094) + co * off,
            tz = z + co * (d + 0.094) + s * off
          const brake = player ? Number(!!c.brake) : (c.brakeLevel ?? 0)
          const power =
            -(0.76 + 0.66 * brake) * facing * proximity * T.MathUtils.smoothstep(-facing, 0.12, 0.32)
          globes.add(
            tx,
            world.terrain.height(tx, tz) + (c.lift ?? 0) + 0.828,
            tz,
            2.36,
            1.88,
            0xff2111,
            power,
          )
          pools.add(
            tx - s,
            (c.lift ?? 0) + 0.05,
            tz + co,
            2.4,
            4.6,
            0xff2715,
            power * (0.073 + water * 0.091),
            -a,
          )
        }
      }
    }
    for (const c of nearby) lights(c)
    if (!state.cab) lights(p, true)
    const nextRange = nearby[dipped.length] ? Math.sqrt(distance(nearby[dipped.length], p)) : Infinity
    for (const [i, spot] of dipped.entries()) {
      const c = nearby[i]
      if (!c || !w.autoLights) {
        spot.intensity = 0
        continue
      }
      const sin = Math.sin(c.a),
        cos = Math.cos(c.a)
      spot.position.set(c.x + sin * (c.d + 0.07), 0.94, c.z - cos * (c.d + 0.07))
      spot.target.position.set(c.x + sin * (c.d + 10), 0.04, c.z - cos * (c.d + 10))
      for (const point of [spot.position, spot.target.position])
        point.y += world.terrain.height(point.x, point.z) + (c.lift ?? 0)
      const range = Math.sqrt(distance(c, p))
      spot.intensity =
        144 *
        (1 - T.MathUtils.smoothstep(range, 15, 46)) *
        T.MathUtils.smoothstep(nextRange - range, 0, 12)
    }
    globes.finish(scene.fog.density)
    streetGlobes.finish(scene.fog.density)
    pools.finish(scene.fog.density)
  }
  return {
    update,
    reflect(renderer, camera, state, skip) {
      globes.group.material.uniforms.mirrored.value = true
      streetGlobes.group.material.uniforms.mirrored.value = true
      wet.render(renderer, scene, camera, dome, state.weather, [...skip, pools.group], state.chassis)
      globes.group.material.uniforms.mirrored.value = false
      streetGlobes.group.material.uniforms.mirrored.value = false
    },
    finish() {
      wet.setVisible(0)
    },
  }
}
