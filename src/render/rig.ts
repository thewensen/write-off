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
  tick(dt: number) { for (let t = Math.min(dt, 0.1); t > 1e-5; t -= 1 / 90) { const h = Math.min(t, 1 / 90); this.v += (-this.stiff * this.x - this.soft * this.v) * h; this.x += this.v * h } return this.x }
}

export interface LegBones { thigh: THREE.Object3D; shin: THREE.Object3D; foot: THREE.Object3D }
/** Where a foot is, in the planet's own measure: it stays there while the body moves on. */
interface Foot { at: V3; up: V3; from: V3; swing: number; high: number; roll: number }
export interface Ground { (p: V3, normal: V3): void }
const basis = new THREE.Matrix4(), X = v3(), Z = v3(), Yv = v3()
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
  /** Counts up with every stride, 0 to 1. */
  get beat() { return this.phase }
  constructor(private legs: LegBones[], private d: { thigh: number; shin: number; sole: number; side: number }) { this.hip = d.thigh + d.shin + d.sole }

  /** `inv` turns a direction on the planet into the body's own frame (feet at 0, facing -z). */
  update(pos: V3, up: V3, turn: THREE.Quaternion, inv: THREE.Quaternion, vel: V3, crouch: number, grounded: boolean, land: Ground, dt: number, sag = 0) {
    const { d, feet } = this, flat = v3().copy(vel).addScaledVector(up, -vel.dot(up)), speed = flat.length(), go = smooth(0.35, 1.4, speed), run = smooth(1.5, 6, speed), spot = v3(), n = v3(), full = d.thigh + d.shin + d.sole
    const stride = lerp(1.15, 2.7, run), stay = lerp(0.62, 0.4, run) // metres per two steps, and the part of it a foot spends on the ground
    const down = (p: V3, normal: V3) => { land(p, normal); if (p.clone().sub(pos).dot(up) < -0.45) { p.addScaledVector(up, -p.clone().sub(pos).dot(up)); normal.copy(up) } } // standing on a crate, not on the ground below it
    const rest = (i: number, out: V3) => out.set((i ? 1 : -1) * (d.side + 0.045 + crouch * 0.03), 0, i ? 0.13 + crouch * 0.24 : -0.12 - crouch * 0.14).applyQuaternion(turn).add(pos)
    if (this.fresh || feet[0].at.distanceTo(pos) > 2.2) { this.fresh = false; feet.forEach((f, i) => { down(rest(i, f.at), f.up); f.from.copy(f.at); f.swing = 1 }) }
    this.air += ((grounded ? 0 : 1) - this.air) * damp(14, dt)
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
          rest(i, spot).addScaledVector(v3(0, 0, i ? -0.13 : 0.12).applyQuaternion(turn), run) // running, both feet land under the body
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
      if (this.air > 0.01) l.lerp(v3((i ? 1 : -1) * 0.13, this.hip - full + 0.16 + i * 0.16, i ? 0.24 : -0.16), this.air)
      this.place(i, l, v3().copy(feet[i].up).applyQuaternion(inv).lerp(v3(0, 1, 0), this.air), feet[i].roll * (1 - this.air) - this.air * 0.5, crouch)
    })
  }

  /** Bends one leg so that its sole is at `at`, all in the body's own frame. */
  place(i: number, at: V3, up: V3, roll: number, crouch = 0) {
    const { d } = this, leg = this.legs[i], s = i ? 1 : -1, front = v3(s * 0.22, 0, -1).normalize()
    // Heel off the ground: the foot turns about its toes.
    const flat = v3().copy(front).addScaledVector(up, -front.dot(up)).normalize(), side = v3().crossVectors(flat, up)
    const nose = flat.clone().applyAxisAngle(side, roll), top = up.clone().applyAxisAngle(side, roll), toe = roll < 0 ? 0.13 : -0.05
    const ankle = v3().copy(at).addScaledVector(flat, toe).addScaledVector(nose, -toe).addScaledVector(top, d.sole)
    const hip = v3(s * d.side + this.shift, this.hip + s * this.roll * 0.6, 0), to = v3().subVectors(ankle, hip), len = clamp(to.length(), 0.12, d.thigh + d.shin - 0.003); to.normalize()
    const a = Math.acos(clamp((d.thigh ** 2 + len ** 2 - d.shin ** 2) / (2 * d.thigh * len), -1, 1)), pole = v3(s * (0.16 + crouch * 0.25), 0.25, -1); pole.addScaledVector(to, -pole.dot(to)).normalize()
    const thigh = v3().copy(to).multiplyScalar(Math.cos(a)).addScaledVector(pole, Math.sin(a)), knee = v3().copy(hip).addScaledVector(thigh, d.thigh), end = v3().copy(hip).addScaledVector(to, len), shin = v3().subVectors(end, knee).normalize()
    leg.thigh.position.copy(hip); aim(leg.thigh, thigh, pole); leg.shin.position.copy(knee); aim(leg.shin, shin, pole)
    leg.foot.position.copy(end); aim(leg.foot, top.negate(), nose)
  }
}

/** A face that is alive: it blinks, frowns and talks. Each part is a bone; where a head has no such part the bone just moves nothing. */
export class Face {
  private wait = Math.random() * 3; private shut = 0; private open = 0; private frown = 0; private t = Math.random() * 9
  constructor(private b: { jaw: THREE.Object3D; lids: THREE.Object3D; left: THREE.Object3D; right: THREE.Object3D }, private at: { jaw: V3; eye: V3; brow: V3; lift: number }) {}
  /** `anger` and `talk` from 0 to 1; `shock` over 0 screws the eyes shut. */
  update(dt: number, anger: number, talk: number, shock: number, dead = false) {
    this.t += dt; this.wait -= dt; if (this.wait < -0.13) this.wait = 1.4 + Math.random() * 3.6
    const { b, at } = this, shut = dead || shock > 0.3 ? 1 : this.wait < 0 ? 1 : anger * 0.35
    this.shut += (shut - this.shut) * damp(38, dt); this.frown += (anger + shock * 0.8 - this.frown) * damp(9, dt)
    const say = talk * (0.35 + 0.75 * Math.abs(Math.sin(this.t * 9.3) * Math.sin(this.t * 5.1 + 1))) // no two syllables alike
    this.open += (Math.max(say, shock * 0.8, dead ? 0.55 : 0) - this.open) * damp(26, dt)
    b.jaw.position.copy(at.jaw); b.jaw.rotation.x = -this.open * 0.32
    b.lids.position.copy(at.eye); b.lids.position.y += at.lift * (1 - this.shut); if (!at.lift) b.lids.scale.y = 1.05 - this.shut * 0.9 // a slit in a bucket gets narrow instead
    for (const [o, s] of [[b.left, -1], [b.right, 1]] as const) { o.position.copy(at.brow); o.position.x *= s; o.position.y += talk * 0.003 * Math.sin(this.t * 2.3) - this.frown * 0.005; o.rotation.z = s * this.frown * 0.3 }
  }
}
