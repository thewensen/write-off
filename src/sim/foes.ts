import { clamp, damp, flatten, v3, type V3 } from '../core/math'
import { range, type Rng } from '../core/rng'
import { FOE, type FoeId } from '../data/tuning'
import type { PlanetPhysics } from '../world/physics'
import { Assessor } from './boss'
import { Grunt, steer, type Ball, type Shot, type Target } from './grunt'

/** Company drones and creatures. Each has one job in a fight, and none of them thinks like a gang member. */

/** A Clerk: a small flying drone. Comes in groups, circles overhead, stamps you from above. */
export class Clerk extends Grunt {
  private a = Math.random() * 6; private high = 3; private wait = 1; private left = 0; private look2 = 0; private sees = false
  override chest(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, 0.25) }
  override head(out = v3()) { return this.chest(out) }
  override balls(): Ball[] { return [{ c: this.chest(), r: 0.44, crit: false }, { c: this.chest().addScaledVector(this.facing, 0.3), r: 0.17, crit: true }] }
  override think(phys: PlanetPhysics, _g: number, target: Target, others: Grunt[], dt: number): Shot[] {
    const to = v3().subVectors(target.eye, this.pos), d = to.length(), shots: Shot[] = []
    this.flinch = Math.max(0, this.flinch - dt * 5); this.a += dt * (0.5 + (this.id % 3) * 0.12); this.windup = Math.max(0, this.windup - dt)
    if ((this.look2 -= dt) < 0) { this.look2 = 0.2; this.sees = target.alive && d < 90 && phys.sees(this.chest(), target.eye); if (this.sees && d < FOE.see) this.awake = true }
    const want = v3()
    if (this.awake && target.alive) {
      const side = flatten(to.clone(), this.up).normalize().applyAxisAngle(this.up, this.a % 4 > 2 ? 1.45 : -1.45)
      this.high = 3 + Math.sin(this.a + this.id) * 0.8
      want.addScaledVector(flatten(to.clone(), this.up).normalize(), clamp((d - 10) * 0.7, -3.5, this.def.run)).addScaledVector(side, this.def.speed)
      if (this.sees && !target.down && (this.wait -= dt) < 0 && d < 40) {
        if (this.left <= 0) { if (target.ask?.(this, this.def.windup + 0.5) ?? true) { this.left = 3; this.windup = this.def.windup; this.wait = this.def.windup } }
        else { shots.push({ dir: this.spray(target.eye.clone().addScaledVector(this.up, -0.3), this.def.spread), speed: this.def.bulletSpeed, damage: this.def.bulletDamage }); this.left--; this.wait = this.left ? 0.16 : range(this.rng, 1.3, 2.2) }
      }
      if (this.left > 0) want.multiplyScalar(0.2) // it hangs still to shoot
      this.turn(to, 8 * dt)
    } else { this.high = 2; want.set(Math.sin(this.a), 0, Math.cos(this.a)) }
    for (const o of others) if (o !== this && o.kind === 'clerk' && o.real) { const x = v3().subVectors(this.pos, o.pos), l = x.length(); if (l < 2.6 && l > 0.01) want.addScaledVector(x, (2.6 - l) * 2 / l) }
    const alt = phys.planet.altitude(this.pos), room = phys.nearest(this.chest())
    want.addScaledVector(this.up, clamp((this.high + (room < 1.2 ? 2.5 : 0) - alt) * 2.4, -5, 7)); if (this.flinch > 0.5) want.multiplyScalar(0.3)
    this.vel.lerp(want, damp(3.2, dt)); this.pos.addScaledVector(this.vel, dt); this.up.copy(this.pos).normalize()
    if (phys.planet.altitude(this.pos) < 0.6) this.pos.copy(this.up).multiplyScalar(phys.planet.ground(this.up) + 0.6)
    flatten(this.facing, this.up).normalize()
    return shots
  }
}

/** A Notary: vouches for everybody else. Shoot it first. */
export class Notary extends Grunt {
  /** Who it is vouching for right now. */
  wards: Grunt[] = []
  private every = 1; seal = true
  override get has() { return this.seal ? 'plate' as const : null }
  override rob() { this.seal = false; this.wards.forEach((w) => { w.shield = 0 }); this.wards = []; this.panic(); return 'plate' as const }
  override think(phys: PlanetPhysics, g: number, target: Target, others: Grunt[], dt: number): Shot[] {
    this.flinch = Math.max(0, this.flinch - dt * 5); this.windup = Math.max(0, this.windup - dt)
    const to = v3().subVectors(target.pos, this.pos), d = to.length(); flatten(to, this.up).normalize()
    this.watch(phys, target, d, dt)
    const vel = v3(); this.wards = this.wards.filter((w) => w.real && w.shield > 0 && w.pos.distanceTo(this.pos) < 30)
    if (this.awake && target.alive) {
      if (this.seal && (this.every -= dt) < 0) {
        const near = others.filter((o) => o.real && o !== this && o.team !== 'beast' && o.kind !== 'notary' && o.shield < 10 && o.pos.distanceTo(this.pos) < 26).sort((a, b) => b.most - a.most).slice(0, 3)
        for (const o of near) { o.shield = 45 * (this.most / this.def.health); if (!this.wards.includes(o)) this.wards.push(o) }
        this.every = near.length ? 5 : 1; if (near.length) this.windup = 0.6
      }
      // Stays behind its friends, and backs away from you.
      const friend = others.filter((o) => o.real && o !== this && o.team !== 'beast').sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos))[0]
      const go = d < 15 || this.mood === 'scramble' ? to.clone().negate() : friend && friend.pos.distanceTo(this.pos) > 9 ? flatten(friend.pos.clone().sub(this.pos), this.up) : d > 34 ? to.clone() : to.clone().applyAxisAngle(this.up, 1.5)
      vel.copy(steer(phys, this.pos, this.up, go.normalize(), this.side)).multiplyScalar(d < 15 ? this.def.run : this.def.speed * 0.6)
    }
    if (this.mood === 'scramble' && (this.t -= dt) < 0) this.set('advance')
    this.turn(to, 7 * dt); this.go(vel, phys, g, dt)
    return []
  }
}

/** A Bailiff: slow, very large, and bolted into three plates you can take one by one. */
export class Bailiff extends Grunt {
  private wait = 1.5; private left = 0; private stomp = 0
  /** Seconds until its foot comes down. */
  get stomping() { return this.stomp }
  constructor(id: number, kind: FoeId, pos: V3, covers: V3[], rng: Rng) { super(id, kind, pos, covers, rng); this.plates = 3 }
  override get has() { return this.plates > 0 ? 'plate' as const : this.armed ? 'gun' as const : null }
  override chest(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, 1.85) }
  override head(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, 2.75) }
  override balls(): Ball[] { const c = (h: number, r: number, crit = false) => ({ c: this.pos.clone().addScaledVector(this.up, h), r, crit }); return [c(2.75, 0.34, true), c(1.95, 0.72), c(1.2, 0.62), c(0.5, 0.5)] }
  override rob() { const w = this.has; if (w === 'plate') this.plates--; else if (w) this.armed = false; this.robbed = true; this.awake = true; this.flinch = 1; this.wait = Math.max(this.wait, 0.9); this.stomp = 0; this.left = 0; return w }
  override think(phys: PlanetPhysics, g: number, target: Target, _o: Grunt[], dt: number): Shot[] {
    this.flinch = Math.max(0, this.flinch - dt * 5); this.windup = Math.max(0, this.windup - dt)
    const to = v3().subVectors(target.pos, this.pos), d = to.length(), shots: Shot[] = []; flatten(to, this.up).normalize()
    this.watch(phys, target, d, dt)
    const vel = v3(), quick = 1 + (3 - this.plates) * 0.22
    if (this.awake && target.alive) {
      this.wait -= dt * quick
      if (this.stomp > 0) { if ((this.stomp -= dt) <= 0) { shots.push({ dir: this.up.clone(), speed: 0, damage: 24, melee: 6.5, jumpable: true }); this.wait = 1.4 } }
      else if (this.left > 0) {
        if (this.wait < 0) { for (const s of [-0.09, 0, 0.09]) shots.push({ dir: this.spray(target.eye.clone().addScaledVector(this.up, -0.4), 0.02).applyAxisAngle(this.up, s), speed: this.def.bulletSpeed, damage: this.def.bulletDamage }); this.left--; this.wait = this.left ? 0.32 : 1.9 }
      } else if (this.wait < 0 && this.seen) {
        if (d < 6.5) { this.stomp = 0.85; this.windup = 0.85 } else if (this.armed && d < 45 && !target.down) { this.left = 4; this.windup = this.def.windup; this.wait = this.def.windup }
      }
      if (this.stomp <= 0) vel.copy(steer(phys, this.pos, this.up, to.clone(), this.side, 3)).multiplyScalar(d > 4 ? this.def.speed * quick * (this.left ? 0.4 : 1) : 0)
    }
    this.turn(to, this.def.turn * dt); this.go(vel, phys, g, dt)
    return shots
  }
}

/** A Skitter: small, quick, never alone. Goes round you, then for your ankles. Hates light. */
export class Skitter extends Grunt {
  private leap = 0; private beat = Math.random() * 1.5; private wait = 0.6 + Math.random(); private way = Math.random() < 0.5 ? 1 : -1
  /** Set by the world: somewhere lit to stay out of. */
  shy: { at: V3; r: number }[] = []
  override chest(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, 0.45) }
  override head(out = v3()) { return this.chest(out).addScaledVector(this.facing, 0.42) }
  override balls(): Ball[] { return [{ c: this.chest(), r: 0.46, crit: false }, { c: this.head(), r: 0.22, crit: true }] }
  override get has() { return null }
  override think(phys: PlanetPhysics, g: number, target: Target, others: Grunt[], dt: number): Shot[] {
    this.flinch = Math.max(0, this.flinch - dt * 5); this.windup = Math.max(0, this.windup - dt)
    const to = v3().subVectors(target.pos, this.pos), d = to.length(), shots: Shot[] = []; flatten(to, this.up).normalize()
    this.watch(phys, target, d, dt)
    let go = v3(), pace = 0
    if (this.awake && target.alive) {
      if (this.leap > 0) { this.leap -= dt; if (d < 1.7) { this.leap = 0; this.wait = range(this.rng, 0.9, 1.7); shots.push({ dir: to.clone(), speed: 0, damage: this.def.bulletDamage, melee: 2.1 }) } this.go(v3().copy(to).multiplyScalar(10.5), phys, g, dt); return shots }
      this.wait -= dt
      if (this.windup > 0 && this.windup - dt <= 0) { this.leap = 0.55; this.vel.addScaledVector(this.up, 4.6) }
      if (this.wait < 0 && d < 5.5 && this.windup <= 0 && (target.ask?.(this, this.def.windup + 0.6) ?? true)) { this.windup = this.def.windup; this.wait = range(this.rng, 1.2, 2) }
      // Runs a little, stops a little, like anything small.
      this.beat = (this.beat + dt) % 1.6
      pace = this.windup > 0 || (d < 9 && this.beat > 0.85) ? 0 : d > 9 ? this.def.run : this.def.speed; go = d > 7 ? to.clone().applyAxisAngle(this.up, 0.5 * this.way) : to.clone().applyAxisAngle(this.up, (d < 4 ? 2.1 : 1.35) * this.way)
      if (this.rng() < dt * 0.4) this.way = -this.way
    }
    for (const s of this.shy) if (this.pos.distanceTo(s.at) < s.r) { go = flatten(this.pos.clone().sub(s.at), this.up); pace = this.def.run; this.windup = 0 }
    for (const o of others) if (o !== this && o.real && o.kind === 'skitter') { const x = v3().subVectors(this.pos, o.pos), l = x.length(); if (l < 1.6 && l > 0.01) go.addScaledVector(x, (1.6 - l) / l) }
    const vel = go.lengthSq() > 0.01 ? steer(phys, this.pos, this.up, go.normalize(), this.side).clone().multiplyScalar(pace) : v3()
    this.turn(this.windup > 0 || d < 5 ? to : flatten(vel.lengthSq() > 1 ? vel.clone() : to, this.up).normalize(), 11 * dt); this.go(vel, phys, g, dt)
    return shots
  }
}

/** A Burrower: swims under the ground towards the loudest thing, and does not care whose side that is on. */
export class Burrower extends Grunt {
  /** 0 underground, up to 1 fully out. */
  out = 0
  /** Seconds until it comes up; the ground shows it. */
  rise = 0
  private stay = 0; private rest = 1.5; private bit = false; private goal: V3 | null = null
  /** The loudest thing it knows of. */
  noise: { pos: V3; loud: number } | null = null
  override get real() { return this.alive && this.out > 0.35 }
  override get has() { return null }
  override chest(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, 1.3 * this.out) }
  override head(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, 2.5 * this.out) }
  override balls(): Ball[] { return [{ c: this.head(), r: 0.5, crit: true }, { c: this.pos.clone().addScaledVector(this.up, 1.6 * this.out), r: 0.72, crit: false }, { c: this.pos.clone().addScaledVector(this.up, 0.6 * this.out), r: 0.85, crit: false }] }
  override think(phys: PlanetPhysics, _g: number, _t: Target, _o: Grunt[], dt: number): Shot[] {
    this.flinch = Math.max(0, this.flinch - dt * 5)
    const shots: Shot[] = []
    if (this.rise > 0) {
      if ((this.rise -= dt) <= 0) { this.stay = 2.6; this.bit = false }
    } else if (this.stay > 0) {
      this.stay -= dt; this.out = Math.min(1, this.out + dt * 7)
      if (this.out > 0.5 && !this.bit) { this.bit = true; shots.push({ dir: this.up.clone(), speed: 0, damage: this.def.bulletDamage, melee: 3.4, mauls: 170 }) }
      if (this.stay <= 0) this.rest = 2.4
    } else {
      this.out = Math.max(0, this.out - dt * 2.5); this.rest -= dt
      const n = this.noise
      if (n && n.loud > 0.15 && this.rest < 0.6) this.goal = n.pos.clone()
      if (this.goal && this.out === 0) {
        const to = flatten(this.goal.clone().sub(this.pos), this.up), d = to.length()
        if (d < 1.6 && this.rest <= 0) { this.rise = this.def.windup; this.windup = this.def.windup; this.goal = null } else if (d > 0.5) { this.pos.addScaledVector(to.divideScalar(d), Math.min(d, this.def.run * dt)); this.up.copy(this.pos).normalize(); this.pos.copy(this.up).multiplyScalar(phys.planet.ground(this.up)); this.facing.copy(to) }
      }
    }
    this.windup = Math.max(0, this.windup - dt)
    flatten(this.facing, this.up).normalize()
    return shots
  }
  override hurt(n: number) { super.hurt(n); if (this.alive && this.stay > 0.5 && this.health < this.most * 0.4) this.stay = 0.5 }
}

export function makeFoe(id: number, kind: FoeId, pos: V3, covers: V3[], rng: Rng): Grunt {
  const C = { clerk: Clerk, notary: Notary, bailiff: Bailiff, skitter: Skitter, burrower: Burrower, assessor: Assessor }[kind as 'clerk'] ?? Grunt
  return new C(id, kind, pos, covers, rng)
}
