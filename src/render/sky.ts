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
const FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 uUp, uSun, uHaze, uDeep, uGround, uEye; uniform float uShell, uOut, uTime, uBake, uClouds, uNight; uniform sampler2D uNoiseTex;
  ${AIR}
  float puff(vec3 p, vec3 w) { return texture2D(uNoiseTex, p.zy).r * w.x + texture2D(uNoiseTex, p.xz).r * w.y + texture2D(uNoiseTex, p.xy).r * w.z; }
  void main() {
    vec3 d = normalize(vDir);
    float high = dot(d, uUp), near = max(0.0, dot(d, uSun)), air = 1.0 - uOut;
    float dusk = uAirMix.w;
    // The long way through the air is at the horizon: that is where the colours of a sunset are.
    vec3 c = mix(airTint(uHaze, d), uDeep * mix(vec3(1.0), vec3(0.8, 0.66, 0.92), dusk), pow(clamp(high * mix(1.25, 1.7, dusk) + 0.02, 0.0, 1.0), 0.55));
    c += uAirWarm * (pow(near, 7.0) * 0.28 * smoothstep(0.0, 0.5, high) + pow(near, 90.0) * 0.7); // warm glow round the sun
    // Clouds hang on a real shell round the planet, so they slide past as you walk and thin out as you climb.
    float b = dot(uEye, d), q = b * b - dot(uEye, uEye) + uShell * uShell;
    if (q > 0.0 && high > -0.05 && air > 0.02 && uClouds > 0.5) {
      vec3 p = uEye + d * (sqrt(q) - b), w = pow(abs(normalize(p)), vec3(6.0)); w /= w.x + w.y + w.z;
      float n = puff(p / 900.0 + uTime * 0.0006, w) * 0.66 + puff(p / 290.0 - uTime * 0.0009, w) * 0.34;
      float cover = smoothstep(0.56, 0.585, n) * smoothstep(-0.02, 0.16, high) * air;
      float lit = puff((p + uSun * 26.0) / 290.0 - uTime * 0.0009, w) * 0.34 + puff((p + uSun * 26.0) / 900.0 + uTime * 0.0006, w) * 0.66;
      vec3 cloud = mix(mix(uHaze, uAirRose, dusk) * 0.72, vec3(1.25, 1.18, 1.05) * mix(vec3(1.0), vec3(1.0, 0.72, 0.5), dusk), 0.25 + 0.4 * smoothstep(-0.012, -0.004, n - lit) + 0.35 * smoothstep(0.02, 0.028, n - lit)) + uAirWarm * vec3(1.0, 1.1, 1.2) * pow(near, 12.0) * 0.8;
      c = mix(c, cloud * (1.0 - 0.84 * uNight), cover * 0.88);
    }
    if (uBake > 0.5) c = mix(c, uGround, (1.0 - smoothstep(-0.12, 0.02, high))); // light bounced up off the land
    else c += mix(vec3(1.0, 0.86, 0.62), vec3(1.0, 0.6, 0.28), dusk) * (smoothstep(0.99925, 0.99965, near) * 40.0 + pow(near, 1500.0) * 3.0); // the sun itself
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`

const NIGHT = new THREE.Color()
export class Sky {
  readonly mesh: THREE.Mesh
  /** Colour at the horizon, which the fog has to match. */
  readonly haze = new THREE.Color()
  /** How much of a sunset it is where you stand. */
  dusk = 0
  private u
  private light: { map: THREE.Texture; planet: Planet }[] = []
  private turn = new THREE.Matrix4()
  private space = new THREE.Color(0x05060f)

  constructor(private renderer: THREE.WebGLRenderer, planets: Planet[], sun: V3) {
    this.u = { uUp: { value: v3(0, 1, 0) }, uSun: { value: sun.clone() }, uHaze: { value: this.haze }, uDeep: { value: new THREE.Color() }, uGround: { value: new THREE.Color() }, uEye: { value: v3() }, uNight: { value: 0 }, uShell: { value: 0 }, uOut: { value: 0 }, uTime: { value: 0 }, uBake: { value: 0 }, uClouds: { value: 1 }, uNoiseTex: { value: earth }, ...air }
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fragmentShader: FRAG,
      // Always centred on the eye and always behind everything.
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w; }',
    }))
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10 // drawn last, so only where nothing covers it
    this.light = planets.map((planet) => ({ planet, map: this.bake(planet) }))
  }

  /** A planet was replaced by another. */
  swap(old: Planet, planet: Planet) { const l = this.light.find((x) => x.planet === old)!; l.map.dispose(); l.planet = planet; l.map = this.bake(planet) }

  set clouds(on: number) { this.u.uClouds.value = on }

  private paint(planet: Planet, out: number) {
    const c = planet.def.colors
    this.haze.set(c.sky)
    const deep = this.u.uDeep.value.copy(this.haze)
    deep.setRGB(deep.r ** 2.1 * 0.95, deep.g ** 1.8 * 0.95, deep.b ** 1.35)
    this.haze.lerp(this.space, out); deep.lerp(this.space, Math.min(1, out * 1.3))
    this.u.uOut.value = out; this.u.uShell.value = planet.def.radius + CLOUDS
  }

  /** Sky light for one planet, worked out once with straight up as +Y and the sun over +X. */
  private bake(planet: Planet) {
    const u = this.u, gen = new THREE.PMREMGenerator(this.renderer), scene = new THREE.Scene(), old = this.mesh.parent
    this.paint(planet, 0); breathe(v3(), 0, v3(0.88, 0.47, 0).normalize(), 0.47, 0, 0, this.haze, 1, 1)
    u.uBake.value = 1; u.uUp.value.set(0, 1, 0); u.uSun.value.set(0.88, 0.47, 0).normalize(); u.uEye.value.set(0, planet.def.radius + 2, 0)
    u.uGround.value.set(planet.def.colors.low).multiplyScalar(0.55)
    scene.add(this.mesh)
    const map = gen.fromScene(scene, 0, 0.1, 10).texture
    scene.remove(this.mesh); old?.add(this.mesh)
    u.uBake.value = 0; gen.dispose()
    return map
  }

  update(scene: THREE.Scene, planet: Planet, eye: V3, up: V3, sun: V3, alt: number, time: number, night = 0, least = 0, haze = 1) {
    const out = Math.max(least, smooth(60, 620, alt)), u = this.u
    this.paint(planet, out)
    this.dusk = breathe(planet.center, planet.def.radius + planet.def.sea, sun, sun.dot(up), out, night, this.haze, planet.misty, haze)
    u.uUp.value.copy(up); u.uSun.value.copy(sun); u.uEye.value.copy(eye); u.uTime.value = time
    scene.environment = this.light.find((l) => l.planet === planet)!.map
    const side = v3().copy(sun).addScaledVector(up, -sun.dot(up))
    if (side.lengthSq() < 1e-6) side.set(up.y, up.z, up.x).cross(up)
    side.normalize()
    scene.environmentRotation.setFromRotationMatrix(this.turn.makeBasis(side, up, v3().crossVectors(side, up)))
    this.u.uNight.value = night; this.haze.multiply(NIGHT.setRGB(1 - 0.86 * night, 1 - 0.82 * night, 1 - 0.7 * night)); this.u.uDeep.value.multiply(NIGHT)
    scene.environmentIntensity = (0.85 - out * 0.6) * (1 - night * 0.62)
    return out
  }
}
