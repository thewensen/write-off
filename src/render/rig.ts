import * as THREE from 'three'
import { clamp, damp, lerp, smooth, v3, type V3 } from '../core/math'
import type { Weigh } from '../art/body'
import { letGo } from './memory'
import { ink } from './surface'

type Any = Float32Array | Uint8Array | Int8Array | Uint16Array | Uint32Array
/** Joins parts into one mesh. Each corner remembers which bones it hangs from: one, or two where cloth bends. `at` moves each part (to where its bone rests). */
export function assemble(parts: [THREE.BufferGeometry, number | Weigh, V3?][]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry(), total = parts.reduce((s, [g]) => s + g.getAttribute('position').count, 0)
  for (const [name, a] of Object.entries(parts[0][0].attributes)) {
    if (parts.some(([g]) => !g.getAttribute(name).array.length)) throw new Error('A part was already handed to the graphics card')
    const all = new ((a.array as Any).constructor as Float32ArrayConstructor)(total * a.itemSize); let at = 0
    for (const [g] of parts) { const b = g.getAttribute(name); all.set(b.array as Float32Array, at); at += b.count * a.itemSize }
    out.setAttribute(name, new THREE.BufferAttribute(all, a.itemSize, a.normalized))
  }
  const bone = new Uint8Array(total * 4), weight = new Uint8Array(total * 4), index: number[] = []; let base = 0
  const P = out.getAttribute('position')
  for (const [g, b, at] of parts) {
    const n = g.getAttribute('position').count, idx = g.getIndex()
    for (let i = 0; i < n; i++) {
      const q = base + i; if (at) P.setXYZ(q, P.getX(q) + at.x, P.getY(q) + at.y, P.getZ(q) + at.z)
      const [x, y, w] = typeof b === 'number' ? [b, 0, 0] : b(P.getX(q), P.getY(q), P.getZ(q)), k = Math.round(w * 255)
      bone[q * 4] = x; weight[q * 4] = 255 - k; if (k) { bone[q * 4 + 1] = y; weight[q * 4 + 1] = k }
    }
    for (let i = 0; i < (idx ? idx.count : n); i++) index.push(base + (idx ? idx.getX(i) : i))
    base += n
  }
  out.setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true))
  out.setIndex(new THREE.BufferAttribute(total > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1))
  return out
}

/** One mesh whose parts move on their own: a whole person is two draw calls (body and outline) instead of one for every limb. */
export class Rig {
  /** Bones live outside the scene, so their matrices stay small and exact however far out the planet is. */
  private base = new THREE.Group()
  readonly mesh: THREE.SkinnedMesh
  readonly bones: THREE.Object3D[]
  /** `rest` is where each bone is in the model as it was built. */
  constructor(geo: THREE.BufferGeometry, material: THREE.Material, parents: number[], rest: V3[], size: number, middle: number) {
    this.bones = parents.map(() => new THREE.Bone())
    parents.forEach((p, i) => (p < 0 ? this.base : this.bones[p]).add(this.bones[i]))
    const still = new THREE.Matrix4(), skeleton = new THREE.Skeleton(this.bones as THREE.Bone[], parents.map((_, i) => new THREE.Matrix4().makeTranslation(-rest[i].x, -rest[i].y, -rest[i].z)))
    this.mesh = ink(new THREE.SkinnedMesh(geo, material))
    for (const m of [this.mesh, this.mesh.children[0] as THREE.SkinnedMesh]) { m.bindMode = THREE.DetachedBindMode; m.bind(skeleton, still); m.boundingSphere = new THREE.Sphere(v3(0, middle, 0), size) }
  }
  /** Another shape on the same bones. */
  wear(geo: THREE.BufferGeometry) { letGo(geo); this.mesh.geometry = geo; (this.mesh.children[0] as THREE.Mesh).geometry = geo }
  /** Call after the bones have been posed. */
  done() { this.base.updateMatrixWorld(true) }
  dispose() { this.mesh.skeleton.dispose() }
}

/** Something that swings back by itself after a knock. */
export class Spring {
  x = 0; v = 0
  constructor(private stiff = 130, private soft = 13) {}
  /** `to` is where it wants to hang: give it something that moves and it follows late, and swings past. */
  tick(dt: number, to = 0) { for (let t = Math.min(dt, 0.1); t > 1e-5; t -= 1 / 90) { const h = Math.min(t, 1 / 90); this.v += (-this.stiff * (this.x - to) - this.soft * this.v) * h; this.x += this.v * h } return this.x }
}

export interface LegBones { thigh: THREE.Object3D; shin: THREE.Object3D; foot: THREE.Object3D }
/** Where a foot is, in the planet's own measure: it stays there while the body moves on. */
interface Foot { at: V3; up: V3; from: V3; swing: number; high: number; roll: number }
export interface Ground { (p: V3, normal: V3): void }
const UP = v3(0, 1, 0), basis = new THREE.Matrix4(), X = v3(), Z = v3(), Yv = v3()
/** Turns a bone so that its -y runs along `down` and its -z leans towards `front`. */
function aim(b: THREE.Object3D, down: V3, front: V3) { Yv.copy(down).negate(); Z.copy(front).negate(); Z.addScaledVector(Yv, -Z.dot(Yv)).normalize(); X.crossVectors(Yv, Z); b.quaternion.setFromRotationMatrix(basis.makeBasis(X, Yv, Z)) }

/**
 * Two legs that plant their feet. A foot on the ground stays exactly where it was put, tilted to the slope under it, while the
 * body travels over it; then it swings ahead to where the body is going. Knees and hips follow from that.
 */
export class Legs {
  private feet: Foot[] = [0, 1].map(() => ({ at: v3(), up: v3(0, 1, 0), from: v3(), swing: 1, high: 0, roll: 0 }))
  private phase = Math.random(); private fresh = true; private air = 0
  /** Height of the hips above the body's own feet, and how far they have moved over the leg that carries. */
  hip: number; shift = 0; roll = 0
  /** Hips turned away from where the chest points, to walk sideways without crossing the feet. Knees drawn up in the air, 0 to 1. */
  yaw = 0; tuck = 0.3
  /** Counts up with every stride, 0 to 1. */
  get beat() { return this.phase }
  constructor(private legs: LegBones[], private d: { thigh: number; shin: number; sole: number; side: number }) { this.hip = d.thigh + d.shin + d.sole }

  /** `inv` turns a direction on the planet into the body's own frame (feet at 0, facing -z). */
  update(pos: V3, up: V3, turn: THREE.Quaternion, inv: THREE.Quaternion, vel: V3, crouch: number, grounded: boolean, land: Ground, dt: number, sag = 0) {
    const { d, feet } = this, flat = v3().copy(vel).addScaledVector(up, -vel.dot(up)), speed = flat.length(), go = smooth(0.35, 1.4, speed), run = smooth(1.5, 6, speed), spot = v3(), n = v3(), full = d.thigh + d.shin + d.sole
    if (speed > 0.5) land(spot.copy(pos), n); else n.copy(up)
    // The stride is cut to fit: short and quick uphill, long on the flat. Feet never slide to make up the difference.
    const climb = speed > 0.5 ? -n.dot(flat) / speed : 0, stride = lerp(1.15, 2.7, run) * (1 - clamp(climb > 0 ? climb * 0.9 : -climb * 0.5, 0, 0.4)), stay = lerp(0.62, 0.4, run) // metres per two steps, and the part of it a foot spends on the ground
    const down = (p: V3, normal: V3) => { land(p, normal); if (p.clone().sub(pos).dot(up) < -0.45) { p.addScaledVector(up, -p.clone().sub(pos).dot(up)); normal.copy(up) } } // standing on a crate, not on the ground below it
    const rest = (i: number, out: V3) => out.set((i ? 1 : -1) * (d.side + 0.045 + crouch * 0.03), 0, i ? 0.13 + crouch * 0.24 : -0.12 - crouch * 0.14).applyAxisAngle(UP, this.yaw).applyQuaternion(turn).add(pos)
    if (this.fresh || feet[0].at.distanceTo(pos) > 2.2) { this.fresh = false; feet.forEach((f, i) => { down(rest(i, f.at), f.up); f.from.copy(f.at); f.swing = 1 }) }
    this.air += ((grounded ? 0 : 1) - this.air) * damp(14, dt)
    if (!grounded && this.air > 0.6) feet.forEach((f, i) => { down(rest(i, f.at), f.up); f.from.copy(f.at); f.swing = 1; f.high = 0 }) // comes down on both feet, right under the body
    if (grounded) this.phase = (this.phase + (speed * dt) / stride) % 1
    const step = (f: Foot, i: number, k: number, to: V3) => { // k: 0 leaves the ground, 1 is back on it
      const e = k * k * (3 - 2 * k); f.at.lerpVectors(f.from, to, e); f.up.lerp(n, 0.3).normalize(); f.high = Math.sin(Math.PI * k) * lerp(0.07, 0.2, run); f.roll = (k < 0.55 ? -Math.sin((k / 0.55) * Math.PI * 0.85) * lerp(0.45, 1.05, run) : smooth(0.55, 0.85, k) * smooth(1.05, 0.9, k) * 0.35) * (i < 2 ? 1 : 0)
    }
    feet.forEach((f, i) => {
      if (go > 0.5) {
        const p = (this.phase + i * 0.5) % 1
        if (p < stay) { if (f.swing < 1) { f.swing = 1; f.high = 0 } const late = smooth(stay * 0.6, stay, p); f.roll = -late * 0.4 * (flat.dot(v3(0, 0, -1).applyQuaternion(turn)) > 0 ? 1 : 0.3) } else {
          if (f.swing >= 1) { f.from.copy(f.at); f.swing = 0 }
          f.swing = clamp((p - stay) / (1 - stay), f.swing, 0.999)
          rest(i, spot).addScaledVector(v3(0, 0, i ? -0.13 : 0.12).applyAxisAngle(UP, this.yaw).applyQuaternion(turn), run) // running, both feet land under the body
          spot.addScaledVector(flat, ((stay * 0.5 + (1 - stay) * (1 - f.swing)) * stride) / speed); down(spot, n); step(f, i, f.swing, spot)
        }
      } else { // standing: only step when a foot has been left behind, and never with both at once
        rest(i, spot); down(spot, n)
        if (f.swing >= 1 && feet[1 - i].swing >= 1 && f.at.distanceTo(spot) > 0.17) { f.swing = 0; f.from.copy(f.at) }
        if (f.swing < 1) { f.swing = Math.min(1, f.swing + dt / 0.26); step(f, i, f.swing, spot) } else { f.high = 0; f.roll += (0 - f.roll) * damp(12, dt) }
      }
    })
    // Hips: as high as both planted legs allow, over the one that carries.
    const local = feet.map((f) => v3().copy(f.at).sub(pos).addScaledVector(up, f.high).applyQuaternion(inv)), carry = feet.map((f) => (f.swing >= 1 ? 1 : 0.15))
    const want = (local[0].x * carry[0] + local[1].x * carry[1]) / (carry[0] + carry[1])
    this.shift += (clamp(want * (go > 0.5 ? 0.45 : 0), -0.08, 0.08) - this.shift) * damp(11, dt)
    let hip = full - 0.025 - crouch * 0.43 - run * 0.05 - sag
    local.forEach((l, i) => { if (feet[i].swing < 1 && go > 0.5) return; const r = Math.hypot(l.x - (i ? 1 : -1) * d.side - this.shift, l.z), L = d.thigh + d.shin - 0.004; hip = Math.min(hip, l.y + d.sole + Math.sqrt(Math.max(0.05, L * L - r * r))) })
    this.hip += (Math.max(0.3, hip) - this.hip) * damp(17, dt)
    this.roll += ((carry[0] - carry[1]) * 0.055 * go - this.roll) * damp(12, dt)
    local.forEach((l, i) => {
      if (this.air > 0.01) l.lerp(v3((i ? 1 : -1) * (0.13 + this.tuck * 0.05), this.hip - full + 0.05 + this.tuck * (0.3 + i * 0.16), i ? 0.2 - this.tuck * 0.1 : -0.12 - this.tuck * 0.2).applyAxisAngle(UP, this.yaw), this.air)
      this.place(i, l, v3().copy(feet[i].up).applyQuaternion(inv).lerp(v3(0, 1, 0), this.air), feet[i].roll * (1 - this.air) - this.air * 0.5, crouch)
    })
  }

  /** Bends one leg so that its sole is at `at`, all in the body's own frame. */
  place(i: number, at: V3, up: V3, roll: number, crouch = 0) {
    const { d } = this, leg = this.legs[i], s = i ? 1 : -1, front = v3(s * 0.22, 0, -1).normalize().applyAxisAngle(UP, this.yaw)
    // Heel off the ground: the foot turns about its toes.
    const flat = v3().copy(front).addScaledVector(up, -front.dot(up)).normalize(), side = v3().crossVectors(flat, up)
    const nose = flat.clone().applyAxisAngle(side, roll), top = up.clone().applyAxisAngle(side, roll), toe = roll < 0 ? 0.13 : -0.05
    const ankle = v3().copy(at).addScaledVector(flat, toe).addScaledVector(nose, -toe).addScaledVector(top, d.sole)
    const hip = v3(s * d.side, 0, 0).applyAxisAngle(UP, this.yaw).add(v3(this.shift, this.hip + s * this.roll * 0.6, 0)), to = v3().subVectors(ankle, hip), len = clamp(to.length(), 0.12, d.thigh + d.shin - 0.003); to.normalize()
    const a = Math.acos(clamp((d.thigh ** 2 + len ** 2 - d.shin ** 2) / (2 * d.thigh * len), -1, 1)), pole = v3(s * (0.16 + crouch * 0.25), 0.25, -1).applyAxisAngle(UP, this.yaw); pole.addScaledVector(to, -pole.dot(to)).normalize()
    const thigh = v3().copy(to).multiplyScalar(Math.cos(a)).addScaledVector(pole, Math.sin(a)), knee = v3().copy(hip).addScaledVector(thigh, d.thigh), end = v3().copy(hip).addScaledVector(to, len), shin = v3().subVectors(end, knee).normalize()
    leg.thigh.position.copy(hip); aim(leg.thigh, thigh, pole); leg.shin.position.copy(knee); aim(leg.shin, shin, pole)
    leg.foot.position.copy(end); aim(leg.foot, top.negate(), nose)
  }
}

/** Shoulder, elbow, wrist and fingertips of one arm, in the chest's own measure. */
export type ArmRest = [V3, V3, V3, V3]
const from = new THREE.Matrix4(), turnTo = (out: THREE.Quaternion, d0: V3, n0: V3, d1: V3, n1: V3) => { from.makeBasis(d0, n0, v3().crossVectors(d0, n0)).transpose(); out.setFromRotationMatrix(basis.makeBasis(d1, n1, v3().crossVectors(d1, n1)).multiply(from)) }
/** One arm that puts its hand where it is told (a grip, an edge, a wall) and works out the elbow. */
export class Arm {
  private d0: V3; private d1: V3; private n: V3; private a: number; private b: number
  /** Which way the elbow points when nothing else is said. */
  readonly pole: V3
  constructor(private bones: THREE.Object3D[], readonly rest: ArmRest) {
    const [S, E, W] = rest; this.a = S.distanceTo(E); this.b = E.distanceTo(W); this.d0 = v3().subVectors(E, S).normalize(); this.d1 = v3().subVectors(W, E).normalize(); this.n = v3().crossVectors(this.d0, this.d1).normalize()
    this.pole = v3().addVectors(S, W).multiplyScalar(-0.5).add(E).normalize()
  }
  /** Bones along three known points. */
  lay(S: V3, E: V3, W: V3, hand?: THREE.Quaternion, loose = 0) {
    const [u, f, h] = this.bones, a = v3().subVectors(E, S).normalize(), b = v3().subVectors(W, E).normalize(), n = v3().crossVectors(a, b)
    if (n.lengthSq() < 1e-4) n.copy(this.n); n.normalize(); const na = n.clone().addScaledVector(a, -n.dot(a)).normalize(), nb = n.addScaledVector(b, -n.dot(b)).normalize()
    u.position.copy(S); turnTo(u.quaternion, this.d0, this.n, a, na); f.position.copy(E); turnTo(f.quaternion, this.d1, this.n, b, nb); h.position.copy(W)
    if (hand) h.quaternion.copy(hand).slerp(f.quaternion, loose); else h.quaternion.copy(f.quaternion)
  }
  reach(at: V3, hand: THREE.Quaternion, loose: number, pole: V3, lift = 0) {
    const S = this.rest[0].clone(); S.y += lift; const to = v3().subVectors(at, S), len = clamp(to.length(), Math.abs(this.a - this.b) + 0.03, this.a + this.b - 0.004); to.normalize()
    const k = Math.acos(clamp((this.a ** 2 + len ** 2 - this.b ** 2) / (2 * this.a * len), -1, 1)), p = pole.clone().addScaledVector(to, -pole.dot(to)).normalize()
    const E = S.clone().addScaledVector(to, this.a * Math.cos(k)).addScaledVector(p, this.a * Math.sin(k)); this.lay(S, E, S.clone().addScaledVector(to, len), hand, loose)
  }
}

const q0 = new THREE.Quaternion()
const turnOf = (q: THREE.Quaternion, out: V3) => { const s = q.w < 0 ? -1 : 1, w = Math.min(1, q.w * s), l = Math.sqrt(Math.max(0, 1 - w * w)); return l < 1e-5 ? out.set(0, 0, 0) : out.set(q.x, q.y, q.z).multiplyScalar((s * 2 * Math.acos(w)) / l) }
const asTurn = (v: V3, out: THREE.Quaternion) => { const l = v.length(); return l < 1e-6 ? out.identity() : out.setFromAxisAngle(v3().copy(v).divideScalar(l), l) }
/**
 * Inertialization: when somebody changes what they do, the new pose takes over at once, and only what was different about the old
 * one (and how fast it was moving) is carried along and dies away. No second pose to work out, and no foot-sliding blend.
 */
export class Inertia {
  private s: { p: V3; q: THREE.Quaternion; vp: V3; vq: V3; dp: V3; dq: V3; ep: V3; eq: V3 }[]
  private t = 9; private ready = false
  constructor(private bones: THREE.Object3D[], private rate = 13) { this.s = bones.map(() => ({ p: v3(), q: new THREE.Quaternion(), vp: v3(), vq: v3(), dp: v3(), dq: v3(), ep: v3(), eq: v3() })) }
  get busy() { return this.t * this.rate < 7 }
  /** Call with the new pose already in the bones. `cut` on the frame the pose jumps. */
  settle(dt: number, cut: boolean) {
    const w = this.rate, old = this.ready
    if (cut && old) { this.t = 0; this.bones.forEach((b, i) => { const s = this.s[i]; s.dp.subVectors(s.p, b.position); turnOf(q0.copy(b.quaternion).invert().premultiply(s.q), s.dq); s.ep.copy(s.vp).clampLength(0, 3); s.eq.copy(s.vq).clampLength(0, 9) }) }
    this.t += dt; const e = Math.exp(-w * this.t), on = this.busy, keep = (x: V3, v: V3) => v3().copy(x).multiplyScalar(1 + w * this.t).addScaledVector(v, this.t).multiplyScalar(e)
    this.bones.forEach((b, i) => {
      const s = this.s[i]; if (on) { b.position.add(keep(s.dp, s.ep)); b.quaternion.premultiply(asTurn(keep(s.dq, s.eq), q0)) }
      if (dt > 1e-4 && old) { s.vp.subVectors(b.position, s.p).divideScalar(dt); turnOf(q0.copy(s.q).invert().premultiply(b.quaternion), s.vq).divideScalar(dt) }
      s.p.copy(b.position); s.q.copy(b.quaternion)
    })
    this.ready = true
  }
}

/** Something solid: how far `p` is from it, and the way out. */
export interface Solid { (p: V3, away: V3): number }
export interface DollBones { torso: THREE.Object3D; hips: THREE.Object3D; head: THREE.Object3D; arms: THREE.Object3D[][]; legs: LegBones[]; gun: THREE.Object3D }
const SIZES = [0.13, 0.1, 0.115, 0.09, 0.09, 0.05, 0.05, 0.05, 0.05, 0.1, 0.1, 0.065, 0.065, 0.075, 0.075, 0.04, 0.03]
/**
 * A body that falls by itself: fifteen weights on rods (and two more for the gun it lets go of), thrown by the shot that did it. For the first moment the muscles still
 * work: knees give but hold, hands go out towards the ground, the chin tucks. Then they let go.
 */
export class Doll {
  readonly p: V3[]; private o: V3[]; private links: [number, number, number, number][]; private t = 0; private left = 0; private grip: number
  constructor(private b: DollBones, private arms: Arm[], vel: V3, private fall: V3) {
    const at = (x: THREE.Object3D) => v3().setFromMatrixPosition(x.matrixWorld), head = at(b.head), up = v3(0, 1, 0).applyQuaternion(b.torso.quaternion), two = (k: number, part: 'thigh' | 'shin' | 'foot') => at(b.legs[k][part])
    this.p = [at(b.hips), head, head.clone().addScaledVector(up, 0.2), at(b.arms[0][0]), at(b.arms[1][0]), at(b.arms[0][1]), at(b.arms[1][1]), at(b.arms[0][2]), at(b.arms[1][2]), two(0, 'thigh'), two(1, 'thigh'), two(0, 'shin'), two(1, 'shin'), two(0, 'foot'), two(1, 'foot'), v3(0, 0, 0.1).applyMatrix4(b.gun.matrixWorld), v3(0, 0, -0.45).applyMatrix4(b.gun.matrixWorld)]
    this.grip = this.p[8].distanceTo(this.p[15])
    this.o = this.p.map((q) => q.clone().addScaledVector(vel, -1 / 60))
    const L = (a: number, c: number, k = 1): [number, number, number, number] => [a, c, this.p[a].distanceTo(this.p[c]), k]
    this.links = [L(0, 1), L(3, 4), L(1, 3), L(1, 4), L(0, 3), L(0, 4), L(9, 10), L(0, 9), L(0, 10), L(1, 9, 0.5), L(1, 10, 0.5), L(3, 10, 0.25), L(4, 9, 0.25), L(1, 2), L(2, 3, 0.15), L(2, 4, 0.15), L(3, 5), L(5, 7), L(4, 6), L(6, 8), L(9, 11), L(11, 13), L(10, 12), L(12, 14), [15, 16, 0.55, 1]]
  }
  /** A knock at `at`, `dir` is its strength and way, metres a second. */
  hit(at: V3, dir: V3) { this.p.forEach((q, i) => this.o[i].addScaledVector(dir, -Math.exp(-((q.distanceTo(at) / 0.34) ** 2)) / 60)) }
  get still() { return this.t > 2.6 }

  step(dt: number, gravity: number, floor: V3, n: V3, solid?: Solid) {
    if (this.still) return
    this.left = Math.min(0.1, this.left + dt); const h = 1 / 60, { p, o } = this, d = v3(), want = v3()
    while (this.left >= h) {
      this.left -= h; this.t += h; const hold = Math.max(0, 1 - this.t / 0.75), firm = this.t < 0.22
      p.forEach((q, i) => { d.subVectors(q, o[i]).multiplyScalar(0.988).clampLength(0, 0.2); o[i].copy(q); q.add(d); q.y -= gravity * h * h })
      if (hold > 0) { // muscles
        const chest = p[1].clone().lerp(p[0], 0.3)
        for (const i of [0, 1]) { want.copy(chest).addScaledVector(this.fall, 0.42); want.y -= 0.2; want.x += (i ? 1 : -1) * 0.2; d.subVectors(want, p[7 + i]).multiplyScalar(0.07 * hold); p[7 + i].add(d); p[1].addScaledVector(d, -0.25) }
        d.subVectors(p[1], p[0]).normalize(); want.copy(p[1]).addScaledVector(d, 0.19).addScaledVector(this.fall, -0.1); d.subVectors(want, p[2]).multiplyScalar(0.12 * hold); p[2].add(d); p[1].addScaledVector(d, -0.3)
        const sit = p[0].clone().sub(p[13].clone().add(p[14]).multiplyScalar(0.5)); if (sit.y < 0.75 && sit.y > 0.2) p[0].y += 0.0022 * hold
      }
      const face = v3().crossVectors(d.subVectors(p[4], p[3]), want.subVectors(p[1], p[0])).normalize() // the way the chest looks: right x up
      face.negate(); const hips = v3().crossVectors(d.subVectors(p[10], p[9]), want).normalize().negate()
      for (let k = 0; k < 7; k++) {
        for (const [a, c, len, stiff] of this.links) { d.subVectors(p[c], p[a]); const l = d.length() || 1e-6; d.multiplyScalar(((l - len) / l) * 0.5 * stiff); p[a].add(d); p[c].sub(d) }
        if (this.t < 0.32) { d.subVectors(p[15], p[8]); const l = d.length() || 1e-6; p[15].addScaledVector(d, ((this.grip - l) / l) * 0.8) } // then the hand opens
        for (const i of [0, 1]) { // knees bend one way, elbows the other, and nothing goes through anything else
          d.addVectors(p[9 + i], p[13 + i]).multiplyScalar(0.5); let e = p[11 + i].clone().sub(d).dot(hips); if (e < 0.035) { p[11 + i].addScaledVector(hips, (0.035 - e) * 0.6); p[13 + i].addScaledVector(hips, -(0.035 - e) * 0.3); p[9 + i].addScaledVector(hips, -(0.035 - e) * 0.3) }
          d.addVectors(p[3 + i], p[7 + i]).multiplyScalar(0.5); e = p[5 + i].clone().sub(d).dot(face); if (e > -0.02) { p[5 + i].addScaledVector(face, -(e + 0.02) * 0.4); p[3 + i].addScaledVector(face, (e + 0.02) * 0.2); p[7 + i].addScaledVector(face, (e + 0.02) * 0.2) }
          for (const [a, c, r] of [[5 + i, 0, 0.24], [7 + i, 0, 0.21], [7 + i, 1, 0.19], [13 + i, 0, 0.42], [11 + i, 1, 0.42]] as const) { d.subVectors(p[a], p[c]); const l = d.length(); if (l < r) { d.multiplyScalar(((r - l) / (l || 1)) * 0.12); p[a].add(d); p[c].sub(d) } }
        }
        d.subVectors(p[12], p[11]); let l = d.length(); if (l < 0.15) { d.multiplyScalar(((0.15 - l) / (l || 1)) * 0.5); p[12].add(d); p[11].sub(d) }
        d.subVectors(p[14], p[13]); l = d.length(); if (l < 0.15) { d.multiplyScalar(((0.15 - l) / (l || 1)) * 0.5); p[14].add(d); p[13].sub(d) }
        d.subVectors(p[2], p[0]); l = d.length(); if (l < 0.5) { d.multiplyScalar(((0.5 - l) / (l || 1)) * 0.25); p[2].add(d); p[0].sub(d) }
        p.forEach((q, i) => { const deep = SIZES[i] - d.subVectors(q, floor).dot(n); if (deep > 0) { q.addScaledVector(n, deep); d.subVectors(q, o[i]); d.addScaledVector(n, -d.dot(n)); q.addScaledVector(d, -(firm && i > 12 ? 0.9 : 0.14)) } })
      }
      if (solid) for (const i of [0, 1, 2, 13, 14]) { const r = solid(p[i], d); if (r < SIZES[i]) { p[i].addScaledVector(d, r > 0 ? SIZES[i] - r : 0.05); o[i].lerp(p[i], 0.5) } }
      p.forEach((q, i) => { const up = d.subVectors(q, o[i]).dot(n); if (up > 0.012 && d.subVectors(q, floor).dot(n) < 0.5) o[i].addScaledVector(n, (up - 0.012) * 0.7) })
      if (this.t > 0.9) { const rest = smooth(0.9, 1.9, this.t); p.forEach((q, i) => { o[i].lerp(q, 0.12 + rest * 0.6); if (rest > 0.2) { d.subVectors(q, o[i]); if (d.length() < 0.006 * rest) q.copy(o[i]) } }) } // settles, and stops for good
    }
  }

  /** Puts the bones where the weights are. */
  pose() {
    const { p, b } = this, up = v3().subVectors(p[1], p[0]).normalize(), set = (q: THREE.Quaternion, r: V3) => { const x = r.addScaledVector(up, -r.dot(up)).normalize(); q.setFromRotationMatrix(basis.makeBasis(x, up, v3().crossVectors(x, up))) }
    set(b.torso.quaternion, v3().subVectors(p[4], p[3])); set(b.hips.quaternion, v3().subVectors(p[10], p[9])); b.hips.position.copy(p[0]); b.torso.position.copy(p[1]).addScaledVector(up, -b.head.position.y)
    const inv = b.torso.quaternion.clone().invert(), local = (i: number) => p[i].clone().sub(b.torso.position).applyQuaternion(inv)
    b.head.quaternion.setFromUnitVectors(UP, local(2).sub(local(1)).normalize())
    this.arms.forEach((a, i) => a.lay(local(3 + i), local(5 + i), local(7 + i)))
    const g0 = local(15), g1 = local(16).sub(g0).normalize(), flat = v3(1, 0, 0).applyQuaternion(b.gun.quaternion); aim(b.gun, flat.cross(g1).normalize(), g1); b.gun.position.copy(g0).addScaledVector(g1, 0.1)
    const front = v3(0, 0, -1).applyQuaternion(b.hips.quaternion)
    b.legs.forEach((g, i) => { const H = p[9 + i], K = p[11 + i], A = p[13 + i], t = v3().subVectors(K, H).normalize(), s = v3().subVectors(A, K).normalize(), toe = front.clone().addScaledVector(s, 0.35).normalize(); g.thigh.position.copy(H); aim(g.thigh, t, front); g.shin.position.copy(K); aim(g.shin, s, front); g.foot.position.copy(A); aim(g.foot, s.clone().addScaledVector(toe, -s.dot(toe)).normalize(), toe) })
  }
}

/** How loud the line being spoken is right now, 0 to 1, for lips that follow a real voice. Below 0 there is none, and the face makes up its own syllables. */
export const voice = { level: -1 }
/** A face that is alive: it blinks, frowns and talks. Each part is a bone; where a head has no such part the bone just moves nothing. */
export class Face {
  private wait = Math.random() * 3; private shut = 0; private open = 0; private frown = 0; private t = Math.random() * 9
  constructor(private b: { jaw: THREE.Object3D; lids: THREE.Object3D; left: THREE.Object3D; right: THREE.Object3D }, private at: { jaw: V3; eye: V3; brow: V3; lift: number }) {}
  /** `anger` and `talk` from 0 to 1; `shock` over 0 screws the eyes shut. */
  update(dt: number, anger: number, talk: number, shock: number, dead = false) {
    this.t += dt; this.wait -= dt; if (this.wait < -0.13) this.wait = 1.4 + Math.random() * 3.6
    const { b, at } = this, shut = dead || shock > 0.3 ? 1 : this.wait < 0 ? 1 : anger * 0.35
    this.shut += (shut - this.shut) * damp(38, dt); this.frown += (anger + shock * 0.8 - this.frown) * damp(9, dt)
    const say = talk * (voice.level >= 0 ? clamp(voice.level * 1.15, 0, 1.1) : 0.12 + 0.98 * Math.abs(Math.sin(this.t * 9.3) * Math.sin(this.t * 5.1 + 1))) // no two syllables alike
    this.open += (Math.max(say, shock * 0.8, dead ? 0.55 : 0) - this.open) * damp(26, dt)
    b.jaw.position.copy(at.jaw); b.jaw.rotation.x = -this.open * 0.3; b.jaw.position.y -= this.open * 0.004
    b.lids.position.copy(at.eye); b.lids.position.y += at.lift * (1 - this.shut); if (!at.lift) b.lids.scale.y = 1.05 - this.shut * 0.9 // a slit in a bucket gets narrow instead
    for (const [o, s] of [[b.left, -1], [b.right, 1]] as const) { o.position.copy(at.brow); o.position.x *= s; o.position.y += talk * 0.003 * Math.sin(this.t * 2.3) - this.frown * 0.005; o.rotation.z = s * this.frown * 0.3 }
  }
}
