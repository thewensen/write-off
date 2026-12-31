import { Quaternion } from 'three'
import { anyTangent, frame, smooth, v3, type V3 } from '../core/math'
import { makeNoise3, makeRng, range } from '../core/rng'
import type { PlanetDef } from '../data/planets'

export const GRID = 192
const Q = Math.PI / 2
// Cube faces: outward normal, then the two in-face axes (a x b = n).
const FACES = [
  [v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1)], [v3(-1, 0, 0), v3(0, 0, 1), v3(0, 1, 0)],
  [v3(0, 1, 0), v3(0, 0, 1), v3(1, 0, 0)], [v3(0, -1, 0), v3(1, 0, 0), v3(0, 0, 1)],
  [v3(0, 0, 1), v3(1, 0, 0), v3(0, 1, 0)], [v3(0, 0, -1), v3(0, 1, 0), v3(1, 0, 0)],
] as const
const TAN = Float64Array.from({ length: GRID + 1 }, (_, i) => Math.tan((i / GRID - 0.5) * Q))

export interface Prop {
  kind: 'slab' | 'crate' | 'wall' | 'hut' | 'tower' | 'rock' | 'stack' | 'tree' | 'pad' | 'plinth'
  /** Centre, relative to the planet's centre. */
  pos: V3
  quat: Quaternion
  /** Half sizes. Rocks and stacks use x as their radius; trees use x as trunk radius and y as half height. */
  half: V3
  tint: number
}
export interface Site { id: string; kind: string; name: string; dir: V3; radius: number; height: number; quat: Quaternion; grunts: number }

/**
 * A small round world. All positions here are relative to its centre.
 * The ground you stand on is the same triangle the renderer draws, so feet and picture can never disagree.
 */
export class Planet {
  readonly center: V3
  readonly heights: Float32Array[] = []
  readonly sites: Site[] = []
  readonly props: Prop[] = []
  private noise

  constructor(readonly def: PlanetDef) {
    this.center = v3(...def.center)
    const rng = makeRng(def.seed)
    this.noise = makeNoise3(rng)
    const start = v3(...def.pad).normalize()
    const north = anyTangent(start), east = v3().crossVectors(north, start)
    for (const s of def.sites) {
      const heading = north.clone().multiplyScalar(Math.cos(s.angle)).addScaledVector(east, Math.sin(s.angle))
      const a = s.distance / def.radius
      const dir = start.clone().multiplyScalar(Math.cos(a)).addScaledVector(heading, Math.sin(a)).normalize()
      this.sites.push({ id: s.id, kind: s.kind, name: s.name, dir, radius: s.radius, height: Math.max(this.rawHeight(dir), def.sea + 2), quat: frame(dir, anyTangent(dir)), grunts: s.grunts ?? 0 })
    }
    const d = v3()
    for (let f = 0; f < 6; f++) {
      const h = new Float32Array((GRID + 1) ** 2)
      for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) h[j * (GRID + 1) + i] = this.height(this.gridDir(f, i, j, d))
      this.heights.push(h)
    }
    this.placeProps(rng)
  }

  gridDir(f: number, i: number, j: number, out: V3): V3 {
    const [n, a, b] = FACES[f]
    return out.copy(n).addScaledVector(a, TAN[i]).addScaledVector(b, TAN[j]).normalize()
  }
  vertex(f: number, i: number, j: number, out: V3): V3 {
    return this.gridDir(f, i, j, out).multiplyScalar(this.def.radius + this.heights[f][j * (GRID + 1) + i])
  }

  /** Grid square of face f under direction d, or null when that face is far away. It can lie outside the face. */
  cell(f: number, d: V3): [number, number] | null {
    const [n, a, b] = FACES[f], w = d.dot(n)
    return w < 0.45 ? null : [Math.floor((Math.atan(d.dot(a) / w) / Q + 0.5) * GRID), Math.floor((Math.atan(d.dot(b) / w) / Q + 0.5) * GRID)]
  }

  private rawHeight(d: V3): number {
    let h = 0, amp = 0.62, k = 2.6
    for (let o = 0; o < 5; o++) { h += amp * this.noise(d.x * k + 9, d.y * k, d.z * k); amp *= 0.42; k *= 2.15 }
    return Math.max(h * 1.7 * this.def.bumps, this.def.sea)
  }
  private height(d: V3): number {
    let h = this.rawHeight(d)
    for (const s of this.sites) {
      const cos = d.dot(s.dir)
      if (cos < 0.9) continue
      const w = smooth(s.radius, s.radius * 1.9, Math.acos(Math.min(1, cos)) * this.def.radius)
      h = s.height + (h - s.height) * w
    }
    return h
  }

  private A = v3(); private B = v3(); private C = v3()
  /** Distance from the centre to the ground along unit direction d. Fills `normal` when given. */
  ground(d: V3, normal?: V3): number {
    const x = Math.abs(d.x), y = Math.abs(d.y), z = Math.abs(d.z)
    const f = x >= y && x >= z ? (d.x > 0 ? 0 : 1) : y >= z ? (d.y > 0 ? 2 : 3) : d.z > 0 ? 4 : 5
    const [n, a, b] = FACES[f], w = d.dot(n), u = d.dot(a) / w, v = d.dot(b) / w
    const cell = (t: number) => Math.min(GRID - 1, Math.max(0, Math.floor((Math.atan(t) / Q + 0.5) * GRID)))
    const i = cell(u), j = cell(v)
    const fu = (u - TAN[i]) / (TAN[i + 1] - TAN[i]), fv = (v - TAN[j]) / (TAN[j + 1] - TAN[j])
    const { A, B, C } = this
    this.vertex(f, i, j, A)
    if (fu >= fv) { this.vertex(f, i + 1, j, B); this.vertex(f, i + 1, j + 1, C) } else { this.vertex(f, i + 1, j + 1, B); this.vertex(f, i, j + 1, C) }
    B.sub(A); C.sub(A)
    B.cross(C).normalize()
    if (normal) normal.copy(B)
    return B.dot(A) / B.dot(d)
  }

  private t = v3()
  altitude(p: V3): number { return p.length() - this.ground(this.t.copy(p).normalize()) }

  /** Distance along a ray to the ground, or Infinity. */
  rayGround(o: V3, dir: V3, max: number, step = 2): number {
    const p = v3()
    let last = 0
    for (let s = step; ; s += step) {
      const at = Math.min(s, max)
      const alt = this.altitude(p.copy(o).addScaledVector(dir, at))
      if (alt < 0) {
        let lo = last, hi = at
        for (let k = 0; k < 9; k++) { const mid = (lo + hi) / 2; if (this.altitude(p.copy(o).addScaledVector(dir, mid)) < 0) hi = mid; else lo = mid }
        return hi
      }
      if (at >= max) return Infinity
      last = at
      if (alt > 60) { s += alt * 0.4 }
    }
  }

  /** A point on the ground, x metres right and z metres back from a site's centre. */
  onSite(s: Site, x: number, z: number, lift = 0): { pos: V3; up: V3 } {
    const up = v3(x, 0, z).applyQuaternion(s.quat).addScaledVector(s.dir, this.def.radius).normalize()
    return { pos: up.clone().multiplyScalar(this.ground(up) + lift), up }
  }
  site(id: string): Site { return this.sites.find((s) => s.id === id)! }

  private put(kind: Prop['kind'], up: V3, half: V3, yaw: number, tint: number, sink = 0.35) {
    const q = frame(up, anyTangent(up)).multiply(new Quaternion().setFromAxisAngle(v3(0, 1, 0), yaw))
    this.props.push({ kind, pos: up.clone().multiplyScalar(this.ground(up) + half.y - sink), quat: q, half, tint })
  }

  private placeProps(rng: () => number) {
    for (const s of this.sites) {
      const at = (x: number, z: number) => this.onSite(s, x, z).up
      if (s.kind === 'pad') this.put('pad', s.dir, v3(6, 0.3, 6), 0, 0.5, 0.45)
      if (s.kind === 'landmark') {
        this.put('plinth', s.dir, v3(4, 5, 4), 0.3, 0.6)
        for (let i = 0; i < 6; i++) this.put('wall', at(Math.cos(i * 1.047) * 13, Math.sin(i * 1.047) * 13), v3(1.4, 2.2, 0.5), -i * 1.047 + 1.57, 0.5)
      }
      if (s.kind === 'arena') {
        // Levels to jump between, towers to swing from, and nowhere that is safe from every side.
        this.put('slab', s.dir, v3(4, 0.75, 4), 0.785, 0.2)
        for (let i = 0; i < 4; i++) {
          const a = i * 1.5708, r = 15.5, t = (n: number) => (i * 0.27 + n) % 1
          this.put('slab', at(Math.cos(a) * r, Math.sin(a) * r), v3(3, 1.45, 2.2), -a + 1.57, t(0.4))
          this.put(i % 2 ? 'tower' : 'crate', at(Math.cos(a + 0.785) * 21, Math.sin(a + 0.785) * 21), i % 2 ? v3(1.6, 4.6, 1.6) : v3(1.2, 1.35, 1.2), -a, t(0.1))
          for (const [b, q, w] of [[0.42, 9.5, 1.9], [0.95, 13, 2.3], [1.2, 24, 2.6], [0.3, 23, 2.1]]) this.put('wall', at(Math.cos(a + b) * q, Math.sin(a + b) * q), v3(w, 0.95, 0.4), -(a + b) + 1.57, t(b))
        }
      }
      if (s.kind === 'camp') {
        this.put('hut', at(-13, -12), v3(4.5, 2.4, 3.4), 0.5, 0.3)
        this.put('hut', at(16, -9), v3(3.4, 2.2, 4.2), -0.3, 0.7)
        this.put('tower', at(3, -20), v3(1.8, 5.5, 1.8), 0.2, 0.5)
        const used: [number, number][] = [[-13, -12], [16, -9], [3, -20]]
        for (let tries = 0, n = 0; n < 14 && tries < 300; tries++) {
          const a = rng() * Math.PI * 2, r = 4 + Math.sqrt(rng()) * (s.radius - 9)
          const x = Math.cos(a) * r, z = Math.sin(a) * r
          if (used.some(([ux, uz]) => Math.hypot(ux - x, uz - z) < (uz < -8 ? 7.5 : 5.2))) continue
          used.push([x, z]); n++
          if (rng() < 0.5) this.put('wall', at(x, z), v3(range(rng, 1.7, 2.8), 0.95, 0.4), rng() * 3.14, rng())
          else this.put('crate', at(x, z), v3(1.1, range(rng, 0.95, 1.4), 1.1), rng() * 3.14, rng())
        }
      }
    }
    // Scatter: enough on every horizon that you can feel your own speed.
    for (let n = 0; n < 900; n++) {
      const d = v3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1)
      const l = d.length()
      if (l > 1 || l < 0.1) continue
      d.divideScalar(l)
      const roll = rng(), size = rng(), yaw = rng() * 6.28, tint = rng()
      if (this.sites.some((s) => Math.acos(Math.min(1, d.dot(s.dir))) * this.def.radius < s.radius + 8)) continue
      if (this.ground(d) < this.def.radius + this.def.sea + 0.6) continue
      if (roll < 0.45) { const r = 0.8 + size ** 3 * 4.5; this.put('rock', d, v3(r, r, r), yaw, tint, r * 0.45) }
      else this.put('tree', d, v3(0.28, 1.8 + size * 1.8, 0.28), yaw, tint)
    }
    // Tall stacks of stone to steer by. They have their own dice, so nothing else moves.
    const dice = makeRng(this.def.seed + '-stacks')
    for (let n = 0; n < 90; n++) {
      const d = v3(dice() * 2 - 1, dice() * 2 - 1, dice() * 2 - 1).normalize(), r = 2.6 + dice() ** 2 * 4.5, h = r * (1.5 + dice() * 1.4), yaw = dice() * 6.28, tint = dice()
      if (this.sites.some((s) => Math.acos(Math.min(1, d.dot(s.dir))) * this.def.radius < s.radius + 26)) continue
      if (this.ground(d) < this.def.radius + this.def.sea + 0.3) continue
      const at = d.clone().multiplyScalar(this.ground(d))
      if (this.props.some((p) => p.pos.distanceTo(at) < r + p.half.x + 4)) continue
      this.put('stack', d, v3(r, h, r), yaw, tint, r * 0.5)
    }
  }
}
