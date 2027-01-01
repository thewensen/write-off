import { Quaternion } from 'three'
import { anyTangent, flatten, frame, smooth, v3, type V3 } from '../core/math'
import { makeNoise3, makeRng } from '../core/rng'
import type { PlanetDef } from '../data/planets'
import { LAYOUT, paintOf } from './layouts'
import { fill, type Near, type Road } from './wilds'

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
  kind: 'panel' | 'hull' | 'slab' | 'crate' | 'wall' | 'hut' | 'tower' | 'rock' | 'stack' | 'tree' | 'pad' | 'plinth' | 'mesa' | 'arch' | 'log' | 'dead' | 'pole' | 'hulk' | 'bones' | 'junk' | 'gable' | 'deco'
  /** Centre, relative to the planet's centre. */
  pos: V3
  quat: Quaternion
  /** Half sizes. Rocks and stacks use x as their radius; trees use x as trunk radius and y as half height. */
  half: V3
  tint: number
  /** What a panel really is, or which set of loose details to draw (see art/panels.ts). */
  art?: string
  /** Who built it (see art/builders.ts). */
  style?: string
  /** Stops nobody. */
  soft?: boolean
}
export interface Site { id: string; kind: string; name: string; dir: V3; radius: number; height: number; quat: Quaternion; grunts: number; /** How far it is turned from plain north. */ yaw: number }

/** The hills of a planet before anybody flattened a place to build on: height over its radius in a direction. */
export function relief(def: PlanetDef, noise: (x: number, y: number, z: number) => number, d: V3, fine = 5): number {
  let h = 0, amp = 0.62, k = 2.6
  for (let o = 0; o < fine; o++) { h += amp * noise(d.x * k + 9, d.y * k, d.z * k); amp *= 0.42; k *= 2.15 }
  return Math.max(h * 1.7 * def.bumps, def.sea)
}

/**
 * A small round world. All positions here are relative to its centre.
 * The ground you stand on is the same triangle the renderer draws, so feet and picture can never disagree.
 */
export class Planet {
  readonly center: V3
  readonly heights: Float32Array[] = []
  readonly sites: Site[] = []
  readonly props: Prop[] = []
  readonly roads: Road[]
  /** Where the roads run, as if the ground were flat. */
  readonly track: Near<number>
  /** How thick the air is in the low places. */
  readonly misty: number
  private noise

  constructor(readonly def: PlanetDef) {
    this.center = v3(...def.center)
    const rng = makeRng(def.seed); this.misty = 0.7 + makeRng(def.seed + '-air')() * 1.1
    this.noise = makeNoise3(rng)
    const start = v3(...def.pad).normalize()
    const north = anyTangent(start), east = v3().crossVectors(north, start)
    for (const s of def.sites) {
      const heading = north.clone().multiplyScalar(Math.cos(s.angle)).addScaledVector(east, Math.sin(s.angle))
      const a = s.distance / def.radius
      const dir = start.clone().multiplyScalar(Math.cos(a)).addScaledVector(heading, Math.sin(a)).normalize()
      this.sites.push({ id: s.id, kind: s.kind, name: s.name, dir, radius: s.radius, height: Math.max(this.rawHeight(dir), def.sea + 2), quat: frame(dir, anyTangent(dir)), grunts: s.grunts ?? 0, yaw: 0 })
    }
    // Some places face another one.
    def.sites.forEach((d, i) => {
      const s = this.sites[i], to = d.face && this.sites.find((x) => x.id === d.face)
      if (!to) return
      const north = anyTangent(s.dir), f = flatten(to.dir.clone().sub(s.dir), s.dir).normalize()
      s.quat = frame(s.dir, f); s.yaw = Math.atan2(v3().crossVectors(north, f).dot(s.dir), north.dot(f))
    })
    const d = v3()
    for (let f = 0; f < 6; f++) {
      const h = new Float32Array((GRID + 1) ** 2)
      for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) h[j * (GRID + 1) + i] = this.height(this.gridDir(f, i, j, d))
      this.heights.push(h)
    }
    this.placeProps(rng)
    const { roads, track } = fill(this); this.roads = roads; this.track = track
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

  private rawHeight(d: V3): number { return relief(this.def, this.noise, d) }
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

  private put(kind: Prop['kind'], up: V3, half: V3, yaw = 0, tint = 0, sink = 0.35, art?: string) {
    const q = frame(up, anyTangent(up)).multiply(new Quaternion().setFromAxisAngle(v3(0, 1, 0), yaw))
    this.props.push({ kind, pos: up.clone().multiplyScalar(this.ground(up) + half.y - sink), quat: q, half, tint: paintOf(this.def.style, kind, tint, art), art, soft: kind === 'deco', style: this.def.style })
  }

  private placeProps(rng: () => number) {
    for (const s of this.sites) LAYOUT[s.kind]?.({ s, rng, at: (x, z) => this.onSite(s, x, z).up, put: (k, d, h, yaw = 0, tint, sink, art) => this.put(k, d, h, yaw + s.yaw, tint, sink, art) })
    for (const p of this.def.posts ?? []) this.put('panel', this.onSite(this.site(p.site), p.x, p.z).up, v3((p.w ?? 0.44) / 2, (p.h ?? 4.4) / 2, (p.w ?? 0.44) / 2), 0, p.w ? 11 : 7, 0.1)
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
