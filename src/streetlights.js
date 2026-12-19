import * as T from 'three'

const cellSize = 16
const lightRange = 23
const textureWidth = 256

// A world-aligned grid lists every lamp that can illuminate each cell.
// Grid coordinates and lamp positions are independent of the active camera.
export function streetGrid(lamps) {
  const cells = new Map()
  let minX = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxZ = -Infinity
  for (const lamp of lamps) {
    for (
      let j = Math.floor((lamp.z - lightRange) / cellSize);
      j <= Math.floor((lamp.z + lightRange) / cellSize);
      j++
    ) {
      for (
        let i = Math.floor((lamp.x - lightRange) / cellSize);
        i <= Math.floor((lamp.x + lightRange) / cellSize);
        i++
      ) {
        const x = i * cellSize,
          z = j * cellSize
        const dx = Math.max(x - lamp.x, 0, lamp.x - x - cellSize)
        const dz = Math.max(z - lamp.z, 0, lamp.z - z - cellSize)
        if (dx * dx + dz * dz > lightRange ** 2) continue
        const key = i + ',' + j
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key).push(lamp)
        minX = Math.min(minX, i)
        maxX = Math.max(maxX, i)
        minZ = Math.min(minZ, j)
        maxZ = Math.max(maxZ, j)
      }
    }
  }
  if (!cells.size) minX = minZ = maxX = maxZ = 0
  const cols = maxX - minX + 1,
    rows = maxZ - minZ + 1
  let count = cols * rows
  for (const lamps of cells.values()) count += lamps.length
  const height = Math.ceil(count / textureWidth)
  const data = new Float32Array(textureWidth * height * 4)
  let offset = cols * rows
  for (const [key, lamps] of cells) {
    const [i, j] = key.split(',').map(Number)
    const header = ((j - minZ) * cols + i - minX) * 4
    data[header] = offset
    data[header + 1] = lamps.length
    for (const lamp of lamps) {
      data.set([lamp.x, lamp.y - 0.29, lamp.z, lamp.yard ? -68 : 116], offset * 4)
      offset++
    }
  }
  return { data, width: textureWidth, height, x: minX * cellSize, z: minZ * cellSize, cols, rows }
}

export function streetLightFalloff(range) {
  return Math.max(0, 1 - (range / lightRange) ** 4) ** 2 / Math.max(range ** 1.7, 0.01)
}

export function streetLighting() {
  const uniforms = {
    streetData: { value: null },
    streetTextureSize: { value: new T.Vector2(1, 1) },
    streetCells: { value: new T.Vector4(0, 0, 1, 1) },
    streetNight: { value: 0 },
    streetWarm: { value: new T.Color(0xffb568) },
    streetCool: { value: new T.Color(0xddeaff) },
  }
  const installed = new WeakSet()
  let revision = -1
  function update(lamps, nextRevision, night) {
    uniforms.streetNight.value = night
    if (revision === nextRevision) return
    revision = nextRevision
    const { data, width, height, x, z, cols, rows } = streetGrid(lamps)
    let texture = uniforms.streetData.value
    if (!texture || texture.image.height !== height) {
      texture?.dispose()
      texture = new T.DataTexture(data, width, height, T.RGBAFormat, T.FloatType)
      uniforms.streetData.value = texture
    } else texture.image.data = data
    texture.needsUpdate = true
    uniforms.streetTextureSize.value.set(width, height)
    uniforms.streetCells.value.set(x, z, cols, rows)
  }
  function attach(root) {
    root.traverse((object) => {
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (
          !material ||
          installed.has(material) ||
          !(
            material.isMeshLambertMaterial ||
            material.isMeshPhongMaterial ||
            material.isMeshStandardMaterial
          )
        )
          continue
        installed.add(material)
        const compile = material.onBeforeCompile
        const key = material.customProgramCacheKey()
        material.customProgramCacheKey = () => key + '|street-lights'
        material.onBeforeCompile = (shader, renderer) => {
          compile.call(material, shader, renderer)
          Object.assign(shader.uniforms, uniforms)
          shader.fragmentShader =
            `
            uniform sampler2D streetData;
            uniform vec2 streetTextureSize;
            uniform vec4 streetCells;
            uniform float streetNight;
            uniform vec3 streetWarm, streetCool;
            vec4 streetTexel(float index) {
              vec2 uv = vec2(mod(index, streetTextureSize.x), floor(index / streetTextureSize.x));
              return texture2D(streetData, (uv + .5) / streetTextureSize);
            }
          ` +
            shader.fragmentShader.replace(
              '#include <lights_fragment_begin>',
              `
            #include <lights_fragment_begin>
            if (streetNight > .001) {
              vec3 streetPosition = cameraPosition - vViewPosition * mat3(viewMatrix);
              vec2 streetCell = floor((streetPosition.xz - streetCells.xy) / ${cellSize}.0);
              if (all(greaterThanEqual(streetCell, vec2(0.))) && all(lessThan(streetCell, streetCells.zw))) {
                vec4 streetHeader = streetTexel(streetCell.y * streetCells.z + streetCell.x);
                for (int streetIndex = 0; streetIndex < int(streetHeader.y); streetIndex++) {
                  vec4 streetSource = streetTexel(streetHeader.x + float(streetIndex));
                  vec3 streetDelta = streetSource.xyz - streetPosition;
                  float streetDistance = length(streetDelta);
                  if (streetDistance >= ${lightRange}.0) continue;
                  IncidentLight streetIncident;
                  streetIncident.direction = normalize(mat3(viewMatrix) * streetDelta);
                  streetIncident.color = (streetSource.w > 0. ? streetWarm : streetCool) * abs(streetSource.w)
                    * streetNight * getDistanceAttenuation(streetDistance, ${lightRange}.0, 1.7);
                  streetIncident.visible = true;
                  RE_Direct(streetIncident, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
                }
              }
            }
          `,
            )
        }
        material.needsUpdate = true
      }
    })
  }
  return { update, attach }
}
