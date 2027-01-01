import * as THREE from 'three'
import { makeRng } from '../core/rng'
import { v3, type V3 } from '../core/math'
import { earth } from './noise'

const MAX = 2400, SPECKS = 3600, BOX = 17
export interface Puff {
  color: number
  /** Metres across, at the start and at the end. */
  size: number; to?: number
  life: number
  alpha?: number
  /** 1 adds light like a spark, 0 covers like smoke, -1 is a low, flat veil of dust that the wind pulls along the ground. */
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
  private u = { uNow: { value: 0 }, uScale: { value: 1 }, uTex: { value: earth }, uSun: { value: v3(0, 1, 0) }, uSunny: { value: new THREE.Color() }, uShady: { value: new THREE.Color() }, uWind: { value: v3() } }
  private m = { uCam: { value: v3() }, uDrift: { value: v3() }, uScale: this.u.uScale, uNow: this.u.uNow, uSun: this.u.uSun, uSunny: this.u.uSunny, uShady: this.u.uShady, uColor: { value: new THREE.Color() }, uFade: { value: 1 } }

  constructor() {
    const geo = new THREE.BufferGeometry(), make = (n: number) => new THREE.BufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage)
    this.a = { position: make(3), aVel: make(3), aFall: make(3), aTime: make(2), aColor: make(4), aSize: make(3) }
    for (const [k, v] of Object.entries(this.a)) geo.setAttribute(k, v)
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      // Colour already carries its own cover, so sparks (none) and smoke (some) can share one draw.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec3 aVel, aFall, aSize; attribute vec2 aTime; attribute vec4 aColor; uniform float uNow, uScale; uniform vec3 uWind, uSun;
        varying vec4 vColor; varying vec4 vSeed; varying float vGlow, vToSun; varying vec3 vStreak;
        void main() {
          float t = uNow - aTime.x, k = t / aTime.y, drag = exp(-2.2 * t); vGlow = aSize.z;
          vec3 p = position + aVel * (1.0 - drag) / 2.2 + aFall * 0.5 * t * t;
          if (vGlow < 0.5) p += uWind * (t - (1.0 - exp(-0.7 * t)) / 0.7) * (vGlow < -0.5 ? 2.4 : 1.0); // the wind takes hold of smoke and dust little by little
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vSeed = vec4(fract(position.xz * 0.37 + aTime.x), k, fract(aTime.x * 7.3) * 6.283);
          vToSun = max(0.0, dot(normalize(p - cameraPosition), uSun));
          float fade = vGlow > 0.5 ? smoothstep(0.0, 0.08, k) * (1.0 - k) : vGlow > -0.5 ? smoothstep(0.0, 0.08, k) * (1.0 - k) * smoothstep(0.4, 1.6, -mv.z) : smoothstep(0.0, 0.35, k) * smoothstep(1.0, 0.5, k) * smoothstep(3.0, 9.0, -mv.z);
          vColor = vec4(aColor.rgb, aColor.a * fade);
          float size = mix(aSize.x, aSize.y, sqrt(clamp(k, 0.0, 1.0))) * uScale / max(0.05, -mv.z), full = size;
          vStreak = vec3(1.0, 0.0, 1.0);
          if (vGlow > 0.5) { // a fast spark is a line: as long as the way it goes in a thirtieth of a second
            vec3 v = mat3(viewMatrix) * (aVel * drag + aFall * t); vec2 way = (v.xy - mv.xy / mv.z * v.z) * uScale / max(0.05, -mv.z) / 30.0; float len = min(length(way), size * 5.0);
            if (len > size * 0.3) { size *= 0.62; full = size + len; vStreak = vec3(normalize(way) * vec2(1.0, -1.0), full / max(size, 0.01)); }
          }
          gl_PointSize = clamp(full, 1.0, 900.0);
          if (k < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; }
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform vec3 uSun, uSunny, uShady; varying vec4 vColor; varying vec4 vSeed; varying float vGlow, vToSun; varying vec3 vStreak;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          if (vGlow > 0.5) {
            vec2 w = vec2(dot(q, vStreak.xy), dot(q, vec2(-vStreak.y, vStreak.x))) * vStreak.z; w.x -= clamp(w.x, -(vStreak.z - 1.0) * 0.5, (vStreak.z - 1.0) * 0.5);
            float d = length(w) * 2.0; if (d > 1.0) discard;
            float a = pow(1.0 - d, 2.0) + (1.0 - smoothstep(0.18, 0.42, d)); if (vStreak.z > 1.01) a *= 0.35 + 0.65 * smoothstep(-0.5, 0.5, dot(q, vStreak.xy)); // brightest at the front
            gl_FragColor = vec4(vColor.rgb * a * vColor.a, 0.0); return;
          }
          bool low = vGlow < -0.5; if (low) q.y *= 2.6;
          float d = length(q) * 2.0; if (d > 1.0) discard;
          float c = cos(vSeed.w), s = sin(vSeed.w); vec2 g = low ? q * vec2(1.0, 0.5) : mat2(c, s, -s, c) * q;
          float n = texture2D(uTex, g * 0.3 + vSeed.xy).r * 0.65 + texture2D(uTex, g * 0.75 - vSeed.yx + vSeed.z * 0.05).r * 0.35 - 0.5;
          float a = 1.0 - smoothstep(low ? 0.0 : 0.2, 1.0, d + n * (1.5 + vSeed.z * 1.2)); a *= 1.0 - smoothstep(0.75, 1.0, d);
          // A puff is lit like a ball: sunny on one side, sky on the other, and it glows when the sun is behind it.
          vec3 round = vec3(q.x * 2.0, -q.y * 2.0, sqrt(max(0.0, 1.0 - d * d))); float side = dot(normalize(round + vec3(n * 1.4)), mat3(viewMatrix) * uSun);
          vec3 light = uShady * (0.8 - q.y * 0.5) + uSunny * ((low ? 0.75 : 0.34) + 0.34 * side + (low ? 0.5 : 1.5) * pow(vToSun, 8.0) * (1.0 - a * vColor.a * 0.7));
          a *= vColor.a; gl_FragColor = vec4(vColor.rgb * light * a, a);
        }`,
    }))
    this.points.frustumCulled = false; this.points.renderOrder = 5

    // Specks in the air around you: dust that flashes against the sun, and here and there a dry scrap of leaf. The same few thousand wrap round the eye for ever.
    const n = SPECKS, r = makeRng('motes'), seed = new Float32Array(n * 3), look = new Float32Array(n)
    for (let i = 0; i < n; i++) { seed.set([r(), r(), r()], i * 3); look[i] = r() }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(seed, 3)); mg.setAttribute('aLook', new THREE.BufferAttribute(look, 1))
    this.motes = new THREE.Points(mg, new THREE.ShaderMaterial({
      uniforms: this.m, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute float aLook; uniform vec3 uCam, uDrift, uSun, uSunny, uShady, uColor; uniform float uScale, uNow, uFade; varying vec4 vC; varying vec3 vTurn;
        void main() {
          bool scrap = aLook > 0.985; float pick = fract(aLook * 91.7);
          vec3 at = position * 6.283, sway = sin(uNow * (0.35 + pick * 0.4) + at.yzx * 2.0 + aLook * vec3(40.0, 70.0, 90.0)) * 0.022 + sin(uNow * 0.9 + at.zxy * 3.0) * 0.006; // eddies
          vec3 p = (fract(position + uDrift * (scrap ? 1.9 : 0.6 + pick * 0.8) + sway - uCam) - 0.5) * ${BOX}.0;
          vec4 mv = vec4(mat3(viewMatrix) * p, 1.0); float d = -mv.z;
          gl_Position = projectionMatrix * mv;
          float size = (scrap ? 0.05 + pick * 0.05 : 0.014 + pick * pick * 0.03) * uScale / max(0.05, d), sun1 = max(0.0, dot(normalize(p), uSun)), edge = uFade * smoothstep(0.5, 1.6, d) * (1.0 - smoothstep(5.0, 8.4, length(p)));
          gl_PointSize = clamp(size, 1.6, 40.0);
          float turn = uNow * (1.5 + pick * 3.0) + aLook * 60.0; vTurn = vec3(cos(turn), sin(turn), scrap ? 0.16 + 0.3 * abs(sin(turn * 1.7)) : 1.0);
          if (scrap) vC = vec4(uColor * uColor * (0.3 + pick * 0.5) * (uShady + uSunny * (0.3 + 0.9 * pow(sun1, 3.0))), 1.0) * edge;
          else vC = vec4(uSunny * mix(vec3(1.0), uColor, 0.4) * (0.4 + 3.0 * pow(sun1, 4.0)) * (0.6 + 0.4 * sin(turn)) * min(1.0, size * size / 2.5) * edge, 0.0);
        }`,
      fragmentShader: 'varying vec4 vC; varying vec3 vTurn; void main() { vec2 q = gl_PointCoord - 0.5; q = vec2(dot(q, vTurn.xy), dot(q, vec2(-vTurn.y, vTurn.x)) / vTurn.z); float d = length(q) * 2.0; gl_FragColor = vC * (1.0 - smoothstep(vC.a > 0.0 ? 0.75 : 0.1, 1.0, d)); }',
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

  /** The amount of floating specks: 0 is none, 3 is all. */
  set density(k: number) { this.motes.geometry.setDrawRange(0, [0, 500, 1500, SPECKS][k]); this.motes.visible = k > 0 }

  update(time: number, camera: THREE.PerspectiveCamera, pixels: number, wind: V3, color: THREE.Color, air: number, sun: V3, sunny: THREE.Color, shady: THREE.Color) {
    this.u.uNow.value = time; this.u.uScale.value = (pixels / 2) * camera.projectionMatrix.elements[5]
    // Kept small here, in double precision, so nothing shivers far from the middle of the map.
    const wrap = (v: V3) => v.set(v.x - Math.floor(v.x), v.y - Math.floor(v.y), v.z - Math.floor(v.z))
    wrap(this.m.uCam.value.copy(camera.position).divideScalar(BOX)); this.m.uDrift.value.copy(wind).multiplyScalar(time / BOX)
    this.m.uColor.value.copy(color); this.m.uFade.value = air; this.u.uSun.value.copy(sun); this.u.uSunny.value.copy(sunny); this.u.uShady.value.copy(shady); this.u.uWind.value.copy(wind)
    if (this.upto > this.from) for (const b of Object.values(this.a)) { b.clearUpdateRanges(); b.addUpdateRange(this.from * b.itemSize, (this.upto - this.from) * b.itemSize); b.needsUpdate = true }
    this.from = MAX; this.upto = 0
  }
}
