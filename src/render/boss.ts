import * as THREE from 'three'
import { buildBoss } from '../art/boss'
import { smooth, v3, type V3 } from '../core/math'
import type { Assessor } from '../sim/boss'
import type { Grunt } from '../sim/grunt'
import type { FoeView } from './foes'
import { ink, inked } from './surface'

const THIGH = 1.85, SHIN = 1.85
/** The Loss Assessor. Its feet stay where they are put: each one is lifted only when the body has walked past it. */
export class BossView implements FoeView {
  readonly root = new THREE.Group(); kick = 0
  private skin = inked({ uFill: { value: 1.35 }, uFoe: { value: 1 } }); private body = new THREE.Group(); private head: THREE.Mesh; private arms: THREE.Mesh[]; private legs: { hip: THREE.Mesh; knee: THREE.Mesh }[]; private plates: THREE.Mesh[]
  private age = 0
  private part(id: string, to: THREE.Object3D, at: [number, number, number]) { const m = ink(new THREE.Mesh(buildBoss(id), this.skin)); m.position.set(...at); to.add(m); return m }
  constructor() {
    this.root.add(this.body); this.part('body', this.body, [0, 0, 0]); this.head = this.part('head', this.body, [0, 2.2, -0.9])
    this.arms = [-1, 1].map((s) => this.part('arm', this.body, [s * 2.2, 0.9, 0]))
    this.legs = [-1, 1].map((s) => { const hip = this.part('thigh', this.root, [s * 1.35, 3.1, 0]); return { hip, knee: this.part('shin', hip, [0, -THIGH, 0]) } })
    this.plates = [this.part('plate', this.body, [-0.8, 0.1, -1.55]), this.part('plate', this.body, [0.8, 0.1, -1.55]), this.part('plate', this.legs[0].knee, [0, -0.75, -0.5]), this.part('plate', this.legs[1].knee, [0, -0.75, -0.5])]
    this.plates[2].scale.setScalar(0.75); this.plates[3].scale.setScalar(0.75)
  }
  update(e: Grunt, center: V3, pos: V3, dt: number) {
    const g = e as Assessor, back = v3().copy(g.facing).negate(), x = v3().crossVectors(g.up, back)
    this.root.visible = g.gone < 6; this.root.position.copy(pos).add(center); this.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, g.up, back))
    this.age += dt; this.kick *= Math.exp(-8 * dt)
    const dead = g.alive ? 0 : smooth(0, 1.6, g.gone), raise = g.stomp > 0 ? smooth(0.95, 0.35, g.stomp) * (g.stomp > 0.12 ? 1 : 0) : 0
    let hip = 0
    this.legs.forEach(({ hip: h, knee }, i) => {
      const a = g.step * 3.14 + i * Math.PI, go = Math.min(1, g.vel.length() / 2), lift = Math.max(0, Math.cos(a)) * go + (i ? raise * 1.6 : 0), up = 0.55 + Math.sin(a) * 0.34 * go + lift * 0.42 + dead * 0.8, bend = 1.05 + lift * 0.75 + dead * 1.1
      h.rotation.x = up; knee.rotation.x = -bend; hip = Math.max(hip, THIGH * Math.cos(up) + SHIN * Math.cos(up - bend) + 0.05)
    })
    for (const l of this.legs) l.hip.position.y = hip
    this.body.position.y = hip + 1.95 + Math.sin(this.age * 1.7) * 0.04; this.body.rotation.set(-0.08 - this.kick * 0.1 + g.flinch * 0.06 + dead * 0.5, Math.sin(g.step * 3.14) * 0.09, Math.cos(g.step * 3.14) * 0.05 + (g.phase === 3 ? Math.sin(this.age * 21) * 0.012 : 0))
    this.head.rotation.set(0.12 + Math.sin(this.age * 0.9) * 0.05 + dead * 0.7, Math.sin(this.age * 0.6) * (g.windup > 0 ? 0 : 0.25), 0)
    this.arms.forEach((m, i) => { m.rotation.x = 0.15 + Math.sin(g.step * 3.14 + i * 3.14) * 0.2 + (g.marks.length && i ? -1.9 * Math.min(1, g.marks[0].t) : 0) - (g.windup > 0 ? 0.4 : 0) })
    const order = [3, 2, 1, 0]; this.plates.forEach((p, i) => { p.visible = g.plates > order.indexOf(i) })
    this.skin.userData.own.uFlash.value = g.flinch > 0.6 ? 0.8 : 0
  }
}
