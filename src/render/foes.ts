import * as THREE from 'three'
import { damp, smooth, v3, type V3 } from '../core/math'
import { buildBailiff, buildBurrower, buildClerk, buildNotary, buildSkitter } from '../art/foes'
import type { FoeId } from '../data/tuning'
import type { Bailiff, Burrower, Notary } from '../sim/foes'
import type { Grunt } from '../sim/grunt'
import { ink, inked } from './surface'

/** What the picture needs from any enemy. */
export interface FoeView { root: THREE.Group; kick: number; /** Time gone by since it last moved, while out of sight. */ owed?: number; /** `eye` is where you look from, in the planet's measure. */ update(g: Grunt, center: V3, pos: V3, dt: number, eye?: V3): void; dispose?(): void }
const HIDES = [0x8a5a3a, 0x7a5a9a, 0x5a7a5a, 0x9a6a4a]
const store = new Map<string, unknown>()
const once = <T,>(k: string, make: () => T): T => { if (!store.has(k)) store.set(k, make()); return store.get(k) as T }

/** Drones, the notary, the bailiff and the creatures: everybody who does not walk like a gang member. */
export class OtherView implements FoeView {
  readonly root = new THREE.Group()
  kick = 0
  private skin = inked({ uFill: { value: 1.8 }, uFoe: { value: 1 } }); private body = new THREE.Group()
  private parts: THREE.Mesh[] = []; private age = Math.random() * 9; private walk = 0; private pop = 0
  private glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.17), new THREE.MeshBasicMaterial({ color: 0xffa21f }))
  private pose: (g: Grunt, dt: number, speed: number) => void
  private part(geo: THREE.BufferGeometry, to: THREE.Object3D = this.body, at: [number, number, number] = [0, 0, 0]) { const m = ink(new THREE.Mesh(geo, this.skin)); m.position.set(...at); to.add(m); this.parts.push(m); return m }

  constructor(readonly kind: FoeId, crew: number) {
    this.root.add(this.body); this.body.add(this.glow); const make = { clerk: this.clerk, notary: this.notary, bailiff: this.bailiff, skitter: this.skitter, burrower: this.burrower }[kind as 'clerk']; this.pose = make.call(this, crew)
  }
  private clerk(_crew: number) {
    const p = once('clerk', buildClerk), rot = [-1, 1].map((s) => { this.part(p.body).visible = s < 0; return this.part(p.rotor, this.body, [s * 0.52, 0.15, 0]) }); this.glow.position.set(0, 0.01, -0.55)
    return (g: Grunt, dt: number, speed: number) => {
      this.body.position.y = 0.25 + Math.sin(this.age * 3) * 0.05; rot.forEach((r, i) => { r.rotation.y += dt * (g.alive ? 38 : 9) * (i ? 1 : -1) })
      this.body.rotation.set(Math.min(0.5, speed * 0.05) + this.kick * -0.2, 0, Math.sin(this.age * 2.3) * 0.08)
      if (!g.alive) { this.body.position.y -= g.gone * g.gone * 6; this.body.rotation.z = g.gone * 9 }
    }
  }
  private notary(_crew: number) {
    const p = once('notary', buildNotary); this.part(p.body); const seal = this.part(p.seal, this.body, [0.34, 1.75, -0.16]); this.glow.position.set(0.34, 2.05, -0.16)
    return (g: Grunt, _dt: number, speed: number) => {
      seal.visible = (g as Notary).seal; seal.position.y = 1.75 + g.windup * 0.4; seal.rotation.y = this.age * (g.windup > 0 ? 7 : 0.8)
      this.body.position.y = Math.abs(Math.sin(this.age * 5)) * 0.04 * Math.min(1, speed); this.body.rotation.set(-speed * 0.03 + g.flinch * 0.25, 0, Math.sin(this.age * 5) * 0.035 * Math.min(1, speed) + (g.mood === 'scramble' ? Math.sin(this.age * 19) * 0.18 : 0))
    }
  }
  private bailiff(_crew: number) {
    const p = once('bailiff', buildBailiff), torso = new THREE.Group(); this.body.add(torso); this.part(p.torso, torso)
    const legs = [-1, 1].map((s) => this.part(p.leg, this.body, [s * 0.32, 1.0, 0])), plates = [this.part(p.shoulder, torso, [-0.68, 1.1, 0]), this.part(p.shoulder, torso, [0.68, 1.1, 0]), this.part(p.chest, torso, [0, 0, -0.36])]
    plates[0].rotation.z = 0.5; plates[1].rotation.z = -0.5; this.glow.position.set(0.6, 1.5, -1.7)
    return (g: Grunt, _dt: number, speed: number) => {
      const b = g as Bailiff, go = Math.min(1, speed / 2), st = b.stomping
      plates.forEach((m, i) => { m.visible = g.plates > i })
      legs.forEach((l, i) => { l.rotation.x = Math.sin(this.walk * 0.62 + i * Math.PI) * 0.5 * go }); if (st > 0) legs[1].rotation.x = 1.1 * smooth(0, 0.35, 0.85 - st)
      torso.position.y = 1.1 + Math.abs(Math.sin(this.walk * 0.62)) * 0.08 * go; torso.rotation.set(-0.08 + g.flinch * 0.12 + this.kick * 0.1 + (st > 0 ? 0.2 : 0), 0, Math.sin(this.walk * 0.62) * 0.07 * go)
    }
  }
  private skitter(crew: number) {
    const p = once('skitter' + crew, () => buildSkitter(HIDES[crew % HIDES.length])); this.part(p.body); this.glow.position.set(0, 0.95, -0.3)
    const legs = Array.from({ length: 6 }, (_, i) => { const l = this.part(p.leg, this.body, [(i % 2 ? 1 : -1) * 0.2, 0.38, -0.2 + Math.floor(i / 2) * 0.26]); return l })
    return (g: Grunt, _dt: number, speed: number) => {
      legs.forEach((l, i) => { const s = i % 2 ? 0 : Math.PI, a = this.walk * 2.6 + (i % 3) * 2.1; l.rotation.set(0, s + (Math.floor(i / 2) - 1) * (i % 2 ? -0.5 : 0.5) + Math.sin(a) * 0.4 * Math.min(1, speed / 3), Math.max(0, Math.cos(a)) * 0.35 * Math.min(1, speed / 3)) })
      this.body.rotation.x = g.windup > 0 ? 0.3 : g.grounded ? 0 : -0.35; this.body.position.y = g.windup > 0 ? -0.12 : 0
    }
  }
  private burrower(crew: number) {
    const p = once('burrower' + crew, () => buildBurrower(HIDES[crew % HIDES.length])), rings = [0, 1, 2, 3, 4].map(() => this.part(p.ring)), mouth = this.part(p.mouth), jaws = [0, 1, 2].map(() => this.part(p.jaw)); this.glow.visible = false
    return (g: Grunt) => {
      const o = (g as Burrower).out, n = g.alive ? o : Math.max(0, 1 - g.gone * 1.2), bend = (y: number) => v3(Math.sin(this.age * 2.1 + y) * 0.1 * y, 0, -0.13 * y * y)
      rings.forEach((r, i) => { const y = -2.6 + 3.1 * n + i * 0.44; r.position.copy(bend(Math.max(0, y))).setY(y); r.rotation.y = this.age * 0.4 + i; r.scale.setScalar(1.25 - i * 0.07) })
      const y = -2.6 + 3.1 * n + 5 * 0.44; mouth.position.copy(bend(y)).setY(y); mouth.rotation.x = -0.35 * n
      jaws.forEach((j, i) => { j.position.copy(mouth.position); j.rotation.set(-0.35 * n, (i * 6.283) / 3 + 0.5, -0.35 * (1 - Math.abs(Math.sin(this.age * 6)) * 0.8)) })
    }
  }

  update(g: Grunt, center: V3, pos: V3, dt: number) {
    const hidden = this.kind === 'burrower' && g.alive && (g as Burrower).out <= 0
    this.root.visible = g.gone < 1.4 && g.arrive <= 0 && !hidden
    if (!this.root.visible) return
    this.root.position.copy(pos).add(center)
    const back = v3().copy(g.facing).negate(); this.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3().crossVectors(g.up, back), g.up, back))
    const speed = g.vel.length(); this.walk += speed * dt * 1.7; this.age += dt; this.kick *= Math.exp(-11 * dt); this.pop += (1 - this.pop) * damp(9, dt)
    this.pose(g, dt, speed)
    this.glow.visible = g.alive && g.windup > 0 && this.kind !== 'burrower'; this.glow.scale.setScalar(1.6); this.glow.rotation.z = this.age * 9
    this.skin.userData.own.uFlash.value = g.flinch > 0.55 ? 0.9 : 0
    const big = g.named ? 1.18 : 1
    this.root.scale.setScalar(g.alive ? big * (this.kind === 'burrower' ? 1 : 0.4 + 0.6 * this.pop) : g.gone > 1 ? Math.max(0.01, 1 - (g.gone - 1) * 2.5) : big)
    if (!g.alive && this.kind !== 'clerk' && this.kind !== 'burrower') { const k = Math.min(1, g.gone * (this.kind === 'bailiff' ? 1.6 : 3.2)); this.root.rotateX(k * k * (this.kind === 'skitter' ? 3.1 : 1.5)); if (this.kind === 'skitter') this.root.translateY(-0.7 * k) }
  }
}
