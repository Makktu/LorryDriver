import * as T from 'three'

// Scattered sunlight brightens the haze towards the sun, in the sky and in the
// fog over the scene alike, so distant scenery fades into the same glow.
// `sunward` is the cosine between the view ray and the sun.
export const haze = '(0.09 * pow(sunward, 3.0) + 0.12 * pow(sunward, 20.0))'

// Lit materials carry the view position and the sun as the first directional
// light, so the fog can pick up the glow without extra uniforms.
T.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  vec3 hazeColor = fogColor;
  #if NUM_DIR_LIGHTS > 0 && ( defined( LAMBERT ) || defined( PHONG ) || defined( STANDARD ) || defined( TOON ) )
    float sunward = max( 0.0, dot( normalize( - vViewPosition ), directionalLights[ 0 ].direction ) );
    hazeColor += directionalLights[ 0 ].color * ${haze};
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, hazeColor, fogFactor );
#endif
`

// Smooth value noise for large-scale variation in the ground.
const fieldNoise = /* glsl */ `
float fieldHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float fieldNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(fieldHash(i),fieldHash(i+vec2(1.,0.)),f.x),mix(fieldHash(i+vec2(0.,1.)),fieldHash(i+1.),f.x),f.y);}
`

// Breaks up the 10 m repeat of the grass grain: a second, rotated sample at a
// different scale fades in and out across the field, and broad patches of
// lusher and drier ground tint the whole surface.
export function fieldShader(grain) {
  return {
    pars: fieldNoise,
    grit: /* glsl */ `
      float field=fieldNoise(metres/23.)*.6+fieldNoise(metres/61.+7.3)*.4;
      vec3 grit=mix(texture2D(${grain},vMapUv).rgb,texture2D(${grain},mat2(.8,-.6,.6,.8)*vMapUv*.43).rgb,smoothstep(.3,.7,field));
      float dry=smoothstep(.58,.8,fieldNoise(metres/140.+19.1));
      vec3 tone=mix(vec3(.9,.93,.86),vec3(1.07,1.06,1.),field)*mix(vec3(1.),vec3(1.13,1.06,.8),dry);
    `,
  }
}
