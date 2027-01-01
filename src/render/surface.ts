import * as THREE from 'three'
import { METRES, SKIN, skins } from '../art/skins'
import { air } from './air'
import { letGo } from './memory'
import { earth } from './noise'

/** Shared switches and values for every surface. 0 turns a part off. */
export const surf = {
  uSkins: { value: skins },
  uNoise: { value: 1 },
  uNormal: { value: 1 },
  uRough: { value: 1 },
  uThin: { value: 1 },
  /** Flat bands of light and shade with hatching, instead of a smooth fade. */
  uToon: { value: 1 },
  /** Width of the outlines in pixels on a 1080-line screen. */
  uLine: { value: 3.4 },
  uTime: { value: 0 },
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
}
export const INK = 0x120d16
/** Cutting a planet up costs every pixel, so the materials only learn how while one is being deleted. */
let cutting = false; const all = new Set<THREE.Material>()
export function cutWorld(on: boolean) { if (on === cutting) return; cutting = on; for (const m of all) m.needsUpdate = true }
const only = (code: string) => (cutting ? code : '')

const HEAD = /* glsl */ `
  uniform highp sampler2DArray uSkins; uniform float uNoise, uNormal, uRough, uThin, uToon, uTime, uBand; uniform vec4 uEdge; uniform vec3 uBounce, uUp;
  float inkHere = 0.0, thin = 0.0, rim = 0.0;
  // Beyond the edge there is nothing. Just inside it, the paper is burning.
  void cut(vec3 eye, vec3 grain) { float d = uEdge.w - length(eye - uEdge.xyz) + sin(grain.x * 1.9) * sin(grain.y * 2.3 + 1.0) * sin(grain.z * 2.1 + uTime * 2.0) * 1.1; if (d < 0.0) discard; rim = uEdge.w > 1e6 ? 0.0 : 1.0 - smoothstep(0.0, 3.2, d); }
  // Rows of slightly shaky pen lines. p in metres.
  float pen(vec2 p, float gap) { float d = length(fwidth(p)) / gap, w = (p.x + p.y * 0.8) / gap + sin(p.x * 1.7 - p.y * 2.3) * 0.22; return (1.0 - smoothstep(0.17, 0.17 + 0.1 + d, abs(fract(w) - 0.5))) * (1.0 - smoothstep(0.3, 0.8, d)); }`
/** After the lights: turn smooth shading into a comic page. Needs `hatchAt`, a flat position in metres. `dark` and `light` are where the bands change. */
const toon = (dark: number, light: number | string, hatch: string) => /* glsl */ `#include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
    vec3 sunward = directionalLights[0].direction, sunlight = directionalLights[0].color * RECIPROCAL_PI;
    vec3 fullSun = material.diffuseColor * sunlight;
    vec3 most = material.diffuseContribution * sunlight; // metal keeps its paint in the bands, or it would go black
    float lit = clamp((reflectedLight.directDiffuse.r + reflectedLight.directDiffuse.g + reflectedLight.directDiffuse.b) / max(1e-4, most.r + most.g + most.b), 0.0, 1.0);
    float half1 = smoothstep(${dark}, ${dark} + 0.05, lit), half2 = smoothstep(${light}, ${light} + 0.07, lit);
    float lines = ${hatch} * pen(hatchAt, 0.11) * (1.0 - half2) * (0.25 + 0.45 * half1) * (1.0 - smoothstep(9.0, 26.0, length(vViewPosition)));
    reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, fullSun * (half1 * 0.42 + half2 * 0.5) , uToon);
    reflectedLight.directSpecular = mix(reflectedLight.directSpecular, min(reflectedLight.directSpecular, vec3(2.5)) * 0.5 * smoothstep(0.03, 0.12, max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g)), uToon);
    reflectedLight.indirectSpecular *= 1.0 - 0.45 * uToon;
    if (thin * uThin > 0.0) { // leaves and skin
      float through = pow(max(0.0, dot(normalize(vViewPosition), -normalize(sunward + normal * 0.35))), 2.5);
      reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.25, 1.1, 0.5) * sunlight * thin * uThin * (through * 0.8 + max(0.0, (dot(normal, sunward) + 0.6) / 1.6) * 0.2);
    }
    float shade = 1.0 - lines * uToon * 0.6;
    reflectedLight.directDiffuse *= shade; reflectedLight.indirectDiffuse *= shade * (1.0 + uToon * 0.35) * mix(vec3(1.0), vec3(0.94, 0.9, 1.12), uToon * (1.0 - half2));
    { // Sunlit ground lights what faces down towards it, most of all on the sunny side. In two steps, like everything else.
      vec3 out1 = inverseTransformDirection(normal, viewMatrix), sun1 = inverseTransformDirection(sunward, viewMatrix);
      float down = 0.5 - 0.5 * dot(out1, uUp), flat1 = smoothstep(0.26, 0.36, down) * 0.34 + smoothstep(0.52, 0.6, down) * 0.3;
      reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * mix(down, flat1, uToon * 0.7) * (0.62 + 0.38 * dot(out1, normalize(sun1 - uUp * dot(sun1, uUp) + 1e-4)));
    }
  #endif`

type Values = Record<string, THREE.IUniform>
/** The one material every made thing wears. `uFlash` lights it up white, `uFill` lifts its shadows so that people stand out. Colour, sheet and finish come from the model itself (see art/kit.ts). */
export function inked(own: Values = {}, extra: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...extra }), mine: Values = { uFlash: { value: 0 }, uFill: { value: 1 }, ...own }
  m.userData.own = mine
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, surf, air, mine)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aFin; varying vec2 vAt; varying vec4 vFin;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vAt = uv; vFin = vec4(aFin.x, aFin.yz / 255.0, aFin.w / 80.0 - 0.5);`).replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb *= vColor.rgb; // kept as a square root')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vAt; varying vec4 vFin; uniform float uFlash, uFill;${HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${only('cut(-vViewPosition, vViewPosition);')}
      vec4 sheet = texture(uSkins, vec3(vAt, floor(vFin.x + 0.5)));
      thin = max(0.0, -vFin.w); vec2 hatchAt = vAt * 2.0;
      diffuseColor.rgb *= mix(1.0, 0.45 + sheet.r, uNoise);
      { // nothing here is new: rust on metal, soot and mud on cloth and wood, and paint that has seen too much sun
        float what = floor(vFin.x + 0.5), made = (what < 0.5 || what == 2.0 || what == 3.0) ? 1.0 : 0.0;
        float run = texture(uSkins, vec3(vAt * vec2(0.9, 0.55) + 0.17, 7.0)).r, blot = texture(uSkins, vec3(vAt.yx * 0.31 + 0.4, 0.0)).r;
        float old = smoothstep(0.49, 0.55, run * 0.55 + blot * 0.45) * made * uNoise * (1.0 - clamp(vFin.w * 3.0, 0.0, 1.0));
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.84);
        diffuseColor.rgb = mix(diffuseColor.rgb, vFin.y > 0.1 ? mix(vec3(0.16, 0.055, 0.02), vec3(0.07, 0.03, 0.018), sheet.r) : diffuseColor.rgb * vec3(0.5, 0.43, 0.36), old * (vFin.y > 0.1 ? 0.78 : 0.7));
      }
      inkHere = sheet.a * uNoise;
      diffuseColor.rgb *= 1.0 - inkHere * 0.92;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vFin.z + (0.55 - sheet.r) * 0.5 * uRough + inkHere * 0.3, 0.1, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.y * (1.0 - inkHere);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { // bumps, from the slope kept in the sheet
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec2 tx = dFdx(vAt), ty = dFdy(vAt);
        vec3 px = cross(dy, normal), py = cross(normal, dx), T = px * tx.x + py * ty.x, B = px * tx.y + py * ty.y;
        float big = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
        vec2 rise = (sheet.gb * 2.0 - 1.0) * uNormal * 0.8;
        normal = normalize(normal - (T * rise.x + B * rise.y) * big);
      }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * max(0.0, vFin.w) * 2.2 + vec3(1.0, 0.95, 0.85) * uFlash + vec3(3.0, 0.9, 0.2) * rim;')
      .replace('#include <lights_fragment_end>', toon(0.05, 0.36, '1.0') + '\nreflectedLight.indirectDiffuse *= uFill;')
  }
  m.customProgramCacheKey = () => 'inked' + cutting; all.add(m); m.addEventListener('dispose', () => all.delete(m))
  return m
}

/** The outline: the same shape again, a few pixels fatter, inside out and black. */
export const outline = (() => {
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, { uLine: surf.uLine, uScreen: surf.uScreen, uEdge: surf.uEdge })
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye; uniform vec4 uEdge;').replace('#include <color_fragment>', '#include <color_fragment>\n' + only('if (length(vEye - uEdge.xyz) > uEdge.w) discard;'))
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aOut; uniform float uLine; uniform vec2 uScreen; varying vec3 vEye;')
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
        float wide = uLine * uScreen.y / 1080.0 * clamp(4.5 / gl_Position.w, 0.26, 1.0) * (0.8 + 0.4 * sin(dot(position, vec3(5.1, 3.7, 4.3))));
        gl_Position.xy += dir / max(length(dir), 1e-5) * wide * 2.0 / uScreen * gl_Position.w;
      }`)
  }
  m.customProgramCacheKey = () => 'line' + cutting; all.add(m)
  return m
})()
/** Adds the outline to a mesh. It stays out of reflections and shadows. */
export function ink<T extends THREE.Mesh>(mesh: T, shadow = true): T {
  mesh.castShadow = mesh.receiveShadow = shadow; letGo(mesh.geometry)
  const l = mesh instanceof THREE.InstancedMesh ? new THREE.InstancedMesh(mesh.geometry, outline, 0) : mesh instanceof THREE.SkinnedMesh ? new THREE.SkinnedMesh(mesh.geometry, outline) : new THREE.Mesh(mesh.geometry, outline)
  if (l instanceof THREE.InstancedMesh && mesh instanceof THREE.InstancedMesh) { l.instanceMatrix = mesh.instanceMatrix; l.frustumCulled = false }
  l.name = 'line'; l.layers.set(1); mesh.add(l)
  return mesh
}

/** A planet's ground, and the water in its hollows. It has no texture positions, so sheets are projected along the three axes. */
export function ground({ sea, water, rock, far = false }: { sea: number; water: number; rock: number; far?: boolean }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, fog: !far })
  if (far) m.defines = { ...m.defines, FAR: '' }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, surf, air, { uEarth: { value: earth }, uSea: { value: sea }, uWater: { value: new THREE.Color(water) }, uRock: { value: new THREE.Color(rock) } })
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vN; varying mat3 vTurn;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vP = position; vN = normal; vTurn = normalMatrix;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vN; varying mat3 vTurn;
      uniform sampler2D uEarth, uReflection; uniform float uSea, uMirror; uniform vec3 uWater, uRock; uniform vec2 uScreen;${HEAD}
      float wet = 0.0; // 1 where there is water
      vec3 axes(vec3 n) { n = pow(abs(n), vec3(6.0)); return n / (n.x + n.y + n.z); }
      // Which way a sheet rises, along the planet's own axes.
      vec3 climb(vec4 a, vec4 b, vec4 c, vec3 w) { vec2 sa = (a.gb * 2.0 - 1.0) * w.x, sb = (b.gb * 2.0 - 1.0) * w.y, sc = (c.gb * 2.0 - 1.0) * w.z; return vec3(sb.x + sc.x, sa.y + sc.y, sa.x + sb.y); }
      vec4 relief(vec3 p, vec3 w) { vec4 a = texture2D(uEarth, p.zy), b = texture2D(uEarth, p.xz), c = texture2D(uEarth, p.xy); return vec4(a.r * w.x + b.r * w.y + c.r * w.z, climb(a, b, c, w)); }
      vec4 page(vec3 p, vec3 w, float n, out vec3 up) { vec4 a = texture(uSkins, vec3(p.zy, n)), b = texture(uSkins, vec3(p.xz, n)), c = texture(uSkins, vec3(p.xy, n)); up = climb(a, b, c, w); return a * w.x + b * w.y + c * w.z; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${only('cut(-vViewPosition, vP);')}
      vec3 axis = axes(vN), rise; vec2 hatchAt = axis.x > 0.5 ? vP.zy : axis.y > 0.5 ? vP.xz : vP.xy;
      #ifdef FAR
        const float close = 0.0;
      #else
        float close = 1.0 - smoothstep(30.0, 130.0, length(vViewPosition));
      #endif
      vec4 dune = relief(vP / 47.0, axis), wide = relief(vP / 210.0 + 0.3, axis);
      float steep = 1.0 - smoothstep(0.86, 0.93, abs(dot(normalize(cross(dFdx(vP), dFdy(vP))), normalize(vP))));
      // Painted in flat patches with an inked rim, like areas of colour on a map.
      float patchy = dune.x * 0.7 + wide.x * 0.3, band = smoothstep(0.5, 0.512, patchy), band2 = smoothstep(0.6, 0.612, patchy);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.9 + band * 0.14 - band2 * 0.02) * mix(vec3(1.0), vec3(1.05, 0.93, 0.84), band2), uNoise);
      vec3 up1; vec4 sheet = page(vP / ${METRES.sand.toFixed(1)}, axis, ${SKIN.sand}.0, up1); rise = up1 * 0.8 * close;
      if (steep > 0.01) { vec3 up2; vec4 cliff = page(vP / 9.0, axis, ${SKIN.rock}.0, up2); sheet = mix(sheet, cliff, steep); rise = mix(rise, up2, steep); diffuseColor.rgb = mix(diffuseColor.rgb, uRock * 1.15, steep * 0.8); }
      sheet.r = mix(0.55, sheet.r, close); inkHere = sheet.a * uNoise * close * close;
      rise += dune.yzw * 0.35;
      diffuseColor.rgb *= mix(1.0, 0.45 + sheet.r, uNoise); diffuseColor.rgb *= 1.0 - inkHere * 0.75;
      float dry = length(vP) - uSea;
      wet = 1.0 - smoothstep(0.03, 0.06, dry);
      diffuseColor.rgb *= 1.0 - 0.35 * (1.0 - smoothstep(0.5, 0.56, dry + (dune.x - 0.5) * 0.8)); // damp sand along the shore
      if (wet > 0.0) { // small waves, two sets drifting across each other
        float calm = 1.0 - smoothstep(20.0, 160.0, length(vViewPosition)) * 0.8;
        vec4 w1 = relief(vP / 5.3 + uTime * vec3(0.021, 0.013, -0.017), axis), w2 = relief(vP / 12.0 - uTime * vec3(0.009, 0.014, 0.011), axis);
        rise = mix(rise, (w1.yzw + w2.yzw) * 0.11 * calm, wet);
        // Foam lines that follow the shore.
        float foam = smoothstep(0.62, 0.66, w1.x * 0.5 + w2.x * 0.5) * 0.35 * close;
        diffuseColor.rgb = mix(diffuseColor.rgb, uWater + foam, wet); inkHere *= 1.0 - wet;
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.18, wet * uRough);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 tilt = vTurn * rise * uNormal;
      normal = normalize(normal - (tilt - normal * dot(tilt, normal)));`)
      .replace('#include <lights_fragment_end>', toon(0.05, 'uBand', '(1.0 - wet)'))
      .replace('#include <opaque_fragment>', `
      if (wet * uMirror > 0.0) {
        vec2 uv = gl_FragCoord.xy / uScreen; uv.x = 1.0 - uv.x;
        uv += vec2(-tilt.x, tilt.y) * 0.22;
        float shine = 0.06 + 0.9 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.5);
        // The reflected world takes the place of the plain sky light. The sun's own glint stays.
        outgoingLight = mix(outgoingLight, totalDiffuse * (1.0 - shine) + reflectedLight.directSpecular + texture2D(uReflection, clamp(uv, 0.002, 0.998)).rgb * shine, wet * uMirror);
      }
      outgoingLight += vec3(3.0, 0.9, 0.2) * rim;
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `ground${far}${cutting}`; all.add(m); m.addEventListener('dispose', () => all.delete(m))
  return m
}
