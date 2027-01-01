import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import type { Fx } from './fx'
import { bright } from './memory'
import { EVEN } from './surface'
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js'
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js'

/**
 * Everything that happens to the picture after the world is drawn. One chain:
 * world -> half-size shading -> one pass that puts it together and inks it -> edges smoothed -> fitted to the screen.
 * The last two come after the ink and the colours: a pen line drawn on top of a smooth picture is a staircase again.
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
  /** White where a plant is. It shares the world's depth picture, which carries the mark that plants leave (see `grown` in surface.ts). */
  readonly leaves = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, stencilBuffer: true })
  private stamp = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', depthTest: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc }))
  constructor(renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.Camera) { super(); this.needsSwap = false; this.target = new THREE.WebGLRenderTarget(1, 1, { ...bright(renderer), samples: 4, stencilBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, THREE.DepthStencilFormat) }); this.leaves.depthTexture = this.target.depthTexture }
  /** How often each pixel is looked at. Fewer is a rougher edge under the ink, and half the memory. */
  set samples(n: number) { if (this.target.samples !== n) { this.target.samples = n; this.target.dispose(); this.leaves.dispose() } }
  setSize(w: number, h: number) { this.target.setSize(w, h); this.leaves.setSize(w, h) }
  render(r: THREE.WebGLRenderer) {
    r.setRenderTarget(this.target); r.render(this.scene, this.camera)
    const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(this.leaves); r.clear(true, false, false); this.stamp.render(r); r.autoClear = auto
  }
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
  /** Draws straight to the screen instead, at whatever size that is. */
  setSize(w: number, h: number) { if (this.target) this.target.setSize(Math.ceil(w * this.part), Math.ceil(h * this.part)); this.material.uniforms.uSize?.value.set(this.target?.width ?? w, this.target?.height ?? h) }
  render(r: THREE.WebGLRenderer) { r.setRenderTarget(this.target); this.quad.render(r) }
}

const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: COMMON + fragmentShader, uniforms, defines, depthTest: false, depthWrite: false })

/**
 * Takes the finished picture to the size of the screen. Smaller than the screen: each new pixel leans along the edge it sits on,
 * so lines stay lines (the idea behind AMD's FSR 1). Larger: four looks per pixel, averaged. Grain goes on last, at the screen's own size.
 */
const FIT = /* glsl */ `
  uniform sampler2D uPicture; uniform vec2 uFrom; uniform float uGrain, uTick;
  float luma(vec3 c) { return c.g + 0.5 * (c.r + c.b); }
  #ifdef LARGER
  void look(inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e) { // b c d in a row, a above, e below
    float l = max(abs(d - c), abs(c - b)), x = d - b; dir.x += x * w; float s = clamp(abs(x) / max(l, 1e-4), 0.0, 1.0); len += s * s * w;
    l = max(abs(e - c), abs(c - a)); float y = e - a; dir.y += y * w; s = clamp(abs(y) / max(l, 1e-4), 0.0, 1.0); len += s * s * w;
  }
  void tap(inout vec3 sum, inout float all, vec2 off, vec2 dir, vec2 len, float lob, float clip, vec3 c) {
    vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x))) * len; float d = min(dot(v, v), clip), b = 0.4 * d - 1.0, a = lob * d - 1.0; b *= b; a *= a;
    float w = (1.5625 * b - 0.5625) * a; sum += c * w; all += w;
  }
  #endif
  void main() {
    #ifdef LARGER
      vec2 q = vUv * uFrom - 0.5, base = floor(q), f = q - base; ivec2 o = ivec2(base), top = ivec2(uFrom) - 1;
      #define AT(x, y) texelFetch(uPicture, clamp(o + ivec2(x, y), ivec2(0), top), 0).rgb
      vec3 b = AT(0, -1), c = AT(1, -1), e = AT(-1, 0), F = AT(0, 0), g = AT(1, 0), h = AT(2, 0), i = AT(-1, 1), j = AT(0, 1), k = AT(1, 1), l = AT(2, 1), n = AT(0, 2), m = AT(1, 2);
      float bL = luma(b), cL = luma(c), eL = luma(e), fL = luma(F), gL = luma(g), hL = luma(h), iL = luma(i), jL = luma(j), kL = luma(k), lL = luma(l), nL = luma(n), mL = luma(m);
      vec2 dir = vec2(0.0); float len = 0.0;
      look(dir, len, (1.0 - f.x) * (1.0 - f.y), bL, eL, fL, gL, jL); look(dir, len, f.x * (1.0 - f.y), cL, fL, gL, hL, kL);
      look(dir, len, (1.0 - f.x) * f.y, fL, iL, jL, kL, nL); look(dir, len, f.x * f.y, gL, jL, kL, lL, mL);
      float r = dot(dir, dir); if (r < 1.0 / 32768.0) dir = vec2(1.0, 0.0); else dir *= inversesqrt(r);
      len = len * 0.5; len *= len; float stretch = 1.0 / max(abs(dir.x), abs(dir.y)); vec2 wide = vec2(1.0 + (stretch - 1.0) * len, 1.0 - 0.5 * len); float lob = 0.5 - 0.29 * len, clip = 1.0 / lob;
      vec3 sum = vec3(0.0); float all = 0.0;
      tap(sum, all, vec2(0, -1) - f, dir, wide, lob, clip, b); tap(sum, all, vec2(1, -1) - f, dir, wide, lob, clip, c); tap(sum, all, vec2(-1, 1) - f, dir, wide, lob, clip, i); tap(sum, all, vec2(0, 1) - f, dir, wide, lob, clip, j);
      tap(sum, all, vec2(0, 0) - f, dir, wide, lob, clip, F); tap(sum, all, vec2(-1, 0) - f, dir, wide, lob, clip, e); tap(sum, all, vec2(1, 1) - f, dir, wide, lob, clip, k); tap(sum, all, vec2(2, 1) - f, dir, wide, lob, clip, l);
      tap(sum, all, vec2(2, 0) - f, dir, wide, lob, clip, h); tap(sum, all, vec2(1, 0) - f, dir, wide, lob, clip, g); tap(sum, all, vec2(1, 2) - f, dir, wide, lob, clip, m); tap(sum, all, vec2(0, 2) - f, dir, wide, lob, clip, n);
      vec3 p = clamp(sum / all, min(min(F, g), min(j, k)), max(max(F, g), max(j, k)));
    #elif defined(SMALLER)
      vec2 s = 0.25 / uSize; vec3 p = 0.25 * (texture2D(uPicture, vUv + s * vec2(1.0, 0.5)).rgb + texture2D(uPicture, vUv + s * vec2(-0.5, 1.0)).rgb + texture2D(uPicture, vUv + s * vec2(-1.0, -0.5)).rgb + texture2D(uPicture, vUv + s * vec2(0.5, -1.0)).rgb);
    #else
      vec3 p = texture2D(uPicture, vUv).rgb;
    #endif
    #ifndef LARGER
    { // a touch of sharpness back, never beyond what is next to it, so no halos round the ink
      vec2 s = 1.0 / uSize; vec3 a = texture2D(uPicture, vUv + vec2(s.x, 0.0)).rgb, b = texture2D(uPicture, vUv - vec2(s.x, 0.0)).rgb, c = texture2D(uPicture, vUv + vec2(0.0, s.y)).rgb, d = texture2D(uPicture, vUv - vec2(0.0, s.y)).rgb;
      p = clamp(p + (p - 0.25 * (a + b + c + d)) * 0.45, min(p, min(min(a, b), min(c, d))), max(p, max(max(a, b), max(c, d))));
    }
    #endif
    gl_FragColor = vec4(p + (dither(gl_FragCoord.xy + uTick) - 0.5) * uGrain, 1.0); // a little grain hides banding in the sky
  }`

export class Post {
  readonly composer: EffectComposer
  private world: WorldPass
  private shade: QuadPass
  private soften: QuadPass
  private shafts: QuadPass
  private finish: QuadPass
  private smooth: QuadPass
  private fit: QuadPass
  private samples = 4
  /** Where the sun is on the screen, and how strong its shafts are. */
  private sunAt = { value: new THREE.Vector3() }
  private rays = 0
  /** The sun's shadow picture, the way into it from the camera, and the light in the dust. */
  private dark = { value: null as THREE.Texture | null }; private toDark = { value: new THREE.Matrix4() }; private beam = { value: new THREE.Vector4() }; private glow = { value: new THREE.Color() }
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
        float reach = min(uReach / -p.z, 0.16), cell = mod(floor(gl_FragCoord.x), 4.0) * 4.0 + mod(floor(gl_FragCoord.y), 4.0), spin = cell * 6.283 / 16.0, sum = 0.0, open = 0.0;
        for (int i = 0; i < TAPS; i++) {
          float k = (float(i) + fract(cell * 0.44) * 0.8 + 0.2) / float(TAPS), a = float(i) * 2.4 + spin;
          vec3 v = place(vUv + vec2(cos(a) * uSize.y / uSize.x, sin(a)) * reach * k) - p;
          float vv = dot(v, v); open += step(dot(v, n), -0.12);
          sum += max(0.0, dot(v, n) - 0.012 * -p.z * 0.25 - 0.02) / (vv + 0.03) * (1.0 - smoothstep(1.0, 4.5, vv));
        }
        sum *= 1.0 - 0.85 * smoothstep(0.15, 0.5, open / float(TAPS)); // a blade of grass with air behind it gets light from all round
        gl_FragColor = vec4(mix(clamp(1.0 - 3.0 * sum / float(TAPS), 0.0, 1.0), 1.0, smoothstep(45.0, 90.0, -p.z)));
      }`, { ...share(), uReach: { value: 1.5 } }, { TAPS: 10 }), 0.5)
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
    // Sunbeams. Dust in the air is lit where the sun reaches it: walk from the eye to whatever it sees and ask the shadow picture at every step.
    // Further out than that picture goes, from each point walk towards the sun instead, and add up how much bright sky is not blocked on the way.
    this.shafts = new QuadPass(quad(/* glsl */ `
      uniform sampler2D uWorld; uniform highp sampler2DShadow uDark; uniform vec3 uSunAt, uGlow; uniform mat4 uToDark; uniform vec4 uBeam; // beam: the sun as the camera sees it, and how dusty it is
      void main() {
        vec2 cell = mod(floor(gl_FragCoord.xy), 4.0); cell += step(1.5, cell) * (5.0 - 2.0 * cell); float off = (cell.x * 4.0 + cell.y + 0.5) / 16.0; vec3 sum = vec3(0.0);
        if (uSunAt.z > 0.01) {
          vec2 hop = (uSunAt.xy - vUv) / float(STEPS), at = vUv + hop * off; float left = 1.0;
          for (int i = 0; i < STEPS; i++) {
            vec2 far = (at - uSunAt.xy) * vec2(uSize.x / uSize.y, 1.0);
            float open = step(1.0, texture2D(uDepth, at).r) * (1.0 - smoothstep(0.0, 0.34, length(far)));
            sum += clamp(texture2D(uWorld, at).rgb - 1.5, 0.0, 1.5) * open * left;
            left *= FADE; at += hop;
          }
          sum *= 0.3 * uSunAt.z / float(STEPS);
        }
        if (uBeam.w > 0.0) {
          vec3 p = place(vUv); float far = length(p), to = min(far, 42.0), hop = to / float(STEPS), lit = 0.0; vec3 d = p / far;
          for (int i = 0; i < STEPS; i++) { vec3 q = (uToDark * vec4(d * hop * (float(i) + off), 1.0)).xyz; lit += texture(uDark, q - vec3(0.0, 0.0, 0.001)); }
          lit /= float(STEPS); float ahead = max(0.0, dot(d, uBeam.xyz));
          lit *= 1.0 - 0.8 * smoothstep(500.0, 1500.0, far) * step(far, uLens.w * 0.9); // another planet in the sky stays dark
          // Only what differs from open air shows: clear sunny ground keeps its contrast.
          sum += uGlow * max(0.0, lit - 0.3) * mix(1.0, 0.4, smoothstep(0.8, 1.0, lit)) * (1.0 - exp(-to * 0.028)) * uBeam.w * (0.02 + 0.5 * pow(ahead, 5.0) + 0.25 * pow(ahead, 24.0));
        }
        gl_FragColor = vec4(sum, 1.0);
      }`, { ...share(), uWorld: { value: this.world.target.texture }, uSunAt: this.sunAt, uDark: this.dark, uToDark: this.toDark, uBeam: this.beam, uGlow: this.glow }, { STEPS: 24, FADE: '0.965' }), 0.25, bright(renderer))
    this.finish = new QuadPass(quad(/* glsl */ `
      ${EVEN}
      uniform sampler2D uWorld, uShade, uShafts, uLeaves; uniform vec3 uSunAt; uniform mat4 uBefore; uniform float uShutter, uNear, uTick;
      void main() {
        vec3 c = texture2D(uWorld, vUv).rgb; float still = 1.0;
        #ifdef BLUR
          // Where was this point on the screen one frame ago? Smear along the way it went. What moves with you stays sharp.
          vec3 p = place(vUv);
          vec4 b = uBefore * vec4(p, 1.0);
          vec2 way = (vUv - (b.xy / b.w * 0.5 + 0.5)) * uShutter;
          way *= min(1.0, 0.024 / max(length(way), 1e-5)) * mix(0.3, 1.0, smoothstep(0.08, 0.5, length((vUv - 0.5) * vec2(uSize.x / uSize.y, 1.0)))); // round the crosshair it stays clear, so you never lose who you aim at
          if (-p.z > uNear && length(way * uSize) > 1.0) {
            float n = 1.0, off = dither(gl_FragCoord.xy) - 0.5;
            for (int i = 0; i < BLUR; i++) {
              vec2 at = vUv + way * ((float(i) + 0.5 + off) / float(BLUR) - 0.5);
              float ok = step(uNear, -place(at).z);
              c += texture2D(uWorld, at).rgb * ok; n += ok;
            }
            c /= n; still = 1.0 - 0.75 * smoothstep(2.0, 14.0, length(way * uSize) * 1080.0 / uSize.y); // ink goes soft along with what it is drawn on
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
          float l2 = texture2D(uDepth, vUv - vec2(hop.x * 3.0, 0.0)).r, r2 = texture2D(uDepth, vUv + vec2(hop.x * 3.0, 0.0)).r, d2 = texture2D(uDepth, vUv - vec2(0.0, hop.y * 3.0)).r, u2 = texture2D(uDepth, vUv + vec2(0.0, hop.y * 3.0)).r;
          float slim = 0.05 * (1.0 - close); if ((dl - d0 > slim && dr - d0 > slim) || (dd - d0 > slim && du - d0 > slim) || (d0 - dl > slim && d0 - dr > slim)) edge = 0.0;
          if (far > 9.0 && ((min(l2, dl) - d0 > slim && r2 - d0 > slim) || (l2 - d0 > slim && min(r2, dr) - d0 > slim) || (min(d2, dd) - d0 > slim && u2 - d0 > slim) || (d2 - d0 > slim && min(u2, du) - d0 > slim))) edge = 0.0; // nor is a wire two pixels wide inked into a row of dashes
          float leafy = max(texture2D(uLeaves, vUv).r, max(max(texture2D(uLeaves, vUv - vec2(hop.x, 0.0)).r, texture2D(uLeaves, vUv + vec2(hop.x, 0.0)).r), max(texture2D(uLeaves, vUv - vec2(0.0, hop.y)).r, texture2D(uLeaves, vUv + vec2(0.0, hop.y)).r))); edge *= 1.0 - leafy; // leaves and grass get no pen line
          // a blade of grass keeps its colour, and so do the gaps in a tuft
          c = mix(c, vec3(0.006, 0.004, 0.008), smoothstep(0.05, 0.14, edge) * 0.9 * still * step(uNear, far) * (1.0 - smoothstep(25.0, 220.0, far)));
        }
        #endif
        #ifdef SHAFTS
          c += even(uShafts, vUv).rgb;
        #endif
        gl_FragColor = vec4(c, 1.0);
        #ifdef GRADE
          // Highlights roll off gently instead of ending in a flat white, and keep their colour on the way. Everything under 0.72 stays as it was lit.
          float top = max(c.r, max(c.g, c.b)), eased = top < 0.72 ? top : 1.0 - 0.0784 / (top - 0.44); c *= eased / max(top, 1e-4); c = mix(c, vec3(eased), 0.5 * smoothstep(1.0, 4.0, top));
          vec3 g = sqrt(clamp(c, 0.0, 1.0)); // the rest works on lightness as the eye sees it
          float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
          g = mix(g, g * g * (3.0 - 2.0 * g), 0.32); // firmer darks and lights
          g += vec3(-0.022, 0.0, 0.03) * (1.0 - smoothstep(0.0, 0.5, l)) * smoothstep(0.0, 0.12, l) + vec3(0.012, 0.004, -0.012) * smoothstep(0.35, 0.8, l) * (1.0 - smoothstep(0.85, 1.0, l)); // cool in the shade, warm in the light
          float l2 = dot(g, vec3(0.2126, 0.7152, 0.0722)), rich = max(g.r, max(g.g, g.b)) - min(g.r, min(g.g, g.b));
          g = mix(vec3(l2), g, 1.0 + 0.26 * (1.0 - smoothstep(0.1, 0.6, rich))); // dull colours gain most, strong ones hardly
          vec2 mid = (vUv - 0.5) * vec2(1.0, 0.85); g *= 1.0 - 0.18 * smoothstep(0.12, 0.5, dot(mid, mid) * 1.3); // darker corners pull the eye to the middle
          c = max(g, 0.0); c *= c;
          gl_FragColor.rgb = c;
        #endif
        gl_FragColor = sRGBTransferOETF(gl_FragColor);
      }`, { ...share(), uWorld: { value: this.world.target.texture }, uLeaves: { value: this.world.leaves.texture }, uShade: { value: this.soften.target!.texture }, uShafts: { value: this.shafts.target!.texture }, uSunAt: this.sunAt, uBefore: this.before, uShutter: this.shutter, uTick: this.tick }, { SHADE: '' }), 1, { format: THREE.RGBAFormat })
    const edge = new THREE.ShaderMaterial({ vertexShader: FXAAShader.vertexShader, fragmentShader: FXAAShader.fragmentShader, uniforms: { tDiffuse: { value: this.finish.target!.texture }, resolution: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false })
    this.smooth = new QuadPass(edge, 1, { format: THREE.RGBAFormat })
    this.fit = new QuadPass(quad(FIT, { uPicture: { value: this.smooth.target!.texture }, uFrom: { value: new THREE.Vector2(1, 1) }, uSize: { value: new THREE.Vector2(1, 1) }, uGrain: { value: 0.016 }, uTick: this.tick, uDepth: depth, uLens: this.lens }))
    this.composer = new EffectComposer(renderer)
    for (const p of [this.world, this.shade, this.soften, this.shafts, this.finish, this.smooth, this.fit]) this.composer.addPass(p)
  }

  private define(m: THREE.ShaderMaterial, name: string, value: string | number | null) {
    if ((m.defines[name] ?? null) === value) return
    if (value === null) delete m.defines[name]; else m.defines[name] = value
    m.needsUpdate = true
  }

  set({ ink, ao, rays, blur, grade, edges }: Fx) {
    this.samples = [0, 2, 4][edges]; this.smooth.enabled = edges > 0; if (!edges) this.smooth.target!.dispose(); this.fit.material.uniforms.uPicture.value = (edges ? this.smooth : this.finish).target!.texture; this.fit.material.uniforms.uGrain.value = grade ? 0.016 : 0; this.sampling()
    this.define(this.finish.material, 'INK', ink ? '' : null)
    this.shade.enabled = this.soften.enabled = ao > 0
    this.define(this.finish.material, 'SHADE', ao ? '' : null)
    this.define(this.shade.material, 'TAPS', ao > 1 ? 10 : 6)
    this.rays = rays; if (!ao) { this.shade.target!.dispose(); this.soften.target!.dispose() } if (!rays) this.shafts.target!.dispose() // what is switched off takes no room
    const f = this.finish.material
    this.define(f, 'SHAFTS', rays ? '' : null) // fixed by the setting: switching it with the view would stutter
    this.define(f, 'GRADE', grade ? '' : null)
    this.renderer.toneMapping = THREE.NoToneMapping
    this.define(this.finish.material, 'BLUR', blur ? [0, 5, 9][blur] : null)
    this.define(this.shafts.material, 'STEPS', rays > 1 ? 24 : 14); this.define(this.shafts.material, 'FADE', rays > 1 ? '0.965' : '0.94')
  }

  render(near: number, sun: THREE.Vector3, air: number, dt: number, light: THREE.DirectionalLight | null, glow: THREE.Color) {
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
    const map = light?.shadow.map?.depthTexture ?? null, way = sun.clone().transformDirection(c.matrixWorldInverse)
    this.dark.value = map; this.beam.value.set(way.x, way.y, way.z, map ? air : 0); this.glow.value.copy(glow); if (light) this.toDark.value.multiplyMatrices(light.shadow.matrix, c.matrixWorld)
    this.shafts.enabled = this.rays > 0
    this.composer.render(0)
  }
  private over = false
  /** Drawn larger than the screen, the picture is smoothed by that already. */
  private sampling() { this.world.samples = this.over ? Math.min(2, this.samples) : this.samples }
  /** `w` by `h` is what the world is drawn at, whatever the screen has. */
  resize(w: number, h: number) {
    const out = this.renderer.getDrawingBufferSize(new THREE.Vector2()), m = this.fit.material
    this.over = w > out.x * 1.1; this.sampling(); this.composer.setPixelRatio(1); this.composer.setSize(w, h)
    this.smooth.material.uniforms.resolution.value.set(1 / w, 1 / h); m.uniforms.uFrom.value.set(w, h); m.uniforms.uSize.value.copy(out)
    this.define(m, 'LARGER', w < out.x * 0.98 ? '' : null); this.define(m, 'SMALLER', this.over ? '' : null)
  }
}
