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
    // Going round in circles: pick another way for a while, and jump at it.
    const d = to.distanceTo(p.pos); this.lost += 1 / 60; if (d < this.best - 1 || Math.abs(d - this.best) > 25) { this.best = d; this.lost = 0 }
    if (this.lost > 7) { const k = Math.floor(this.lost / 2); if (this.lost > 40) this.lost = 0; if (k % 2) { want.applyAxisAngle(p.up, 1.2 + (k % 5)); i.jump = Math.floor(this.lost * 60) % 40 === 0 } }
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
    const aim = t.chest().sub(eye), d = aim.length(); if (g.rules.magnets.length) aim.copy(g.rules.aimFor(eye, t.chest())).multiplyScalar(d)
    // A slow grenade needs to be aimed high and ahead.
    const s = p.gun.shell; if (s) { const t0 = d / s.speed; aim.addScaledVector(t.vel, t0 * 0.8).addScaledVector(p.up, Math.max(-1, 5.5 * t0 * t0 - 2.2 * t0 * Math.min(1, 40 / s.speed)) - 0.5) }
    // People do not aim perfectly: the point they aim at wanders about.
    this.wander += 1 / 60
    const miss = (0.05 / this.skill) * (move ? 1 : 0.6), right = v3().crossVectors(aim, p.up).normalize()
    aim.addScaledVector(right, Math.sin(this.wander * 2.3) * miss * d).addScaledVector(p.up, Math.sin(this.wander * 3.1) * miss * 0.5 * d)
    const off = this.face(aim, 0.13 * this.skill)
    i.fire = g.guns.auto() && off < 1.1 / Math.max(d, 4) && !t.blocks(aim.normalize()) && d < p.gun.fade[1] * 1.2
    if (this.think < 0) {
      this.think = 0.5 / this.skill
      if (!p.stolen) { const best = this.pick(d), want = best + 1; if (best < p.guns.length && p.slot !== best && !p.reloading) i.swap = want }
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
  /** The gun for this distance, going by its type. */
  private pick(d: number) {
    const like = d < 9 ? ['shotgun', 'rifle', 'pistol', 'launcher'] : d < 26 ? ['rifle', 'launcher', 'pistol', 'shotgun'] : ['rifle', 'pistol', 'launcher', 'shotgun'], g = this.g.player.guns
    return g.map((h, i) => ({ i, n: like.indexOf(h.id) + (h.ammo > 0 || h.def.price ? 0 : 5) })).sort((a, b) => a.n - b.n)[0]?.i ?? 0
  }
  private lost = 0; private best = 1e9
  private wander = 0; private think = 0; private air = 0
  private walled(i: Input) {
    const p = this.g.player, d = v3().crossVectors(p.facing, p.up).multiplyScalar(i.x).normalize()
    return this.g.phys.rayProps(v3().copy(p.pos).addScaledVector(p.up, 0.8), d, 1) < Infinity
  }
  /** Stuck against something for a while: jump, and go round it. */
  private last = v3(); private stuck = 0
  private free(i: Input): Input {
    const p = this.g.player
    if (i.z > 0) { this.stuck = p.pos.distanceTo(this.last) < 0.02 ? this.stuck + 1 : Math.max(0, this.stuck - 2); if (this.stuck > 25) { i.jump = this.stuck % 20 === 0; i.x = Math.floor(this.stuck / 70) % 2 ? 1 : -1 } }
    this.last.copy(p.pos)
    return i
  }
  /** Play the story: do whatever the current step asks for. */
  play(): Input {
    const { g } = this, s = g.story.step, p = g.player, i = noInput()
    if (g.talk.asking) { i.swap = 1 + (g.talk.heard.size % g.talk.asking.length); return i }
    if (!s || p.dead > 0) return i
    const other = 1 - g.body, away = g.body !== g.job
    if (g.aboard) {
      if (s.ship === 'board') return i
      if (s.ship === 'out' && g.ship.state === 'parked') { i.interact = true; return i }
      if (s.ship === 'fly' || (!s.at && !away)) return this.flyTo(other, g.bodies[other].planet.sites[0].dir)
      const at = s.at && s.at !== 'ship' ? g.story.place(s.at) : null, dir = (at ?? g.bodies[g.job].planet.sites[0].dir.clone()).clone().normalize()
      if (!away && g.ship.state === 'parked') { i.interact = s.ship !== 'arrive' && s.ship !== 'land'; return i }
      return this.flyTo(g.job, dir)
    }
    if (p.down > 0) return this.fight(false)
    const near = g.grunts[g.body].filter((e) => e.real && e.pos.distanceTo(p.pos) < (s.kill && e.group === s.kill ? 55 : e.awake ? 32 : 14))
    if (near.length && !p.empty && !(p.load && g.time % 5 > 1.5)) return this.free(this.fight())
    const jammed = g.things.find((t) => t.id === 'drill' && t.verb === 'Restart the drill'); if (jammed) { if (g.nearThing() === jammed) { i.interact = true; return i } return this.free(this.walkTo(jammed.pos)) }
    const goal = away || s.ship === 'board' ? g.story.place('ship') : s.use ? g.things.find((t) => t.id === s.use && !t.gone)?.pos : s.at ? g.story.place(s.at) : null
    const safe = g.things.find((t) => t.id === 'safe' && !t.gone && !!t.data)
    if (safe && !p.load && !s.use) { if (g.nearThing() === safe) { i.interact = true; return i } return this.free(this.walkTo(safe.pos)) }
    const foe = s.kill ? g.group(s.kill).filter((e) => e.real).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0] : null
    const to = foe?.pos ?? goal
    if (!to) return i
    const d = to.distanceTo(p.pos)
    if (g.nearThing()?.id === s.use && s.use) { i.interact = true; return i }
    if ((away || s.ship === 'board') && g.nearShip()) { i.interact = true; return i }
    const it = g.nearThing(); if (it?.verb && !it.gun && goal && it.pos.distanceTo(goal) < 0.6) { i.interact = true; return i }
    if (s.reach && d < s.reach * 0.6) return i
    return this.free(this.walkTo(to, d > 6))
  }
  /** Fly to within landing range above a planet-local direction on a body. */
  flyTo(body: number, dir: V3): Input {
    const { g } = this, s = g.ship, i = noInput(), planet = g.bodies[body].planet
    if (s.state === 'parked') { i.up = true; return i }
    if (s.state !== 'flying') return i
    const goal = dir.clone().multiplyScalar(planet.ground(dir) + 60).add(planet.center)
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
