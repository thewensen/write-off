import { anyTangent, clamp, damp, flatten, v3, type V3 } from '../core/math'
import { range, type Rng } from '../core/rng'
import { FIGHT, FOE, FOES, SIDEARM, type FoeDef, type FoeId } from '../data/tuning'
import { walk, type PlanetPhysics, type Walker } from '../world/physics'

export type Mood = 'idle' | 'advance' | 'shoot' | 'toCover' | 'hide' | 'home' | 'scramble'
export interface Target { pos: V3; eye: V3; vel: V3; alive: boolean; down: boolean; /** Where it looks. */ facing?: V3; /** Asks for a turn to attack. Without it, anybody may. */ ask?: (g: Grunt, time: number) => boolean }
export interface Shot { dir: V3; speed: number; damage: number; /** Not a bullet: hits everything this near. */ melee?: number; /** Where, if not at its feet. */ at?: V3; /** Misses anybody in the air. */ jumpable?: boolean; /** What it does to other enemies. */ mauls?: number }
export interface Ball { c: V3; r: number; crit: boolean }

/** A jump over something, or at somebody. `t` is below 0 while it gathers itself, then runs to `time`. */
export interface Leap { t: number; time: number; from: V3; to: V3; high: number; dir: V3; /** Where a hand goes on the way over. */ hand: V3 | null }
const GATHER = 0.17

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

/** One gang member. What it does in a fight comes from its kind; what it can do comes from what it still has. */
export class Grunt implements Walker {
  pos = v3(); vel = v3(); up = v3(); grounded = false
  facing: V3
  readonly def: FoeDef
  health: number
  /** Full health, and a shield somebody else gave it. */
  most: number; shield = 0
  robbed = false
  /** Somebody with a name, and better things. */
  named = ''
  /** How hard it hits. */
  hits = 1
  ember = 0
  /** Seconds left on fire, and damage a second. */
  burning = 0; burn = 0
  /** How much of its plate is left. */
  tough = 1
  mood: Mood = 'idle'
  crouch = 0
  flinch = 0
  gone = 0 // seconds since death
  /** Seconds until it gets up again, and whether it already did. */
  waits = 0; risen = false
  windup = 0
  awake = false
  armed = true
  door: boolean
  plates = 0
  get plate() { return this.plates > 0 }
  set plate(on: boolean) { this.plates = on ? 1 : 0 }
  readonly team
  /** Seconds until it has properly arrived. It can't be seen or hurt before that. */
  arrive = 0
  /** Lives in a camp and goes home to it. */
  camp = true
  /** Who it came with. Missions count these. */
  group = 'camp'
  /** Where a long shot is pointing, planet-local, and whether it still follows. */
  laser: V3 | null = null
  locked = false
  readonly home: V3
  protected t = 0
  private shots = 0
  private lost = 0
  private spot: V3 | null = null
  protected side = { v: 0, t: 0 }
  protected seen = false
  protected look = 0
  private strafe = 1
  private stuck = 0
  jump: Leap | null = null; private leapRest = 1.5
  /** Where it is walking to shoot from, and seconds left standing there. */
  private post: V3 | null = null; private postT = 0; private plant = 0
  /** Seconds it is too hurt to do anything, and how much it was hurt lately. */
  stagger = 0; private pain = 0; private calm = 0; private broke = false
  /** The next burst goes past you: it has only just seen you. */
  private wide = true; private off = v3()
  /** How hard it came down, 1 at the moment it lands. */
  landed = 0

  constructor(readonly id: number, readonly kind: FoeId, pos: V3, readonly covers: V3[], protected rng: Rng) {
    this.def = FOES[kind]; this.team = this.def.team; this.health = this.most = this.def.health; this.door = kind === 'doorman'
    this.pos.copy(pos); this.home = pos.clone(); this.up.copy(pos).normalize()
    this.facing = anyTangent(this.up).applyAxisAngle(this.up, rng() * 6.28)
    this.t = rng() * 2; this.strafe = rng() < 0.5 ? 1 : -1
  }
  get alive() { return this.health > 0 }
  /** Alive and here. */
  get real() { return this.health > 0 && this.arrive <= 0 }
  chest(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, 1.25 - this.crouch * 0.55) }
  head(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, 1.62 - this.crouch * 0.62) }
  /** It has to swing the door aside to shoot. That is your chance, and it lasts about a second. */
  get open() { return this.mood === 'shoot' && this.t < 0.28 }
  /** Would the door stop something flying along `dir`? Not from the side, from behind, or from well above. */
  blocks(dir: V3) { return this.door && this.alive && !this.open && -dir.dot(this.facing) > 0.5 }

  /** The parts a shot can hit. */
  balls(): Ball[] { return [{ c: this.head(), r: 0.27, crit: true }, { c: this.chest(), r: 0.46, crit: false }, { c: this.chest().addScaledVector(this.up, -0.5 + this.crouch * 0.2), r: 0.42, crit: false }, { c: this.pos.clone().addScaledVector(this.up, 0.3), r: 0.32, crit: false }] }

  // Shared by the kinds in foes.ts
  protected panic() { this.robbed = true; this.awake = true; this.flinch = 1; this.set('scramble', FOE.scramble) }
  protected watch(phys: PlanetPhysics, target: Target, d: number, dt: number) {
    if ((this.look -= dt) > 0) return
    this.look = 0.12 + this.rng() * 0.08; this.seen = target.alive && d < FOE.leash && phys.sees(this.head(), target.eye)
    if (this.seen && d < FOE.see) this.awake = true
  }
  protected spray(at: V3, s: number) { const d = v3().subVectors(at, this.chest()).normalize(); d.x += range(this.rng, -s, s); d.y += range(this.rng, -s, s); d.z += range(this.rng, -s, s); return d.normalize() }
  protected turn(face: V3, most: number) {
    const f = flatten(face.clone(), this.up).normalize(), angle = Math.atan2(v3().crossVectors(this.facing, f).dot(this.up), this.facing.dot(f))
    this.facing.applyAxisAngle(this.up, clamp(angle, -most, most)); flatten(this.facing, this.up).normalize()
  }
  protected go(vel: V3, phys: PlanetPhysics, gravity: number, dt: number) {
    const rise = this.vel.dot(this.up), flat = flatten(this.vel.clone(), this.up)
    flat.lerp(vel.multiplyScalar(1 - this.flinch * 0.4), damp(this.grounded ? 9 : 2, dt)); this.vel.copy(flat).addScaledVector(this.up, rise)
    walk(this, phys, gravity, dt, [this.facing])
  }

  hurt(n: number) {
    this.health -= n; this.flinch = 1; this.awake = true
    if (!this.alive) { this.laser = null; this.jump = null; return }
    this.pain += n
    if (this.pain > this.most * FIGHT.staggerAt && this.calm <= 0 && this.mood !== 'scramble') { this.stagger = FIGHT.stagger; this.calm = FIGHT.staggerRest; this.pain = 0; if (this.mood === 'shoot') this.set('advance', 0.4) }
    if (this.kind === 'longshot' && this.mood === 'shoot' && !this.locked && this.rng() < 0.5) this.set('toCover') // a hit spoils the aim
  }
  /** What could be taken from it, best first. */
  get has(): 'door' | 'plate' | 'gun' | null { return this.door ? 'door' : this.plate ? 'plate' : this.armed ? 'gun' : null }
  rob(): 'door' | 'plate' | 'gun' | null {
    const what = this.has
    if (what === 'door') this.door = false; else if (what === 'plate') this.plate = false; else if (what === 'gun') this.armed = false
    this.robbed = true; this.took = what
    this.awake = true; this.flinch = 1; this.set('scramble', FOE.scramble)
    return what
  }
  private took: 'door' | 'plate' | 'gun' | null = null
  /** It gets back what you took. */
  giveBack() { const w = this.took; if (!w) return false; this.took = null; this.robbed = false; if (w === 'door') this.door = true; else if (w === 'plate') this.plate = true; else this.armed = true; return true }
  /** Stronger the further you get. */
  grow(k: number) { this.health *= k; this.most *= k }
  protected set(m: Mood, t = 0) {
    this.mood = m; this.t = t
    if (m === 'toCover') this.spot = null
    if (m === 'shoot') this.shots = 0; else { this.laser = null; this.locked = false; this.windup = 0 }
  }

  /** Somewhere in the open to shoot from: in your view, at its own distance, near by, and not beside a friend. */
  private pickPost(phys: PlanetPhysics, target: Target, others: Grunt[], near: number, far: number): V3 | null {
    let best: V3 | null = null, score = -Infinity; const like = (near + far) / 2, out = flatten(v3().subVectors(this.pos, target.pos), this.up).normalize()
    for (const a of [-0.55, -0.3, 0.3, 0.55]) for (const r of [-2.5, 0.5]) {
      const dist = clamp(this.pos.distanceTo(target.pos) + r, near + 0.5, Math.max(near + 1, far - 0.5)), dir = out.clone().applyAxisAngle(this.up, a * Math.min(1, 9 / dist)), to = this.spotAt(phys, v3().copy(target.pos).addScaledVector(dir, dist))
      if (!to) continue
      const walk = to.distanceTo(this.pos); if (walk < 1.2) continue
      let s = this.rng() * 1.5 - Math.abs(dist - like) * 0.25 - Math.max(0, walk - 4) * 0.6 + a * this.strafe
      if (target.facing) s += dir.dot(target.facing) * 2.5
      for (const o of others) if (o !== this && o.real) s -= Math.max(0, 4 - (o.post ?? o.pos).distanceTo(to)) * 0.8
      if (s > score && phys.sees(to.clone().addScaledVector(this.up, 1.5), target.eye)) { best = to; score = s }
    }
    return best
  }

  private pickCover(phys: PlanetPhysics, target: Target, others: Grunt[]): V3 | null {
    let best: V3 | null = null, score = Infinity
    const like = this.kind === 'longshot' ? 28 : 17
    for (const c of this.covers) {
      const dt = c.distanceTo(target.pos), d = c.distanceTo(this.pos)
      if (dt < 7 || dt > 48 || d > 30) continue
      if (others.some((o) => o !== this && o.alive && (o.spot ?? o.pos).distanceTo(c) < 1.8)) continue
      const s = d + Math.abs(dt - like) * 0.5
      if (s >= score) continue
      if (phys.sees(target.eye, c.clone().addScaledVector(this.up, 0.95))) continue
      best = c; score = s
    }
    return best
  }

  /**
   * Looks for something low in the way and plans a jump over it: takes off here, puts a hand on the top edge, comes down on clear
   * ground behind. Everything is measured first, so the jump fits the thing it goes over.
   */
  private vault(phys: PlanetPhysics, dir: V3): Leap | null {
    const at = (f: number, h: number) => v3().copy(this.pos).addScaledVector(dir, f).addScaledVector(this.up, h), down = this.up.clone().negate(), near = phys.rayProps(at(0, 0.4), dir, 1.5)
    if (near === Infinity || phys.rayProps(at(0, 2.15), dir, near + 3) !== Infinity) return null
    const top = 2.15 - phys.rayProps(at(near + 0.12, 2.15), down, 2.15); if (!(top > 0.45 && top < 2.06)) return null
    for (let f = near + 0.75; f < near + 2.7; f += 0.35) { const to = this.spotAt(phys, at(f, 0)); if (to) return { t: -GATHER, time: 0.36 + f * 0.1 + Math.max(0, top - 0.9) * 0.14, from: this.pos.clone(), to, high: Math.max(0.5, top - 0.12), dir: dir.clone(), hand: at(near + 0.14, top) } }
    return null
  }
  /** Clear ground to land on, or nothing. */
  private spotAt(phys: PlanetPhysics, q: V3) { const u = q.clone().normalize(), to = u.clone().multiplyScalar(phys.planet.ground(u)); return Math.abs(to.length() - this.pos.length()) < 0.9 && phys.nearest(to.clone().addScaledVector(u, 0.5)) > 0.42 && phys.nearest(to.clone().addScaledVector(u, 1.3)) > 0.4 ? to : null }
  /** In the air: along the line that was planned, staying up a little longer at the top. */
  private fly(l: Leap, dt: number) {
    l.t += dt; const k = clamp(l.t / l.time, 0, 1), was = this.pos.clone(), high = l.high * (1 - Math.abs(2 * k - 1) ** (l.hand && k < 0.5 ? 1.8 : 2.5))
    this.facing.lerp(l.dir, damp(16, dt)); this.grounded = l.t < 0
    if (l.t >= 0) { this.pos.lerpVectors(l.from, l.to, k); const r = l.from.length() + (l.to.length() - l.from.length()) * k; this.up.copy(this.pos).normalize(); this.pos.copy(this.up).multiplyScalar(r + high); this.vel.subVectors(this.pos, was).divideScalar(dt) } else this.vel.multiplyScalar(1 - damp(9, dt))
    flatten(this.facing, this.up).normalize()
    if (k >= 1) { this.jump = null; this.grounded = true; this.landed = 1; this.leapRest = 3; this.vel.copy(l.dir).multiplyScalar(2); flatten(this.vel, this.up) }
  }

  think(phys: PlanetPhysics, gravity: number, target: Target, others: Grunt[], dt: number): Shot[] {
    const k = this.def, g = this.armed ? k : { ...k, ...SIDEARM, near: 3, far: 11 }, sniper = this.kind === 'longshot' && this.armed
    this.t -= dt; this.side.t -= dt; this.flinch = Math.max(0, this.flinch - dt * 5); this.landed = Math.max(0, this.landed - dt * 2.6); this.leapRest -= dt
    this.pain = Math.max(0, this.pain - this.most * 0.25 * dt); this.calm -= dt; this.plant -= dt; this.postT -= dt
    if (this.stagger > 0) { this.stagger -= dt; this.flinch = Math.max(this.flinch, 0.5) } // it stays bent over, and nothing else happens
    if (this.jump) { this.fly(this.jump, dt); return [] }
    const to = v3().subVectors(target.pos, this.pos), dist = to.length()
    flatten(to, this.up).normalize()
    if ((this.look -= dt) <= 0) {
      this.look = 0.1 + this.rng() * 0.08
      this.seen = target.alive && dist < FOE.leash && phys.sees(this.head(), target.eye)
      if (!this.awake && this.seen && dist < FOE.see) this.awake = true
    }
    this.lost = this.seen ? 0 : this.lost + dt
    if (this.lost > FIGHT.forget) this.wide = true
    if (!this.broke && this.awake && !this.door && this.kind !== 'rusher' && this.health < this.most * FIGHT.breaks && this.mood !== 'scramble' && !target.down) { this.broke = true; this.set('toCover', 4) }
    let go: V3 | null = null, pace = k.speed, face: V3 = to, low = 0
    const shots: Shot[] = []

    if (this.mood !== 'scramble') {
      if (!this.awake || !target.alive) { if (this.mood !== 'home') this.set('idle', this.t) }
      else if (this.mood === 'idle' || this.mood === 'home') this.set('advance', this.rng() * 0.4)
      if (this.awake && this.lost > 7 && dist > 60 && this.camp) { this.awake = false; this.set('home') }
    }

    switch (this.mood) {
      case 'idle': face = this.facing; break
      case 'home': {
        go = flatten(v3().subVectors(this.home, this.pos), this.up)
        if (go.length() < 2) { go = null; this.set('idle') } else face = go.normalize()
        break
      }
      case 'scramble': { // robbed: waves its arms and runs from you in a panic
        go = to.clone().negate().applyAxisAngle(this.up, Math.sin(this.t * 4 + this.id) * 1.2); pace = k.speed * 0.9; face = go.clone()
        if (this.t < 0) this.set('advance', 0.2) // with nothing left to lose, it comes at you
        break
      }
      case 'advance': {
        if (!this.seen || dist > g.far) { go = to.clone(); pace = k.run; this.post = null } else if (dist < g.near * 0.8) go = to.clone().negate()
        else if (this.kind === 'doorman' && this.door) { go = to.clone().applyAxisAngle(this.up, 0.5 * this.strafe) }
        else if (sniper) go = null
        // Walk to a place, stop there, look at you. Then another place.
        else if (this.post) { go = flatten(v3().subVectors(this.post, this.pos), this.up); pace = k.speed; if (go.length() < 0.5 || this.postT < 0) { go = null; this.post = null; this.plant = range(this.rng, FIGHT.plant[0], FIGHT.plant[1]) } }
        else if (this.plant <= 0) { this.post = this.pickPost(phys, target, others, g.near, g.far); this.postT = 2; if (!this.post) this.plant = 0.5 }
        // Nobody plays ring-a-roses round a box for long.
        if (this.lost > 2.5 && dist < 14 && Math.sin(this.lost * 2.2) > -0.2) go = null
        // A rusher weaves on its way in.
        if (this.kind === 'rusher' && dist > g.far) go = to.clone().applyAxisAngle(this.up, Math.sin(this.t * 1.6 + this.id) * 0.35)
        // Someone on the floor is not worth hiding from, and gets a fair chance.
        if (target.down) { if (dist < 14) go = null; break }
        if (this.seen && dist < g.far + (sniper ? 25 : 1.5) && this.t < 0 && this.stagger <= 0 && (target.ask?.(this, g.windup + g.burst * g.shotGap) ?? true)) {
          this.set('shoot', g.windup); this.windup = g.windup; this.post = null
          const side = v3().crossVectors(to, this.up).normalize(); this.off.set(0, 0, 0)
          if (this.wide && !sniper && target.ask) this.off.copy(side).multiplyScalar(range(this.rng, FIGHT.wide[0], FIGHT.wide[1]) * (this.rng() < 0.5 ? -1 : 1))
          this.wide = false
        }
        break
      }
      case 'shoot': {
        if (target.down) { this.set('advance', 1); break }
        this.windup = Math.max(0, this.windup - dt)
        const at = target.eye.clone().addScaledVector(this.up, -0.35).add(this.off)
        if (sniper) at.addScaledVector(flatten(target.vel.clone(), this.up), FOE.lead) // aims where you are going: change direction
        if (sniper && this.shots === 0) {
          if (this.t > FOE.lock) { if (!this.seen) { this.set('advance', 0.3); break } this.laser = at } else this.locked = true
        }
        if (this.kind === 'rusher' && this.armed) { go = to.clone(); pace = k.speed * 0.55 } // keeps coming while it winds up
        if (this.t > 0) break
        if (!this.seen && this.shots === 0 && !sniper) { this.set('advance', 0.2); break }
        for (let i = 0; i < g.pellets; i++) {
          const d = v3().subVectors(this.laser ?? at, this.head().addScaledVector(this.up, -0.25)).normalize(), s = g.spread
          d.x += range(this.rng, -s, s); d.y += range(this.rng, -s, s); d.z += range(this.rng, -s, s)
          shots.push({ dir: d.normalize(), speed: g.bulletSpeed, damage: g.bulletDamage })
        }
        this.t = g.shotGap
        if (++this.shots >= g.burst) {
          this.strafe = this.rng() < 0.5 ? -1 : 1; this.plant = FIGHT.after
          if (sniper && others.some((o) => o !== this && o.alive)) this.set('toCover', 4); else this.set('advance', g.rest * range(this.rng, 0.7, 1.3))
        }
        break
      }
      case 'toCover': {
        if (!this.spot) { this.spot = this.pickCover(phys, target, others); this.t = 4; if (!this.spot) { this.set('advance', 0.6); break } }
        go = flatten(v3().subVectors(this.spot, this.pos), this.up); pace = k.run
        if (go.length() < 0.4) { go = null; this.set('hide', range(this.rng, FOE.coverMin, FOE.coverMax)) }
        else if (this.t < 0) this.set('advance')
        else face = go.normalize()
        break
      }
      case 'hide': {
        low = 1
        const flanked = this.seen && this.crouch > 0.97 && dist < 40
        if (this.t < 0 || flanked || target.down) this.set('advance', flanked ? 0.1 : 0)
        break
      }
    }
    if (this.stagger > 0) go = null
    this.crouch += (low - this.crouch) * damp(12, dt)

    const vel = v3()
    if (go && go.lengthSq() > 0.01 && this.grounded && this.leapRest < 0 && !this.door && this.mood !== 'shoot' && this.mood !== 'idle') {
      this.leapRest = 0.22; const dir = flatten(go.clone(), this.up).normalize()
      this.jump = this.vault(phys, dir)
      // A rusher covers the last stretch in a bound. You see it crouch first.
      if (!this.jump && this.kind === 'rusher' && this.mood === 'advance' && this.seen && dist > g.far + 2 && dist < g.far + 12 && Math.sin(this.lost + this.t * 1.7 + this.id) > 0.2 && phys.rayProps(v3().copy(this.pos).addScaledVector(this.up, 0.7), dir, 4.6) === Infinity) {
        const to = this.spotAt(phys, v3().copy(this.pos).addScaledVector(dir, 3.5)); this.leapRest = 5; if (to) this.jump = { t: -GATHER, time: 0.62, from: this.pos.clone(), to, high: 0.75, dir, hand: null }
      }
      if (this.jump) return shots
    }
    if (go && go.lengthSq() > 0.01) {
      vel.copy(steer(phys, this.pos, this.up, go.normalize(), this.side)).multiplyScalar(pace * (1 - this.flinch * 0.6) * (1 - this.landed * 0.5))
      const moving = flatten(this.vel.clone(), this.up).length()
      this.stuck = moving < 0.6 ? this.stuck + dt : 0
      if (this.stuck > 0.7) { this.side.v = -(this.side.v || 1); this.side.t = 0.8; this.stuck = 0; this.strafe = -this.strafe }
    }
    for (const o of others) {
      if (o === this || !o.real) continue
      const d = v3().subVectors(this.pos, o.pos), l = d.length()
      if (l < 1.3 && l > 1e-4) vel.addScaledVector(d.divideScalar(l), (1.3 - l) * 6)
    }
    const rise = this.vel.dot(this.up), flat = flatten(this.vel.clone(), this.up)
    flat.lerp(vel, damp(!this.grounded ? 2 : go ? FIGHT.accel : 12, dt))
    this.vel.copy(flat).addScaledVector(this.up, rise)
    // Turning takes time, most of all behind a door: that is how you get round it.
    const angle = Math.atan2(v3().crossVectors(this.facing, face).dot(this.up), this.facing.dot(face)), most = (this.door ? k.turn * (this.mood === 'shoot' ? 0.5 : 1) : 8) * dt
    this.facing.applyAxisAngle(this.up, clamp(angle * damp(12, dt), -most, most)); flatten(this.facing, this.up).normalize()
    walk(this, phys, gravity, dt, [this.facing])
    return shots
  }
}

/** Places to hide: points just outside every low box in a camp. */
export function coverSpots(phys: PlanetPhysics, center: V3, radius: number): V3[] {
  const out: V3[] = []
  for (const p of phys.planet.props) {
    if (!['crate', 'wall', 'hut', 'slab'].includes(p.kind) || p.pos.distanceTo(center) > radius + 6) continue
    for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0.6, 1], [-0.6, 1], [0.6, -1], [-0.6, -1]]) {
      const local = v3(sx * (p.half.x + (Math.abs(sx) === 1 ? 0.75 : 0)), 0, sz * (p.half.z + 0.75))
      const up = local.applyQuaternion(p.quat).add(p.pos).normalize()
      const pos = up.clone().multiplyScalar(phys.planet.ground(up))
      if (phys.nearest(pos.clone().addScaledVector(up, 0.8)) > 0.45) out.push(pos)
    }
  }
  return out
}
