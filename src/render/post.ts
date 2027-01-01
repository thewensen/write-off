import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import type { Fx } from './fx'
import { bright } from './memory'
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js'

/**
 * Everything that happens to the picture after the world is drawn. One chain:
 * world -> half-size shading -> one last pass that puts it all together on the screen.
 */
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const COMMON = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uDepth; uniform vec4 uLens; uniform vec2 uSize; // lens: screen slopes in x and y, near, far
  // By hand, because the inverse matrix loses too much precision with a gun at 10 cm and planets at 10 km.
  vec3 place(vec2 uv) { vec2 full = vec2(textureSize(uDepth, 0)); uv = (floor(uv * full) + 0.5) / full; float z = uLens.z * uLens.w / (uLens.w - (uLens.w - uLens.z) * texture2D(uDepth, uv).r); return vec3((uv * 2.0 - 1.0) * uLens.xy * z, -z); }
  float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`

class WorldPass extends Pass {
  readonly target: THREE.WebGLRenderTarget
  constructor(renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.Camera) { super(); this.needsSwap = false; this.target = new THREE.WebGLRenderTarget(1, 1, { ...bright(renderer), samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) }) }
  /** How often each pixel is looked at. Fewer is a rougher edge under the ink, and half the memory. */
  set samples(n: number) { if (this.target.samples !== n) { this.target.samples = n; this.target.dispose() } }
  setSize(w: number, h: number) { this.target.setSize(w, h) }
  render(r: THREE.WebGLRenderer) { r.setRenderTarget(this.target); r.render(this.scene, this.camera) }
}

class QuadPass extends Pass {
  readonly target: THREE.WebGLRenderTarget | null
  private quad: FullScreenQuad
  constructor(readonly material: THREE.ShaderMaterial, private part = 0, kind: THREE.RenderTargetOptions = { format: THREE.RedFormat }) {
    super()
    this.needsSwap = false
    this.quad = new FullScreenQuad(material)
    this.target = part ? new THREE.WebGLRenderTarget(1, 1, { ...kind, depthBuffer: false }) : null
  }
  setSize(w: number, h: number) { if (this.target) this.target.setSize(Math.ceil(w * this.part), Math.ceil(h * this.part)); this.material.uniforms.uSize?.value.set(this.target?.width ?? w, this.target?.height ?? h) }
  render(r: THREE.WebGLRenderer) { r.setRenderTarget(this.target); this.quad.render(r) }
}

const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: COMMON + fragmentShader, uniforms, defines, depthTest: false, depthWrite: false })

export class Post {
  readonly composer: EffectComposer
  private world: WorldPass
  private shade: QuadPass
  private soften: QuadPass
  private shafts: QuadPass
  private finish: QuadPass
  /** Where the sun is on the screen, and how strong its shafts are. */
  private sunAt = { value: new THREE.Vector3() }
  private rays = 0
  /** Takes a point as the camera sees it now to where it was on the screen last frame. */
  private before = { value: new THREE.Matrix4() }
  private shutter = { value: 0 }
  private tick = { value: 0 }
  private last = { view: new THREE.Matrix4(), at: new THREE.Vector3() }
  private lens = { value: new THREE.Vector4() }
  /** Anything nearer than this moves with you: the gun, or your own ship. */
  private near = { value: 1.2 }

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.world = new WorldPass(renderer, scene, camera)
    const depth = { value: this.world.target.depthTexture }, share = () => ({ uDepth: depth, uLens: this.lens, uNear: this.near, uSize: { value: new THREE.Vector2() } })
    // Ambient occlusion, straight from the depth picture: how much nearby stuff stands in front of each point.
    this.shade = new QuadPass(quad(/* glsl */ `
      uniform float uNear, uReach;
      void main() {
        vec3 p = place(vUv);
        if (-p.z > 90.0 || -p.z < uNear) { gl_FragColor = vec4(1.0); return; }
        vec2 px = 1.0 / uSize;
        vec3 l = place(vUv - vec2(px.x, 0.0)), r = place(vUv + vec2(px.x, 0.0)), d = place(vUv - vec2(0.0, px.y)), u = place(vUv + vec2(0.0, px.y));
        vec3 n = normalize(cross(abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, abs(d.z - p.z) < abs(u.z - p.z) ? p - d : u - p));
        float reach = min(uReach / -p.z, 0.14), cell = mod(floor(gl_FragCoord.x), 4.0) * 4.0 + mod(floor(gl_FragCoord.y), 4.0), spin = cell * 6.283 / 16.0, sum = 0.0;
        for (int i = 0; i < TAPS; i++) {
          float k = (float(i) + fract(cell * 0.44) * 0.8 + 0.2) / float(TAPS), a = float(i) * 2.4 + spin;
          vec3 v = place(vUv + vec2(cos(a) * uSize.y / uSize.x, sin(a)) * reach * k) - p;
          float vv = dot(v, v);
          sum += max(0.0, dot(v, n) - 0.012 * -p.z * 0.25 - 0.02) / (vv + 0.03) * (1.0 - smoothstep(0.6, 2.6, vv));
        }
        gl_FragColor = vec4(mix(clamp(1.0 - 2.4 * sum / float(TAPS), 0.0, 1.0), 1.0, smoothstep(45.0, 90.0, -p.z)));
      }`, { ...share(), uReach: { value: 1 } }, { TAPS: 10 }), 0.5)
    this.soften = new QuadPass(quad(/* glsl */ `
      uniform sampler2D uShade;
      void main() {
        float z = place(vUv).z, sum = 0.0, all = 0.0;
        for (int y = -2; y <= 1; y++) for (int x = -2; x <= 1; x++) {
          vec2 at = vUv + (vec2(x, y) + 0.5) / uSize;
          float w = max(0.001, 1.0 - abs(place(at).z - z) / (0.15 - z * 0.03));
          sum += texture2D(uShade, at).r * w; all += w;
        }
        gl_FragColor = vec4(sum / all);
      }`, { ...share(), uShade: { value: this.shade.target!.texture } }), 0.5)
    // Light shafts: from each point walk towards the sun, and add up how much bright sky is not blocked on the way.
    this.shafts = new QuadPass(quad(/* glsl */ `
      uniform sampler2D uWorld; uniform vec3 uSunAt;
      void main() {
        vec2 hop = (uSunAt.xy - vUv) / float(STEPS), at = vUv + hop * dither(gl_FragCoord.xy);
        float left = 1.0; vec3 sum = vec3(0.0);
        for (int i = 0; i < STEPS; i++) {
          vec2 far = (at - uSunAt.xy) * vec2(uSize.x / uSize.y, 1.0);
          float open = step(1.0, texture2D(uDepth, at).r) * (1.0 - smoothstep(0.0, 0.34, length(far)));
          sum += clamp(texture2D(uWorld, at).rgb - 0.85, 0.0, 3.0) * open * left;
          left *= FADE; at += hop;
        }
        gl_FragColor = vec4(sum / float(STEPS) * uSunAt.z, 1.0);
      }`, { ...share(), uWorld: { value: this.world.target.texture }, uSunAt: this.sunAt }, { STEPS: 24, FADE: '0.965' }), 0.25, bright(renderer))
    this.finish = new QuadPass(quad(/* glsl */ `
      uniform sampler2D uWorld, uShade, uShafts; uniform vec3 uSunAt; uniform mat4 uBefore; uniform float uShutter, uNear, uTick;
      void main() {
        vec3 c = texture2D(uWorld, vUv).rgb;
        #ifdef BLUR
          // Where was this point on the screen one frame ago? Smear along the way it went. What moves with you stays sharp.
          vec3 p = place(vUv);
          vec4 b = uBefore * vec4(p, 1.0);
          vec2 way = (vUv - (b.xy / b.w * 0.5 + 0.5)) * uShutter;
          way *= min(1.0, 0.035 / max(length(way), 1e-5));
          if (-p.z > uNear && length(way * uSize) > 1.0) {
            float n = 1.0, off = dither(gl_FragCoord.xy) - 0.5;
            for (int i = 0; i < BLUR; i++) {
              vec2 at = vUv + way * ((float(i) + 0.5 + off) / float(BLUR) - 0.5);
              float ok = step(uNear, -place(at).z);
              c += texture2D(uWorld, at).rgb * ok; n += ok;
            }
            c /= n;
          }
        #endif
        #ifdef SHADE
          float s = texture2D(uShade, vUv).r;
          c *= mix(vec3(0.13, 0.1, 0.16), vec3(1.0), s); // corners go dark and slightly warm, never black
        #endif
        #ifdef INK
        { // A pen line wherever something stands in front of something else. Raw depth is flat across any flat surface, so only real edges show.
          vec2 hop = max(1.0, uSize.y / 1080.0 * (1.4 + 0.5 * sin(vUv.x * 61.0) * sin(vUv.y * 47.0))) / uSize;
          float d0 = texture2D(uDepth, vUv).r, dl = texture2D(uDepth, vUv - vec2(hop.x, 0.0)).r, dr = texture2D(uDepth, vUv + vec2(hop.x, 0.0)).r, dd = texture2D(uDepth, vUv - vec2(0.0, hop.y)).r, du = texture2D(uDepth, vUv + vec2(0.0, hop.y)).r;
          float close = min(d0, min(min(dl, dr), min(dd, du))), far = uLens.z * uLens.w / (uLens.w - (uLens.w - uLens.z) * close);
          float edge = max(abs(dl + dr - 2.0 * d0), abs(dd + du - 2.0 * d0)) / max(1.0 - close, 1e-7);
          float slim = 0.05 * (1.0 - close); if ((dl - d0 > slim && dr - d0 > slim) || (dd - d0 > slim && du - d0 > slim) || (d0 - dl > slim && d0 - dr > slim)) edge = 0.0; // a blade of grass keeps its colour, and so do the gaps in a tuft
          c = mix(c, vec3(0.006, 0.004, 0.008), smoothstep(0.05, 0.14, edge) * 0.9 * step(uNear, far) * (1.0 - smoothstep(60.0, 420.0, far)));
        }
        #endif
        #ifdef SHAFTS
          if (uSunAt.z > 0.01) { vec2 q = 1.0 / vec2(textureSize(uShafts, 0)); // four taps hide the grain
          c += 0.25 * SHAFTS * vec3(1.0, 0.84, 0.6) * (texture2D(uShafts, vUv + q * vec2(0.5, 1.0)).rgb + texture2D(uShafts, vUv + q * vec2(-1.0, 0.5)).rgb + texture2D(uShafts, vUv + q * vec2(1.0, -0.5)).rgb + texture2D(uShafts, vUv + q * vec2(-0.5, -1.0)).rgb); }
        #endif
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #ifdef GRADE
          // Cool shadows, warm lights, rich colour: closer to a comic page than to a photo.
          c = gl_FragColor.rgb;
          float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = pow(max(c * GAIN + LIFT * (1.0 - c), 0.0), GAMMA);
          c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.24 - 0.16 * smoothstep(0.5, 1.0, grey)), 0.0);
          vec2 mid = vUv - 0.5;
          c *= 1.0 - 0.42 * smoothstep(0.16, 0.75, dot(mid, mid) * 1.5); // darker corners pull the eye to the middle
          gl_FragColor.rgb = c;
        #endif
        #include <colorspace_fragment>
        #ifdef GRADE
          gl_FragColor.rgb += (dither(gl_FragCoord.xy + uTick) - 0.5) * 0.018; // a little grain, which also hides banding in the sky
        #endif
      }`, { ...share(), uWorld: { value: this.world.target.texture }, uShade: { value: this.soften.target!.texture }, uShafts: { value: this.shafts.target!.texture }, uSunAt: this.sunAt, uBefore: this.before, uShutter: this.shutter, uTick: this.tick }, { SHADE: '' }))
    this.composer = new EffectComposer(renderer)
    for (const p of [this.world, this.shade, this.soften, this.shafts, this.finish]) this.composer.addPass(p)
  }

  private define(m: THREE.ShaderMaterial, name: string, value: string | number | null) {
    if ((m.defines[name] ?? null) === value) return
    if (value === null) delete m.defines[name]; else m.defines[name] = value
    m.needsUpdate = true
  }

  set({ ink, ao, rays, blur, grade, edges }: Fx) {
    this.world.samples = [0, 2, 4][edges]
    this.define(this.finish.material, 'INK', ink ? '' : null)
    this.shade.enabled = this.soften.enabled = ao > 0
    this.define(this.finish.material, 'SHADE', ao ? '' : null)
    this.define(this.shade.material, 'TAPS', ao > 1 ? 10 : 6)
    this.rays = rays; if (!ao) { this.shade.target!.dispose(); this.soften.target!.dispose() } if (!rays) this.shafts.target!.dispose() // what is switched off takes no room
    const f = this.finish.material
    this.define(f, 'SHAFTS', rays ? '0.42' : null) // fixed by the setting: switching it with the view would stutter
    this.define(f, 'GRADE', grade ? '' : null); this.define(f, 'LIFT', 'vec3(0.004, 0.006, 0.016)'); this.define(f, 'GAIN', 'vec3(1.14, 1.07, 1.06)'); this.define(f, 'GAMMA', 'vec3(1.16, 1.18, 1.16)')
    this.renderer.toneMapping = grade ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping; this.renderer.toneMappingExposure = 0.88
    this.define(this.finish.material, 'BLUR', blur ? [0, 5, 9][blur] : null)
    this.define(this.shafts.material, 'STEPS', rays > 1 ? 24 : 14); this.define(this.shafts.material, 'FADE', rays > 1 ? '0.965' : '0.94')
  }

  render(near: number, sun: THREE.Vector3, air: number, dt: number) {
    this.near.value = near; this.tick.value = (this.tick.value + 7.13) % 97
    const c = this.camera, y = Math.tan((c.fov * Math.PI) / 360)
    this.lens.value.set(y * c.aspect, y, c.near, c.far)
    // The blur is as long as a 1/120 s exposure whatever the frame rate, and a sudden jump of the camera gets none.
    const eye = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld)
    this.before.value.multiplyMatrices(this.last.view, c.matrixWorld)
    this.shutter.value = dt > 0 && eye.distanceTo(this.last.at) < 700 * dt ? Math.min(1, 1 / 120 / dt) : 0
    this.last.view.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.last.at.copy(eye)
    // Shafts fade out as the sun leaves the picture, and are skipped when it is gone.
    const s = sun.clone().transformDirection(c.matrixWorldInverse), facing = -s.z
    let power = 0
    if (facing > 0.05) {
      s.applyMatrix4(c.projectionMatrix)
      this.sunAt.value.set(s.x / 2 + 0.5, s.y / 2 + 0.5, 0)
      power = (1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(s.x), Math.abs(s.y)), 1, 1.9)) * air
    }
    this.sunAt.value.z = power
    this.shafts.enabled = this.rays > 0 && power > 0.01
    this.composer.render(0)
  }
  resize() {
    const s = this.renderer.getSize(new THREE.Vector2())
    this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(s.x, s.y)
  }
}
