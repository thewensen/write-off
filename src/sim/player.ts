import { Quaternion } from 'three'
import { anyTangent, clamp, damp, flatten, frame, v3 } from '../core/math'
import { PISTOL, PLAYER } from '../data/tuning'
import { walk, type PlanetPhysics, type Walker } from '../world/physics'
import type { Input } from './input'

/** The person on foot. Positions are relative to the planet they stand on. */
export class Player implements Walker {
  pos = v3(); vel = v3(); up = v3(0, 1, 0); grounded = false
  facing = v3(0, 0, -1)
  pitch = 0
  health = PLAYER.health; shield = PLAYER.shield; sinceHurt = 99
  dead = 0
  ammo = PISTOL.mag; reloading = 0; cooldown = 0; bloom = 0
  recoil = 0
  landed = 0
  private coyote = 0; private buffer = 0

  place(pos: Player['pos'], facing?: Player['pos']) {
    this.pos.copy(pos); this.up.copy(pos).normalize(); this.vel.set(0, 0, 0)
    this.facing.copy(facing ?? anyTangent(this.up)); flatten(this.facing, this.up)
    if (this.facing.lengthSq() < 1e-6) this.facing.copy(anyTangent(this.up))
    this.facing.normalize(); this.pitch = 0; this.grounded = false
  }
  look(yaw: number, pitch: number) {
    this.facing.applyAxisAngle(this.up, yaw).normalize()
    this.pitch = clamp(this.pitch + pitch, -1.5, 1.5)
  }
  aim(out = v3()) { return out.copy(this.facing).multiplyScalar(Math.cos(this.pitch)).addScaledVector(this.up, Math.sin(this.pitch)) }
  eye(out = v3()) { return out.copy(this.pos).addScaledVector(this.up, PLAYER.eye) }
  view(out = new Quaternion()) { return frame(this.up, this.facing, out).multiply(new Quaternion().setFromAxisAngle(v3(1, 0, 0), this.pitch)) }

  move(inp: Input, phys: PlanetPhysics, gravity: number, dt: number) {
    const right = v3().crossVectors(this.facing, this.up)
    const wish = v3().addScaledVector(this.facing, inp.z).addScaledVector(right, inp.x)
    if (wish.lengthSq() > 1) wish.normalize()
    wish.multiplyScalar(inp.sprint && inp.z > 0 && !inp.fire ? PLAYER.sprint : PLAYER.walk)
    const rise = this.vel.dot(this.up)
    const flat = flatten(this.vel.clone(), this.up)
    const gap = wish.sub(flat), len = gap.length()
    const step = (this.grounded ? PLAYER.accel : PLAYER.airAccel) * dt
    flat.addScaledVector(gap, len > step ? step / len : 1)
    this.vel.copy(flat).addScaledVector(this.up, rise)

    this.coyote = this.grounded ? PLAYER.coyote : this.coyote - dt
    this.buffer = inp.jump ? PLAYER.jumpBuffer : this.buffer - dt
    let jumped = false
    if (this.buffer > 0 && this.coyote > 0) {
      this.vel.addScaledVector(this.up, PLAYER.jumpSpeed - this.vel.dot(this.up))
      this.coyote = this.buffer = 0; this.grounded = false; jumped = true
    }
    const was = this.grounded, fall = -this.vel.dot(this.up)
    walk(this, phys, gravity, dt, [this.facing])
    this.landed = !was && this.grounded ? fall : 0
    return jumped
  }

  timers(dt: number) {
    this.cooldown -= dt
    this.bloom = Math.max(0, this.bloom - PISTOL.bloomDecay * dt)
    // Most of the kick settles back by itself.
    const back = this.recoil * damp(9, dt)
    this.recoil -= back; this.pitch = clamp(this.pitch - back, -1.5, 1.5)
    this.sinceHurt += dt
    if (this.sinceHurt > PLAYER.shieldDelay) this.shield = Math.min(PLAYER.shield, this.shield + PLAYER.shieldRate * dt)
  }
  hurt(n: number) {
    this.sinceHurt = 0
    const s = Math.min(this.shield, n)
    this.shield -= s; this.health -= n - s
    return this.health <= 0
  }
  heal() { this.health = PLAYER.health; this.shield = PLAYER.shield; this.dead = 0; this.ammo = PISTOL.mag; this.reloading = 0 }
}
