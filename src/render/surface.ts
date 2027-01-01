import { FAR, NEAR, REACH } from './shadow'
import * as THREE from 'three'
import { leaves } from '../art/leaves'
import { METRES, SKIN, skins } from '../art/skins'
import { air } from './air'
import { letGo } from './memory'
import { earth, grain } from './noise'

/** Shared switches and values for every surface. 0 turns a part off. */
export const surf = {
  /** Draw distance: added for height, times what is inked, where single things lose their line, times what is small. */
  uFar: { value: new THREE.Vector4(0, 1, 170, 1) },
  /** Between these distances a tree melts into the flat picture of it (see standins.ts). */
  uSwap: { value: new THREE.Vector2(80, 92) },
  uSkins: { value: skins },
  /** The hand-drawn sheets, with their pen marks and wear. */
  uNoise: { value: 1 },
  /** Soft noise in the colour of everything, by place: no pen marks, no lines. */
  uGrain: { value: 1 }, uBlock: { value: grain },
  /** Bumps and relief. 1 leaves out the wide swells of the ground, 2 has everything. */
  uNormal: { value: 1 },
  /** How shiny each material is, where it is worn or dusty, and what it mirrors. */
  uRough: { value: 1 },
  /** The sky as shiny things mirror it: straight up, and along the horizon. */
  uSkyUp: { value: new THREE.Color(0.1, 0.15, 0.18) }, uSkyLow: { value: new THREE.Color(0.4, 0.36, 0.28) },
  /** How dark the hollows in a surface are: pits, cracks and furrows. */
  uHollow: { value: 1 },
  uThin: { value: 1 },
  /** Flat bands of light and shade, instead of a smooth fade. */
  uToon: { value: 1 },
  /** Width of the outlines in pixels on a 1080-line screen. */
  uLine: { value: 3.4 },
  uTime: { value: 0 },
  /** Which way the wind blows over the ground, and how hard. */
  uWind: { value: new THREE.Vector3(0.9, 0, 0) },
  /** Sunlight thrown back up by the ground round you, and which way up is. */
  uBounce: { value: new THREE.Color(0, 0, 0) },
  uUp: { value: new THREE.Vector3(0, 1, 0) },
  /** Where sunny ground begins: lower when the sun is low, or a whole evening would be grey. */
  uBand: { value: 0.2 },
  /** Lake reflections: how strong, the mirrored picture, and the size of the screen it is laid over. */
  uMirror: { value: 0 },
  uReflection: { value: null as THREE.Texture | null },
  uScreen: { value: new THREE.Vector2(1, 1) },
  /** What is left of a planet that is being deleted: a ball, its middle as the camera sees it. */
  uEdge: { value: new THREE.Vector4(0, 0, 0, 1e9) },
  /** The room that planet takes up, the same way. Nothing outside it is cut: not the sky's traffic, and not the next planet. */
  uDoomed: { value: new THREE.Vector4(0, 0, 0, 0) },
}
export const INK = 0x120d16
/** Cutting a planet up costs every pixel, so the materials only learn how while one is being deleted. */
let cutting = false; const all = new Set<THREE.Material>()
export function cutWorld(on: boolean) { if (on === cutting) return; cutting = on; for (const m of all) m.needsUpdate = true }
const only = (code: string) => (cutting ? code : '')

/** Where the world ends. Whatever draws only a shape has to stop there too, or it leaves a black hole in the sky. */
const CUT = /* glsl */ `
  float rim = 0.0;
  void cut(vec3 eye, vec3 grain) { if (length(eye - uDoomed.xyz) > uDoomed.w) return; float d = uEdge.w - length(eye - uEdge.xyz) + sin(grain.x * 1.9) * sin(grain.y * 2.3 + 1.0) * sin(grain.z * 2.1 + uTime * 2.0) * 1.1; if (d < 0.0) discard; rim = uEdge.w > 1e6 ? 0.0 : 1.0 - smoothstep(0.0, 3.2, d); }`
const HEAD = /* glsl */ `
  uniform highp sampler2DArray uSkins; uniform highp sampler3D uBlock; uniform float uHollow, uGrain, uNoise, uNormal, uRough, uThin, uToon, uTime, uBand; uniform vec4 uEdge, uDoomed; uniform vec3 uBounce, uUp, uSkyUp, uSkyLow;
  vec2 lumps(vec3 p) { return (texture(uBlock, p).rg - 0.5) * 2.2; }
  float inkHere = 0.0, thin = 0.0, grime = 0.0, fleshy = 0.0, bare = 0.0, hollow = 1.0, shine1 = 1.0; vec3 smoothly = vec3(0.0); // the normal before the bumps
  // Beyond the edge there is nothing. Just inside it, the paper is burning.
${CUT}
`
/** Where bumps are smaller than a pixel, shine is spread out instead of glittering. */
const CALM = 'if (uRough > 0.0) { vec3 nx = dFdx(normal), ny = dFdy(normal); roughnessFactor = sqrt(sqrt(min(1.0, pow(roughnessFactor, 4.0) + min(0.3, 0.5 * (dot(nx, nx) + dot(ny, ny)))))); }'
/** After the lights: turn smooth shading into a comic page. Flat bands only: shade is a colour here, never rows of lines. `dark` and `light` are where the bands change. */
const toon = (dark: number, light: number | string) => /* glsl */ `#include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
    vec3 sunward = directionalLights[0].direction, sunlight = directionalLights[0].color * RECIPROCAL_PI;
    vec3 fullSun = material.diffuseColor * sunlight;
    vec3 most = material.diffuseContribution * sunlight; // metal keeps its paint in the bands, or it would go black
    float lit = clamp((reflectedLight.directDiffuse.r + reflectedLight.directDiffuse.g + reflectedLight.directDiffuse.b) / max(1e-4, most.r + most.g + most.b), 0.0, 1.0);
    float half1 = smoothstep(${dark}, ${dark} + 0.05, lit), half2 = smoothstep(${light}, ${light} + 0.07, lit);
    reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, fullSun * (half1 * 0.42 + half2 * 0.5) , uToon);
    reflectedLight.directSpecular = mix(reflectedLight.directSpecular, min(reflectedLight.directSpecular, vec3(2.5)) * 0.5 * smoothstep(0.03, 0.12, max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g)), uToon);
    reflectedLight.indirectSpecular *= 1.0 - 0.45 * uToon;
    if (thin * uThin > 0.0) { // Leaves and skin: light goes in, wanders about, and comes out somewhere else in the colour of what it went through.
      vec3 look1 = normalize(vViewPosition); float open = 1.0, face = dot(smoothly, sunward);
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      if (receiveShadow) { // A leaf shades itself, and that must not put the glow out. Only what stands well in front of it does.
        vec4 at = vDirectionalShadowCoord[0]; vec2 edge = abs(at.xy / at.w * 2.0 - 1.0);
        vec3 from1 = vec3(at.xy, at.z) / at.w - vec3(0.0, 0.0, mix(2.6, 0.4, fleshy) * ${(1 / (FAR - NEAR)).toFixed(7)}); float sum1 = 0.0;
        for (int i = 0; i < 6; i++) sum1 += texture(directionalShadowMap[0], from1 + vec3(vogelDiskSample(i, 6, 0.4) * mix(0.5, 0.05, fleshy) / ${(2 * REACH).toFixed(1)}, 0.0));
        open = mix(sum1 / 6.0, 1.0, smoothstep(0.86, 0.99, max(edge.x, edge.y)));
      }
      #endif
      vec3 hue = diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, 0.02)), beam = sunlight * open;
      float ahead = pow(max(0.0, dot(look1, -normalize(sunward + smoothly * 0.3))), 4.0);
      if (fleshy < 0.5) {
        vec3 own1 = vColor.rgb / max(max(vColor.r, vColor.g), max(vColor.b, 0.02)), juice = mix(own1, hue, 0.35); juice *= juice * vec3(0.98, 1.06, 0.6) * (0.1 + 0.9 * max(diffuseColor.r, diffuseColor.g)) * mix(0.55, 1.35, sheet.r); // veins and folds let less through
        reflectedLight.directDiffuse += juice * beam * thin * uThin * (max(0.0, -face) * 0.55 + 0.12 + ahead * 1.8);
      } else {
        // Where a body bends tightly it is thin: ears, noses, fingers.
        float bend = clamp(length(fwidth(smoothly)) / max(length(fwidth(vViewPosition)), 1e-5) * 0.018, 0.0, 1.0);
        vec3 blood = hue.r > hue.g * 1.12 ? vec3(1.0, 0.24, 0.12) : hue * hue;
        vec3 wrap = clamp((vec3(face) + vec3(0.5, 0.2, 0.12)) / vec3(1.5, 1.2, 1.12), 0.0, 1.0) - clamp(face, 0.0, 1.0); // red reaches furthest round into the shade
        reflectedLight.directDiffuse += uThin * beam * (diffuseColor.rgb * max(wrap, 0.0) * 1.3 + blood * sqrt(max(diffuseColor.r, diffuseColor.g)) * thin * bend * (ahead * 2.4 + max(0.0, 0.25 - face) * 0.35));
      }
    }
    reflectedLight.indirectDiffuse *= (1.0 + uToon * 0.35) * mix(vec3(1.0), vec3(0.94, 0.9, 1.12), uToon * (1.0 - half2));
    // Out of the sun there is no light from one side to show a bump, so the sky does it: what leans up and sunward is lighter.
    if (uNormal > 0.0) reflectedLight.indirectDiffuse *= clamp(1.0 + 0.85 * dot(normal - smoothly, normalize(mat3(viewMatrix) * uUp * 0.8 + sunward)), 0.45, 1.6);
    #if NUM_HEMI_LIGHTS > 0
    if (uRough > 0.0) { // What a shiny surface mirrors: pale sky above, ground below and a bright horizon between, blurred by how rough it is.
      vec3 eye = normalize(vViewPosition), base = mix(vec3(0.04), diffuseColor.rgb, metalnessFactor);
      float h = dot(reflect(-eye, normal), mat3(viewMatrix) * uUp), soft1 = roughnessFactor * 0.9 + 0.06, gloss = 1.0 - roughnessFactor;
      vec3 above = mix(uSkyLow, uSkyUp, smoothstep(0.0, 0.7, h)) * hemisphereLights[0].skyColor * 0.37, seen = mix(vec3(0.3, 0.27, 0.23) * above.g * 1.6, above, smoothstep(-soft1, soft1, h));
      vec3 back = base + (max(vec3(gloss), base) - base) * pow(1.0 - clamp(dot(normal, eye), 0.0, 1.0), 5.0);
      reflectedLight.indirectSpecular += seen * shine1 * back * (0.4 + gloss * 0.9);
      reflectedLight.directSpecular = min(reflectedLight.directSpecular * min(shine1, 1.0), vec3(1.6));
    }
    #endif
    reflectedLight.indirectDiffuse *= mix(0.76, 1.0, smoothstep(0.0, 0.2, lit)); // what hides the sun hides the bright sky round it too
    reflectedLight.indirectDiffuse *= hollow; reflectedLight.indirectSpecular *= hollow; reflectedLight.directDiffuse *= mix(1.0, hollow, 0.5); // little sky reaches down there
    { // Sunlit ground lights what faces down towards it, most of all on the sunny side. In two steps, like everything else.
      vec3 out1 = inverseTransformDirection(normal, viewMatrix), sun1 = inverseTransformDirection(sunward, viewMatrix);
      float down = 0.5 - 0.5 * dot(out1, uUp), flat1 = smoothstep(0.26, 0.36, down) * 0.34 + smoothstep(0.52, 0.6, down) * 0.3;
      reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * mix(down, flat1, uToon * 0.7) * (0.62 + 0.38 * dot(out1, normalize(sun1 - uUp * dot(sun1, uUp) + 1e-4)));
    }
  #endif`

type Values = Record<string, THREE.IUniform>
/** What is drawn less far than this counts as small: the lower settings bring it closer. */
export const SMALL = 200
/** How far off a group of copies is drawn and inked. Over the last stretch a copy grows out of the ground and its line gets thinner, so nothing appears at once. Put `FADES` among the declarations, and `GROW` after begin_vertex. */
export const FADES = '\nattribute vec2 aFades; uniform vec4 uFar;', GROW = /* glsl */ `
      #ifdef USE_INSTANCING
        if (aFades.x > 0.0) { float last = aFades.x * (aFades.x < ${SMALL}.0 ? uFar.w : 1.0) + uFar.x; transformed *= smoothstep(last, last * 0.84, length((modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz)); }
      #endif`
export const fades = (geo: THREE.BufferGeometry, reach: number, lined: number) => geo.setAttribute('aFades', new THREE.InstancedBufferAttribute(new Float32Array([reach, lined]), 2, false, 1e6)) // one pair for all copies
/** Single things lose their line at this distance. */
export const LINED = 170
/** The one material every made thing wears. `uFlash` lights it up white, `uFill` lifts its shadows so that people stand out, `uFoe` darkens enemies far away, inside their red line. Colour, sheet and finish come from the model itself (see art/kit.ts). `whole` is for what no deleted planet can take with it: your ship. */
export function inked(own: Values = {}, extra: THREE.MeshStandardMaterialParameters = {}, whole = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...extra }), mine: Values = { uFlash: { value: 0 }, uFill: { value: 1 }, uFoe: { value: 0 }, ...own }
  m.userData.own = mine
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, surf, air, mine)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aFin; varying vec2 vAt; varying vec4 vFin; varying vec3 vSpot;${FADES}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vAt = uv; vFin = vec4(aFin.x, aFin.yz / 255.0, aFin.w / 80.0 - 0.5); vSpot = position;
      #if defined(USE_INSTANCING) && !defined(LOOSE)
        vSpot = (instanceMatrix * vec4(position, 1.0)).xyz; // no two rocks alike
      #endif${GROW}`).replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb *= vColor.rgb; // kept as a square root')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vAt; varying vec4 vFin; varying vec3 vSpot; uniform float uFlash, uFill, uFoe;${HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${whole ? '' : only('cut(-vViewPosition, vViewPosition);')}
      vec4 sheet = vec4(0.55, 0.5, 0.5, 0.0); if (uNoise + uNormal + uRough > 0.0) sheet = texture(uSkins, vec3(vAt, floor(vFin.x + 0.5)));
      thin = max(0.0, -vFin.w); fleshy = floor(vFin.x + 0.5) == 6.0 ? 1.0 : 0.0; hollow = 1.0 - uHollow * (1.0 - smoothstep(0.02, 0.52, sheet.r)) * (floor(vFin.x + 0.5) == 6.0 || floor(vFin.x + 0.5) == 3.0 ? 0.12 : floor(vFin.x + 0.5) == 5.0 ? 0.2 : 0.55);
      diffuseColor.rgb *= mix(1.0, 0.45 + sheet.r, uNoise);
      if (uGrain > 0.0) { // each material in its own way: broad fading, blotches, and a fine tooth you only see up close
        float what = floor(vFin.x + 0.5); vec3 p = vSpot;
        vec2 a = lumps(p / 15.0), b = lumps(p / 2.9 + a.rgr * 0.12), c = lumps(p / 0.5), d = vec2(0.0); { // the finest tooth is smaller than a pixel from far off: not worth a look there
          vec3 q = p / 0.13 + c.grg * 0.1, qx = dFdx(q), qy = dFdy(q); float off = length(vViewPosition); if (off < 26.0) d = (textureGrad(uBlock, q, qx, qy).rg - 0.5) * 2.2 * smoothstep(26.0, 18.0, off); }
        float soft = a.r * 0.5 + a.g * 0.3 + b.r * 0.45, spot = b.r * 0.6 + b.g * 0.5, fine = c.r * 0.7 + c.g * 0.45 + d.r * 0.55 + d.g * 0.4, tone = 0.0, warm = a.g + b.r * 0.5;
        if (what == 1.0) { tone = soft * 0.55 + spot * 0.5 + fine * 0.3; warm *= 0.22; } // rock
        else if (what == 2.0 || what == 7.0) { float vein = lumps(vec3(vAt * vec2(3.2, 0.3), 0.3 + what)).r; tone = soft * 0.4 + spot * 0.3 + vein * 0.55 + fine * 0.15; warm *= 0.16; } // wood and bark run along their length
        else if (what == 3.0) { tone = soft * 0.45 + spot * 0.4 + fine * 0.22; warm *= 0.1; } // cloth
        else if (what == 5.0) { tone = soft * 0.5 + spot * 0.45; warm *= 0.4; } // leaves: some yellow, some deep green
        else if (what == 6.0) { tone = spot * 0.16 + fine * 0.1; warm = (b.g + c.r * 0.5) * 0.12; } // skin: barely there
        else { float worn = smoothstep(0.1, 0.5, spot * 0.6 + a.r * 0.35 + c.r * 0.6 + d.r * 0.3); tone = soft * 0.42 + spot * 0.2 + fine * 0.26 - worn * 0.24; warm = warm * 0.08 + worn * 0.1; } // paint and metal: faded, with soft grime
        grime = soft; if (what < 0.5) bare = smoothstep(0.3, 0.62, c.r * 0.5 + b.g * 0.55 + d.r * 0.2 + (sheet.r - 0.5) * 0.5) * smoothstep(0.05, 0.2, vFin.y) * uRough;
        float calm = uGrain * (1.0 - clamp(vFin.w * 3.0, 0.0, 1.0)); // lamps stay clean
        diffuseColor.rgb *= max(vec3(0.0), (1.0 + tone * calm) * (1.0 + vec3(0.9, 0.1, -1.0) * warm * calm));
      }
      if (uNoise > 0.0) { // nothing here is new: rust on metal, soot and mud on cloth and wood, and paint that has seen too much sun
        float what = floor(vFin.x + 0.5), made = (what < 0.5 || what == 2.0 || what == 3.0) ? 1.0 : 0.0;
        float run = texture(uSkins, vec3(vAt * vec2(0.9, 0.55) + 0.17, 7.0)).r, blot = texture(uSkins, vec3(vAt.yx * 0.31 + 0.4, 0.0)).r;
        float old = smoothstep(0.49, 0.55, run * 0.55 + blot * 0.45) * made * uNoise * (1.0 - clamp(vFin.w * 3.0, 0.0, 1.0));
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 1.0 - 0.16 * uNoise);
        diffuseColor.rgb = mix(diffuseColor.rgb, vFin.y > 0.1 ? mix(vec3(0.16, 0.055, 0.02), vec3(0.07, 0.03, 0.018), sheet.r) : diffuseColor.rgb * vec3(0.5, 0.43, 0.36), old * (vFin.y > 0.1 ? 0.78 : 0.7));
      }
      inkHere = sheet.a * uNoise;
      diffuseColor.rgb *= 1.0 - inkHere * 0.92;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = 1.0;
      if (uRough > 0.0) { // hollows are dusty and dull, high spots rubbed smooth, each material by its own measure
        float what = floor(vFin.x + 0.5), uneven = what == 1.0 ? 0.5 : what == 2.0 || what == 7.0 ? 0.6 : what == 3.0 ? 0.3 : what == 5.0 ? 0.4 : what == 6.0 ? 0.35 : 0.45;
        float base = what == 2.0 ? vFin.z - 0.12 : what == 5.0 ? vFin.z - 0.06 : what == 6.0 ? vFin.z - 0.1 : what < 0.5 ? vFin.z - 0.1 : vFin.z;
        shine1 = what == 5.0 ? 0.25 : what == 3.0 ? 0.5 : what < 0.5 ? 1.7 : 1.0; // dry leaves and cloth hardly shine, metal and paint do
        roughnessFactor = clamp(mix(base + (0.5 - sheet.r) * uneven + grime * 0.45, 0.3, bare * 0.8), 0.2, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.48, 0.45) * (0.4 + dot(diffuseColor.rgb, vec3(0.6))), bare * 0.5); // paint rubbed down to steel
      }`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = max(vFin.y, bare * 0.75) * uRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      smoothly = normal;
      { // bumps, from the slope kept in the sheet
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec2 tx = dFdx(vAt), ty = dFdy(vAt);
        vec3 px = cross(dy, normal), py = cross(normal, dx), T = px * tx.x + py * ty.x, B = px * tx.y + py * ty.y;
        float big = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
        vec2 rise = (sheet.gb * 2.0 - 1.0) * min(uNormal, 1.0);
        normal = normalize(normal - (T * rise.x + B * rise.y) * big);
      }
      ${CALM}`)
      .replace('#include <emissivemap_fragment>', `if (uFoe > 0.0) { // whoever wants you dead reads from far off: a dark shape with a red line round it (see isFoe). Close up it is gone.
        float off = length(vViewPosition), far = uFoe * smoothstep(9.0, 34.0, off), edge = 1.0 - abs(dot(smoothly, normalize(vViewPosition)));
        diffuseColor.rgb *= 1.0 - far * 0.45; totalEmissiveRadiance += vec3(1.0, 0.74, 0.36) * far * smoothstep(0.3, 0.8, edge) * 0.25;
      }
      ` + 'totalEmissiveRadiance += diffuseColor.rgb * max(0.0, vFin.w) * 2.2 + vec3(1.0, 0.95, 0.85) * uFlash + vec3(3.0, 0.9, 0.2) * rim;')
      .replace('#include <lights_fragment_end>', toon(0.05, 0.36) + '\nreflectedLight.indirectDiffuse *= uFill;')
  }
  m.customProgramCacheKey = () => 'inked' + (cutting && !whole); all.add(m); m.addEventListener('dispose', () => all.delete(m))
  return m
}

/**
 * The wind, for everything that grows. The whole plant leans, more the higher up, in gusts that travel over the land; on top of that every leaf
 * flutters by itself. The same few lines move the plant, its shadow and its outline, so they stay together. (After "Vegetation in Crysis", GPU Gems 3.)
 */
export const WIND = /* glsl */ `
  uniform vec3 uWind; uniform float uTime;
  vec3 sway(vec3 p, vec3 leaf) { // leaf: how freely it moves, and when
    #ifdef USE_INSTANCING
      mat4 M = instanceMatrix;
    #else
      mat4 M = mat4(1.0);
    #endif
    vec3 root = M[3].xyz, q = mat3(M) * p; float big = length(M[1].xyz), high = max(0.0, dot(q, M[1].xyz / big));
    float t = dot(root, uWind) * 0.22 - uTime * 1.5, gust = 0.5 + 0.32 * sin(t) + 0.18 * sin(t * 2.7 + dot(root, vec3(0.9, 1.3, 1.1)));
    vec3 w = uWind * (0.25 + gust) * high * high * 0.3 / (big * big * (1.0 + 0.4 * big));
    float f = leaf.y * 3.14 + dot(q, vec3(1.7)); // neighbours move nearly together
    w += (vec3(sin(uTime * 4.1 + f), sin(uTime * 5.3 + f * 1.7), sin(uTime * 3.7 + f * 2.3)) + uWind * 0.6 * sin(uTime * 7.9 + f * 3.0)) * max(0.0, leaf.x) * (0.3 + gust) * (0.006 + 0.0045 * big);
    return p + (w * mat3(M)) / vec3(dot(M[0].xyz, M[0].xyz), dot(M[1].xyz, M[1].xyz), dot(M[2].xyz, M[2].xyz));
  }`
const MOVE = '#include <begin_vertex>\n      transformed = sway(transformed, aFin.x > 7.5 ? aOut.xyz : vec3(0.0));'
export const CARD = /* glsl */ `
  uniform mediump sampler2DArray uLeaves;
  // Far off a picture of leaves averages out to nothing much anywhere, and a crown would go bald: what is left counts for more there.
  vec4 card(vec2 at, float n, out float there) { vec2 x = dFdx(at * 256.0), y = dFdy(at * 256.0); vec4 c = texture(uLeaves, vec3(at, max(0.0, n - 8.0))); there = c.a * (1.0 + 0.17 * max(0.0, 0.5 * log2(max(max(dot(x, x), dot(y, y)), 1e-6)))); return c; }`
/**
 * The material of everything that grows: bark as `inked` has it, and leaves that are cards with holes in them. A crown is many cards deep, so `grownFirst` draws
 * the shape alone and cuts the holes, and then this colours only what is left in front: once per pixel, however thick the leaves are.
 */
export function grown() {
  const m = inked({}, { side: THREE.DoubleSide, depthFunc: THREE.EqualDepth, depthWrite: false }), before = m.onBeforeCompile
  // Marks where there are plants, so that no ink goes round every leaf (see post.ts). Drawn after everything solid, or the mark would be left on what stands in front.
  m.stencilWrite = true; m.stencilRef = 1; m.stencilZPass = THREE.ReplaceStencilOp
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); Object.assign(s.uniforms, { uLeaves: { value: leaves } })
    s.vertexShader = s.vertexShader.replace('attribute vec4 aFin;', `attribute vec4 aFin; attribute vec3 aOut; varying vec2 vGrown; invariant gl_Position;${WIND}`).replace('#include <begin_vertex>', `${MOVE}\n vGrown = vec2(step(7.5, aFin.x), aOut.z * 0.5 + 0.5);`)
    s.fragmentShader = s.fragmentShader.replaceAll('floor(vFin.x + 0.5)', 'skinId').replace('varying vec4 vFin;', `varying vec4 vFin; varying vec2 vGrown; float skinId = 0.0;${CARD}`)
      .replace('vec4 sheet =', `bool leafy = vGrown.x > 0.5; float there; vec4 sprig = card(vAt, floor(vFin.x + 0.5), there); skinId = leafy ? 5.0 : floor(vFin.x + 0.5);
      vec4 sheet =`)
      .replace('if (uNoise + uNormal + uRough > 0.0) sheet = texture(uSkins, vec3(vAt, skinId));', 'vec2 ax = dFdx(vAt), ay = dFdy(vAt); if (!leafy && uNoise + uNormal + uRough > 0.0) sheet = textureGrad(uSkins, vec3(vAt, skinId), ax, ay);')
      .replace('#include <shadowmap_pars_fragment>', THREE.ShaderChunk.shadowmap_pars_fragment.replace('if (shadowRadius > 2.0)', 'if (false)')) // among leaves nobody can tell how soft a shadow is, and looking costs as much as all the rest
      .replace('i < 6; i++) sum1', 'i < 3; i++) sum1').replace('vogelDiskSample(i, 6, 0.4)', 'vogelDiskSample(i, 3, 0.4)').replace('sum1 / 6.0', 'sum1 / 3.0')
      .replace('if (uGrain > 0.0) {', `if (leafy) { // light and dark of the leaf itself, no two the same green, a few gone yellow
        sheet = vec4(sprig.r, 0.5, 0.5, 0.0); hollow = mix(1.0, vGrown.y, uHollow); thin *= 1.0 - sprig.b;
        vec2 a = lumps(vSpot / 9.0); float own = sprig.g - 0.5 + a.r * 0.5;
        diffuseColor.rgb *= (0.35 + 1.3 * sprig.r) * (1.0 + 0.25 * a.g) * (1.0 + vec3(0.55, 0.12, -0.35) * own);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.07, 0.045) * (0.5 + sprig.r), sprig.b * 0.85); grime = a.r;
      } else if (uGrain > 0.0) {`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection; // both sides of a leaf are lit by where it grows, not by which side you see')
  }
  const key = m.customProgramCacheKey; m.customProgramCacheKey = () => 'grown' + key(); return m
}
const DEEP_V = `#include <common>\n attribute vec4 aFin; attribute vec3 aOut; attribute float aSwaps; varying float vOff; varying vec3 vCard; invariant gl_Position;${WIND}${FADES}`
/** The shape of plants and nothing else, with soft edges where there are several samples to a pixel. Comes before `grown`, which must land on exactly the same depth. */
export const grownFirst = (() => {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, alphaToCoverage: true, fog: false })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: surf.uTime, uWind: surf.uWind, uFar: surf.uFar, uSwap: surf.uSwap, uEdge: surf.uEdge, uDoomed: surf.uDoomed, uLeaves: { value: leaves } })
    s.vertexShader = s.vertexShader.replace('#include <common>', DEEP_V + '\nvarying vec3 vEye;').replace('#include <project_vertex>', '#include <project_vertex>\n vEye = mvPosition.xyz;').replace('#include <begin_vertex>', `${MOVE}${GROW}\n vCard = vec3(uv, aFin.x); vOff = 0.0;\n #ifdef USE_INSTANCING\n if (aSwaps > 0.0) vOff = length(cameraPosition - modelMatrix[3].xyz - instanceMatrix[3].xyz);\n #endif`)
    s.fragmentShader = `varying vec3 vCard; varying float vOff; uniform vec2 uSwap; varying vec3 vEye; uniform vec4 uEdge, uDoomed; uniform float uTime;${CUT}${CARD}\n void main() { ${only('cut(vEye, -vEye);')} if (vOff > uSwap.x && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < smoothstep(uSwap.x, uSwap.y, vOff)) discard; float there; card(vCard.xy, floor(vCard.z + 0.5), there); float a = vCard.z > 7.5 ? clamp((there - 0.5) / max(fwidth(there), 0.06) + 0.5, 0.0, 1.0) : 1.0; if (a < 0.12) discard; gl_FragColor = vec4(a); }`
  }
  m.customProgramCacheKey = () => 'grownFirst' + cutting; all.add(m); return m
})()
/** The same plants as the sun sees them: shadows with holes in them, that move. */
export const grownShade = (() => {
  const m = new THREE.MeshDepthMaterial()
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: surf.uTime, uWind: surf.uWind, uLeaves: { value: leaves } })
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n attribute vec4 aFin; attribute vec3 aOut; varying vec3 vCard;${WIND}`).replace('#include <begin_vertex>', `${MOVE}\n vCard = vec3(uv, aFin.x);`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec3 vCard;${CARD}`).replace('#include <alphatest_fragment>', 'float there; card(vCard.xy, floor(vCard.z + 0.5), there); if (vCard.z > 7.5 && there < 0.5) discard;')
  }
  m.customProgramCacheKey = () => 'grownShade'; return m
})()

/** The outline: the same shape again, a few pixels fatter, inside out and black. */
const line = (whole = false, blown = false, foe = false) => {
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, { uTime: surf.uTime, uWind: surf.uWind, uFar: surf.uFar, uLine: surf.uLine, uScreen: surf.uScreen, uEdge: surf.uEdge, uDoomed: surf.uDoomed })
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye; uniform vec4 uEdge, uDoomed;').replace('#include <color_fragment>', '#include <color_fragment>\n' + (foe ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.05, 0.015), smoothstep(8.0, 22.0, length(vEye)));\n' : '') + (whole ? '' : only('if (length(vEye - uDoomed.xyz) < uDoomed.w && length(vEye - uEdge.xyz) > uEdge.w) discard;')))
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aOut; uniform float uLine; uniform vec2 uScreen; varying vec3 vEye;' + FADES + (blown ? '\nattribute vec4 aFin;' + WIND : '')).replace('#include <begin_vertex>', (blown ? MOVE : '#include <begin_vertex>') + GROW)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vEye = mvPosition.xyz;
      {
        vec3 o = aOut;
        #ifdef USE_SKINNING
          o = mat3(boneMatX) * o;
        #endif
        #ifdef USE_INSTANCING
          o = mat3(instanceMatrix) * o;
        #endif
        vec2 dir = (projectionMatrix * vec4(normalMatrix * o, 0.0)).xy * uScreen;
        // Thick up close, thin far away, and never the same width all the way round.
        float wide = uLine * uScreen.y / 1080.0 * clamp(4.5 / gl_Position.w, ${foe ? '0.85' : '0.26'}, 1.0) * (0.8 + 0.4 * sin(dot(position, vec3(5.1, 3.7, 4.3))));
        float last = aFades.y > 0.0 ? aFades.y * uFar.y : uFar.z; wide *= smoothstep(last, last * 0.7, gl_Position.w);
        gl_Position.xy += dir / max(length(dir), 1e-5) * wide * 2.0 / uScreen * gl_Position.w;
        ${foe ? 'vec4 behind = projectionMatrix * (mvPosition - vec4(0.0, 0.0, 0.7 * smoothstep(6.0, 16.0, gl_Position.w), 0.0)); gl_Position.z = behind.z / behind.w * gl_Position.w; // from far off only round the whole body, not round every pocket' : ''}
      }`)
  }
  m.customProgramCacheKey = () => 'line' + blown + foe + (cutting && !whole); all.add(m)
  return m
}
export const outline = line(), outlineWhole = line(true), outlineGrown = line(false, true)
/** three.js looks for the right program again whenever one material goes from a single thing to a group of copies or to a body with bones, many times a picture. So each of the three has its own, for lines and for shadows. */
const outlineMany = line(), outlineBones = line(), outlineFoe = line(false, false, true), outlineFoeBones = line(false, false, true), shadeMany = new THREE.MeshDepthMaterial(), shadeBones = new THREE.MeshDepthMaterial()
export const pens = [outline, outlineWhole, outlineGrown, outlineMany, outlineBones, outlineFoe, outlineFoeBones]
/** Whoever wants you dead has a red line from far off, and a black one close up. */
const isFoe = (m: THREE.Mesh) => !!(m.material as THREE.Material).userData?.own?.uFoe?.value
/** Adds the outline to a mesh. It stays out of reflections and shadows. */
export function ink<T extends THREE.Mesh>(mesh: T, shadow = true, pen = mesh instanceof THREE.InstancedMesh ? outlineMany : mesh instanceof THREE.SkinnedMesh ? (isFoe(mesh) ? outlineFoeBones : outlineBones) : isFoe(mesh) ? outlineFoe : outline): T {
  if (mesh instanceof THREE.InstancedMesh) mesh.customDepthMaterial ??= shadeMany; else if (mesh instanceof THREE.SkinnedMesh) mesh.customDepthMaterial ??= shadeBones
  mesh.castShadow = mesh.receiveShadow = shadow; letGo(mesh.geometry)
  const l = mesh instanceof THREE.InstancedMesh ? new THREE.InstancedMesh(mesh.geometry, pen, 0) : mesh instanceof THREE.SkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, pen) : new THREE.Mesh(mesh.geometry, pen)
  if (l instanceof THREE.InstancedMesh && mesh instanceof THREE.InstancedMesh) { l.instanceMatrix = mesh.instanceMatrix; l.frustumCulled = false }
  l.name = 'line'; l.layers.set(1); mesh.add(l)
  return mesh
}

/** What water and ice show of the world behind them. Flat water mirrors little of what is under your eyes and nearly everything further off, so it has to be dark underneath for that to show. */
const MIRRORED = /* glsl */ `
  uniform sampler2D uReflection; uniform float uMirror; uniform vec2 uScreen;
  // tilt is how far waves push the picture aside, smear how much they draw it out up and down.
  vec3 mirrored(vec2 tilt, float smear) {
    vec2 uv = gl_FragCoord.xy / uScreen; uv.x = 1.0 - uv.x; uv += vec2(-tilt.x, tilt.y * 1.6) * 0.24; vec3 seen = vec3(0.0);
    for (int i = -2; i <= 2; i++) seen += texture2D(uReflection, clamp(uv + vec2(0.0, float(i) * 0.5 * smear), 0.002, 0.998)).rgb * (i == 0 ? 0.3 : abs(i) == 1 ? 0.22 : 0.13);
    return seen;
  }
  float glancing(vec3 n, vec3 eye) { return 1.0 - clamp(dot(n, normalize(eye)), 0.0, 1.0); }`

/** Water that lies on top of the ground: puddles and the printed lake. */
export function puddle() {
  const m = new THREE.MeshStandardMaterial({ color: 0x3f7f96, roughness: 0.12, transparent: true, opacity: 0.86, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, surf, air)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = mat3(modelMatrix) * position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vAt; uniform highp sampler3D uBlock; uniform float uTime;${MIRRORED}`)
      .replace('#include <opaque_fragment>', `
      if (uMirror > 0.0) {
        vec2 wave = texture(uBlock, vAt / 7.0 + uTime * vec3(0.011, 0.007, -0.009)).rg + texture(uBlock, vAt / 2.9 - uTime * vec3(0.013, 0.016, 0.008)).rg * 0.5 - 0.75;
        float shine = 0.14 + 0.82 * pow(glancing(normal, vViewPosition), 2.4);
        outgoingLight = mix(outgoingLight, totalDiffuse * 0.6 * (1.0 - shine) + reflectedLight.directSpecular + mirrored(wave * 0.16, 0.004) * shine, uMirror); diffuseColor.a = mix(diffuseColor.a, 1.0, shine * uMirror);
      }
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'puddle'
  return m
}

/** A planet's ground, and the water in its hollows. It has no texture positions, so sheets are projected along the three axes. */
export function ground({ sea, water, rock, ice = false, far = false }: { sea: number; water: number; rock: number; /** Its lakes are frozen. */ ice?: boolean; far?: boolean }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, fog: !far })
  if (far) m.defines = { ...m.defines, FAR: '' }
  if (ice) m.defines = { ...m.defines, ICE: '' }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, surf, air, { uEarth: { value: earth }, uSea: { value: sea }, uWater: { value: new THREE.Color(water) }, uRock: { value: new THREE.Color(rock) } })
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vN; varying mat3 vTurn;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vP = position; vN = normal; vTurn = normalMatrix;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vN; varying mat3 vTurn;
      uniform sampler2D uEarth; uniform float uSea; uniform vec3 uWater, uRock;${HEAD}${MIRRORED}
      float wet = 0.0, snow = 0.0; // 1 where there is water or ice, and where snow lies on the ice
      vec3 axes(vec3 n) { n = pow(abs(n), vec3(6.0)); return n / (n.x + n.y + n.z); }
      // Which way a sheet rises, along the planet's own axes.
      vec3 climb(vec4 a, vec4 b, vec4 c, vec3 w) { vec2 sa = (a.gb * 2.0 - 1.0) * w.x, sb = (b.gb * 2.0 - 1.0) * w.y, sc = (c.gb * 2.0 - 1.0) * w.z; return vec3(sb.x + sc.x, sa.y + sc.y, sa.x + sb.y); }
      vec4 relief(vec3 p, vec3 w) { vec4 a = texture2D(uEarth, p.zy), b = texture2D(uEarth, p.xz), c = texture2D(uEarth, p.xy); return vec4(a.r * w.x + b.r * w.y + c.r * w.z, climb(a, b, c, w)); }
      vec4 page(vec3 p, vec3 w, float n, out vec3 up) { vec4 a = texture(uSkins, vec3(p.zy, n)), b = texture(uSkins, vec3(p.xz, n)), c = texture(uSkins, vec3(p.xy, n)); up = climb(a, b, c, w); return a * w.x + b * w.y + c * w.z; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${only('cut(-vViewPosition, vP);')}
      vec3 axis = axes(vN), rise;
      #ifdef FAR
        const float close = 0.0;
      #else
        float close = 1.0 - smoothstep(30.0, 130.0, length(vViewPosition));
      #endif
      vec4 dune = vec4(0.5), wide = dune; if (uNoise + uRough > 0.0 || uNormal > 1.5) { dune = relief(vP / 47.0, axis); wide = relief(vP / 210.0 + 0.3, axis); } else dune.yzw = wide.yzw = vec3(0.0);
      float steep = 1.0 - smoothstep(0.86, 0.93, abs(dot(normalize(cross(dFdx(vP), dFdy(vP))), normalize(vP))));
      // Painted in flat patches with an inked rim, like areas of colour on a map.
      float patchy = dune.x * 0.7 + wide.x * 0.3, band = smoothstep(0.5, 0.512, patchy), band2 = smoothstep(0.6, 0.612, patchy);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.9 + band * 0.14 - band2 * 0.02) * mix(vec3(1.0), vec3(1.05, 0.93, 0.84), band2), uNoise);
      vec3 up1 = vec3(0.0); vec4 sheet = vec4(0.55, 0.5, 0.5, 0.0); if (uNoise + uNormal > 0.0) sheet = page(vP / ${METRES.sand.toFixed(1)}, axis, ${SKIN.sand}.0, up1); rise = up1 * 0.8 * close;
      #ifndef FAR
      { // right under your feet the same sheet again, four times as fine, from one side only: grit instead of a smear
        float by = (1.0 - smoothstep(5.0, 16.0, length(vViewPosition))) * (1.0 - steep); vec3 tall = step(axis.yzx, axis) * step(axis.zxy, axis), q = vP / 1.27; vec2 at = tall.x > 0.5 ? q.zy : tall.y > 0.5 ? q.xz : q.xy, qx = dFdx(at), qy = dFdy(at);
        if (by > 0.01 && uNormal > 0.0) { vec4 grit = textureGrad(uSkins, vec3(at, ${SKIN.sand}.0), qx, qy); vec2 g = grit.gb * 2.0 - 1.0; rise += (tall.x > 0.5 ? vec3(0.0, g.y, g.x) : tall.y > 0.5 ? vec3(g.x, 0.0, g.y) : vec3(g, 0.0)) * 0.55 * by; sheet.r = mix(sheet.r, sheet.r * 0.6 + grit.r * 0.42, by); }
      }
      #endif
      if (steep > 0.01) { vec3 up2 = vec3(0.0); vec4 cliff = sheet; if (uNoise + uNormal > 0.0) cliff = page(vP / 9.0, axis, ${SKIN.rock}.0, up2); sheet = mix(sheet, cliff, steep); rise = mix(rise, up2, steep); diffuseColor.rgb = mix(diffuseColor.rgb, uRock * 1.15, steep * 0.8); }
      sheet.r = mix(0.55, sheet.r, close); hollow = 1.0 - uHollow * (1.0 - smoothstep(0.05, 0.5, sheet.r)) * 0.4 * (1.0 - wet); inkHere = sheet.a * uNoise * close * close;
      rise += dune.yzw * 0.35;
      diffuseColor.rgb *= mix(1.0, 0.45 + sheet.r, uNoise); diffuseColor.rgb *= 1.0 - inkHere * 0.75;
      float dry = length(vP) - uSea, ripple = 0.0;
      if (uGrain > 0.0) { // ground: wide patches that bend round each other, drifts inside them, and grains underfoot
        vec2 a = lumps(vP / 520.0), b = lumps(vP / 130.0 + a.grg * 0.35), c = lumps(vP / 19.0 + b.rgr * 0.18), d = lumps(vP / 2.6), e = lumps(vP / 0.42);
        float patch1 = smoothstep(-0.3, 0.26, a.r * 0.35 + b.r * 0.6 + b.g * 0.3 + c.r * 0.5), drift = c.r * 0.6 + c.g * 0.45;
        vec3 tint = mix(vec3(0.72, 0.64, 0.6), vec3(1.14, 1.1, 1.0), patch1); // packed earth to loose, sunny dust
        tint *= 1.0 + drift * 0.34 + (d.r * 0.6 + d.g * 0.5) * 0.2 + (e.r + e.g) * 0.11;
        tint = mix(tint, vec3(1.0 + b.g * 0.5 + c.r * 0.45 + d.r * 0.3) * vec3(1.0 + c.g * 0.12, 1.0, 1.0 - c.g * 0.12), steep);
        diffuseColor.rgb *= mix(vec3(1.0), max(tint, 0.0), uGrain);
        diffuseColor.rgb *= 1.0 - uGrain * 0.3 * (1.0 - smoothstep(0.1, 0.9, dry + c.r * 1.2)); // damp along the shore
        ripple = (lumps(vP / 60.0 + uTime * vec3(0.002, 0.001, -0.002)).r * 0.6 + lumps(vP / 17.0 - uTime * vec3(0.004, 0.005, 0.003)).r * 0.4) * uGrain;
      }
      wet = 1.0 - smoothstep(0.03, 0.06, dry);
      diffuseColor.rgb *= 1.0 - 0.35 * uNoise * (1.0 - smoothstep(0.5, 0.56, dry + (dune.x - 0.5) * 0.8)); // damp sand along the shore
      #ifdef ICE
      if (wet > 0.0) { // black ice with cracks in it, and snow blown over parts of it
        float away = length(vViewPosition), calm = 1.0 - smoothstep(20.0, 160.0, away) * 0.8; vec2 a = lumps(vP / 41.0), b = lumps(vP / 11.0 + a.grg * 0.12), c = lumps(vP / 2.3);
        snow = smoothstep(0.16, 0.5, a.r * 0.75 + b.g * 0.45 + c.r * 0.12);
        float w = fwidth(b.r) + 0.004, w2 = fwidth(a.g) + 0.003, crack = (1.0 - smoothstep(w, w * 2.2, abs(b.r))) * 0.55 * (1.0 - smoothstep(25.0, 70.0, away)) + (1.0 - smoothstep(w2, w2 * 2.4, abs(a.g + b.g * 0.08))) * 0.8 * (1.0 - smoothstep(60.0, 160.0, away));
        rise = mix(rise, (relief(vP / 9.0, axis).yzw * 0.018 + relief(vP / 2.1, axis).yzw * 0.01 * close) * calm, wet);
        vec3 deep = uWater * (0.42 + 0.3 * b.g + 0.16 * a.g); deep = mix(deep, vec3(0.78, 0.9, 0.96), clamp(crack, 0.0, 1.0) * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(deep, vec3(0.8, 0.86, 0.92) * (1.0 + c.g * 0.12), snow), wet); inkHere *= 1.0 - wet;
      }
      #else
      if (wet > 0.0) { // small waves, two sets drifting across each other
        float calm = 1.0 - smoothstep(20.0, 160.0, length(vViewPosition)) * 0.8;
        vec4 w1 = relief(vP / 5.3 + uTime * vec3(0.021, 0.013, -0.017), axis), w2 = relief(vP / 12.0 - uTime * vec3(0.009, 0.014, 0.011), axis);
        rise = mix(rise, (w1.yzw + w2.yzw) * 0.11 * calm, wet);
        // Foam lines that follow the shore.
        float foam = smoothstep(0.62, 0.66, w1.x * 0.5 + w2.x * 0.5) * 0.35 * close * uNoise;
        diffuseColor.rgb = mix(diffuseColor.rgb, uWater * (1.0 + ripple * (0.55 - 0.35 * uMirror)) + foam, wet); inkHere *= 1.0 - wet;
      }
      #endif`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = 1.0;
      if (uRough > 0.0) roughnessFactor = mix(clamp(0.96 - steep * 0.14 + (0.5 - sheet.r) * 0.25 * close - 0.42 * (1.0 - smoothstep(0.05, 0.6, dry)), 0.3, 1.0), close > 0.0 || length(vViewPosition) < 400.0 ? 0.2 + snow * 0.65 : 0.5, wet); // dust is dull, stone less so, damp sand shines
`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      smoothly = normal; vec3 tilt = vTurn * rise * min(uNormal, 1.0);
      normal = normalize(normal - (tilt - normal * dot(tilt, normal)));
      ${CALM}`)
      .replace('#include <lights_fragment_end>', toon(0.05, 'uBand'))
      .replace('#include <opaque_fragment>', `
      if (wet * uMirror > 0.0) {
        float side = glancing(normal, vViewPosition), away = smoothstep(4.0, 90.0, length(vViewPosition));
        #ifdef ICE
          float shine = (0.24 + 0.72 * pow(side, 2.0)) * (1.0 - snow * 0.85), smear = mix(0.004, 0.007, away), under = 1.0;
        #else
          float shine = 0.12 + 0.84 * pow(side, 2.4), smear = mix(0.003, 0.012, away), under = 0.62; // small waves smear a reflection up and down, more so the further out it lies
        #endif
        // The reflected world takes the place of the plain sky light. The sun's own glint stays.
        outgoingLight = mix(outgoingLight, totalDiffuse * under * (1.0 - shine) + reflectedLight.directSpecular + mirrored(tilt.xy, smear) * shine, wet * uMirror);
      }
      outgoingLight += vec3(3.0, 0.9, 0.2) * rim;
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `ground${far}${cutting}`; all.add(m); m.addEventListener('dispose', () => all.delete(m))
  return m
}

/** Takes the grain out of a small picture drawn with a 4 by 4 pattern of starting points. */
export const EVEN = /* glsl */ `vec4 even(sampler2D t, vec2 uv) { // the average of 4 by 4 points, wherever you stand between them: exactly one round of the pattern, so none of it is left
    vec2 full = vec2(textureSize(t, 0)), q = uv * full - 0.5, b = floor(q) - 1.0, f = q - floor(q); vec4 sum = vec4(0.0);
    vec3 wx = vec3(2.0 - f.x, 2.0, f.x), wy = vec3(2.0 - f.y, 2.0, f.y), x = vec3(b.x + 1.0 / (2.0 - f.x), b.x + 2.5, b.x + 4.0), y = vec3(b.y + 1.0 / (2.0 - f.y), b.y + 2.5, b.y + 4.0);
    for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) sum += texture2D(t, (vec2(x[i], y[j]) + 0.5) / full) * wx[i] * wy[j];
    return sum / 16.0; }`
