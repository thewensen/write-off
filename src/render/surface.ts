import * as THREE from 'three'
import { earth, paint } from './noise'

/** Shared switches and values for every surface. 0 turns a part off. */
export const surf = {
  uNoise: { value: 1 },
}

export interface Look {
  color?: number
  /** Which noise texture covers it. */
  skin?: 'earth' | 'paint'
  /** Metres that one copy of the texture covers. */
  size?: number
  /** How strongly the noise changes the colour. */
  grain?: number
  /** The planet's ground: adds large patches. */
  ground?: boolean
  extra?: THREE.MeshLambertMaterialParameters
}

/**
 * One material for the whole world. It has no UVs to rely on, so textures are projected along the three axes
 * of the object itself. That works on round planets, stretched boxes and instances alike.
 */
export function surface({ color = 0xffffff, skin = 'paint', size = 2, grain = 0.5, ground = false, extra = {} }: Look) {
  const m = new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra })
  m.defines = { ...m.defines, ...(ground ? { GROUND: '' } : {}), ...(skin === 'paint' ? { PAINT: '' } : {}) }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, surf, { uSkin: { value: skin === 'paint' ? paint : earth }, uSize: { value: 1 / size }, uGrain: { value: grain } })
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vN;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vP = position; vN = normal;
      #ifdef USE_INSTANCING
        // Real size of this copy, so a big box does not get a stretched texture, and its own place in the noise.
        vP *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vP += fract(instanceMatrix[3].xyz * 0.137) * 9.0;
      #endif`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vN;
      uniform sampler2D uSkin; uniform float uSize, uGrain, uNoise;
      vec3 axes(vec3 n) { n = pow(abs(n), vec3(6.0)); return n / (n.x + n.y + n.z); }
      float lumps(vec3 p, vec3 w) { return texture2D(uSkin, p.zy).r * w.x + texture2D(uSkin, p.xz).r * w.y + texture2D(uSkin, p.xy).r * w.z; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 axis = axes(vN), at = vP * uSize;
      float lump = lumps(at, axis);
      #ifdef GROUND
        lump = mix(0.5, lump, 1.0 - smoothstep(12.0, 70.0, length(vViewPosition) * uSize)); // from far away it would only show its repeats
        float patchy = lumps(vP / 47.0, axis), wide = lumps(vP / 210.0 + 0.3, axis);
        diffuseColor.rgb *= 1.0 + uNoise * ((lump - 0.5) * uGrain + (patchy - 0.5) * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.66, 0.6), uNoise * smoothstep(0.5, 0.72, wide));
      #else
        diffuseColor.rgb *= 1.0 + uNoise * (lump - 0.6) * uGrain * 1.6;
      #endif`)
  }
  m.customProgramCacheKey = () => `surface${ground}${skin}`
  return m
}
