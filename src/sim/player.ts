import { Quaternion } from 'three'
import { anyTangent, clamp, damp, flatten, frame, v3, type V3 } from '../core/math'
import { AIM, DASH, GUNS, HANDS, HOOK, PLAYER, REPO, SLIDE, SLOTS, type GunDef, type GunId } from '../data/tuning'
import { walk, type PlanetPhysics, type Walker } from '../world/physics'
import type { Input } from './input'
import { build, starter, type Recipe } from './loot'

export type Moved = 'jump' | 'jump2' | 'slide' | 'dash' | 'hook' | 'hookMiss' | 'unhook'
/** Something taken from an enemy. */
export interface Loot { what: 'gun' | 'door' | 'plate'; gun?: Held; left: number; spent: boolean; /** The next one does not wait for this one. */ quick?: boolean }
/** A gun someone is carrying. */
export interface Held { id: GunId | 'launcher'; def: GunDef; ammo: number; /** Missing on borrowed guns. */ made?: Recipe }
const NOTHING: Held = { id: 'pistol', def: HANDS, ammo: 0 }
export const carry = (made: Recipe): Held => { const def = build(made); return { id: made.type, def, ammo: def.mag, made } }
/** A plain one from the shelf. */
export const issue = (id: GunId): Held => (id === 'pistol' || id === 'shotgun' || id === 'rifle' ? carry(starter(id)) : { id, def: GUNS[id], ammo: GUNS[id].mag })

/** The person on foot. Positions are relative to the planet they stand on. */
export class Player implements Walker {
  pos = v3(); vel = v3(); up = v3(0, 1, 0); grounded = false
  facing = v3(0, 0, -1)
  pitch = 0
  health = PLAYER.health; shield = PLAYER.shield; sinceHurt = 99
  dead = 0
  /** Seconds left to get a kill; 0 when standing. */
  down = 0
  slot = 0
  guns: Held[] = SLOTS.map(issue)
  reloading = 0; cooldown = 0; bloom = 0
  /** Counts down while a gun is being raised. */
  raising = 0
  recoil = 0
  /** How far the gun is up to your eye, 0 to 1. */
  sight = 0
  landed = 0
  loot: Loot | null = null
  repoRest = 0
  /** Something heavy on your shoulder. You can shoot, but not run. */
  load = ''
  eyeH = PLAYER.eye
  sliding = false; dashing = 0
  hook: V3 | null = null
  hookRest = 0
  private hookT = 0
  private slideRest = 0
  private dir = v3()
  private airJumps = 1; private dashes = 1
  private coyote = 0; private buffer = 0

  /** What is in your hands: a stolen gun while it lasts, or your own. */
  get held(): Held { return this.loot?.gun && !this.loot.spent ? this.loot.gun : this.guns[this.slot] ?? NOTHING }
  get empty() { return this.held === NOTHING }
  get gun(): GunDef { return this.held.def }
  /** How many times closer things look right now. Glass only zooms once your eye is at it. */
  get zoom() { const d = this.gun, k = d.scoped ? clamp(this.sight * 2 - 1, 0, 1) : this.sight; return 1 + ((d.zoom ?? AIM.zoom) - 1) * k * k * (3 - 2 * k) }
  /** Looking through a scope, not just raising it. */
  get glass() { return !!this.gun.scoped && this.sight > 0.5 }
  /** Bring the gun up, or let it down. */
  raiseSight(want: boolean, dt: number) {
    const on = want && !this.empty && !this.dead && this.reloading <= 0 && this.raising <= 0
    this.sight = clamp(this.sight + (on ? dt : -dt) / (this.gun.scoped ? AIM.glassTime : AIM.time), 0, 1)
  }
  /** How wide shots go: steadier when aimed. */
  get spread() { const d = this.gun, k = this.sight; return d.spread * (1 - k * (1 - (d.pellets > 1 ? AIM.pellets : d.scoped ? AIM.glassSpread : AIM.spread))) + this.bloom * (1 - k * (1 - AIM.bloom)) + (this.hook ? HOOK.sway : 0) }
  get stolen() { return this.held === this.loot?.gun }

  place(pos: V3, facing?: V3) {
    this.pos.copy(pos); this.up.copy(pos).normalize(); this.vel.set(0, 0, 0)
    this.facing.copy(facing ?? anyTangent(this.up)); flatten(this.facing, this.up)
    if (this.facing.lengthSq() < 1e-6) this.facing.copy(anyTangent(this.up))
    this.facing.normalize(); this.pitch = 0; this.grounded = false; this.sliding = false; this.dashing = 0; this.hook = null
  }
  look(yaw: number, pitch: number) {
    this.facing.applyAxisAngle(this.up, yaw).normalize()
    this.pitch = clamp(this.pitch + pitch, -1.5, 1.5)
  }
  aim(out = v3()) { return out.copy(this.facing).multiplyScalar(Math.cos(this.pitch)).addScaledVector(this.up, Math.sin(this.pitch)) }
  eye(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, this.eyeH) }
  view(out = new Quaternion()) { return frame(this.up, this.facing, out).multiply(new Quaternion().setFromAxisAngle(v3(1, 0, 0), this.pitch)) }

  /** Where a grapple would land: straight ahead first, then a little around it, so a near miss still catches. */
  findHook(phys: PlanetPhysics): V3 | null {
    const eye = this.eye(), aim = this.aim(), right = v3().crossVectors(aim, this.up).normalize(), over = v3().crossVectors(right, aim)
    for (const c of HOOK.cone) for (let i = 0; i < (c ? 8 : 1); i++) {
      const a = (i / 8) * Math.PI * 2, d = aim.clone().addScaledVector(right, Math.cos(a) * c).addScaledVector(over, Math.sin(a) * c).normalize()
      const t = c ? phys.rayProps(eye, d, HOOK.range) : phys.ray(eye, d, HOOK.range)
      if (t < HOOK.range && t > 3) return eye.addScaledVector(d, t)
    }
    return null
  }

  move(inp: Input, phys: PlanetPhysics, gravity: number, dt: number): Moved[] {
    const did: Moved[] = [], crawl = this.down > 0
    if (this.load) inp = { ...inp, sprint: false, dash: false, hook: false }
    const right = v3().crossVectors(this.facing, this.up)
    const wish = v3().addScaledVector(this.facing, inp.z).addScaledVector(right, inp.x)
    if (wish.lengthSq() > 1) wish.normalize()
    const going = wish.lengthSq() > 0.02
    let rise = this.vel.dot(this.up)
    const flat = flatten(this.vel.clone(), this.up)
    if (!this.hook) this.hookRest -= dt
    this.slideRest -= dt
    if (this.grounded) { this.airJumps = 1; this.dashes = 1 }

    // Presses
    if (inp.hook && !crawl) {
      if (this.hook) { this.hook = null; did.push('unhook') } else if (this.hookRest <= 0) {
        this.hook = this.findHook(phys)
        if (this.hook) { this.hookT = HOOK.time; this.hookRest = HOOK.rest; this.airJumps = 1; this.sliding = false; this.dashing = 0; did.push('hook'); if (this.grounded) { rise = 4; this.grounded = false } } else did.push('hookMiss')
      }
    }
    if (inp.dash && !crawl) {
      if (this.grounded && !this.sliding && this.slideRest <= 0) {
        this.dir.copy(going ? wish : this.facing).normalize()
        flat.copy(this.dir).multiplyScalar(Math.max(SLIDE.speed, flat.length() + 1)); this.sliding = true; did.push('slide')
      } else if (!this.grounded && this.dashes > 0) { this.dashes--; this.dir.copy(going ? wish : this.facing).normalize(); this.dashing = DASH.time; this.hook = null; did.push('dash') }
    }
    this.coyote = this.grounded ? PLAYER.coyote : this.coyote - dt
    this.buffer = inp.jump ? PLAYER.jumpBuffer : this.buffer - dt
    if (this.buffer > 0 && !crawl) {
      if (this.hook) { this.hook = null; rise = Math.max(rise, HOOK.hop); this.buffer = 0; did.push('unhook') }
      else if (this.coyote > 0) { rise = PLAYER.jumpSpeed; this.coyote = this.buffer = 0; this.grounded = false; this.sliding = false; did.push('jump') }
      else if (this.airJumps > 0 && inp.jump) { this.airJumps--; rise = PLAYER.airJump; this.buffer = 0; this.dashing = 0; did.push('jump2') }
    }

    // Speed along the ground
    let pull = gravity
    if (this.hook) {
      const to = v3().subVectors(this.hook, this.eye()), d = to.length()
      this.hookT -= dt; pull = gravity * 0.15
      const vel = flat.clone().addScaledVector(this.up, rise), want = to.divideScalar(d).multiplyScalar(HOOK.speed).addScaledVector(wish, 5), gap = want.sub(vel), l = gap.length()
      vel.addScaledVector(gap, Math.min(1, (HOOK.pull * dt) / (l || 1)))
      rise = vel.dot(this.up); flat.copy(flatten(vel, this.up))
      if (d < HOOK.near || this.hookT <= 0) { this.hook = null; rise = Math.max(rise * 0.6, HOOK.hop); did.push('unhook') }
    } else if (this.dashing > 0) {
      this.dashing -= dt; pull = 0; rise = 0
      flat.copy(this.dir).multiplyScalar(this.dashing > 0 ? DASH.speed : DASH.after)
    } else if (this.sliding) {
      const n = v3(); phys.planet.ground(this.up, n)
      const downhill = flatten(n, this.up)
      let s = flat.length()
      if (going && s > 0.1) { // steer a little
        const side = v3().crossVectors(flat, wish).dot(this.up) / s
        flat.applyAxisAngle(this.up, clamp(side, -1, 1) * SLIDE.steer * dt)
      }
      flat.addScaledVector(downhill, gravity * 0.7 * dt)
      s = flat.length(); flat.multiplyScalar(Math.max(0, s - SLIDE.drag * dt) / (s || 1))
      if (s < SLIDE.end || (!this.grounded && this.coyote < 0)) { this.sliding = false; this.slideRest = SLIDE.rest }
    } else {
      const top = crawl ? PLAYER.downWalk : this.load ? PLAYER.loadWalk : inp.sprint && inp.z > 0 && !inp.fire && !inp.aim ? PLAYER.sprint : PLAYER.walk * (this.grounded ? 1 - this.sight * (1 - AIM.walk) : 1), s = flat.length()
      if (!this.grounded && s > top) {
        // Fast in the air: keep the speed you earned, and only turn it.
        if (going) { flat.addScaledVector(wish, PLAYER.airAccel * dt); const l = flat.length(); if (l > s) flat.multiplyScalar(s / l) }
        flat.multiplyScalar(1 - 0.35 * dt)
      } else {
        const gap = wish.multiplyScalar(top).sub(flat), len = gap.length()
        const step = (this.grounded ? PLAYER.accel * (s > top + 1 ? 0.45 : 1) : PLAYER.airAccel) * dt
        flat.addScaledVector(gap, len > step ? step / len : 1)
      }
    }
    this.vel.copy(flat).addScaledVector(this.up, rise)

    const was = this.grounded, fall = -this.vel.dot(this.up)
    walk(this, phys, pull, dt, [this.facing, this.dir])
    this.landed = !was && this.grounded ? fall : 0
    const h = crawl ? PLAYER.downEye : this.sliding ? SLIDE.eye : PLAYER.eye
    this.eyeH += (h - this.eyeH) * damp(crawl ? 7 : 16, dt)
    return did
  }

  timers(dt: number) {
    this.cooldown -= dt; this.raising = Math.max(0, this.raising - dt); 
    const l = this.loot
    if (!l || l.quick) this.repoRest = Math.max(0, this.repoRest - dt)
    if (l && ((l.left -= dt) <= 0 || (!l.spent && l.gun && l.gun.ammo <= 0))) { if (l.spent) this.loot = null; else { l.spent = true; l.left = REPO.spare; this.raising = 0.2 } }
    this.bloom = Math.max(0, this.bloom - this.gun.bloomDecay * dt)
    // Most of the kick settles back by itself.
    const back = this.recoil * damp(9, dt)
    this.recoil -= back; this.pitch = clamp(this.pitch - back, -1.5, 1.5)
    this.sinceHurt += dt
    if (!this.down && this.sinceHurt > PLAYER.shieldDelay) this.shield = Math.max(this.shield, Math.min(PLAYER.shield, this.shield + PLAYER.shieldRate * dt))
  }
  hurt(n: number) {
    this.sinceHurt = 0
    const s = Math.min(this.shield, n)
    this.shield -= s; this.health -= n - s
    return this.health <= 0
  }
  heal() {
    this.health = PLAYER.health; this.shield = PLAYER.shield; this.dead = this.down = 0; this.reloading = 0; this.raising = 0; this.loot = null; this.load = ''; this.sight = 0; this.repoRest = this.hookRest = 0
    for (const g of this.guns) g.ammo = g.def.mag
    this.eyeH = PLAYER.eye
  }
}
