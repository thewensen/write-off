import { flatten, v3, type V3 } from '../core/math'
import { SHIP } from '../data/tuning'
import type { Game } from './game'
import { steer, type Grunt } from './grunt'
import { noInput, type Input } from './input'

/** A simple player for automated runs. It only uses the same input and look calls a person has. */
export class Bot {
  private side = { v: 0, t: 0 }
  private strafe = 1; private flip = 0
  constructor(private g: Game, public skill = 1) {}

  face(dir: V3, rate = 0.2) {
    const p = this.g.player
    const flat = flatten(dir.clone(), p.up), sin = v3().crossVectors(p.facing, flat).dot(p.up)
    const yaw = Math.atan2(sin, p.facing.dot(flat)), pitch = Math.atan2(dir.dot(p.up), flat.length()) - p.pitch
    this.g.look(yaw * rate, pitch * rate)
    return Math.abs(yaw) + Math.abs(pitch)
  }
  /** Walk towards a planet-local point. */
  walkTo(to: V3, sprint = true): Input {
    const { g } = this, p = g.player, i = noInput()
    const want = flatten(v3().subVectors(to, p.pos), p.up).normalize()
    this.side.t -= 1 / 60
    this.face(steer(g.phys, p.pos, p.up, want, this.side, 3.2), 0.35)
    i.z = 1; i.sprint = sprint
    return i
  }
  /**
   * Fight whoever is in sight. `move` false stands still and only shoots. `tricks` adds the slide, dash, jumps, stealing and throwing.
   * Skill sets how fast it turns and how soon it notices things.
   */
  fight(move = true, tricks = move): Input {
    const { g } = this, p = g.player, i = noInput()
    const foes = g.grunts[g.body].filter((e) => e.real), eye = p.eye()
    const worth = (e: Grunt) => e.pos.distanceTo(p.pos) * (e.door ? 1.8 : 1) * (e.kind === 'longshot' && e.windup > 0 ? 0.5 : 1)
    const seen = foes.filter((e) => g.phys.sees(eye, e.chest())).sort((a, b) => worth(a) - worth(b)), t = seen[0]
    this.think -= 1 / 60
    if (!t) {
      const n = foes.sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0]
      if (p.held.ammo < p.gun.mag * 0.5) i.reload = true
      return n && move ? { ...this.walkTo(n.pos, false), reload: i.reload } : i
    }
    const aim = t.chest().sub(eye), d = aim.length()
    // People do not aim perfectly: the point they aim at wanders about.
    this.wander += 1 / 60
    const miss = (0.05 / this.skill) * (move ? 1 : 0.6), right = v3().crossVectors(aim, p.up).normalize()
    aim.addScaledVector(right, Math.sin(this.wander * 2.3) * miss * d).addScaledVector(p.up, Math.sin(this.wander * 3.1) * miss * 0.5 * d)
    const off = this.face(aim, 0.13 * this.skill)
    i.fire = off < 1.1 / Math.max(d, 4) && !t.blocks(aim.normalize()) && d < p.gun.fade[1] * 1.2
    if (this.think < 0) {
      this.think = 0.5 / this.skill
      if (!p.stolen) { const want = d < 9 ? 2 : d < 32 ? 3 : 1; if (p.slot !== want - 1 && !p.reloading) i.swap = want }
      if (tricks && !p.loot && p.repoRest <= 0 && g.grabTarget()) i.grab = true
      if (tricks && p.loot?.spent && off < 0.15) i.grab = true
    }
    if (!move) return i
    if ((this.flip -= 1 / 60) < 0) {
      this.strafe = -this.strafe; this.flip = 0.8 + (g.time % 0.6)
      if (tricks) { const k = Math.floor(g.time * 7) % 4; if (k === 0) i.dash = true; else if (k === 1) i.jump = true; else if (k === 2) { i.jump = true; this.air = 0.25 } }
    }
    if (this.air > 0 && (this.air -= 1 / 60) <= 0) i.dash = true
    i.x = this.strafe; i.z = t.door && tricks ? (d > 5 ? 0.7 : 0.2) : d > 17 ? 0.6 : d < 8 ? -0.6 : 0
    if (this.walled(i)) this.strafe = -this.strafe
    return i
  }
  private wander = 0; private think = 0; private air = 0
  private walled(i: Input) {
    const p = this.g.player, d = v3().crossVectors(p.facing, p.up).multiplyScalar(i.x).normalize()
    return this.g.phys.rayProps(v3().copy(p.pos).addScaledVector(p.up, 0.8), d, 1) < Infinity
  }
  /** Fly to within landing range above a planet-local direction on a body. */
  flyTo(body: number, dir: V3): Input {
    const { g } = this, s = g.ship, i = noInput(), planet = g.bodies[body].planet
    if (s.state === 'parked') { i.up = true; return i }
    if (s.state !== 'flying') return i
    const goal = dir.clone().multiplyScalar(planet.def.radius + planet.site('camp').height + 60).add(planet.center)
    const here = g.phys, local = v3().subVectors(s.pos, here.planet.center), alt = here.planet.altitude(local)
    const to = v3().subVectors(goal, s.pos), dist = to.length()
    to.normalize()
    // Climb clear of a planet that is in the way.
    const up = local.clone().normalize()
    if (alt < 260 && dist > 400 && (g.body !== body || to.dot(up) < 0)) to.addScaledVector(up, 1.6).normalize()
    const q = s.quat.clone().invert(), l = to.applyQuaternion(q)
    g.look(-Math.atan2(l.x, -l.z) * 0.12, Math.atan2(l.y, Math.hypot(l.x, l.z)) * 0.12)
    i.z = l.z < -0.5 && dist > s.speed * 0.9 ? 1 : 0; i.brake = i.z === 0
    i.sprint = false
    if (g.body === body && dist < 90 && alt < SHIP.landFrom) i.interact = true
    return i
  }
}
