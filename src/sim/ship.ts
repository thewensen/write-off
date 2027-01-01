import { Quaternion } from 'three'
import { anyTangent, clamp, damp, flatten, frame, lerp, smooth, v3, type V3 } from '../core/math'
import { SHIP } from '../data/tuning'
import type { PlanetPhysics } from '../world/physics'
import type { Input } from './input'

const FEET = 1.5 // hull centre above the ground when parked
const turn = new Quaternion()

/** The ship. Positions are global, because it is the one thing that belongs to no planet. */
export class Ship {
  pos = v3(); vel = v3(); quat = new Quaternion()
  state: 'parked' | 'rising' | 'flying' | 'landing' = 'parked'
  speed = 0
  bank = 0
  bump = 0
  /** Never faster than this, in a fight. */
  limit = Infinity
  private t = 0
  private spot = { pos: v3(), quat: new Quaternion() }
  private from = { pos: v3(), quat: new Quaternion() }
  private lookX = 0; private lookY = 0

  up(out = v3()) { return out.set(0, 1, 0).applyQuaternion(this.quat) }
  ahead(out = v3()) { return out.set(0, 0, -1).applyQuaternion(this.quat) }

  /** Solid while parked, on the planet it stands on, and nowhere else. */
  dock(all: PlanetPhysics[], body: number) { all.forEach((phys, b) => phys.dock(this.state === 'parked' && b === body ? { pos: v3().subVectors(this.pos, phys.planet.center), quat: this.quat } : null)) }

  park(phys: PlanetPhysics, pos: V3, facing: V3) {
    phys.dock(null) // never stand on its own roof
    const up = pos.clone().normalize(), n = v3()
    const local = up.clone().multiplyScalar(phys.planet.ground(up, n) + FEET)
    // On a pad, stand on the pad.
    const drop = phys.rayProps(local.clone().addScaledVector(up, 6), up.clone().negate(), 8)
    if (drop < 8) local.addScaledVector(up, Math.max(0, 6 + FEET - drop))
    this.pos.copy(local).add(phys.planet.center)
    this.quat.copy(frame(n, facing)); this.vel.set(0, 0, 0); this.speed = 0; this.state = 'parked'
    phys.dock({ pos: local, quat: this.quat })
  }

  look(yaw: number, pitch: number) { this.lookX += yaw; this.lookY += pitch }

  /** Find flat, empty ground near a point (planet-local). */
  findSpot(phys: PlanetPhysics, near: V3): V3 | null {
    const base = near.clone().normalize(), a = anyTangent(base), b = v3().crossVectors(base, a), n = v3()
    for (let r = 0; r <= 90; r += 6) {
      const count = r ? Math.ceil(r * 0.9) : 1
      for (let i = 0; i < count; i++) {
        const th = (i / count) * Math.PI * 2 + r
        const up = base.clone().multiplyScalar(phys.planet.def.radius).addScaledVector(a, Math.cos(th) * r).addScaledVector(b, Math.sin(th) * r).normalize()
        const g = phys.planet.ground(up, n)
        if (n.dot(up) < 0.95) continue
        const p = up.clone().multiplyScalar(g + 2)
        if (phys.nearest(p) < 5.5) continue
        return up.multiplyScalar(g)
      }
    }
    return null
  }

  canLand(phys: PlanetPhysics) { return this.state === 'flying' && phys.planet.altitude(v3().subVectors(this.pos, phys.planet.center)) < SHIP.landFrom }

  land(phys: PlanetPhysics): boolean {
    const local = v3().subVectors(this.pos, phys.planet.center)
    // Aim a little ahead, where the pilot is looking.
    const up = local.clone().normalize()
    const spot = this.findSpot(phys, local.clone().addScaledVector(flatten(this.ahead(), up), 14 + this.speed * 0.4))
    if (!spot) return false
    const n = v3(); phys.planet.ground(v3().copy(spot).normalize(), n)
    this.spot.pos.copy(spot).addScaledVector(n, FEET).add(phys.planet.center)
    this.spot.quat.copy(frame(n, this.ahead()))
    this.from.pos.copy(this.pos); this.from.quat.copy(this.quat)
    this.state = 'landing'; this.t = 0
    return true
  }

  step(inp: Input, phys: PlanetPhysics, all: PlanetPhysics[], dt: number) {
    const { planet } = phys
    const local = v3().subVectors(this.pos, planet.center)
    const up = local.clone().normalize()
    const alt = planet.altitude(local)
    this.bump = Math.max(0, this.bump - dt * 3)
    const before = this.pos.clone()

    if (this.state === 'parked') {
      this.lookX = this.lookY = 0
      if (inp.z > 0 || inp.up || inp.jump) { this.state = 'rising'; this.t = 0; this.from.pos.copy(this.pos); this.from.quat.copy(this.quat); this.spot.quat.copy(frame(up, this.ahead())) }
      return
    }
    if (this.state === 'rising') {
      this.t += dt / 1.3
      const k = smooth(0, 1, this.t)
      this.pos.copy(this.from.pos).addScaledVector(up, k * SHIP.hover)
      this.quat.slerpQuaternions(this.from.quat, this.spot.quat, k)
      if (this.t >= 1) { this.state = 'flying'; this.speed = 0; this.vel.set(0, 0, 0); this.lookX = this.lookY = 0 }
    } else if (this.state === 'landing') {
      this.t += dt / 2.6
      // First over the spot, then down.
      const over = this.spot.pos.clone().addScaledVector(up, 9)
      const k = smooth(0, 0.6, this.t), d = smooth(0.5, 1, this.t)
      this.pos.lerpVectors(this.from.pos, over, k).lerp(this.spot.pos, d)
      this.quat.slerpQuaternions(this.from.quat, this.spot.quat, smooth(0, 0.7, this.t))
      const a = v3().subVectors(this.pos, planet.center), low = planet.altitude(a)
      if (this.t < 0.75 && low < 4) this.pos.addScaledVector(up, 4 - low)
      this.bank *= 1 - damp(5, dt)
      if (this.t >= 1) { this.pos.copy(this.spot.pos); this.quat.copy(this.spot.quat); this.state = 'parked'; this.speed = 0; this.bank = 0 }
    } else {
      // Steering is smoothed, so a mouse flick banks the ship instead of snapping it.
      const k = damp(9, dt), max = SHIP.turn * dt
      const yaw = clamp(this.lookX * k, -max, max), pitch = clamp(this.lookY * k, -max, max)
      this.lookX = clamp(this.lookX - yaw, -1, 1); this.lookY = clamp(this.lookY - pitch, -1, 1)
      const near = 1 - smooth(250, 700, alt)
      const roll = -inp.x * 1.7 * dt * (1 - near)
      this.quat.multiply(turn.setFromAxisAngle(v3(0, 1, 0), yaw - inp.x * near * 1.1 * dt))
      this.quat.multiply(turn.setFromAxisAngle(v3(1, 0, 0), pitch))
      this.quat.multiply(turn.setFromAxisAngle(v3(0, 0, 1), roll))
      this.bank = lerp(this.bank, clamp((yaw / dt) * 0.35 - inp.x * 0.35, -0.7, 0.7), damp(4, dt))

      const top = Math.min(this.limit, lerp(SHIP.cruiseLow, SHIP.cruiseHigh, smooth(60, 1100, alt))) * (inp.sprint ? SHIP.boost : 1)
      const wish = inp.brake || inp.z < 0 ? 0 : inp.z > 0 ? top : Math.min(this.speed, top)
      this.speed = lerp(this.speed, wish, damp(this.speed > top ? 2.6 : SHIP.accel, dt))
      const lift = (inp.up ? 1 : 0) - (inp.down ? 1 : 0)
      const want = this.ahead().multiplyScalar(this.speed).addScaledVector(this.up(), lift * SHIP.strafe)
      this.vel.lerp(want, damp(4, dt))
      this.pos.addScaledVector(this.vel, dt)

      // Follow the curve of the ground, and level out near it.
      const now = v3().subVectors(this.pos, planet.center).normalize()
      if (near > 0) {
        turn.setFromUnitVectors(up, now)
        this.quat.premultiply(turn.slerp(new Quaternion(), 1 - near))
        const f = this.ahead()
        if (Math.abs(f.dot(now)) < 0.97) this.quat.slerp(frameLook(now, f), damp(2.4, dt) * near)
      }
      this.quat.normalize()
      this.collide(all)
    }
    if (this.state !== 'flying') this.vel.subVectors(this.pos, before).divideScalar(dt)
  }

  private collide(all: PlanetPhysics[]) {
    for (const phys of all) {
      const local = v3().subVectors(this.pos, phys.planet.center)
      if (local.length() > phys.planet.def.radius + 200) continue
      const push = v3()
      const alt = phys.planet.altitude(local), up = local.clone().normalize()
      if (alt < SHIP.radius) push.addScaledVector(up, SHIP.radius - alt)
      const away = v3(), d = phys.nearest(local, away)
      if (d < SHIP.radius) push.addScaledVector(away, SHIP.radius - d)
      if (push.lengthSq() < 1e-9) continue
      this.pos.add(push)
      const n = push.normalize(), into = this.vel.dot(n)
      if (into < 0) { this.vel.addScaledVector(n, -into); this.speed *= 1 + into * 0.012; if (into < -8) this.bump = 1; this.speed = Math.max(0, this.speed) }
    }
  }
}

/** Look along f exactly, with the horizon level. */
function frameLook(up: V3, f: V3) {
  const right = v3().crossVectors(f, up).normalize()
  return frame(v3().crossVectors(right, f).normalize(), f)
}
