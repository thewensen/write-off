import * as THREE from 'three'
import { makeRng } from '../core/rng'
import { v3, type V3 } from '../core/math'
import { earth } from './noise'

const MAX = 1400
export interface Puff {
  color: number
  /** Metres across, at the start and at the end. */
  size: number; to?: number
  life: number
  alpha?: number
  /** 1 adds light like a spark, 0 covers like smoke. */
  glow?: number
  /** Brightness: over 1 is brighter than white. */
  power?: number
  /** Metres per second squared, straight down. Negative rises. */
  fall?: number
}

/** Sparks, dust and smoke. Each one is written once when it starts, and the graphics card moves it from there. One draw call. */
export class Particles {
  readonly points: THREE.Points
  readonly motes: THREE.Points
  private a: Record<'position' | 'aVel' | 'aFall' | 'aTime' | 'aColor' | 'aSize', THREE.BufferAttribute>
  private next = 0; private from = MAX; private upto = 0
  private u = { uNow: { value: 0 }, uScale: { value: 1 }, uTex: { value: earth }, uLight: { value: 1 } }
  private m = { uCam: { value: v3() }, uDrift: { value: v3() }, uScale: this.u.uScale, uNow: this.u.uNow, uColor: { value: new THREE.Color() }, uFade: { value: 1 } }

  constructor() {
    const geo = new THREE.BufferGeometry(), make = (n: number) => new THREE.BufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage)
    this.a = { position: make(3), aVel: make(3), aFall: make(3), aTime: make(2), aColor: make(4), aSize: make(3) }
    for (const [k, v] of Object.entries(this.a)) geo.setAttribute(k, v)
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      // Colour already carries its own cover, so sparks (none) and smoke (some) can share one draw.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec3 aVel, aFall, aSize; attribute vec2 aTime; attribute vec4 aColor; uniform float uNow, uScale;
        varying vec4 vColor; varying vec2 vSeed; varying float vGlow;
        void main() {
          float t = uNow - aTime.x, k = t / aTime.y;
          vec3 p = position + aVel * (1.0 - exp(-2.2 * t)) / 2.2 + aFall * 0.5 * t * t;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vGlow = aSize.z; vSeed = fract(position.xz * 0.37 + aTime.x);
          vColor = vec4(aColor.rgb, aColor.a * smoothstep(0.0, 0.08, k) * (1.0 - k) * (vGlow > 0.5 ? 1.0 : smoothstep(0.4, 1.6, -mv.z)));
          gl_PointSize = clamp(mix(aSize.x, aSize.y, sqrt(clamp(k, 0.0, 1.0))) * uScale / max(0.05, -mv.z), 1.0, 420.0);
          if (k < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; }
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform float uLight; varying vec4 vColor; varying vec2 vSeed; varying float vGlow;
        void main() {
          vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0;
          if (d > 1.0) discard;
          float a = vGlow > 0.5 ? pow(1.0 - d, 2.0) + (1.0 - smoothstep(0.18, 0.42, d)) : (1.0 - smoothstep(0.25, 1.0, d + (texture2D(uTex, gl_PointCoord * 0.3 + vSeed).r - 0.5) * 1.3));
          float shade = vGlow > 0.5 ? 1.0 : (0.78 - q.y * 0.5) * uLight; // smoke is lighter on top
          gl_FragColor = vec4(vColor.rgb * shade * a * vColor.a, a * vColor.a * (1.0 - vGlow));
        }`,
    }))
    this.points.frustumCulled = false; this.points.renderOrder = 5

    // Specks in the air around you. The same few hundred wrap round the eye for ever.
    const n = 700, r = makeRng('motes'), seed = new Float32Array(n * 3), look = new Float32Array(n)
    for (let i = 0; i < n; i++) { seed.set([r(), r(), r()], i * 3); look[i] = r() }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(seed, 3)); mg.setAttribute('aLook', new THREE.BufferAttribute(look, 1))
    this.motes = new THREE.Points(mg, new THREE.ShaderMaterial({
      uniforms: this.m, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aLook; uniform vec3 uCam, uDrift; uniform float uScale, uNow, uFade; varying float vA;
        void main() {
          const float BOX = 30.0;
          vec3 sway = sin(uNow * (0.5 + aLook) + aLook * vec3(40.0, 70.0, 90.0)) * 0.02;
          vec3 p = (fract(position + uDrift * (0.6 + aLook * 0.8) + sway - uCam) - 0.5) * BOX;
          vec4 mv = vec4(mat3(viewMatrix) * p, 1.0); float d = -mv.z;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((0.03 + aLook * aLook * 0.06) * uScale / max(0.05, d), 1.5, 26.0);
          vA = uFade * smoothstep(0.6, 2.0, d) * (1.0 - smoothstep(8.0, 15.0, d)) * (0.45 + 0.55 * sin(uNow * (1.0 + aLook * 2.0) + aLook * 60.0));
        }`,
      fragmentShader: 'uniform vec3 uColor; varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uColor, 1.3 * max(0.0, vA) * (1.0 - smoothstep(0.1, 1.0, d))); }',
    }))
    this.motes.frustumCulled = false; this.motes.renderOrder = 6
  }

  private c = new THREE.Color()
  /** `up` is only needed when it falls or rises. */
  add(at: V3, vel: V3, p: Puff, up?: V3) {
    const i = this.next, { a } = this, k = p.power ?? 1, f = up ? -(p.fall ?? 0) : 0
    this.c.set(p.color)
    a.position.setXYZ(i, at.x, at.y, at.z); a.aVel.setXYZ(i, vel.x, vel.y, vel.z)
    a.aFall.setXYZ(i, (up?.x ?? 0) * f, (up?.y ?? 0) * f, (up?.z ?? 0) * f)
    a.aTime.setXY(i, this.u.uNow.value, p.life); a.aColor.setXYZW(i, this.c.r * k, this.c.g * k, this.c.b * k, p.alpha ?? 1)
    a.aSize.setXYZ(i, p.size, p.to ?? 0, p.glow ?? 0)
    this.from = Math.min(this.from, i); this.upto = Math.max(this.upto, i + 1)
    this.next = (i + 1) % MAX
  }

  /** The amount of floating specks, 0 to 1. */
  set density(k: number) { this.motes.geometry.setDrawRange(0, Math.round(700 * k)); this.motes.visible = k > 0 }

  update(time: number, camera: THREE.PerspectiveCamera, pixels: number, wind: V3, color: THREE.Color, air: number) {
    this.u.uNow.value = time; this.u.uScale.value = (pixels / 2) * camera.projectionMatrix.elements[5]
    // Kept small here, in double precision, so nothing shivers far from the middle of the map.
    const wrap = (v: V3) => v.set(v.x - Math.floor(v.x), v.y - Math.floor(v.y), v.z - Math.floor(v.z))
    wrap(this.m.uCam.value.copy(camera.position).divideScalar(30)); this.m.uDrift.value.copy(wind).multiplyScalar(time / 30)
    this.m.uColor.value.copy(color); this.m.uFade.value = air; this.u.uLight.value = 1
    if (this.upto > this.from) for (const b of Object.values(this.a)) { b.clearUpdateRanges(); b.addUpdateRange(this.from * b.itemSize, (this.upto - this.from) * b.itemSize); b.needsUpdate = true }
    this.from = MAX; this.upto = 0
  }
}
