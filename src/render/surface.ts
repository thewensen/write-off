import * as THREE from 'three'
import { earth, paint } from './noise'

/** Shared switches and values for every surface. 0 turns a part off. */
export const surf = {
  uNoise: { value: 1 },
  uNormal: { value: 1 },
  uRough: { value: 1 },
  uThin: { value: 1 },
  uTime: { value: 0 },
  /** Lake reflections: how strong, the mirrored picture, and the size of the screen it is laid over. */
  uMirror: { value: 0 },
  uReflection: { value: null as THREE.Texture | null },
  uScreen: { value: new THREE.Vector2(1, 1) },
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
  /** Colour of light that soaks in and comes out the other side: leaves, skin. Black is solid. */
  glow?: number
  /** The planet's ground: adds large patches, and water below sea level. */
  ground?: { sea: number; water: number }
  extra?: THREE.MeshStandardMaterialParameters
}

/**
 * One material for the whole world. It has no UVs to rely on, so textures are projected along the three axes
 * of the object itself. That works on round planets, stretched boxes and instances alike.
 */
export function surface({ color = 0xffffff, skin = 'paint', size = 2, grain = 0.5, bump = 0.5, rough = 0.65, metal = 0, glow = 0, ground, extra = {} }: Look) {
  const m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: rough, metalness: metal, ...extra })
  m.defines = { ...m.defines, ...(ground ? { GROUND: '' } : {}), ...(skin === 'paint' ? { PAINT: '' } : {}) }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, surf, { uSkin: { value: skin === 'paint' ? paint : earth }, uSize: { value: 1 / size }, uGrain: { value: grain }, uBump: { value: bump }, uGlow: { value: new THREE.Color(glow) }, uSea: { value: ground?.sea ?? 0 }, uWater: { value: new THREE.Color(ground?.water ?? 0) } })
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
      uniform sampler2D uSkin; uniform float uSize, uGrain, uNoise, uBump, uNormal, uRough, uSea, uTime, uMirror; uniform vec3 uWater, uGlow; uniform float uThin; uniform sampler2D uReflection; uniform vec2 uScreen;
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
        float close = 1.0 - smoothstep(6.0, 28.0, length(vViewPosition) * uSize); lump = mix(0.5, lump, close); rise *= close; // from far away it would only show its repeats
        vec4 dune = relief(vP / 47.0, axis); float patchy = dune.x; rise += dune.yzw * uBump * 0.9; float wide = lumps(vP / 210.0 + 0.3, axis);
        diffuseColor.rgb *= 1.0 + uNoise * ((lump - 0.5) * uGrain + (patchy - 0.5) * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.66, 0.6), uNoise * smoothstep(0.5, 0.72, wide));
        float dry = length(vP) - uSea;
        wet = 1.0 - smoothstep(0.03, 0.12, dry);
        diffuseColor.rgb *= 1.0 - 0.35 * (1.0 - smoothstep(0.1, 1.3, dry)); // damp sand along the shore
        diffuseColor.rgb = mix(diffuseColor.rgb, uWater * (0.9 + (patchy - 0.5) * 0.5 * uNoise), wet); rise *= 1.0 - wet;
        if (wet > 0.0) { // small waves, two sets drifting across each other
          float calm = 1.0 - smoothstep(20.0, 160.0, length(vViewPosition)) * 0.8;
          rise += (relief(vP / 5.3 + uTime * vec3(0.021, 0.013, -0.017), axis).yzw + relief(vP / 12.0 - uTime * vec3(0.009, 0.014, 0.011), axis).yzw) * 0.11 * wet * calm;
        }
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
        metalnessFactor = mix(metalnessFactor, 0.85, uRough * step(0.01, metalness) * (1.0 - smoothstep(0.3, 0.42, lump))); // bare metal under chipped paint
      #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 tilt = vTurn * rise * uNormal;
      normal = normalize(normal - (tilt - normal * dot(tilt, normal)));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        if (uGlow.r * uThin > 0.0) {
          vec3 sunward = directionalLights[0].direction, sunlight = directionalLights[0].color * RECIPROCAL_PI;
          float facing = dot(normal, sunward);
          // Light bleeds round the edge of the lit side, and shines through when the sun is behind.
          float wrap = max(0.0, (facing + 0.6) / 1.6) - max(0.0, facing);
          float through = pow(max(0.0, dot(normalize(vViewPosition), -normalize(sunward + normal * 0.35))), 2.5) * (0.55 + lump * 0.9);
          reflectedLight.directDiffuse += uGlow * sunlight * uThin * (wrap * 0.35 + through * 0.6 + 0.03);
        }
      #endif`)
      .replace('#include <opaque_fragment>', `
      #ifdef GROUND
        if (wet * uMirror > 0.0) {
          vec2 uv = gl_FragCoord.xy / uScreen; uv.x = 1.0 - uv.x;
          uv += vec2(-tilt.x, tilt.y) * 0.22;
          float shine = 0.06 + 0.9 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.5);
          // The reflected world takes the place of the plain sky light. The sun's own glint stays.
          outgoingLight = mix(outgoingLight, totalDiffuse * (1.0 - shine) + reflectedLight.directSpecular + texture2D(uReflection, clamp(uv, 0.002, 0.998)).rgb * shine, wet * uMirror);
        }
      #endif
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `surface${!!ground}${skin}`
  return m
}
