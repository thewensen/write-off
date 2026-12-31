import { flatten, v3, type V3 } from '../core/math'
import { SHIP } from '../data/tuning'
import type { Game } from './game'
import { steer } from './grunt'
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
  fight(move = true): Input {
    const { g } = this, p = g.player, i = noInput()
    const foes = g.grunts[g.body].filter((e) => e.alive), eye = p.eye()
    const seen = foes.filter((e) => g.phys.sees(eye, e.chest())).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))
    const t = seen[0]
    if (!t) {
      const n = foes.sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0]
      return n && move ? this.walkTo(n.pos, false) : i
    }
    const off = this.face(t.chest().sub(eye), 0.14 * this.skill), d = t.pos.distanceTo(p.pos)
    i.fire = off < 1 / Math.max(d, 4)
    if (move) {
      if ((this.flip -= 1 / 60) < 0) { this.strafe = -this.strafe; this.flip = 0.9 + (g.time % 0.7) }
      i.x = this.strafe; i.z = d > 18 ? 0.6 : d < 9 ? -0.6 : 0
    }
    return i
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
