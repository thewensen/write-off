import * as THREE from 'three'
import { B, FACE, JOINTS, PARENTS, rest, type Body } from '../art/body'
import { buildPerson } from '../art/crew'
import { buildArm, buildDoor, buildGrunt, buildPlate, CREWS, FACES, HELD } from '../art/grunt'
import { clamp, damp, flatten, smooth, v3, type V3 } from '../core/math'
import type { FoeId } from '../data/tuning'
import type { Grunt } from '../sim/grunt'
import type { FoeView } from './foes'
import { Kit } from '../art/kit'
import { Arm, assemble, Doll, Face, Inertia, Legs, Rig, Spring, type ArmRest, type Ground, type Solid } from './rig'
import { ink, inked } from './surface'

/** Shapes that are built the first time they are needed. */
const shelf = new Map<string, THREE.BufferGeometry>()
export const shape = (k: string, make: () => THREE.BufferGeometry) => { if (!shelf.has(k)) shelf.set(k, make()); return shelf.get(k)! }
const crewOf = (n: number) => CREWS[n % CREWS.length]
export const arm = (sort: number, crew: number) => shape(`arm-${sort}-${crew}`, () => buildArm(sort, crewOf(crew)))
export const door = (crew: number) => shape(`door-${crew}`, () => buildDoor(crewOf(crew))), plate = (crew: number) => shape(`plate-${crew}`, () => buildPlate(crewOf(crew)))

/** Which body each kind of enemy has. The outline says what it does. */
export const SORT: Partial<Record<FoeId, number>> = { doorman: 0, rusher: 1, longshot: 2 }
const SIZE = { thigh: JOINTS.knee, shin: JOINTS.ankle, sole: JOINTS.hip - JOINTS.knee - JOINTS.ankle, side: JOINTS.side }
const GUN = v3(HELD[0], HELD[1] + JOINTS.waist, HELD[2]), CHEST = v3(0, JOINTS.waist + 0.26, -0.165)
const necks = new Map<string, number>(), joints = new Map<string, Body['arms']>()
/** A body for close up and a light one for further off. Both are made the first time anybody comes that near. */
const keep = (k: string, far: boolean, make: () => Body, more: () => [THREE.BufferGeometry, number, V3][] = () => []) => shape(far ? k + '-far' : k, () => { Kit.far = far; try { const b = make(); necks.set(k, b.neck); joints.set(k, b.arms); return assemble([...b.parts, ...more()]) } finally { Kit.far = false } })
/** The whole of one gang member, gun and breastplate too, as one shape. `who` is one of the three people who do that job. */
export const bodyOf = (sort: number, crew: number, who = 0, far = true) => keep(`body-${sort}-${crew}-${who}`, far, () => buildGrunt(sort, crewOf(crew), who), () => [[buildArm(sort, crewOf(crew)), B.gun, GUN], [buildPlate(crewOf(crew)), B.plate, CHEST]])
/** Distance at which somebody gets the light body, metres. Set by the picture quality. */
export const near = { at: 13, /** A scope brings everybody closer. */ zoom: 1 }
/** Close or far, with a little slack so nobody flickers between the two. */
const closer = (now: boolean, d: number) => d / near.zoom < near.at * (now ? 1.15 : 1)
/** Bodies for close up that will be needed on a planet, one job each, for a quiet moment. */
export const chores = (crew: number) => [0, 1, 2].flatMap((w) => [0, 1, 2].map((s) => () => void bodyOf(s, crew, w, false)))
/** The gun and the plate move from where they are held. */
const where = (neck: number, arms: Body['arms']) => { const r = rest(neck, arms); r[B.gun] = GUN; r[B.plate] = CHEST; return r }
const legsOf = (b: THREE.Object3D[]) => new Legs(B.legs.map(([t, s, f]) => ({ thigh: b[t], shin: b[s], foot: b[f] })), SIZE)
const armsOf = (b: THREE.Object3D[], j: Body['arms']) => B.arms.map((n, i) => new Arm(n.map((k) => b[k]), j[i].map((q) => v3(q[0], q[1] - JOINTS.waist, q[2])) as ArmRest))
const ONE = v3(1, 1, 1), M = new THREE.Matrix4(), N = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion()
/** What a body drags along, always a moment late: the pack on its straps, what hangs from the belt, the tails of a coat. */
class Loose {
  private pack = new Spring(150, 11); private roll = new Spring(140, 10); private hang = new Spring(70, 5); private side = new Spring(70, 5); private tail = new Spring(60, 8); private sway = new Spring(50, 6)
  constructor(private b: THREE.Object3D[]) { b[B.pack].position.set(0, 0.38, 0.1); b[B.hang].position.set(0, JOINTS.waist - 0.05 - JOINTS.hip, 0); b[B.tail].position.set(0, JOINTS.waist - JOINTS.hip, 0.02) }
  /** `push` is how the body speeds up, `run` how it moves, `rise` how fast it goes up, all in its own frame. */
  tick(dt: number, push: V3, run: V3, turn: number, rise: number, beat: number, go: number) {
    const { b } = this, step = Math.sin(beat * 12.57) * go, back = Math.max(...B.legs.map(([t]) => v3(0, -1, 0).applyQuaternion(b[t].quaternion).z))
    b[B.pack].rotation.set(clamp(this.pack.tick(dt, push.z * -0.006 - rise * 0.03 + step * 0.07), -0.3, 0.25), 0, clamp(this.roll.tick(dt, push.x * 0.006 + Math.sin(beat * 6.283 - 0.9) * 0.06 * go), -0.2, 0.2))
    b[B.hang].rotation.set(clamp(this.hang.tick(dt, push.z * 0.012 + run.z * -0.1 + step * 0.2 - rise * 0.05), -0.55, 0.35), 0, clamp(this.side.tick(dt, push.x * 0.012 + Math.sin(beat * 6.283 - 0.6) * 0.16 * go), -0.4, 0.4))
    b[B.tail].rotation.set(-clamp(Math.max(this.tail.tick(dt, clamp(-run.z, -0.1, 1.2) * 0.5 + push.z * -0.01 - rise * 0.12 + step * 0.1), Math.asin(clamp(back, 0, 1)) * 0.95), -0.05, 1.25), 0, clamp(this.sway.tick(dt, -run.x * 0.25 - turn * 0.06 + Math.sin(beat * 6.283 - 0.8) * 0.1 * go), -0.4, 0.4))
  }
}
const faceOf = (b: THREE.Object3D[], lift: number = FACE.lift) => new Face({ jaw: b[B.jaw], lids: b[B.lids], left: b[B.left], right: b[B.right] }, { jaw: v3(...FACE.jaw), eye: v3(...FACE.eye), brow: v3(...FACE.brow), lift })

const turned = new THREE.Matrix4()
export class GruntView implements FoeView {
  owed = 0
  readonly root = new THREE.Group()
  private skin = inked({ uFill: { value: 3.0 }, uFoe: { value: 1 } })
  private rig: Rig; private legs: Legs; private face: Face; private arms: Arm[]; private loose: Loose
  private glow: THREE.Mesh; private door: THREE.Mesh | null = null
  private make: (far: boolean) => THREE.BufferGeometry; private close = false
  /** Set to 1 when it fires. */
  kick = 0
  private age = Math.random() * 9; private swing = 0; private pop = 0; private shout = 0
  /** Knocks: the body bends back, sideways and round, the head snaps, the knees give. */
  private bend = new Spring(); private tip = new Spring(); private twist = new Spring(110, 11); private snap = new Spring(210, 17); private sag = new Spring(120, 15)
  /** The shot travels: gun, then shoulder, then chest, then hips, each a little later and wider than the one before. The same for getting ready to shoot, the other way round: hips first. */
  private link = [0, 0, 0]; private ready = [0, 0, 0]
  private last = v3(); private push = v3(); private veer = 0; private rise = 0; private yaw = 0; private flop = [1, 1]
  /** The way it was knocked, for when it falls. In its own frame. */
  private fall = v3(0, 0, 1); private blows: [V3, V3][] = []
  /** Where each hand should be, and how the gun is held, in the chest's measure. These are what gets carried over when the pose changes. */
  private hands = [new THREE.Object3D(), new THREE.Object3D()]; private ease: Inertia; private rises: Inertia; private doing = ''
  private doll: Doll | null = null; private down = 0
  constructor(kind: FoeId, crew: number, private land: Ground, who = 0, private solid?: Solid) {
    const sort = SORT[kind]!, body = bodyOf(sort, crew, who % FACES), j = joints.get(`body-${sort}-${crew}-${who % FACES}`)!; this.make = (far) => bodyOf(sort, crew, who % FACES, far)
    this.rig = new Rig(body, this.skin, PARENTS, where(JOINTS.waist + JOINTS.neck, j), 1.9, 0.95); this.legs = legsOf(this.rig.bones); this.face = faceOf(this.rig.bones, sort === 0 ? 0 : FACE.lift)
    this.glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.15), new THREE.MeshBasicMaterial({ color: 0xffa21f }))
    this.root.add(this.rig.mesh, this.glow)
    if (kind === 'doorman') { this.door = ink(new THREE.Mesh(door(crew), this.skin)); this.root.add(this.door) }
    const b = this.rig.bones; b[B.head].position.y = JOINTS.neck; b[B.gun].position.set(...HELD); b[B.plate].position.set(0, 0.26, -0.165)
    this.arms = armsOf(b, j); this.loose = new Loose(b); this.ease = new Inertia([b[B.torso], b[B.head], b[B.hips], b[B.gun], ...this.hands]); this.rises = new Inertia(b.filter((_, i) => i !== B.jaw && i !== B.lids && i !== B.left && i !== B.right), 8)
  }
  dispose() { this.rig.dispose(); this.skin.dispose() }

  /** Something struck it at `at`, moving along `dir`. Both in the world. */
  struck(at: V3, dir: V3, hard: number) {
    const inv = this.root.quaternion.clone().invert(), d = v3().copy(dir).applyQuaternion(inv), p = v3().copy(at).sub(this.root.position).applyQuaternion(inv), k = clamp(hard, 0.35, 1.6)
    this.fall.set(d.x, 0, d.z); if (this.fall.lengthSq() < 0.01) this.fall.set(0, 0, 1); this.fall.normalize()
    this.blows.push([p, d.clone().multiplyScalar(3.4 * k)]); if (this.blows.length > 3) this.blows.shift()
    const high = smooth(0.7, 1.35, p.y)
    this.bend.v += d.z * 8 * k * high; this.tip.v -= d.x * 8 * k * high; this.twist.v -= clamp(p.x, -0.25, 0.25) * d.z * 26 * k - d.x * p.z * 8 * k
    if (p.y > 1.42) this.snap.v += 13 * k * (d.z >= 0 ? 1 : -1)
    this.sag.v += (1.3 + 2.4 * (1 - high)) * k; this.shout = 0.35
  }

  update(g: Grunt, center: V3, pos: V3, dt: number, eye?: V3) {
    this.root.visible = g.gone < GONE && g.arrive <= 0
    if (!this.root.visible) return
    if (eye) { const c = closer(this.close, eye.distanceTo(pos)); if (c !== this.close) { this.close = c; this.rig.wear(this.make(!c)) } }
    this.age += dt; this.shout = Math.max(0, this.shout - dt)
    if (!g.alive) { this.lie(g, center, pos, dt); return }
    const { bones: b } = this.rig, { torso, head, gun, plate: chest, hips } = { torso: b[B.torso], head: b[B.head], gun: b[B.gun], plate: b[B.plate], hips: b[B.hips] }, woke = !!this.doll
    this.doll = null; this.down = 0; if (this.blows.length && g.flinch < 0.1) this.blows.length = 0
    this.root.position.copy(pos).add(center)
    const back = v3().copy(g.facing).negate(), x = v3().crossVectors(g.up, back)
    this.root.quaternion.setFromRotationMatrix(turned.makeBasis(x, g.up, back))
    const turn = this.root.quaternion.clone(), inv = turn.clone().invert(), vel = flatten(g.vel.clone(), g.up), speed = vel.length(), go = clamp(speed / 4.5, 0, 1), sprint = smooth(3.8, 6.2, speed), leap = g.jump
    this.kick *= Math.exp(-13 * dt)
    // Leaning: into the push when it sets off, back when it stops, and into turns.
    if (dt > 0) {
      const a = v3().subVectors(vel, this.last).divideScalar(dt).clampLength(0, 26).applyQuaternion(inv), yaw = Math.atan2(g.facing.dot(v3(1, 0, 0).applyQuaternion(this.prev)), g.facing.dot(v3(0, 0, -1).applyQuaternion(this.prev)))
      this.push.lerp(a, damp(7, dt)); this.veer += (clamp(yaw / dt, -5, 5) - this.veer) * damp(8, dt); this.last.copy(vel); this.prev.copy(turn); this.rise += (g.vel.dot(g.up) * (g.grounded ? 0 : 1) - this.rise) * damp(14, dt)
      const L = this.link, R = this.ready, aim = g.mood === 'shoot' ? 1 : 0; L[0] += (this.kick - L[0]) * damp(34, dt); L[1] += (L[0] - L[1]) * damp(20, dt); L[2] += (L[1] - L[2]) * damp(13, dt); R[0] += (aim - R[0]) * damp(16, dt); R[1] += (R[0] - R[1]) * damp(15, dt); R[2] += (R[1] - R[2]) * damp(14, dt)
    }
    // A jump: down and back before it, drawn up at the top, and down again when it lands.
    const gather = leap && leap.t < 0 ? smooth(-0.17, -0.03, leap.t) : 0, air = leap && leap.t >= 0 ? clamp(leap.t / leap.time, 0, 1) : -1, tuck = air < 0 ? 0 : smooth(0.02, 0.32, air) * smooth(1, 0.72, air), heavy = g.landed ** 1.5
    const c = clamp(0.13 + g.crouch * 0.87 + gather * 0.62 + heavy * 0.55 + this.ready[0] * 0.09 * (1 - g.crouch), 0, 1.05)
    const run = vel.clone().applyQuaternion(inv).multiplyScalar(1 / 4.5).clampLength(0, 1.35)
    const bend = this.bend.tick(dt), tip = this.tip.tick(dt), twist = this.twist.tick(dt), snap = this.snap.tick(dt), sag = clamp(this.sag.tick(dt), 0, 0.3)
    const breath = Math.sin(this.age * 2.2), L = this.legs, sway = Math.sin(this.age * 0.55) * (1 - go) * (1 - c)
    // Hips go where the feet go; the chest stays on you.
    let way = speed > 0.7 ? Math.atan2(-run.x, -run.z) : 0; if (Math.abs(way) > 1.75) way -= Math.sign(way) * Math.PI
    this.yaw += (clamp(way, -0.8, 0.8) * smooth(0.5, 1.6, speed) - this.veer * 0.06 - this.yaw) * damp(9, dt); L.yaw = this.yaw; L.tuck = Math.max(0.15, tuck)
    L.update(pos, g.up, turn, inv, vel, Math.min(1, c), g.grounded, this.land, dt, sag + this.link[2] * 0.02)
    const pump = Math.sin(L.beat * 6.283) * go, bounce = Math.abs(Math.sin(L.beat * 6.283 + 0.6)) * (0.035 + sprint * 0.02) * go
    const wild = g.mood === 'scramble' ? 1 : 0, calm = 1 - this.ready[1], carry = Math.max(sprint * calm, air >= 0 ? 1 : 0), pitch = eye && g.awake ? clamp(Math.atan2(v3().subVectors(eye, pos).dot(g.up) - 1.45, Math.max(2, flatten(v3().subVectors(eye, pos), g.up).length())), -0.5, 0.6) : 0
    // Hips against shoulders: one turns left as the other turns right.
    hips.position.set(L.shift, L.hip, 0); hips.rotation.set(run.z * 0.08 - gather * 0.1, this.yaw * 0.9 - pump * (0.16 + sprint * 0.08) - this.link[2] * 0.05, L.roll * 1.4 + Math.cos(L.beat * 6.283) * 0.04 * go)
    torso.position.set(L.shift * 0.8 + sway * 0.02, L.hip + 0.07 + bounce + breath * 0.004, this.link[2] * 0.02)
    torso.rotation.set(-0.12 + run.z * (0.15 + sprint * 0.1) - c * 0.3 - gather * 0.25 - heavy * 0.2 + clamp(this.push.z * 0.014, -0.22, 0.22) + bend + this.link[1] * 0.13 + breath * 0.008 - tuck * 0.22 + clamp(this.rise * -0.02, -0.1, 0.1),
      -0.32 * (1 - carry * 0.7) + pump * (0.15 + sprint * 0.1) + twist + this.link[1] * 0.09 - this.ready[1] * (1 - this.ready[2]) * 0.3 + this.yaw * 0.2 * (1 - this.ready[1]), clamp(-this.push.x * 0.012, -0.18, 0.18) - run.x * 0.07 + this.veer * 0.035 * go - L.roll + tip - sway * 0.03)
    // The head keeps level, gets there first in a turn, and looks where it wants to, whatever the body does.
    head.rotation.set(-torso.rotation.x * 0.75 + pitch * 0.5 + snap + Math.sin(this.age * 0.9) * 0.02, -torso.rotation.y + this.veer * 0.07 - twist * 0.1 + Math.sin(this.age * 0.7) * 0.22 * (g.awake ? 0.25 : 1.6) + Math.sin(this.age * 0.31) * 0.2 * (g.awake ? 0 : 1), -torso.rotation.z * 0.7 + Math.sin(this.age * 1.3) * 0.03)
    head.position.z = -0.028
    if (wild) { torso.rotation.z += Math.sin(this.age * 17) * 0.12; torso.rotation.x -= 0.14; head.rotation.y += Math.sin(this.age * 13) * 0.4 }

    // The gun points at you although the chest sways: it is turned back by what the chest does. At a run it comes up across the chest.
    const level = torso.quaternion.clone().invert().multiply(Q.setFromEuler(E.set(pitch * 0.8, 0, 0))); E.set(-0.5 + pump * 0.06, 0.62 + pump * 0.1, 0.2)
    gun.quaternion.copy(level).slerp(Q.setFromEuler(E.set(-0.08, 0.32, 0)), 0.25 + 0.45 * calm); gun.quaternion.slerp(Q.setFromEuler(E.set(0.5 + pump * 0.07, 0.75 + pump * 0.1, 0.25)), carry * 0.85); gun.rotateX(this.kick * 0.16 - calm * 0.16 * (1 - carry) + breath * 0.01)
    gun.position.set(HELD[0] - carry * 0.04, HELD[1] + this.ready[2] * 0.045 - calm * 0.03 + carry * 0.02 + Math.abs(pump) * -0.012, HELD[2] + this.kick * 0.05 + this.link[0] * 0.02 + carry * 0.035)
    if (wild) { gun.position.set(0.2, 0.5 + Math.sin(this.age * 16) * 0.05, -0.3); gun.quaternion.setFromEuler(E.set(0.9 + Math.sin(this.age * 13) * 0.25, 0.1, -0.2)) } // waves it about in one hand
    gun.scale.setScalar(g.armed ? 1 : 0); chest.scale.setScalar(g.plate ? 1 : 0)
    // Hands on the gun, wherever that is; empty hands swing, wave, or reach for what is being climbed.
    const hold = M.compose(gun.position, gun.quaternion, ONE).multiply(N.makeTranslation(-HELD[0], -HELD[1], -HELD[2])), pole = [0, 1].map((i) => this.arms[i].pole.clone())
    this.hands.forEach((h, i) => {
      const s = i ? 1 : -1, W = this.arms[i].rest[2], empty = !g.armed || (wild && !i)
      let free = 1
      if (wild && empty) { h.position.set(s * (0.27 + Math.sin(this.age * 15 + i) * 0.08), 0.74 + Math.sin(this.age * 19 + i * 2.1) * 0.1, -0.16 + Math.cos(this.age * 17 + i) * 0.1); pole[i].set(s, 0.05, -0.1) }
      else if (empty) { const f = pump * s * (0.24 + sprint * 0.12); h.position.set(s * (0.2 - Math.max(0, -f) * 0.2 + tuck * 0.14), 0.06 + Math.max(0, -f) * 0.5 + sprint * 0.05 + tuck * 0.2 - gather * 0.06, -0.13 + f + gather * 0.35); pole[i].set(s * 0.5, -0.5, 0.8) }
      else { h.position.copy(W).applyMatrix4(hold); free = 0 }
      if (empty) h.quaternion.identity(); else h.quaternion.copy(gun.quaternion)
      // The left hand lets go of the gun: to hold the door, or to take the edge it goes over. It lies flat on whatever is there.
      let at: V3 | null = null, k = 0
      if (!i && this.door && g.door && !wild) { at = v3(-0.14 - this.swing * 0.35, 1.12 - c * 0.12, -0.62 + this.swing * 0.3); k = 1 }
      if (!i && leap?.hand && air > 0) { at = leap.hand.clone().sub(pos).applyQuaternion(inv); k = smooth(0, 0.1, air) * smooth(0.6, 0.42, air) }
      if (at && k > 0) { const q = torso.quaternion.clone().invert(); at.y += leap?.hand ? 0.035 : 0; h.position.lerp(at.sub(torso.position).applyQuaternion(q), k); if (leap?.hand) h.quaternion.slerp(q.multiply(Q.setFromEuler(E.set(-0.2, 0, 1.5))), k); free = Math.max(free, 0) * (1 - k); pole[i].lerp(v3(-1, 0.1, 0.3), k).normalize() }
      this.flop[i] += (free - this.flop[i]) * damp(14, dt)
    })
    // A new thing to do: the new pose takes over, and what was left of the old one dies away.
    const doing = `${g.mood === 'shoot' ? 'aim' : wild ? 'panic' : g.crouch > 0.5 ? 'low' : 'go'}${g.armed ? '' : '-'}${leap ? (air >= 0 ? 'air' : 'set') : ''}${g.door ? 'd' : ''}`
    this.ease.settle(dt, doing !== this.doing); this.doing = doing
    this.arms.forEach((a, i) => a.reach(this.hands[i].position, this.hands[i].quaternion, this.flop[i], pole[i], tuck * 0.02 + (wild ? 0.03 : 0) + (i ? 1 : -1) * 0.008 * pump))
    this.loose.tick(dt, this.push, run, this.veer, this.rise, L.beat, go)
    if (woke || this.rises.busy) this.rises.settle(dt, woke); // got up again

    this.pop = Math.min(1, this.pop + dt * 4)
    if (this.door) {
      this.swing += ((g.open ? 1 : 0) - this.swing) * damp(16, dt); this.door.visible = g.door
      this.door.position.set(-0.12 - this.swing * 0.5, 0.94 - c * 0.12 + bounce, -0.7 + this.swing * 0.35 + bend * 0.5); this.door.rotation.set(bend * 0.5, this.swing * 1.25 + twist * 0.4, -0.03 + tip * 0.5)
    }
    const barks = g.awake && Math.sin(this.age * 0.83) > 0.35 ? 0.8 : 0
    this.face.update(dt, g.awake ? (g.windup > 0 ? 1 : 0.65) : 0, this.shout > 0 || wild || tuck > 0.3 ? 1 : barks, clamp(g.flinch, 0, 1))
    this.skin.userData.own.uFlash.value = g.flinch > 0.55 ? 0.9 : 0
    this.root.scale.setScalar(0.4 + 0.6 * smooth(0, 1, this.pop))
    this.glow.visible = g.windup > 0
    if (this.glow.visible) { this.glow.position.set(0, 0.018, -0.48).applyQuaternion(gun.quaternion).add(gun.position).applyQuaternion(torso.quaternion).add(torso.position); this.glow.scale.setScalar(1.8 - g.windup * 2); this.glow.rotation.z = this.age * 9 }
    this.rig.done()
  }
  private prev = new THREE.Quaternion()

  /** Dead: nobody poses it any more. It starts from exactly how it stood, at the speed it had, and falls. */
  private lie(g: Grunt, center: V3, pos: V3, dt: number) {
    const b = this.rig.bones, inv = this.root.quaternion.clone().invert(), fresh = !this.doll
    if (fresh) {
      this.root.scale.setScalar(1); this.glow.visible = false; this.root.position.copy(pos).add(center); this.skin.userData.own.uFlash.value = 0; b[B.pack].rotation.set(0, 0, 0)
      if (!this.ready || this.pop === 0) { // never seen standing: starts on its feet
        const q = v3().copy(g.facing).negate(); this.root.quaternion.setFromRotationMatrix(turned.makeBasis(v3().crossVectors(g.up, q), g.up, q)); inv.copy(this.root.quaternion).invert(); this.pop = 1
        this.legs.update(pos, g.up, this.root.quaternion, inv, v3(), 0.1, true, this.land, 0.1); b[B.torso].position.set(0, this.legs.hip + 0.07, 0); b[B.hips].position.set(0, this.legs.hip, 0); this.arms.forEach((a) => a.lay(a.rest[0], a.rest[1], a.rest[2])); this.rig.done()
      }
      this.doll = new Doll({ torso: b[B.torso], hips: b[B.hips], head: b[B.head], arms: B.arms.map((a) => a.map((i) => b[i])), legs: B.legs.map(([t, s, f]) => ({ thigh: b[t], shin: b[s], foot: b[f] })), gun: b[B.gun] }, this.arms, g.vel.clone().applyQuaternion(inv).clampLength(0, 9), this.fall)
      if (!this.blows.length) this.blows.push([v3(0, 1.3, 0), this.fall.clone().multiplyScalar(2.4)])
    }
    const doll = this.doll!; for (const [p, d] of this.blows) doll.hit(p, d); this.blows.length = 0; this.down += dt
    if (!doll.still) {
      const base = v3().subVectors(this.root.position, center), out = (q: V3) => q.applyQuaternion(this.root.quaternion).add(base), n = v3(), floor = out(doll.p[0].clone()); this.land(floor, n)
      doll.step(dt, 13, floor.sub(base).applyQuaternion(inv), n.applyQuaternion(inv), this.solid && ((q, away) => { const d = this.solid!(out(q.clone()), away); away.applyQuaternion(inv); return d }))
      doll.pose(); b[B.pack].rotation.x *= 0.9; b[B.tail].rotation.x *= 0.9; b[B.hang].rotation.x *= 0.9
    }
    if (g.waits > 0 && g.waits < 1.3) b[B.torso].rotateY(Math.sin(this.age * 40) * 0.05) // it is remembering itself
    if (this.door?.visible) { const k = clamp(this.down / 0.5, 0, 1) ** 2; this.door.rotation.set(-1.5 * k, this.swing * 1.25 * (1 - k), 0.1 * k); this.door.position.y = 0.94 - 0.86 * k; this.door.position.z = Math.min(this.door.position.z, -0.7 - 0.5 * k) }
    const sink = smooth(GONE - 0.9, GONE, g.gone); this.rig.mesh.position.y = -sink * 0.5; if (this.door) this.door.position.y -= sink * 0.02
    this.face.update(dt, 0, 0, 0, true); this.rises.settle(dt, false); this.rig.done()
  }
}
/** Seconds a body stays. */
const GONE = 5

/** One of the people you travel with: they stand, walk, look at you and talk. */
export class PersonView {
  readonly mesh = new THREE.Group()
  private rig: Rig; private legs: Legs; private face: Face; private arms: Arm[]; private loose: Loose; private last = v3(); private push = v3(); private was = new THREE.Quaternion(); private veer = 0; private way = 0; private talk = 0; private neck: number; private make: (far: boolean) => THREE.BufferGeometry; private close = false
  private pos = v3(); private vel = v3(); private fresh = true; private yaw = 0; private nod = 0; private tilt = Math.random() * 9
  constructor(who: string, private land: Ground) {
    const k = 'person-' + who, make = (far: boolean) => keep(k, far, () => buildPerson(who)), body = make(true), neck = necks.get(k)!
    this.make = make; this.rig = new Rig(body, inked({ uFill: { value: 1.7 } }), PARENTS, rest(neck, joints.get(k)!), 1.5, 0.95); this.arms = armsOf(this.rig.bones, joints.get(k)!); this.loose = new Loose(this.rig.bones)
    this.legs = legsOf(this.rig.bones); this.face = faceOf(this.rig.bones, who === 'dez' ? 0.0098 : 0.0078); this.neck = neck - JOINTS.waist; this.mesh.add(this.rig.mesh)
  }
  dispose() { this.rig.dispose() }
  /** `root` stands at the feet, `pos` is the same place on the planet. `eye` is who they look at. */
  update(root: THREE.Object3D, pos: V3, up: V3, eye: V3, time: number, dt: number, talking: boolean) {
    const c = closer(this.close, eye.distanceTo(root.position)); if (c !== this.close) { this.close = c; this.rig.wear(this.make(!c)) }
    const torso = this.rig.bones[B.torso], head = this.rig.bones[B.head], turn = root.quaternion.clone(), inv = turn.clone().invert()
    if (this.fresh) { this.fresh = false; this.pos.copy(pos) }
    if (dt > 0) { this.vel.lerp(v3().subVectors(pos, this.pos).divideScalar(dt).clampLength(0, 9), damp(9, dt)); this.pos.copy(pos) }
    const L = this.legs, speed = this.vel.length(), go = clamp(speed / 5, 0, 1), sway = Math.sin(time * 0.6 + this.tilt) * (1 - go), breath = Math.sin(time * 1.9 + this.tilt), hips = this.rig.bones[B.hips], run = this.vel.clone().applyQuaternion(inv).multiplyScalar(1 / 4.5)
    if (dt > 0) { this.push.lerp(v3().subVectors(this.vel, this.last).divideScalar(dt).clampLength(0, 20).applyQuaternion(inv), damp(7, dt)); this.last.copy(this.vel); const f = v3(0, 0, -1).applyQuaternion(turn).applyQuaternion(this.was.clone().invert()); this.veer += (clamp(Math.atan2(-f.x, -f.z) / dt, -5, 5) - this.veer) * damp(8, dt); this.was.copy(turn) }
    let way = speed > 0.7 ? Math.atan2(-run.x, -run.z) : 0; if (Math.abs(way) > 1.75) way -= Math.sign(way) * Math.PI
    this.way += (clamp(way, -0.8, 0.8) - this.veer * 0.06 - this.way) * damp(9, dt); L.yaw = this.way
    L.update(pos, up, turn, inv, this.vel, 0.06, true, this.land, dt)
    const pump = Math.sin(L.beat * 6.283) * go; this.talk += ((talking ? 1 : 0) - this.talk) * damp(5, dt)
    hips.position.set(L.shift, L.hip, 0); hips.rotation.set(-go * 0.05, this.way * 0.9 - pump * 0.2, L.roll * 1.4 + Math.cos(L.beat * 6.283) * 0.045 * go)
    torso.position.set(L.shift + sway * 0.028, L.hip + 0.07 + breath * 0.004, 0)
    torso.rotation.set(-go * 0.16 + clamp(this.push.z * 0.014, -0.2, 0.2) + breath * 0.008 + this.talk * Math.sin(time * 3.1) * 0.018, pump * 0.22 + this.talk * Math.sin(time * 1.7) * 0.06, -L.roll - sway * 0.035 + this.veer * 0.03 * go - clamp(this.push.x * 0.01, -0.15, 0.15))
    // Arms: where they rest when standing, swinging against the legs when walking, one raised to make a point.
    this.arms.forEach((a, i) => {
      const s = i ? 1 : -1, W = a.rest[2], f = pump * s * 0.34, h = W.clone().lerp(v3(s * (0.27 - Math.max(0, -f) * 0.3), -0.07 + Math.max(0, -f) * 0.55 + go * 0.06, -0.06 + f), smooth(0.05, 0.3, go)), point = i ? this.talk * smooth(0.1, 0.8, Math.sin(time * 0.9 + this.tilt)) : this.talk * smooth(0.5, 1, Math.sin(time * 0.7 + this.tilt + 2)) * 0.6
      h.y += breath * 0.004 + point * (0.2 + Math.sin(time * 6.1) * 0.025); h.z -= point * 0.13; h.x += s * point * 0.05
      a.reach(h, Q.identity(), Math.max(smooth(0.05, 0.3, go), point), a.pole.clone().lerp(v3(s * 0.5, -0.4, 0.9), smooth(0.05, 0.3, go)))
    })
    this.loose.tick(dt, this.push, run, this.veer, 0, L.beat, go)
    const to = root.worldToLocal(eye.clone()), d = Math.hypot(to.x, to.z), yaw = d < 14 ? clamp(Math.atan2(-to.x, -to.z), -1.15, 1.15) : Math.sin(time * 0.4) * 0.5
    this.yaw += (yaw - this.yaw) * damp(6, dt); this.nod += ((d < 14 ? clamp((to.y - 1.6) / Math.max(1, d), -0.3, 0.4) * 0.6 : 0) - this.nod) * damp(6, dt)
    head.position.y = this.neck; head.rotation.set(this.nod - torso.rotation.x * 0.7 + (talking ? Math.sin(time * 5.3) * 0.035 : 0), this.yaw - torso.rotation.y, -torso.rotation.z * 0.8 + sway * 0.04 + (talking ? Math.sin(time * 2.2) * 0.05 : 0))
    this.face.update(dt, 0, talking ? 1 : 0, 0); this.rig.done()
  }
}
