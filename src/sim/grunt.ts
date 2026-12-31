import { anyTangent, damp, flatten, v3, type V3 } from '../core/math'
import { range, type Rng } from '../core/rng'
import { GRUNT } from '../data/tuning'
import { walk, type PlanetPhysics, type Walker } from '../world/physics'

export type Mood = 'idle' | 'advance' | 'shoot' | 'toCover' | 'hide' | 'home'
export interface Target { pos: V3; eye: V3; alive: boolean }

/** Turn a wanted direction into one that goes round props. Shared with the test bot. */
export function steer(phys: PlanetPhysics, pos: V3, up: V3, want: V3, side: { v: number; t: number }, look = 2.6): V3 {
  const from = v3().copy(pos).addScaledVector(up, 0.7)
  const clear = (d: V3) => {
    const r = v3().crossVectors(d, up).multiplyScalar(0.36)
    return phys.rayProps(v3().copy(from).add(r), d, look) === Infinity && phys.rayProps(v3().copy(from).sub(r), d, look) === Infinity
  }
  if (side.t <= 0 && clear(want)) return want
  if (side.t <= 0) side.v = 0
  for (const a of [0.45, 0.9, 1.35, 1.8, 2.4]) {
    for (const s of side.v ? [side.v] : [1, -1]) {
      const d = want.clone().applyAxisAngle(up, a * s)
      if (clear(d)) { side.v = s; side.t = 0.35; return d }
    }
  }
  side.v = -side.v
  return want
}

/** The one enemy of milestone 1: chases, shoots in bursts, runs for cover and peeks. */
export class Grunt implements Walker {
  pos = v3(); vel = v3(); up = v3(); grounded = false
  facing: V3
  health = GRUNT.health
  mood: Mood = 'idle'
  crouch = 0
  flinch = 0
  gone = 0 // seconds since death
  windup = 0
  awake = false
  readonly home: V3
  private t = 0
  private shots = 0
  private lost = 0
  private spot: V3 | null = null
  private side = { v: 0, t: 0 }
  private seen = false
  private look = 0
  private strafe = 1
  private stuck = 0

  constructor(readonly id: number, pos: V3, readonly covers: V3[], private rng: Rng) {
    this.pos.copy(pos); this.home = pos.clone(); this.up.copy(pos).normalize()
    this.facing = anyTangent(this.up).applyAxisAngle(this.up, rng() * 6.28)
    this.t = rng() * 2
  }
  get alive() { return this.health > 0 }
  chest(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, 1.25 - this.crouch * 0.55) }
  head(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, 1.62 - this.crouch * 0.62) }

  hurt(n: number) {
    this.health -= n; this.flinch = 1; this.awake = true
    // Being hit makes hiding attractive.
    if (this.alive && this.mood !== 'toCover' && this.mood !== 'hide' && this.rng() < 0.45) this.set('toCover')
  }
  private set(m: Mood, t = 0) { this.mood = m; this.t = t; if (m === 'toCover') this.spot = null; if (m === 'shoot') this.shots = 0 }

  private pickCover(phys: PlanetPhysics, target: Target, others: Grunt[]): V3 | null {
    let best: V3 | null = null, score = Infinity
    for (const c of this.covers) {
      const dt = c.distanceTo(target.pos), d = c.distanceTo(this.pos)
      if (dt < 7 || dt > 42 || d > 28) continue
      if (others.some((o) => o !== this && o.alive && (o.spot ?? o.pos).distanceTo(c) < 1.8)) continue
      const s = d + Math.abs(dt - 17) * 0.4
      if (s >= score) continue
      if (phys.sees(target.eye, c.clone().addScaledVector(this.up, 0.95))) continue
      best = c; score = s
    }
    return best
  }

  /** Returns a shot direction when it fires. */
  think(phys: PlanetPhysics, gravity: number, target: Target, others: Grunt[], dt: number): V3 | null {
    this.t -= dt; this.side.t -= dt; this.flinch = Math.max(0, this.flinch - dt * 5)
    const to = v3().subVectors(target.pos, this.pos), dist = to.length()
    flatten(to, this.up).normalize()
    if ((this.look -= dt) <= 0) {
      this.look = 0.12 + this.rng() * 0.08
      this.seen = target.alive && dist < GRUNT.leash && phys.sees(this.head(), target.eye)
      if (!this.awake && this.seen && dist < GRUNT.see) this.awake = true
    }
    this.lost = this.seen ? 0 : this.lost + dt
    let go: V3 | null = null, pace = GRUNT.speed, face: V3 = to, shot: V3 | null = null, low = 0

    if (!this.awake || !target.alive) { if (this.mood !== 'home') this.set('idle', this.t) }
    else if (this.mood === 'idle' || this.mood === 'home') this.set('advance')
    if (this.awake && this.lost > 7 && dist > 60) { this.awake = false; this.set('home') }

    switch (this.mood) {
      case 'idle': face = this.facing; break
      case 'home': {
        go = flatten(v3().subVectors(this.home, this.pos), this.up)
        if (go.length() < 2) { go = null; this.set('idle') } else face = go.normalize()
        break
      }
      case 'advance': {
        if (!this.seen || dist > GRUNT.far) { go = to.clone(); pace = GRUNT.run }
        else if (dist < GRUNT.near * 0.6) go = to.clone().negate()
        else go = to.clone().applyAxisAngle(this.up, 1.4 * this.strafe)
        if (this.seen && dist < GRUNT.far + 6 && this.t < -0.35) { this.windup = GRUNT.windup; this.set('shoot', GRUNT.windup) }
        break
      }
      case 'shoot': {
        this.windup = Math.max(0, this.windup - dt)
        if (this.t > 0) break
        if (!this.seen && this.shots === 0) { this.set('advance', 0.2); break }
        // Aim at the chest, with a little lead so running in a straight line is not free.
        const at = target.eye.clone().addScaledVector(this.up, -0.35)
        shot = at.sub(this.head()).normalize()
        const s = GRUNT.spread
        shot.x += range(this.rng, -s, s); shot.y += range(this.rng, -s, s); shot.z += range(this.rng, -s, s)
        shot.normalize()
        this.t = GRUNT.shotGap
        if (++this.shots >= GRUNT.burst) {
          this.strafe = this.rng() < 0.5 ? -1 : 1
          if (this.rng() < 0.6) this.set('toCover', 4); else this.set('advance', this.rng() * 0.7)
        }
        break
      }
      case 'toCover': {
        if (!this.spot) { this.spot = this.pickCover(phys, target, others); this.t = 4; if (!this.spot) { this.set('advance', 0.3); break } }
        go = flatten(v3().subVectors(this.spot, this.pos), this.up); pace = GRUNT.run
        if (go.length() < 0.7) { go = null; this.set('hide', range(this.rng, GRUNT.coverMin, GRUNT.coverMax)) }
        else if (this.t < 0) this.set('advance')
        else face = go.normalize()
        break
      }
      case 'hide': {
        low = 1
        const flanked = this.seen && this.crouch > 0.97 && dist < 40
        if (this.t < 0 || flanked) this.set('advance', flanked ? 0.1 : 0)
        break
      }
    }
    this.crouch += (low - this.crouch) * damp(12, dt)

    const vel = v3()
    if (go && go.lengthSq() > 0.01) {
      vel.copy(steer(phys, this.pos, this.up, go.normalize(), this.side)).multiplyScalar(pace * (1 - this.flinch * 0.6))
      const moving = flatten(this.vel.clone(), this.up).length()
      this.stuck = moving < 0.6 ? this.stuck + dt : 0
      if (this.stuck > 0.7) { this.side.v = -(this.side.v || 1); this.side.t = 0.8; this.stuck = 0; this.strafe = -this.strafe }
    }
    for (const o of others) {
      if (o === this || !o.alive) continue
      const d = v3().subVectors(this.pos, o.pos), l = d.length()
      if (l < 1.1 && l > 1e-4) vel.addScaledVector(d.divideScalar(l), (1.1 - l) * 6)
    }
    const rise = this.vel.dot(this.up), flat = flatten(this.vel.clone(), this.up)
    flat.lerp(vel, damp(this.grounded ? 11 : 2, dt))
    this.vel.copy(flat).addScaledVector(this.up, rise)
    this.facing.lerp(face, damp(10, dt)); flatten(this.facing, this.up)
    if (this.facing.lengthSq() < 1e-4) this.facing.copy(anyTangent(this.up))
    this.facing.normalize()
    walk(this, phys, gravity, dt, [this.facing])
    return shot
  }
}

/** Places to hide: points just outside every low box in a camp. */
export function coverSpots(phys: PlanetPhysics, center: V3, radius: number): V3[] {
  const out: V3[] = []
  for (const p of phys.planet.props) {
    if (!['crate', 'wall', 'hut'].includes(p.kind) || p.pos.distanceTo(center) > radius + 6) continue
    for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0.6, 1], [-0.6, 1], [0.6, -1], [-0.6, -1]]) {
      const local = v3(sx * (p.half.x + (Math.abs(sx) === 1 ? 0.75 : 0)), 0, sz * (p.half.z + 0.75))
      const up = local.applyQuaternion(p.quat).add(p.pos).normalize()
      const pos = up.clone().multiplyScalar(phys.planet.ground(up))
      if (phys.nearest(pos.clone().addScaledVector(up, 0.8)) > 0.45) out.push(pos)
    }
  }
  return out
}
