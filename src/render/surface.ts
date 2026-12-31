import * as THREE from 'three'
import { earth, paint } from './noise'

/** Shared switches and values for every surface. 0 turns a part off. */
export const surf = {
  uNoise: { value: 1 },
  uNormal: { value: 1 },
  uRough: { value: 1 },
}

export interface Look {
  color?: number
  /** Which noise texture covers it. */
  skin?: 'earth' | 'paint'
  /** Metres that one copy of the texture covers. */
  size?: number
  /** How strongly the noise changes the colour. */
  grain?: number
  /** Depth of the bumps. */
  bump?: number
  /** 0 is a mirror, 1 is chalk. The roughness map moves it up and down from here. */
  rough?: number
  metal?: number
  /** The planet's ground: adds large patches, and water below sea level. */
  ground?: { sea: number; water: number }
  extra?: THREE.MeshStandardMaterialParameters
}

/**
 * One material for the whole world. It has no UVs to rely on, so textures are projected along the three axes
 * of the object itself. That works on round planets, stretched boxes and instances alike.
 */
export function surface({ color = 0xffffff, skin = 'paint', size = 2, grain = 0.5, bump = 0.5, rough = 0.65, metal = 0, ground, extra = {} }: Look) {
  const m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: rough, metalness: metal, ...extra })
  m.defines = { ...m.defines, ...(ground ? { GROUND: '' } : {}), ...(skin === 'paint' ? { PAINT: '' } : {}) }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, surf, { uSkin: { value: skin === 'paint' ? paint : earth }, uSize: { value: 1 / size }, uGrain: { value: grain }, uBump: { value: bump }, uSea: { value: ground?.sea ?? 0 }, uWater: { value: new THREE.Color(ground?.water ?? 0) } })
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vN; varying mat3 vTurn;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vP = position; vN = normal;
      #ifdef USE_INSTANCING
        // Real size of this copy, so a big box does not get a stretched texture, and its own place in the noise.
        vP *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vP += fract(instanceMatrix[3].xyz * 0.137) * 9.0;
        // Turns a direction on the object into one the camera sees.
        vTurn = normalMatrix * mat3(normalize(instanceMatrix[0].xyz), normalize(instanceMatrix[1].xyz), normalize(instanceMatrix[2].xyz));
      #else
        vTurn = normalMatrix;
      #endif`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vN; varying mat3 vTurn;
      uniform sampler2D uSkin; uniform float uSize, uGrain, uNoise, uBump, uNormal, uRough, uSea; uniform vec3 uWater;
      vec3 axes(vec3 n) { n = pow(abs(n), vec3(6.0)); return n / (n.x + n.y + n.z); }
      float gloss, wet = 0.0; // roughness map value, and 1 where there is water
      vec2 slope(vec4 t) { return t.gb * 2.0 - 1.0; }
      // Height in x, and in yzw which way it rises, along the object's own axes.
      vec4 relief(vec3 p, vec3 w) {
        vec4 a = texture2D(uSkin, p.zy), b = texture2D(uSkin, p.xz), c = texture2D(uSkin, p.xy);
        vec2 sa = slope(a) * w.x, sb = slope(b) * w.y, sc = slope(c) * w.z;
        gloss = a.a * w.x + b.a * w.y + c.a * w.z;
        return vec4(a.r * w.x + b.r * w.y + c.r * w.z, sb.x + sc.x, sa.y + sc.y, sa.x + sb.y);
      }
      float lumps(vec3 p, vec3 w) { return texture2D(uSkin, p.zy).r * w.x + texture2D(uSkin, p.xz).r * w.y + texture2D(uSkin, p.xy).r * w.z; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 axis = axes(vN), at = vP * uSize;
      vec4 rel = relief(at, axis); float lump = rel.x, coarse = gloss; vec3 rise = rel.yzw * uBump;
      #ifdef GROUND
        float close = 1.0 - smoothstep(12.0, 70.0, length(vViewPosition) * uSize); lump = mix(0.5, lump, close); rise *= close; // from far away it would only show its repeats
        vec4 dune = relief(vP / 47.0, axis); float patchy = dune.x; rise += dune.yzw * uBump * 0.9; float wide = lumps(vP / 210.0 + 0.3, axis);
        diffuseColor.rgb *= 1.0 + uNoise * ((lump - 0.5) * uGrain + (patchy - 0.5) * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.66, 0.6), uNoise * smoothstep(0.5, 0.72, wide));
        float dry = length(vP) - uSea;
        wet = 1.0 - smoothstep(0.03, 0.12, dry);
        diffuseColor.rgb *= 1.0 - 0.35 * (1.0 - smoothstep(0.1, 1.3, dry)); // damp sand along the shore
        diffuseColor.rgb = mix(diffuseColor.rgb, uWater * (0.9 + (patchy - 0.5) * 0.5 * uNoise), wet); rise *= 1.0 - wet * 0.8;
      #else
        diffuseColor.rgb *= 1.0 + uNoise * (lump - 0.6) * uGrain * 1.6;
      #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + (coarse - 0.5) * uRough * 0.9, 0.08, 1.0);
      #ifdef GROUND
        roughnessFactor = mix(roughnessFactor, 0.18, wet * uRough);
      #endif`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      #ifdef PAINT
        metalnessFactor = mix(metalnessFactor, 0.85, uRough * step(0.01, metalness) * smoothstep(0.42, 0.3, lump)); // bare metal under chipped paint
      #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 tilt = vTurn * rise * uNormal;
      normal = normalize(normal - (tilt - normal * dot(tilt, normal)));`)
  }
  m.customProgramCacheKey = () => `surface${!!ground}${skin}`
  return m
}
