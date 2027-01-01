import * as THREE from 'three'
import { lerp, smooth, type V3 } from '../core/math'

/**
 * The air between you and things. It is thicker low down, so it pools in valleys and over water, and it takes its colour from
 * the sky behind it: bright towards the sun, rosy away from it when the sun is low. The sky uses the same function, so land fades into exactly what is behind it.
 * three.js copies the uniforms of its own materials, but plain arrays are shared, so one write here reaches every material.
 */
const mid = new Float32Array(4), sun = new Float32Array(3), mix = new Float32Array(4), warm = new Float32Array(3), rose = new Float32Array(3), gold = new Float32Array(3)
export const air = { uAirMid: { value: mid }, uAirSun: { value: sun }, uAirMix: { value: mix }, uAirWarm: { value: warm }, uAirRose: { value: rose }, uAirGold: { value: gold } }
export const AIR = /* glsl */ `
  uniform vec4 uAirMid, uAirMix; uniform vec3 uAirSun, uAirWarm, uAirRose, uAirGold; // middle of the planet and height of its water; thickness low down, everywhere, one over the depth of the low layer, dusk
  vec3 airTint(vec3 haze, vec3 d) { float n = dot(d, uAirSun); return mix(haze, mix(uAirRose, uAirGold, smoothstep(-0.5, 0.95, n)), uAirMix.w) + uAirWarm * (pow(max(n, 0.0), 7.0) * 0.28 + uAirMix.w * pow(max(n, 0.0), 3.0) * 0.22); }`
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vAir;\n#endif'
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vAir = mvPosition.xyz * mat3(viewMatrix);\n#endif'
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vAir;\n${AIR}\n#endif`
THREE.ShaderChunk.fog_fragment = /* glsl */ `
  #ifdef USE_FOG
  {
    float far = length(vAir); vec3 eye = cameraPosition - uAirMid.xyz;
    // How much of the low layer the line of sight goes through, worked out exactly.
    float h0 = max(0.0, length(eye) - uAirMid.w) * uAirMix.z, h1 = max(0.0, length(eye + vAir) - uAirMid.w) * uAirMix.z, dh = h1 - h0;
    float low = abs(dh) < 0.01 ? exp(-h0) : (exp(-h0) - exp(-h1)) / dh;
    float veil = 1.0 - exp(-max(0.0, far - 8.0) * (uAirMix.y + uAirMix.x * low));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, airTint(fogColor, vAir / max(far, 1e-4)), veil);
  }
  #endif`
for (const s of [THREE.ShaderLib.basic, THREE.ShaderLib.standard, THREE.ShaderLib.physical, THREE.ShaderLib.points]) Object.assign(s.uniforms, air)

const c = new THREE.Color(), LOW = new THREE.Color(0xff8c42), BASE = new THREE.Color(0xffe2b8)
/** Colour of sunlight after its way through the air: the lower the sun, the more blue is lost. */
export const sunlight = (dusk: number, out = new THREE.Color()) => out.copy(BASE).lerp(LOW, dusk * 0.72)

/** `el` is the sine of the sun's height, `out` is 1 in space, `on` switches the thick air off. Returns how much of a sunset it is, 0 to 1. */
export function breathe(center: V3, sea: number, sd: V3, el: number, out: number, night: number, sky: THREE.Color, misty: number, on: number) {
  const dusk = on * smooth(0.44, 0.23, el) * (1 - out) * (1 - night), thick = 1 - out
  mid.set([center.x, center.y, center.z, sea]); sun.set([sd.x, sd.y, sd.z])
  mix.set([on * 0.0032 * misty * thick, (on ? 0.0014 * lerp(1, Math.min(1.8, misty), 0.6) : 0.0016) * thick, 1 / 8, dusk * 0.86])
  sunlight(dusk, c); const k = on * (1 - out) * (1 - night * 0.85); warm.set([1 * k, lerp(0.72, 0.5, dusk) * k, lerp(0.42, 0.2, dusk) * k])
  // Two horizon colours, both leaning towards the planet's own sky.
  const lum = Math.max(0.05, sky.r * 0.21 + sky.g * 0.72 + sky.b * 0.07), own = (v: number) => lerp(1, v / lum, 0.4), dim = lum * 1.25
  rose.set([0.82 * own(sky.r) * dim, 0.5 * own(sky.g) * dim, 0.72 * own(sky.b) * dim]); gold.set([1.55 * own(sky.r) * dim, 0.66 * own(sky.g) * dim, 0.27 * own(sky.b) * dim])
  return dusk
}
