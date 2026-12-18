import * as T from 'three'

// Reproject a lower-resolution mirrored view into the road. The reflection is shared
// by both lanes, with asphalt grain and ripples controlling distortion and blur.
export function wetRoad(world) {
  const view = new T.PerspectiveCamera()
  const buffer = new T.WebGLRenderTarget(672, 384, { type: T.HalfFloatType })
  const matrix = new T.Matrix4(),
    dir = new T.Vector3(),
    normal = new T.Vector3(),
    delta = new T.Vector3()
  const uniforms = {
    reflection: { value: buffer.texture },
    reflectVP: { value: matrix },
    water: { value: 0 },
    ripple: { value: 0 },
    weatherTime: { value: 0 },
    night: { value: 0 },
  }
  world.roadMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader =
      'varying vec3 worldPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n worldPoint=position;',
      )
    shader.fragmentShader =
      `
   varying vec3 worldPoint;
   uniform sampler2D reflection;
   uniform mat4 reflectVP;
   uniform float water,ripple,weatherTime,night;
   ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    if(water>.005){
     vec4 proj=reflectVP*vec4(worldPoint,1.);
     vec2 st=proj.xy/max(.001,proj.w)*.5+.5;
     float edge=smoothstep(.0,.032,min(min(st.x,st.y),min(1.-st.x,1.-st.y)));
     float patches=sin(worldPoint.x*2.73+sin(worldPoint.z*1.3))+cos(worldPoint.z*2.1+sin(worldPoint.x*.66));
     float textureNoise=texture2D(map,vMapUv*1.84).r-.665;
     vec2 wave=vec2(sin(worldPoint.x*14.4+weatherTime*4.),cos(worldPoint.z*18.7+weatherTime*5.));
     float mask=water*clamp(.72+patches*.155+textureNoise*.48,.2,1.);
     st+=vec2(textureNoise*.015,textureNoise*.083)+wave*ripple*.0017;
     vec2 offset=vec2(.0005,.009);
     vec3 wetColour=texture2D(reflection,st).rgb*.4;
     wetColour+=(texture2D(reflection,st+offset).rgb+texture2D(reflection,st-offset).rgb)*.2;
     wetColour+=(texture2D(reflection,st+2.7*offset).rgb+texture2D(reflection,st-2.7*offset).rgb)*.1;
     float grazing=1.-abs(normalize(cameraPosition-worldPoint).y);
     outgoingLight*=1.-water*.42;
     outgoingLight+=wetColour*mask*edge*(.10+.52*pow(grazing,3.)+night*.42);
    }
    #include <opaque_fragment>
   `,
      )
  }
  let last = -1,
    viewMode
  return {
    render(renderer, scene, camera, dome, weather, skip, cab, chassis) {
      const { wet, rain, elapsed, day } = weather
      uniforms.ripple.value = rain
      uniforms.weatherTime.value = elapsed
      uniforms.night.value = 1 - day
      uniforms.water.value = wet
      if (wet < 0.005 || (elapsed >= last && elapsed - last < 0.05 && viewMode === cab && last >= 0))
        return
      last = elapsed
      viewMode = cab
      view.copy(camera)
      // The tangent plane below the axles follows both grade and crossfall.
      normal.set(0, 1, 0).applyQuaternion(chassis.quaternion)
      const offset = delta.subVectors(camera.position, chassis.position).dot(normal) + 0.015
      view.position.addScaledVector(normal, -2 * offset)
      camera.getWorldDirection(dir).reflect(normal)
      view.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(normal)
      view.lookAt(dir.add(view.position))
      view.updateMatrixWorld(true)
      matrix.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse)
      dome.position.copy(view.position)
      const hidden = [...world.ground, ...skip].filter((m) => m.visible)
      hidden.forEach((m) => (m.visible = false))
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(buffer)
      renderer.render(scene, view)
      renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate = true
      hidden.forEach((m) => (m.visible = true))
      dome.position.copy(camera.position)
    },
    // A mirror facing the opposite direction must not sample the forward reflection.
    setVisible(wet) {
      uniforms.water.value = wet
    },
  }
}
