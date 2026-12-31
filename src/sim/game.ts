import { Quaternion } from 'three'
import { flatten, v3, type V3 } from '../core/math'
import { makeRng, range } from '../core/rng'
import { PLANETS } from '../data/planets'
import { ASSIST, GRUNT, PAUSE, PISTOL, PLAYER, SHIP } from '../data/tuning'
import { GUIDE } from '../data/guide'
import { PlanetPhysics } from '../world/physics'
import { Planet } from '../world/planet'
import { Grunt, coverSpots } from './grunt'
import type { Input } from './input'
import { Player } from './player'
import { Ship } from './ship'

export const TICK = 1 / 60
export interface Bullet { pos: V3; vel: V3; life: number }
/** Things that happened this tick, for the picture and the sound to react to. Positions are global. */
export type GameEvent =
  | { type: 'shot'; from: V3; to: V3; solid: boolean }
  | { type: 'hit'; at: V3; damage: number; crit: boolean; kill: boolean; id: number }
  | { type: 'enemyShot'; at: V3 } | { type: 'windup'; at: V3 }
  | { type: 'hurt'; from: V3; shield: boolean } | { type: 'died' } | { type: 'respawn' }
  | { type: 'spark'; at: V3 } | { type: 'dry' } | { type: 'reload' } | { type: 'reloaded' }
  | { type: 'jump' } | { type: 'land'; speed: number } | { type: 'step' }
  | { type: 'board' } | { type: 'exit' } | { type: 'touchdown' } | { type: 'takeoff' } | { type: 'noSpot' } | { type: 'bump' }
  | { type: 'goal' }

/** The whole simulation. No rendering, no browser: tests run it as it is. */
export class Game {
  readonly bodies: PlanetPhysics[]
  readonly player = new Player()
  readonly ship = new Ship()
  readonly grunts: Grunt[][]
  bullets: Bullet[] = []
  events: GameEvent[] = []
  body = 0
  aboard = false
  time = 0
  pause = 0
  goal = 0
  kills = 0
  /** Aim help, on for touch screens only. */
  assist = false
  /** Shoot by itself while an enemy is on the crosshair. Touch screens only. */
  autoFire = false
  private rng = makeRng('combat')
  private stride = 0
  private late = { jump: false, reload: false, interact: false }

  constructor() {
    this.bodies = PLANETS.map((d) => new PlanetPhysics(new Planet(d)))
    this.grunts = this.bodies.map(() => [])
    this.bodies.forEach((_, b) => this.populate(b))
    const p = this.bodies[0].planet, pad = p.site('pad'), camp = p.site('camp')
    const toCamp = flatten(camp.dir.clone().sub(pad.dir), pad.dir).normalize()
    this.ship.park(this.bodies[0], pad.dir.clone().multiplyScalar(p.def.radius), toCamp)
    const start = pad.dir.clone().multiplyScalar(p.def.radius).addScaledVector(toCamp, 13).normalize()
    this.player.place(start.multiplyScalar(p.ground(start)), toCamp)
  }

  get phys() { return this.bodies[this.body] }
  get center() { return this.phys.planet.center }

  populate(b: number) {
    const phys = this.bodies[b], camp = phys.planet.site('camp'), rng = makeRng(phys.planet.def.seed + 'grunts')
    const covers = coverSpots(phys, camp.dir.clone().multiplyScalar(phys.planet.def.radius + camp.height), camp.radius)
    this.grunts[b] = []
    for (let i = 0; this.grunts[b].length < camp.grunts && i < 200; i++) {
      const a = rng() * 6.28, r = range(rng, 3, camp.radius * 0.7), { pos, up } = phys.planet.onSite(camp, Math.cos(a) * r, Math.sin(a) * r)
      if (phys.nearest(pos.clone().addScaledVector(up, 0.9)) < 0.8 || this.grunts[b].some((g) => g.pos.distanceTo(pos) < 5)) continue
      this.grunts[b].push(new Grunt(b * 100 + i, pos, covers, makeRng(phys.planet.def.seed + i)))
    }
  }

  /** The planet whose surface is closest. */
  private nearestBody(p: V3) {
    let best = 0, d = Infinity
    this.bodies.forEach((b, i) => { const x = p.distanceTo(b.planet.center) - b.planet.def.radius; if (x < d) { d = x; best = i } })
    return best
  }

  look(yaw: number, pitch: number) {
    if (this.aboard) this.ship.look(yaw, pitch)
    else if (!this.player.dead) this.player.look(yaw, pitch)
  }

  nearShip() { return !this.aboard && v3().addVectors(this.player.pos, this.center).distanceTo(this.ship.pos) < SHIP.board }

  tick(inp: Input) {
    const dt = TICK
    // A key pressed during a hit pause still counts when time moves again.
    const l = this.late
    if (this.pause > 0) { this.pause -= dt; l.jump ||= inp.jump; l.reload ||= inp.reload; l.interact ||= inp.interact; return }
    inp = { ...inp, jump: inp.jump || l.jump, reload: inp.reload || l.reload, interact: inp.interact || l.interact }
    l.jump = l.reload = l.interact = false
    this.time += dt
    const p = this.player
    if (p.dead > 0) { if ((p.dead -= dt) <= 0) this.respawn() }
    else if (this.aboard) this.fly(inp, dt)
    else this.onFoot(inp, dt)
    this.enemies(dt)
    this.moveBullets(dt)
    if (this.goal < GUIDE.length && GUIDE[this.goal].done(this)) { this.goal++; this.events.push({ type: 'goal' }) }
  }

  private onFoot(inp: Input, dt: number) {
    const p = this.player
    p.timers(dt)
    if (this.autoFire && !inp.fire && this.onCrosshair()) inp.fire = true
    if (p.move(inp, this.phys, this.phys.planet.def.gravity, dt)) this.events.push({ type: 'jump' })
    if (p.landed > 3) this.events.push({ type: 'land', speed: p.landed })
    if (p.grounded) {
      this.stride += flatten(p.vel.clone(), p.up).length() * dt
      if (this.stride > 2.5) { this.stride = 0; this.events.push({ type: 'step' }) }
    }
    if (inp.interact && this.nearShip()) {
      this.aboard = true; p.reloading = 0
      this.events.push({ type: 'board' })
      return
    }
    this.gun(inp, dt)
  }

  /** The enemy nearest the crosshair, if it is close to it and in view. */
  assistTarget(): V3 | null {
    if (!this.assist || this.aboard || this.player.dead > 0) return null
    const eye = this.player.eye(), aim = this.player.aim()
    let best: V3 | null = null, off = ASSIST.cone
    for (const g of this.grunts[this.body]) {
      if (!g.alive) continue
      const to = g.chest().sub(eye), d = to.length()
      if (d > ASSIST.range) continue
      const a = aim.angleTo(to)
      if (a < off && this.phys.sees(eye, g.chest())) { off = a; best = to.divideScalar(d) }
    }
    return best
  }

  private gun(inp: Input, dt: number) {
    const p = this.player
    if (p.reloading > 0) {
      if ((p.reloading -= dt) <= 0) { p.ammo = PISTOL.mag; this.events.push({ type: 'reloaded' }) }
      return
    }
    if ((inp.reload && p.ammo < PISTOL.mag) || (p.ammo === 0 && p.cooldown <= 0)) { p.reloading = PISTOL.reload; this.events.push({ type: 'reload' }); return }
    if (!inp.fire || p.cooldown > 0) return
    p.cooldown = 1 / PISTOL.rate; p.ammo--
    const dir = p.aim(), eye = p.eye(), s = PISTOL.spread + p.bloom
    const help = this.assistTarget()
    // A shot already on target is left alone, so heads can still be aimed for.
    if (help && !this.onFoe(eye, dir)) dir.lerp(help, ASSIST.bend).normalize()
    const right = v3().crossVectors(p.facing, p.up), a = this.rng() * 6.28, r = Math.sqrt(this.rng()) * s
    dir.addScaledVector(right, Math.cos(a) * r).addScaledVector(p.up, Math.sin(a) * r).normalize()
    p.bloom = Math.min(PISTOL.bloomMax, p.bloom + PISTOL.bloom)
    p.pitch = Math.min(1.5, p.pitch + PISTOL.kick); p.recoil += PISTOL.kick
    p.look(range(this.rng, -0.3, 0.3) * PISTOL.kick, 0)

    const wall = this.phys.ray(eye, dir, PISTOL.range)
    let best = wall, foe: Grunt | null = null, crit = false
    for (const g of this.grunts[this.body]) {
      if (!g.alive) continue
      const h = raySphere(eye, dir, g.head(), 0.27)
      const b = Math.min(raySphere(eye, dir, g.chest(), 0.46), raySphere(eye, dir, g.chest().addScaledVector(g.up, -0.5 + g.crouch * 0.2), 0.42), raySphere(eye, dir, g.pos.clone().addScaledVector(g.up, 0.3), 0.32))
      const d = Math.min(h, b)
      if (d < best) { best = d; foe = g; crit = h <= b + 0.12 }
    }
    const end = v3().copy(eye).addScaledVector(dir, Math.min(best, PISTOL.range)).add(this.center)
    this.events.push({ type: 'shot', from: eye.clone().add(this.center), to: end, solid: !foe && best < Infinity })
    for (const g of this.grunts[this.body]) if (g.pos.distanceTo(p.pos) < GRUNT.hear * 0.6) g.awake = true
    if (!foe) return
    const damage = Math.round(PISTOL.damage * (crit ? PISTOL.crit : 1))
    foe.hurt(damage)
    foe.vel.addScaledVector(dir, foe.alive ? 1.6 : 7)
    const kill = !foe.alive
    if (kill) this.kills++
    this.pause = kill ? PAUSE.kill : crit ? PAUSE.crit : PAUSE.hit
    this.events.push({ type: 'hit', at: end.clone(), damage, crit, kill, id: foe.id })
    if (kill) this.grunts[this.body].forEach((g) => (g.awake = true))
  }

  /** An enemy is under the crosshair, or near enough for aim help to land the shot, with nothing in the way. */
  onCrosshair() {
    const eye = this.player.eye(), aim = this.player.aim()
    if (this.assistTarget()) return true
    return this.grunts[this.body].some((g) => g.alive && g.pos.distanceTo(eye) < ASSIST.range && this.onFoe(eye, aim, [g]) && this.phys.sees(eye, g.chest()))
  }

  private onFoe(eye: V3, dir: V3, among = this.grunts[this.body]) {
    return among.some((g) => g.alive && Math.min(raySphere(eye, dir, g.head(), 0.27), raySphere(eye, dir, g.chest(), 0.46)) < Infinity)
  }

  private enemies(dt: number) {
    const p = this.player, phys = this.phys, gravity = phys.planet.def.gravity
    const pos = this.aboard ? v3().subVectors(this.ship.pos, this.center) : p.pos
    const target = { pos, eye: this.aboard ? pos.clone() : p.eye(), alive: !p.dead && !this.aboard }
    const all = this.grunts[this.body]
    for (const g of all) {
      if (!g.alive) { g.gone += dt; continue }
      if (g.pos.distanceTo(pos) > 260) continue // too far to matter
      const w = g.windup
      const shot = g.think(phys, gravity, target, all, dt)
      if (w <= 0 && g.windup > 0) this.events.push({ type: 'windup', at: g.head().add(this.center) })
      if (shot) {
        const at = g.head().addScaledVector(g.up, -0.25).addScaledVector(shot, 0.7)
        this.bullets.push({ pos: at, vel: shot.clone().multiplyScalar(GRUNT.bulletSpeed), life: 3 })
        this.events.push({ type: 'enemyShot', at: at.clone().add(this.center) })
      }
      if (g.awake) for (const o of all) if (!o.awake && o.pos.distanceTo(g.pos) < 14) o.awake = true
    }
    // A cleared camp fills up again once you are well away and the guide has moved on.
    const b = this.body, camp = phys.planet.site('camp')
    if (this.goal >= GUIDE.length && all.every((g) => !g.alive) && camp.dir.clone().multiplyScalar(phys.planet.def.radius).distanceTo(pos) > 160) this.populate(b)
  }

  private moveBullets(dt: number) {
    const p = this.player
    this.bullets = this.bullets.filter((b) => {
      const len = b.vel.length() * dt, dir = b.vel.clone().normalize()
      if (!this.aboard && !p.dead) {
        const c = p.pos.clone().addScaledVector(p.up, 0.95)
        const d = Math.min(raySphere(b.pos, dir, c.clone().addScaledVector(p.up, 0.45), 0.42), raySphere(b.pos, dir, c.addScaledVector(p.up, -0.45), 0.42))
        if (d < len) {
          const shield = p.shield > 0
          const died = p.hurt(GRUNT.bulletDamage)
          this.events.push({ type: 'hurt', from: b.pos.clone().sub(b.vel).add(this.center), shield })
          if (died) { p.dead = PLAYER.respawn; this.events.push({ type: 'died' }) }
          return false
        }
      }
      const wall = this.phys.ray(b.pos, dir, len)
      if (wall < Infinity) { this.events.push({ type: 'spark', at: b.pos.clone().addScaledVector(dir, wall).add(this.center) }); return false }
      b.pos.addScaledVector(dir, len)
      return (b.life -= dt) > 0
    })
  }

  private fly(inp: Input, dt: number) {
    const s = this.ship, was = s.state, bump = s.bump
    if (inp.interact) {
      if (s.state === 'parked') return this.exit()
      if (s.canLand(this.phys) && !s.land(this.phys)) this.events.push({ type: 'noSpot' })
    }
    s.step(inp, this.phys, this.bodies, dt)
    if (was === 'parked' && s.state === 'rising') this.events.push({ type: 'takeoff' })
    if (was === 'landing' && s.state === 'parked') this.events.push({ type: 'touchdown' })
    if (s.bump > bump) this.events.push({ type: 'bump' })
    const b = this.nearestBody(s.pos)
    if (b !== this.body) { this.body = b; this.bullets = [] }
  }

  private exit() {
    const planet = this.phys.planet, local = v3().subVectors(this.ship.pos, planet.center), up = local.clone().normalize()
    const ahead = flatten(this.ship.ahead(), up).normalize()
    let best = v3(), clear = -1
    for (const a of [1.57, -1.57, 2.4, -2.4, 0.6, -0.6, 3.14, 0]) {
      const d = local.clone().addScaledVector(ahead.clone().applyAxisAngle(up, a), 5).normalize()
      const at = d.clone().multiplyScalar(planet.ground(d)), room = Math.min(3, this.phys.nearest(at.clone().addScaledVector(d, 1.4)))
      if (room > clear + 0.5) { clear = room; best = at }
    }
    this.player.place(best, ahead)
    this.aboard = false
    this.events.push({ type: 'exit' })
  }

  private respawn() {
    this.player.heal(); this.bullets = []
    this.exit()
    this.grunts[this.body].forEach((g) => { g.awake = false })
    this.events.push({ type: 'respawn' })
  }

  /** Camera for the current state: global position and rotation. */
  camera(pos: V3, quat: Quaternion) {
    if (this.aboard) {
      quat.copy(this.ship.quat)
      pos.set(0, 3.4, 13).applyQuaternion(quat).add(this.ship.pos)
      const local = v3().subVectors(pos, this.center), alt = this.phys.planet.altitude(local)
      if (alt < 1) pos.addScaledVector(local.normalize(), 1 - alt)
    } else { this.player.eye(pos).add(this.center); this.player.view(quat) }
  }
}

function raySphere(o: V3, d: V3, c: V3, r: number): number {
  const m = v3().subVectors(o, c), b = m.dot(d), q = m.lengthSq() - r * r
  if (q > 0 && b > 0) return Infinity
  const disc = b * b - q
  return disc < 0 ? Infinity : Math.max(0, -b - Math.sqrt(disc))
}
