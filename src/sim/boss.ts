import { clamp, flatten, v3, type V3 } from '../core/math'
import { range, type Rng } from '../core/rng'
import type { FoeId } from '../data/tuning'
import type { PlanetPhysics } from '../world/physics'
import { Grunt, steer, type Ball, type Shot, type Target } from './grunt'

export const BOSS = { plates: 4, armor: 0.1, stand: 40, floor: 0.6, mark: 1.25, blast: 4.2, stomp: 9 }
/** A place where something is about to land. */
export interface Mark { at: V3; t: number }

/**
 * The Loss Assessor: a walking filing cabinet the size of a house.
 * First its armour has to come off by hand. Then it stops being careful. Then the ground starts to go.
 */
export class Assessor extends Grunt {
  phase = 1
  /** Seconds left of the part where it can't be finished. */
  storm = BOSS.stand
  marks: Mark[] = []
  stomp = 0; step = 0
  private slow = 0; private was = v3()
  private wait = 2; private left = 0; private turnOf = 0
  constructor(id: number, kind: FoeId, pos: V3, covers: V3[], rng: Rng) { super(id, kind, pos, covers, rng); this.plates = BOSS.plates; this.named = 'The Loss Assessor' }
  override get has() { return this.plates > 0 ? 'plate' as const : null }
  override chest(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, 4.9) }
  override head(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, 7.1).addScaledVector(this.facing, 1.2) }
  override balls(): Ball[] {
    const side = v3().crossVectors(this.facing, this.up), c = (h: number, r: number, x = 0, crit = false) => ({ c: this.pos.clone().addScaledVector(this.up, h).addScaledVector(side, x), r, crit })
    return [{ c: this.head(), r: 0.85, crit: true }, c(5.2, 1.8), c(4.1, 1.5), c(1.3, 0.7, 1.5), c(1.3, 0.7, -1.5)]
  }
  override rob() { this.plates--; this.flinch = 1; this.wait = Math.max(this.wait, 1.1); this.stomp = 0; this.left = 0; if (this.plates === 0 && this.phase === 1) this.phase = 2; return 'plate' as const }
  /** What is left of a hit. */
  part() { return this.phase === 1 ? BOSS.armor : 1 }
  override hurt(n: number) {
    const least = this.phase < 3 ? this.most * BOSS.floor : 0
    this.health = Math.max(least, this.health - n * this.part()); this.flinch = Math.max(this.flinch, 0.3); this.awake = true
  }
  override think(phys: PlanetPhysics, g: number, target: Target, _o: Grunt[], dt: number): Shot[] {
    this.flinch = Math.max(0, this.flinch - dt * 5); this.windup = Math.max(0, this.windup - dt)
    const to = v3().subVectors(target.pos, this.pos), d = to.length(), shots: Shot[] = []; flatten(to, this.up).normalize()
    if (this.phase === 2 && (this.storm -= dt) <= 0) this.phase = 3
    const quick = [1, 1.25, 1.35][this.phase - 1]
    this.marks = this.marks.filter((m) => { if ((m.t -= dt) > 0) return true; shots.push({ dir: this.up.clone(), speed: 0, damage: 17, melee: BOSS.blast, at: m.at }); return false })
    if (target.alive) this.awake = true // it never loses interest
    if (!this.awake || !target.alive) { this.go(v3(), phys, g, dt); return shots }
    this.wait -= dt * quick
    if (this.stomp > 0) { if ((this.stomp -= dt) <= 0) { shots.push({ dir: this.up.clone(), speed: 0, damage: 26, melee: BOSS.stomp, jumpable: true }); this.wait = 1.5 } }
    else if (this.left > 0) {
      if (this.wait < 0) { // a fan of forms, in triplicate
        const eye = target.eye.clone().addScaledVector(this.up, -0.4), n = 5
        for (let i = 0; i < n; i++) shots.push({ dir: eye.clone().sub(this.head()).normalize().applyAxisAngle(this.up, (i - (n - 1) / 2) * 0.1 + (this.left % 2 ? 0.05 : 0)), speed: 24, damage: 6 })
        this.left--; this.wait = this.left ? 0.5 : 1.8
      }
    } else if (this.wait < 0) {
      this.turnOf++
      if (d < 9.5) { this.stomp = 0.95; this.windup = 0.95 }
      else if (this.phase > 1 && this.turnOf % 2) { // stamps from above, where you are and where you are going
        const n = this.phase === 2 ? 4 : 5, ahead = flatten(target.vel.clone(), this.up)
        for (let i = 0; i < n; i++) { const at = target.pos.clone().addScaledVector(ahead, i * 0.35).addScaledVector(v3().crossVectors(this.up, to), i ? range(this.rng, -5, 5) : 0).normalize(); this.marks.push({ at: at.multiplyScalar(phys.planet.ground(at)), t: BOSS.mark + i * 0.16 }) }
        this.windup = 0.6; this.wait = 2.4
      } else { this.left = this.phase === 1 ? 2 : 3; this.windup = 0.7; this.wait = 0.7 }
    }
    const vel = v3(); if (this.stomp <= 0) vel.copy(steer(phys, this.pos, this.up, to.clone().applyAxisAngle(this.up, d < 13 ? 0.9 : 0), this.side, 4)).multiplyScalar(d > 6 ? this.def.speed * quick * (this.left ? 0.5 : 1) : 0)
    this.step += clamp(vel.length(), 0, 6) * dt * 0.55
    // It weighs forty tonnes. If something is in the way, it is no longer in the way.
    if (d > 18 && this.stomp <= 0 && this.pos.distanceTo(this.was) < 1.5) this.slow += dt; else { this.slow = 0; this.was.copy(this.pos) }
    if (this.slow > 1.2 || d > 70) { this.pos.addScaledVector(to, (d > 70 ? 14 : 5) * dt).normalize(); this.pos.multiplyScalar(phys.planet.ground(this.pos)); if (d < 20) this.slow = 0; return shots }
    this.turn(to, this.def.turn * quick * dt); this.go(vel, phys, g, dt)
    return shots
  }
}
