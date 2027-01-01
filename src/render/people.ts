import * as THREE from 'three'
import { B, FACE, JOINTS, PARENTS, rest, type Body } from '../art/body'
import { buildPerson } from '../art/crew'
import { buildArm, buildDoor, buildGrunt, buildPlate, CREWS, FACES, HELD } from '../art/grunt'
import { clamp, damp, flatten, smooth, v3, type V3 } from '../core/math'
import type { FoeId } from '../data/tuning'
import type { Grunt } from '../sim/grunt'
import type { FoeView } from './foes'
import { Kit } from '../art/kit'
import { assemble, Face, Legs, Rig, Spring, type Ground } from './rig'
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
const necks = new Map<string, number>()
/** A body for close up and a light one for further off. Both are made the first time anybody comes that near. */
const keep = (k: string, far: boolean, make: () => Body, more: () => [THREE.BufferGeometry, number, V3][] = () => []) => shape(far ? k + '-far' : k, () => { Kit.far = far; try { const b = make(); necks.set(k, b.neck); return assemble([...b.parts, ...more()]) } finally { Kit.far = false } })
/** The whole of one gang member, gun and breastplate too, as one shape. `who` is one of the three people who do that job. */
export const bodyOf = (sort: number, crew: number, who = 0, far = true) => keep(`body-${sort}-${crew}-${who}`, far, () => buildGrunt(sort, crewOf(crew), who), () => [[buildArm(sort, crewOf(crew)), B.gun, GUN], [buildPlate(crewOf(crew)), B.plate, CHEST]])
/** Distance at which somebody gets the light body, metres. Set by the picture quality. */
export const near = { at: 13 }
/** Close or far, with a little slack so nobody flickers between the two. */
const closer = (now: boolean, d: number) => d < near.at * (now ? 1.15 : 1)
/** Bodies for close up that will be needed on a planet, one job each, for a quiet moment. */
export const chores = (crew: number) => [0, 1, 2].flatMap((w) => [0, 1, 2].map((s) => () => void bodyOf(s, crew, w, false)))
/** The gun and the plate move from where they are held. */
const where = (neck: number) => { const r = rest(neck); r[B.gun] = GUN; r[B.plate] = CHEST; return r }
const legsOf = (b: THREE.Object3D[]) => new Legs(B.legs.map(([t, s, f]) => ({ thigh: b[t], shin: b[s], foot: b[f] })), SIZE)
const faceOf = (b: THREE.Object3D[], lift: number = FACE.lift) => new Face({ jaw: b[B.jaw], lids: b[B.lids], left: b[B.left], right: b[B.right] }, { jaw: v3(...FACE.jaw), eye: v3(...FACE.eye), brow: v3(...FACE.brow), lift })

const turned = new THREE.Matrix4()
export class GruntView implements FoeView {
  readonly root = new THREE.Group()
  private skin = inked({ uFill: { value: 3.0 } })
  private rig: Rig; private legs: Legs; private face: Face
  private glow: THREE.Mesh; private door: THREE.Mesh | null = null
  private make: (far: boolean) => THREE.BufferGeometry; private close = false
  /** Set to 1 when it fires. */
  kick = 0
  private age = Math.random() * 9; private swing = 0; private pop = 0; private shout = 0
  /** Knocks: the body bends back, sideways and round, the head snaps, the knees give. */
  private bend = new Spring(); private tip = new Spring(); private twist = new Spring(110, 11); private snap = new Spring(210, 17); private sag = new Spring(120, 15)
  private last = v3(); private push = v3(); private was = 0; private veer = 0
  /** The way it was knocked, for when it falls. In its own frame. */
  private fall = v3(0, 0, 1)
  constructor(kind: FoeId, crew: number, private land: Ground, who = 0) {
    const sort = SORT[kind]!, body = bodyOf(sort, crew, who % FACES); this.make = (far) => bodyOf(sort, crew, who % FACES, far)
    this.rig = new Rig(body, this.skin, PARENTS, where(JOINTS.waist + JOINTS.neck), 1.5, 0.95); this.legs = legsOf(this.rig.bones); this.face = faceOf(this.rig.bones, sort === 0 ? 0 : FACE.lift)
    this.glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.15), new THREE.MeshBasicMaterial({ color: 0xffa21f }))
    this.root.add(this.rig.mesh, this.glow)
    if (kind === 'doorman') { this.door = ink(new THREE.Mesh(door(crew), this.skin)); this.root.add(this.door) }
    const b = this.rig.bones; b[B.head].position.y = JOINTS.neck; b[B.gun].position.set(...HELD); b[B.plate].position.set(0, 0.26, -0.165)
  }
  dispose() { this.rig.dispose(); this.skin.dispose() }

  /** Something struck it at `at`, moving along `dir`. Both in the world. */
  struck(at: V3, dir: V3, hard: number) {
    const inv = this.root.quaternion.clone().invert(), d = v3().copy(dir).applyQuaternion(inv), p = v3().copy(at).sub(this.root.position).applyQuaternion(inv), k = clamp(hard, 0.35, 1.6)
    this.fall.set(d.x, 0, d.z); if (this.fall.lengthSq() < 0.01) this.fall.set(0, 0, 1); this.fall.normalize()
    const high = smooth(0.7, 1.35, p.y)
    this.bend.v += d.z * 8 * k * high; this.tip.v -= d.x * 8 * k * high; this.twist.v -= clamp(p.x, -0.25, 0.25) * d.z * 26 * k - d.x * p.z * 8 * k
    if (p.y > 1.42) this.snap.v += 13 * k * (d.z >= 0 ? 1 : -1)
    this.sag.v += (1.3 + 2.4 * (1 - high)) * k; this.shout = 0.35
  }

  update(g: Grunt, center: V3, pos: V3, dt: number, eye?: V3) {
    this.root.visible = g.gone < 1.4 && g.arrive <= 0
    if (!this.root.visible) return
    if (eye) { const c = closer(this.close, eye.distanceTo(pos)); if (c !== this.close) { this.close = c; this.rig.wear(this.make(!c)) } }
    const { bones: b } = this.rig, { torso, head, gun, plate: chest } = { torso: b[B.torso], head: b[B.head], gun: b[B.gun], plate: b[B.plate] }
    this.root.position.copy(pos).add(center)
    const back = v3().copy(g.facing).negate(), x = v3().crossVectors(g.up, back)
    this.root.quaternion.setFromRotationMatrix(turned.makeBasis(x, g.up, back))
    const turn = this.root.quaternion.clone(), inv = turn.clone().invert(), vel = flatten(g.vel.clone(), g.up), c = 0.13 + g.crouch * 0.87, speed = vel.length(), go = clamp(speed / 4.5, 0, 1)
    this.age += dt; this.kick *= Math.exp(-11 * dt); this.shout = Math.max(0, this.shout - dt)
    // Leaning: into the push when it sets off, back when it stops, and into turns.
    if (dt > 0) {
      const a = v3().subVectors(vel, this.last).divideScalar(dt).clampLength(0, 26).applyQuaternion(inv), yaw = Math.atan2(g.facing.dot(v3(1, 0, 0).applyQuaternion(this.prev)), g.facing.dot(v3(0, 0, -1).applyQuaternion(this.prev)))
      this.push.lerp(a, damp(7, dt)); this.veer += (clamp(yaw / dt, -5, 5) * go - this.veer) * damp(8, dt); this.last.copy(vel); this.prev.copy(turn)
    }
    const run = vel.clone().applyQuaternion(inv).multiplyScalar(1 / 4.5).clampLength(0, 1.2)
    const bend = this.bend.tick(dt), tip = this.tip.tick(dt), twist = this.twist.tick(dt), snap = this.snap.tick(dt), sag = clamp(this.sag.tick(dt), 0, 0.3)
    const breath = Math.sin(this.age * 2.2), L = this.legs, sway = Math.sin(this.age * 0.55) * (1 - go) * (1 - c)
    if (g.alive) L.update(pos, g.up, turn, inv, vel, c, g.grounded, this.land, dt, sag)
    const pump = Math.sin(L.beat * 6.283) * go, bounce = Math.abs(Math.sin(L.beat * 6.283 + 0.6)) * 0.035 * go
    torso.position.set(L.shift * 0.8 + sway * 0.02, L.hip + 0.07 + bounce + breath * 0.004, 0)
    torso.rotation.set(-0.12 + run.z * 0.15 - c * 0.3 + clamp(this.push.z * 0.014, -0.22, 0.22) + bend + this.kick * 0.11 + breath * 0.008, -0.32 + pump * 0.13 + twist, clamp(-this.push.x * 0.012, -0.18, 0.18) - run.x * 0.07 + this.veer * 0.035 - L.roll + tip - sway * 0.03)
    // The head keeps level and looks where it wants to, whatever the body does.
    head.rotation.set(-torso.rotation.x * 0.75 + snap + Math.sin(this.age * 0.9) * 0.02, 0.32 - pump * 0.1 - twist * 0.6 + Math.sin(this.age * 0.7) * 0.22 * (g.awake ? 0.25 : 1.6) + Math.sin(this.age * 0.31) * 0.2 * (g.awake ? 0 : 1), -torso.rotation.z * 0.7 + Math.sin(this.age * 1.3) * 0.03)
    head.position.z = -0.028
    gun.rotation.x = -0.03 + this.kick * 0.09 + breath * 0.01; gun.position.z = HELD[2] + this.kick * 0.035
    gun.scale.setScalar(g.armed ? 1 : 0); chest.scale.setScalar(g.plate ? 1 : 0)
    this.pop = Math.min(1, this.pop + dt * 4)
    if (this.door) {
      this.swing += ((g.open || !g.alive ? 1 : 0) - this.swing) * damp(16, dt); this.door.visible = g.door
      this.door.position.set(-0.12 - this.swing * 0.5, 0.94 - c * 0.12 + bounce, -0.7 + this.swing * 0.35 + bend * 0.5); this.door.rotation.set(bend * 0.5, this.swing * 1.25 + twist * 0.4, -0.03 + tip * 0.5)
    }
    if (g.mood === 'scramble') { torso.rotation.z += Math.sin(this.age * 17) * 0.16; torso.rotation.x -= 0.22; head.rotation.y += Math.sin(this.age * 13) * 0.5 }
    const barks = g.awake && Math.sin(this.age * 0.83) > 0.35 ? 0.8 : 0
    this.face.update(dt, g.awake ? (g.windup > 0 ? 1 : 0.65) : 0, this.shout > 0 || g.mood === 'scramble' ? 1 : barks, clamp(g.flinch, 0, 1), !g.alive)
    this.skin.userData.own.uFlash.value = g.flinch > 0.55 ? 0.9 : 0
    this.root.scale.setScalar(g.alive ? 0.4 + 0.6 * smooth(0, 1, this.pop) : g.gone > 1 ? Math.max(0.01, 1 - (g.gone - 1) * 2.5) : 1)
    if (!g.alive) this.drop(g, torso, head); else this.was = L.hip
    this.glow.visible = g.alive && g.windup > 0
    if (this.glow.visible) { this.glow.position.set(0.076, 0.28, -0.78).applyEuler(torso.rotation).add(torso.position); this.glow.scale.setScalar(1.8 - g.windup * 2); this.glow.rotation.z = this.age * 9 }
    this.rig.done()
  }
  private prev = new THREE.Quaternion()

  /** The knees go first, then the rest follows the way the last shot was going. */
  private drop(g: Grunt, torso: THREE.Object3D, head: THREE.Object3D) {
    const t = g.gone, give = smooth(0, 0.2, t), over = clamp((t - 0.04) / 0.4, 0, 1) ** 2, hit = t > 0.44 ? Math.sin(Math.min(1, (t - 0.44) / 0.2) * Math.PI) * 0.09 : 0, f = this.fall, L = this.legs
    if (g.waits > 0 && g.waits < 1.3) torso.rotation.x += Math.sin(this.age * 40) * 0.12 // it is remembering itself
    L.hip = this.was - give * 0.3 * (1 - over) - over * 0.06; L.shift = 0; L.roll = 0
    // Limp: whatever was held up now hangs, and arrives a moment later than the hips.
    torso.position.set(0, L.hip + 0.07, 0); const late = over * (1 - over) * 1.3
    torso.rotation.set(f.z * (give * 0.1 - late * 0.5) - 0.02, -0.32 * (1 - over) + f.x * over * 0.5, -f.x * (give * 0.1 - late * 0.5) + over * 0.12); head.rotation.set(f.z * (0.35 * over - late) - give * 0.1, 0.25 * over + 0.2, -f.x * 0.3 * over)
    for (const i of [0, 1]) { const s = i ? 1 : -1; L.place(i, v3(s * (0.14 + over * 0.14), over * (i ? 0.24 : 0.05), (i ? 0.13 : -0.12) * (1 - over) - over * (i ? 0.12 : 0.02)), v3(0, 1, 0), -over * 0.7) }
    const axis = v3(f.z, 0, -f.x), ground = v3(), n = v3(); this.land(ground.copy(g.pos), n)
    const tilt = Math.acos(clamp(n.dot(g.up), -1, 1)), down = v3().copy(f).applyQuaternion(this.root.quaternion), slope = Math.sign(-n.dot(down)) * tilt * Math.min(1, Math.abs(n.dot(down)) / Math.max(1e-3, Math.sin(tilt)))
    this.root.rotateOnAxis(axis, over * (1.5 - clamp(slope, -0.6, 0.6)) - hit); this.root.position.addScaledVector(g.up, over * 0.13)
  }
}

/** One of the people you travel with: they stand, walk, look at you and talk. */
export class PersonView {
  readonly mesh = new THREE.Group()
  private rig: Rig; private legs: Legs; private face: Face; private neck: number; private make: (far: boolean) => THREE.BufferGeometry; private close = false
  private pos = v3(); private vel = v3(); private fresh = true; private yaw = 0; private nod = 0; private tilt = Math.random() * 9
  constructor(who: string, private land: Ground) {
    const k = 'person-' + who, make = (far: boolean) => keep(k, far, () => buildPerson(who)), body = make(true), neck = necks.get(k)!
    this.make = make; this.rig = new Rig(body, inked({ uFill: { value: 1.7 } }), PARENTS.slice(0, 12), rest(neck).slice(0, 12), 1.5, 0.95)
    this.legs = legsOf(this.rig.bones); this.face = faceOf(this.rig.bones, who === 'dez' ? 0.0098 : 0.0078); this.neck = neck - JOINTS.waist; this.mesh.add(this.rig.mesh)
  }
  dispose() { this.rig.dispose() }
  /** `root` stands at the feet, `pos` is the same place on the planet. `eye` is who they look at. */
  update(root: THREE.Object3D, pos: V3, up: V3, eye: V3, time: number, dt: number, talking: boolean) {
    const c = closer(this.close, eye.distanceTo(root.position)); if (c !== this.close) { this.close = c; this.rig.wear(this.make(!c)) }
    const torso = this.rig.bones[B.torso], head = this.rig.bones[B.head], turn = root.quaternion.clone(), inv = turn.clone().invert()
    if (this.fresh) { this.fresh = false; this.pos.copy(pos) }
    if (dt > 0) { this.vel.lerp(v3().subVectors(pos, this.pos).divideScalar(dt).clampLength(0, 9), damp(9, dt)); this.pos.copy(pos) }
    const L = this.legs, go = clamp(this.vel.length() / 5, 0, 1), sway = Math.sin(time * 0.6 + this.tilt) * (1 - go), breath = Math.sin(time * 1.9 + this.tilt)
    L.update(pos, up, turn, inv, this.vel, 0.06, true, this.land, dt)
    torso.position.set(L.shift + sway * 0.028, L.hip + 0.07 + breath * 0.004, 0)
    torso.rotation.set(-go * 0.16 + breath * 0.008 + (talking ? Math.sin(time * 3.1) * 0.018 : 0), Math.sin(L.beat * 6.283) * 0.12 * go + (talking ? Math.sin(time * 1.7) * 0.06 : 0), -L.roll - sway * 0.035)
    const to = root.worldToLocal(eye.clone()), d = Math.hypot(to.x, to.z), yaw = d < 14 ? clamp(Math.atan2(-to.x, -to.z), -1.15, 1.15) : Math.sin(time * 0.4) * 0.5
    this.yaw += (yaw - this.yaw) * damp(6, dt); this.nod += ((d < 14 ? clamp((to.y - 1.6) / Math.max(1, d), -0.3, 0.4) * 0.6 : 0) - this.nod) * damp(6, dt)
    head.position.y = this.neck; head.rotation.set(this.nod - torso.rotation.x * 0.7 + (talking ? Math.sin(time * 5.3) * 0.035 : 0), this.yaw - torso.rotation.y, -torso.rotation.z * 0.8 + sway * 0.04 + (talking ? Math.sin(time * 2.2) * 0.05 : 0))
    this.face.update(dt, 0, talking ? 1 : 0, 0); this.rig.done()
  }
}
