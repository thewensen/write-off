import * as THREE from 'three'
import { smooth, v3, type V3 } from '../core/math'
import type { Planet } from '../world/planet'
import { AIR, air, breathe } from './air'
import { earth, grain } from './noise'
import { EVEN, surf } from './surface'

/**
 * The sky, in high dynamic range: the sun really is dozens of times brighter than the blue around it.
 * The same shader paints the background and is baked into the light that falls on everything (the job an HDRI photo does),
 * so what you see overhead and what shines on you always agree.
 */
const CLOUDS = 175, DEEP = 125 // where the cloud layer begins over the lowest ground, and how deep it is, metres
/** Flat clouds, for what only needs a hint of them: the picture in a lake. */
const PUFF = /* glsl */ `
  float puff(vec3 p, vec3 w) { return texture2D(uNoiseTex, p.zy).r * w.x + texture2D(uNoiseTex, p.xz).r * w.y + texture2D(uNoiseTex, p.xy).r * w.z; }
  vec4 paper(vec3 p, float dusk) { vec3 w = pow(abs(normalize(p)), vec3(6.0)); w /= w.x + w.y + w.z; return vec4(mix(mix(uSky, uAirRose, dusk) * 0.6, vec3(0.86, 0.76, 0.62) * mix(vec3(1.0), vec3(1.0, 0.72, 0.5), dusk), 0.5), smoothstep(0.54, 0.64, puff(p / 900.0 + uTime * 0.0006, w) * 0.66 + puff(p / 290.0 - uTime * 0.0009, w) * 0.34)); }`
/**
 * Real clouds: a layer of fog with a shape, and for every point of the picture the eye walks through it. At each step it asks how thick the
 * cloud is there, and how much cloud lies between there and the sun. Drawn small, because clouds have no fine lines, and laid over the sky.
 */
const MARCH = /* glsl */ `
  varying vec3 vDir; uniform vec3 uUp, uSun, uSky, uEye; uniform float uShell, uTime, uNight, uTops, uRim; uniform highp sampler3D uBlock;
  ${AIR}
  float thick(vec3 p, float fine) {
    float h = (length(p) - uShell) / ${DEEP}.0; if (h < 0.0 || h > 1.0) return 0.0;
    vec3 q = p + uTime * vec3(0.9, 0.25, -0.7); // the wind
    vec2 big = texture(uBlock, q / 1700.0).rg - 0.5, mid = texture(uBlock, q / 470.0 + 0.37).rg - 0.5;
    float body = big.r * 1.5 + big.g * 0.5 + mid.r * 0.62 + mid.g * 0.3;
    float shape = body - 0.12 - 0.5 * h * h - 0.35 * (1.0 - smoothstep(0.0, 0.16, h)); // flat underneath, heaped on top
    if (shape < -0.12) return 0.0;
    vec2 small = texture(uBlock, q / 120.0 - uTime * 0.0012).rg - 0.5;
    return smoothstep(0.0, 0.16, shape + (small.r * 0.3 + small.g * 0.22) * fine);
  }
  float reach(float b, float c, float side) { float k = b * b - c; return k < 0.0 ? -1.0 : -b + side * sqrt(k); }
  void main() {
    vec3 d = normalize(vDir); float b = dot(uEye, d), e2 = dot(uEye, uEye), eye = sqrt(e2), low = uShell, top = uShell + ${DEEP}.0, c0 = e2 - low * low, c1 = e2 - top * top, from, to;
    gl_FragColor = vec4(0.0);
    if (eye < low) { if ((dot(d, uUp) - uRim) < -0.05) return; from = reach(b, c0, 1.0); to = reach(b, c1, 1.0); }
    else if (eye < top) { from = 0.0; to = b < 0.0 ? reach(b, c0, -1.0) : -1.0; if (to < 0.0) to = reach(b, c1, 1.0); }
    else { from = b < 0.0 ? reach(b, c1, -1.0) : -1.0; if (from < 0.0) return; to = reach(b, c0, -1.0); if (to < 0.0) to = reach(b, c1, 1.0); }
    to = min(to, from + 420.0); float hop = (to - from) / float(STEPS);
    vec2 cell = mod(floor(gl_FragCoord.xy), 4.0); cell += step(1.5, cell) * (5.0 - 2.0 * cell); float at = from + hop * (cell.x * 4.0 + cell.y + 0.5) / 16.0; // neighbours start at different depths; smoothed away when it is laid over the sky
    float sunny = dot(d, uSun), dusk = uAirMix.w, left = 1.0; vec3 sum = vec3(0.0);
    vec3 warm = mix(vec3(1.5, 1.32, 1.08), vec3(1.75, 0.95, 0.5), dusk) * mix(vec3(1.0), uSky / max(uSky.r, max(uSky.g, uSky.b)), 0.4), cool = mix(mix(uSky, vec3(0.6), 0.25) * 0.62, mix(uSky, uAirRose, 0.75) * 0.5, dusk);
    float glow = 0.6 + 0.55 * pow(max(sunny, 0.0), 6.0) + 0.7 * pow(max(sunny, 0.0), 60.0); // light goes mostly straight on, so rims burn round the sun
    for (int i = 0; i < STEPS; i++) {
      vec3 p = uEye + d * at; float n = thick(p, 1.0) * smoothstep(8.0, 110.0, at);
      if (n > 0.01) {
        float over = thick(p + uSun * 16.0, 0.6) * 18.0 + thick(p + uSun * 48.0, 0.0) * 40.0, h = clamp((length(p) - low) / ${DEEP}.0, 0.0, 1.0);
        vec3 lit = warm * glow * (exp(-over * 0.05) * 0.85 + 0.15 * exp(-over * 0.012)) * (1.0 - 0.45 * exp(-n * 5.0) * (1.0 - max(sunny, 0.0))) + cool * (0.55 + 0.55 * h);
        lit /= 1.0 + lit * 0.4; float pass = exp(-n * hop * 0.05); sum += lit * (1.0 - pass) * left; left *= pass; if (left < 0.03) break;
      }
      at += hop;
    }
    gl_FragColor = vec4(sum * (1.0 - 0.84 * uNight), 1.0 - left) * uTops;
  }`
/** The clouds as they were just drawn, for the point of the screen being painted. */
const LAID = `uniform sampler2D uDrawn; uniform vec2 uScreen; ${EVEN}
  vec4 laid() { return even(uDrawn, gl_FragCoord.xy / uScreen); }`
const FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 uUp, uSun, uHaze, uSky, uDeep, uGround, uEye, uBeta; uniform float uShell, uRim, uTops, uOut, uTime, uBake, uClouds, uNight, uLid; uniform sampler2D uNoiseTex;
  ${LAID}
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
    // Clouds. Where you look down on them from above, CloudTops lays them over the land instead.
    float b = dot(uEye, d), e2 = dot(uEye, uEye), shown = 1.0;
    if (uClouds > 1.5) { if (!(uLid > 0.0 && b < 0.0 && b * b - e2 + uLid * uLid > 0.0)) { vec4 k = laid() * (uLid > 0.0 ? 1.0 : smoothstep(-0.02, 0.2, high)); c = c * (1.0 - k.a) + k.rgb; shown = 1.0 - k.a * 0.97; } }
    else if (uClouds > 0.5 && high > -0.05 && e2 < uShell * uShell) { vec4 k = paper(uEye + d * (sqrt(b * b - e2 + uShell * uShell) - b), dusk); c = mix(c, k.rgb * (1.0 - 0.84 * uNight), k.a * smoothstep(-0.02, 0.2, high) * air * 0.8); }
    if (uBake > 0.5) c = mix(c, uGround, (1.0 - smoothstep(-0.12, 0.02, high))); // light bounced up off the land
    else c += mix(vec3(1.0, 0.86, 0.62), vec3(1.0, 0.6, 0.28), dusk) * (smoothstep(0.99925, 0.99965, near) * 40.0 + pow(near, 1500.0) * 3.0) * shown; // the sun itself
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`

/** The same clouds seen from above, laid over the land below you. */
const TOPS = `${LAID} varying vec3 vAt; uniform vec3 uEye; uniform float uLid; void main() { float b = dot(uEye, normalize(vAt - uEye)); if (b > 0.0 || b * b - dot(uEye, uEye) + uLid * uLid < 0.0) discard; gl_FragColor = laid(); }`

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

  private drawn = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
  private layer = new THREE.Scene(); private march: THREE.ShaderMaterial; private main: THREE.Camera | null = null; private level = 0

  constructor(private renderer: THREE.WebGLRenderer, sun: V3) {
    this.u = { uUp: { value: v3(0, 1, 0) }, uSun: { value: sun.clone() }, uHaze: { value: this.haze }, uSky: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uBeta: { value: v3() }, uGround: { value: new THREE.Color() }, uEye: { value: v3() }, uNight: { value: 0 }, uShell: { value: 0 }, uRim: { value: 0 }, uTops: { value: 0 }, uOut: { value: 0 }, uTime: { value: 0 }, uBake: { value: 0 }, uClouds: { value: 0 }, uLid: { value: 0 }, uDrawn: { value: this.drawn.texture }, uScreen: surf.uScreen, uBlock: { value: grain }, uNoiseTex: { value: earth }, ...air }
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fragmentShader: FRAG,
      // Always centred on the eye and always behind everything.
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w; }',
    }))
    // Only the eye's own view has its clouds drawn; a lake has to do with flat ones.
    this.mesh.onBeforeRender = (_r, _s, camera) => { this.u.uClouds.value = !this.level || this.u.uBake.value ? 0 : camera === this.main ? 2 : 1 }
    this.march = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthTest: false, depthWrite: false, defines: { STEPS: 12 }, fragmentShader: MARCH, vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w * 0.999; }' })
    const dome = new THREE.Mesh(this.mesh.geometry, this.march); dome.frustumCulled = false; this.layer.add(dome)
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10 // drawn last, so only where nothing covers it
    this.tops = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, fragmentShader: TOPS, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec3 vAt; void main() { vAt = mat3(modelMatrix) * position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    }))
    this.tops.visible = false
  }

  /** 0 is a clear sky. Higher walks through the clouds in smaller steps, on a finer picture. */
  set clouds(level: number) { this.level = level; const n = [1, 9, 12, 18][level]; if (this.march.defines.STEPS !== n) { this.march.defines.STEPS = n; this.march.needsUpdate = true } if (!level) this.drawn.dispose() }
  /** Draws the clouds as `camera` sees them. The sky and the cloud tops then lay them over the picture. */
  draw(camera: THREE.Camera) {
    this.main = camera; if (!this.level || this.u.uTops.value <= 0) return
    const part = [0, 0.22, 0.3, 0.42][this.level], { x, y } = surf.uScreen.value; this.drawn.setSize(Math.max(1, Math.ceil(x * part)), Math.max(1, Math.ceil(y * part)))
    this.renderer.setRenderTarget(this.drawn); this.renderer.render(this.layer, camera); this.renderer.setRenderTarget(null)
  }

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
    const lid = alt > CLOUDS + DEEP ? r + CLOUDS + DEEP : alt > CLOUDS ? r + CLOUDS : 0; u.uLid.value = lid
    this.tops.visible = this.level > 0 && lid > 0 && u.uTops.value > 0
    this.tops.position.copy(planet.center); this.tops.scale.setScalar(lid ? lid * 1.008 : 1) // a little large, so that its flat faces cover the round edge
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
