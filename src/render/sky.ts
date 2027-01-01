import * as THREE from 'three'
import { smooth, v3, type V3 } from '../core/math'
import type { Planet } from '../world/planet'
import { AIR, air, breathe } from './air'
import { earth } from './noise'

/**
 * The sky, in high dynamic range: the sun really is dozens of times brighter than the blue around it.
 * The same shader paints the background and is baked into the light that falls on everything (the job an HDRI photo does),
 * so what you see overhead and what shines on you always agree.
 */
const CLOUDS = 210 // height of the cloud layer, metres
/** Where there is cloud, and its two inks. The dome uses it below the clouds and the shell above them, so both show the same clouds. */
const PUFF = /* glsl */ `
  float puff(vec3 p, vec3 w) { return texture2D(uNoiseTex, p.zy).r * w.x + texture2D(uNoiseTex, p.xz).r * w.y + texture2D(uNoiseTex, p.xy).r * w.z; }
  float lumps(vec3 p, vec3 w) { return puff(p / 900.0 + uTime * 0.0006, w) * 0.66 + puff(p / 290.0 - uTime * 0.0009, w) * 0.34; }
  vec4 cloud(vec3 p, float dusk) { // colour, and how much of it
    vec3 w = pow(abs(normalize(p)), vec3(6.0)); w /= w.x + w.y + w.z;
    float n = lumps(p, w), lit = lumps(p + uSun * 26.0, w);
    return vec4(mix(mix(uSky, uAirRose, dusk) * 0.5, vec3(0.86, 0.76, 0.62) * mix(vec3(1.0), vec3(1.0, 0.72, 0.5), dusk), 0.25 + 0.4 * smoothstep(-0.012, -0.004, n - lit) + 0.35 * smoothstep(0.02, 0.028, n - lit)), smoothstep(0.56, 0.585, n));
  }`
const FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 uUp, uSun, uHaze, uSky, uDeep, uGround, uEye, uBeta; uniform float uShell, uRim, uTops, uOut, uTime, uBake, uClouds, uNight; uniform sampler2D uNoiseTex;
  ${AIR}
  ${PUFF}
  void main() {
    vec3 d = normalize(vDir);
    // Height above the edge of the planet, which drops away as you climb: the glow stays with the planet, and space opens up ahead.
    float high = (dot(d, uUp) - uRim) / (1.0 - uRim), near = max(0.0, dot(d, uSun)), air = 1.0 - uOut;
    float dusk = uAirMix.w;
    // Scattering (Rayleigh): each colour is bent out of the sunlight at its own rate, uBeta, and the more air you look through the more of it
    // arrives. Straight up is the short way, so mostly the strongest colour; along the horizon it is the long way, and all of them fill up.
    float sunny = dot(d, uSun), thick = mix(1.0, 0.25, uOut), long1 = 1.0 / (max(high, 0.0) * mix(1.0, 1.5, dusk) + 0.06);
    vec3 full = (1.0 - exp(-uBeta * thick * long1)) / (1.0 - exp(-uBeta * thick / 0.06));
    vec3 c = mix(uDeep, airTint(uHaze, d), full) * mix(1.0, 0.84 + 0.22 * sunny * sunny, smoothstep(0.0, 0.3, high)); // a little darker at right angles to the sun
    c = mix(c, uSky * (1.0 - 0.84 * uNight), exp(-max(high, 0.0) * 13.0) * uOut * uTops * 0.75); // seen from high up, the air is a bright band round the planet
    // Dust (Mie): throws light mostly straight on, so it glows round the sun and hangs thickest low down.
    float dust = 0.0386 / pow(1.5776 - 1.52 * sunny, 1.5); // Henyey-Greenstein, g = 0.76
    c += uAirWarm * (dust * mix(0.35, 0.16, clamp(high * 1.6, 0.0, 1.0)) * smoothstep(0.0, 0.25, high) + pow(near, 90.0) * 0.45);
    // Clouds hang on a real shell round the planet, so they slide past as you walk. This is their underside: once you are above them, CloudTops draws them below you.
    float b = dot(uEye, d), q = b * b - dot(uEye, uEye) + uShell * uShell;
    if (dot(uEye, uEye) < uShell * uShell && high > -0.05 && uClouds > 0.5) {
      float far = sqrt(q) - b;
      vec4 k = cloud(uEye + d * far, dusk);
      k.rgb += uAirWarm * vec3(1.0, 1.1, 1.2) * pow(near, 12.0) * 0.8;
      c = mix(c, k.rgb * (1.0 - 0.84 * uNight), k.a * smoothstep(-0.02, 0.16, high) * air * 0.88 * smoothstep(8.0, 110.0, far)); // close up a cloud is only mist
    }
    if (uBake > 0.5) c = mix(c, uGround, (1.0 - smoothstep(-0.12, 0.02, high))); // light bounced up off the land
    else c += mix(vec3(1.0, 0.86, 0.62), vec3(1.0, 0.6, 0.28), dusk) * (smoothstep(0.99925, 0.99965, near) * 40.0 + pow(near, 1500.0) * 3.0); // the sun itself
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`

/** The same clouds seen from above, drawn over the land below you. They fade as you leave. */
const TOPS = /* glsl */ `
  varying vec3 vAt; uniform vec3 uSun, uSky, uEye; uniform float uTime, uNight, uTops; uniform sampler2D uNoiseTex;
  ${AIR}
  ${PUFF}
  void main() {
    vec3 to = uEye - vAt; float far = length(to);
    vec4 k = cloud(vAt, uAirMix.w);
    gl_FragColor = vec4(k.rgb * (1.0 - 0.84 * uNight), k.a * 0.88 * uTops * smoothstep(8.0, 110.0, far) * smoothstep(0.0, 0.5, dot(to / far, normalize(vAt))));
    #include <colorspace_fragment>
  }`

const NIGHT = new THREE.Color()
export class Sky {
  readonly mesh: THREE.Mesh
  readonly tops: THREE.Mesh
  /** Colour at the horizon, which the fog has to match. */
  readonly haze = new THREE.Color()
  /** How much of a sunset it is where you stand. */
  dusk = 0
  private u
  /** Light of the one planet you are at. It is 4 MB, so it is made again when you arrive somewhere else. */
  private light: { map: THREE.Texture; planet: Planet } | null = null
  private turn = new THREE.Matrix4()
  private space = new THREE.Color(0x05060f)

  constructor(private renderer: THREE.WebGLRenderer, sun: V3) {
    this.u = { uUp: { value: v3(0, 1, 0) }, uSun: { value: sun.clone() }, uHaze: { value: this.haze }, uSky: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uBeta: { value: v3() }, uGround: { value: new THREE.Color() }, uEye: { value: v3() }, uNight: { value: 0 }, uShell: { value: 0 }, uRim: { value: 0 }, uTops: { value: 0 }, uOut: { value: 0 }, uTime: { value: 0 }, uBake: { value: 0 }, uClouds: { value: 1 }, uNoiseTex: { value: earth }, ...air }
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fragmentShader: FRAG,
      // Always centred on the eye and always behind everything.
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w; }',
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10 // drawn last, so only where nothing covers it
    this.tops = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, fragmentShader: TOPS,
      vertexShader: 'varying vec3 vAt; void main() { vAt = mat3(modelMatrix) * position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    }))
    this.tops.visible = false
  }

  set clouds(on: number) { this.u.uClouds.value = on }

  private paint(planet: Planet, out: number) {
    const c = planet.def.colors
    this.haze.set(c.sky); this.u.uSky.value.copy(this.haze)
    // How fast each colour scatters, worked back from the planet's own sky: what is overhead against what is at the horizon.
    const top = this.u.uDeep.value.copy(this.haze); top.setRGB(top.r ** 2.1 * 0.95, top.g ** 1.8 * 0.95, top.b ** 1.35); if (c.deep !== undefined) top.set(c.deep)
    const rate = (up: number, low: number) => -Math.log(1 - Math.min(0.93, up / Math.max(low, 0.01)))
    this.u.uBeta.value.set(rate(top.r, this.haze.r), rate(top.g, this.haze.g) * 0.8, rate(top.b, this.haze.b))
    top.copy(this.space) // behind the air there is only space
    this.haze.lerp(this.space, out)
    this.u.uOut.value = out; this.u.uShell.value = planet.def.radius + CLOUDS
  }

  /** Sky light for one planet, worked out once with straight up as +Y and the sun over +X. */
  private bake(planet: Planet) {
    const u = this.u, gen = new THREE.PMREMGenerator(this.renderer), scene = new THREE.Scene(), old = this.mesh.parent
    this.paint(planet, 0); breathe(v3(), 0, v3(0.88, 0.47, 0).normalize(), 0.47, 0, 0, this.haze, 1, 1)
    u.uBake.value = 1; u.uRim.value = 0; u.uUp.value.set(0, 1, 0); u.uSun.value.set(0.88, 0.47, 0).normalize(); u.uEye.value.set(0, planet.def.radius + 2, 0)
    u.uGround.value.set(planet.def.colors.low).multiplyScalar(0.55)
    scene.add(this.mesh)
    const map = gen.fromScene(scene, 0, 0.1, 10, { size: 64 }).texture
    scene.remove(this.mesh); old?.add(this.mesh)
    u.uBake.value = 0; gen.dispose()
    return map
  }

  update(scene: THREE.Scene, planet: Planet, eye: V3, up: V3, sun: V3, alt: number, time: number, night = 0, least = 0, haze = 1) {
    const out = Math.max(least, smooth(60, 620, alt)), u = this.u
    if (this.light?.planet !== planet) { this.light?.map.dispose(); this.light = { planet, map: this.bake(planet) } }
    this.paint(planet, out)
    this.dusk = breathe(planet.center, planet.def.radius + planet.def.sea, sun, sun.dot(up), out, night, this.haze, planet.misty * (1 - 0.7 * smooth(15, 90, alt)), haze)
    u.uUp.value.copy(up); u.uSun.value.copy(sun); u.uEye.value.copy(eye); u.uTime.value = time
    const r = planet.def.radius, high = smooth(60, 260, alt)
    u.uRim.value = -Math.sqrt(Math.max(0, 1 - (r / (r + Math.max(0, alt))) ** 2)) * high
    u.uTops.value = 1 - smooth(350, 1300, alt)
    this.tops.visible = u.uClouds.value > 0 && alt > CLOUDS && u.uTops.value > 0
    this.tops.position.copy(planet.center); this.tops.scale.setScalar(r + CLOUDS)
    scene.environment = this.light.map
    const side = v3().copy(sun).addScaledVector(up, -sun.dot(up))
    if (side.lengthSq() < 1e-6) side.set(up.y, up.z, up.x).cross(up)
    side.normalize()
    scene.environmentRotation.setFromRotationMatrix(this.turn.makeBasis(side, up, v3().crossVectors(side, up)))
    this.u.uNight.value = night; this.haze.multiply(NIGHT.setRGB(1 - 0.86 * night, 1 - 0.82 * night, 1 - 0.7 * night)); this.u.uDeep.value.multiply(NIGHT)
    scene.environmentIntensity = (1.2 - out * 0.9) * (1 - night * 0.62)
    return out
  }
}
