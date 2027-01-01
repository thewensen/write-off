import { flatten, v3, type V3 } from '../core/math'
import { makeRng, range } from '../core/rng'
import { BOUNCE, CHARGE, COIN, RAMP, STICK } from '../data/guns'
import { ASSIST, FOE, type GunDef } from '../data/tuning'
import { raySphere, type Game } from './game'
import type { Grunt } from './grunt'
import type { Input } from './input'

/** Something your gun threw: a grenade, or a gun that asked for no refund. */
export interface Shell { pos: V3; vel: V3; life: number; def: GunDef; damage: number; crit: boolean; turned: boolean; split: number }
/** A dart waiting for you to reload. */
export interface Dart { on: Grunt | null; at: V3; damage: number; def: GunDef; age: number }

/** What happens between pulling the trigger and somebody getting hurt. */
export class Gunplay {
  shells: Shell[] = []; darts: Dart[] = []
  /** Seconds of holding the trigger, for guns that get angry. */
  heat = 0
  /** 1 is a full charge. */
  charge = 0
  private later: { t: number; run: () => void }[] = []
  private count = 0; private queue = 0; private gap = 0; private calm = false; private let = 1; private sure = false
  private rng = makeRng('combat')
  constructor(private g: Game) {}
  clear() { this.shells = []; this.darts = []; this.later = []; this.heat = this.charge = this.queue = 0 }

  /** Would somebody who holds the trigger for you be holding it now? Lets go of a charge near the right moment, and calms an angry gun. */
  auto() {
    const d = this.g.player.gun
    if (d.charge) { if (this.charge === 0) this.let = range(this.rng, 0.93, 1.3); return this.charge < this.let }
    if (d.ramp) { if (this.heat > RAMP.burst - 0.4) this.calm = true; if (this.heat < 0.6) this.calm = false; return !this.calm }
    return true
  }

  trigger(inp: Input, dt: number) {
    const { g } = this, p = g.player, h = p.held, d = h.def
    if (p.empty) return
    if (!d.ramp || !inp.fire || p.reloading > 0) this.heat = Math.max(0, this.heat - dt * 2.4)
    if (p.reloading > 0) {
      this.charge = 0
      if (p.stolen) { p.reloading = 0; return }
      if ((p.reloading -= dt) <= 0) { h.ammo = d.mag; g.events.push({ type: 'reloaded' }) }
      return
    }
    if (this.queue > 0) { if ((this.gap -= dt) <= 0) { this.queue--; this.gap = 0.055; this.shoot(d, 1, false) } return }
    const free = p.stolen || !!d.price
    if ((!free && ((inp.reload && h.ammo < d.mag) || (h.ammo <= 0 && p.cooldown <= 0))) || (d.sticky && inp.reload && this.darts.length)) {
      if (d.sticky) this.setOff()
      if (d.legend === 'refund') this.shells.push({ pos: p.eye().addScaledVector(p.aim(), 0.6), vel: p.aim().multiplyScalar(26), life: 3, def: { ...d, shell: { speed: 26, blast: 4.5 } }, damage: d.damage * 6, crit: false, turned: true, split: 1 })
      p.reloading = d.reload * (d.legend === 'refund' ? 1.9 : 1); g.events.push({ type: 'reload' }); return
    }
    if (d.charge) {
      if (inp.fire && p.cooldown <= 0 && p.raising <= 0) {
        const was = this.charge; this.charge = Math.min(CHARGE.most, this.charge + dt / d.charge)
        if (was < CHARGE.from && this.charge >= CHARGE.from) g.events.push({ type: 'charged' })
        return
      }
      if (this.charge > 0.12) {
        const c = this.charge; this.sure = c >= CHARGE.from && c <= CHARGE.to; this.charge = 0; p.cooldown = 1 / d.rate
        this.shoot(d, c < CHARGE.from ? 0.25 + (0.7 * c) / CHARGE.from : 1, this.sure)
      }
      this.charge = 0
      return
    }
    if (!inp.fire || p.cooldown > 0 || p.raising > 0) return
    let rate = d.rate
    if (d.ramp) {
      rate *= RAMP.start + (RAMP.top - RAMP.start) * Math.min(1, this.heat / RAMP.time); this.heat += 1 / rate
      if (this.heat > RAMP.burst) { // it has had enough
        this.heat = 0; p.cooldown = RAMP.rest; h.ammo = Math.max(0, h.ammo - 3)
        this.boom(p.eye().addScaledVector(p.aim(), 1.6), RAMP.blast, d.damage * d.pellets * d.rate * 0.7, d); g.hurtPlayer(RAMP.hurt, g.center.clone().add(p.pos).add(p.aim()), true)
        return
      }
    }
    p.cooldown = 1 / rate
    if (d.burst) { this.queue = d.burst - 1; this.gap = 0.055 }
    this.shoot(d, 1, false)
  }

  /** One pull of the trigger. */
  private shoot(d: GunDef, part: number, sure: boolean) {
    const { g } = this, p = g.player, h = p.held
    if (h.ammo <= 0 && !d.price) return
    if (d.price && !p.stolen) { if (g.cash < d.price) part *= COIN.credit; g.cash = Math.max(0, g.cash - d.price) } else h.ammo--
    if (d.legend === 'deductible') p.health = Math.max(4, p.health - 7)
    this.count++; g.hear(p.pos, 1); g.rules.fired(d, p.aim())
    const aim = p.aim(), eye = p.eye(), help = g.assistTarget()
    // A shot already on target is left alone, so heads can still be aimed for.
    if (help && !g.onFoe(eye, aim)) aim.lerp(help, g.rules.magnets.length ? 1 : ASSIST.bend).normalize()
    const right = v3().crossVectors(p.facing, p.up), s = p.spread
    g.shotBy.clear(); g.paid.clear()
    if (d.shell) {
      const vel = aim.clone().multiplyScalar(d.shell.speed).addScaledVector(p.up, 2.2 * Math.min(1, 40 / d.shell.speed))
      this.shells.push({ pos: eye.clone().addScaledVector(aim, 0.6), vel, life: 4, def: d, damage: d.damage * part, crit: sure, turned: !d.bounce, split: d.shell.split ?? 1 })
      g.events.push({ type: 'shot', from: eye.clone().add(g.center), to: eye.clone().addScaledVector(aim, 1.5).add(g.center), solid: false, first: true })
    } else for (let i = 0; i < d.pellets; i++) {
      const a = this.rng() * 6.28, r = Math.sqrt(this.rng()) * s
      this.line(eye, aim.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(p.up, Math.sin(a) * r).normalize(), d, i === 0, part, sure)
    }
    p.bloom = Math.min(d.bloomMax, p.bloom + d.bloom)
    const kick = d.kick / Math.sqrt(p.zoom) // the same kick looks bigger through glass
    p.pitch = Math.min(1.5, p.pitch + kick); p.recoil += kick
    p.look(range(this.rng, -0.3, 0.3) * kick, 0)
    for (const e of g.grunts[g.body]) if (e.pos.distanceTo(p.pos) < FOE.hear * 0.6) e.awake = true
  }

  /** One line of fire. `again` marks the part after a bounce. */
  private line(from: V3, dir: V3, d: GunDef, first: boolean, part: number, sure: boolean, again = false) {
    for (const [i, s] of this.g.rules.path(from, dir, again ? BOUNCE.range : d.range).entries()) if (this.piece(s.from, s.dir, s.len, d, first && i === 0, part, sure, again, first)) return
  }
  /** One straight piece of a line. True when it ended here. */
  private piece(from: V3, dir: V3, far: number, d: GunDef, first: boolean, part: number, sure: boolean, again: boolean, lead: boolean): boolean {
    const { g } = this, wall = Math.min(g.phys.ray(from, dir, far), far), solid = wall < far, eye0 = again ? from : g.player.eye()
    const hits = g.foes.map((e) => ({ e, ...g.meets(from, dir, e) })).filter((h) => h.d < wall).sort((a, b) => a.d - b.d)
    let end = wall, stopped = false
    const at = (n: number) => v3().copy(from).addScaledVector(dir, n).add(g.center)
    for (const { e, d: n, crit } of hits) {
      if (e.blocks(dir) && !d.through) { end = Math.max(0, n - 0.3); stopped = true; g.events.push({ type: 'blocked', at: at(end) }); e.flinch = Math.max(e.flinch, 0.3); break }
      const m = Math.max(n, eye0.distanceTo(from) + n), fade = m <= d.fade[0] ? 1 : Math.max(0.33, 1 - (0.67 * (m - d.fade[0])) / (d.fade[1] - d.fade[0])), c = crit || sure
      this.land(e, d.damage * part * fade * (again ? BOUNCE.damage : 1), c, dir, at(n), d)
      if (!d.through) { end = n; stopped = true; break }
    }
    g.events.push({ type: 'shot', from: from.clone().add(g.center), to: at(end), solid: solid && !stopped, first: first && !again, bounced: again, element: d.element })
    if (lead && (solid || stopped) && !again && d.legend === 'nature' && this.count % 4 === 0) this.meteor(from.clone().addScaledVector(dir, Math.max(0.5, end - 0.3)), d)
    if (d.element === 'shock' && (stopped || solid)) g.rules.shocked(from.clone().addScaledVector(dir, end))
    if (stopped || !solid) return stopped
    const hit = from.clone().addScaledVector(dir, wall - 0.15)
    if (d.sticky && !p0(this.darts.length)) this.darts.push({ on: null, at: hit, damage: d.damage * part, def: d, age: 0 })
    if (d.bounce && !again) { const to = this.nearest(hit, BOUNCE.range); if (to) this.line(hit, to.chest().sub(hit).normalize(), d, lead, part, sure, true) }
    return true
  }
  private nearest(from: V3, range: number, not?: Grunt) {
    let best: Grunt | null = null, d = range
    for (const e of this.g.foes) { const n = e.chest().distanceTo(from); if (e !== not && n < d && this.g.phys.sees(from, e.chest())) { d = n; best = e } }
    return best
  }

  /** A shot has reached somebody. Everything that is special about the gun happens here. */
  private land(e: Grunt, n: number, crit: boolean, dir: V3, at: V3, d: GunDef) {
    const { g } = this, p = g.player
    if (crit) n *= d.crit
    if (d.price && !g.paid.has(e)) { g.paid.add(e); g.earn(Math.round(d.price * COIN.back * range(this.rng, 0.7, 1.3)), at) }
    const L = d.legend
    if (L === 'condition') { const part = e.health / e.most; if (part >= 0.999) { g.events.push({ type: 'blocked', at }); return } if (part < 0.5) n = Math.max(n, e.health + e.shield) }
    if (L === 'notice') n *= g.foes.filter((x) => x.awake).length <= 1 ? 3 : 0.85
    if (L === 'custody' && e.robbed) { n *= 2; if (e.giveBack()) g.events.push({ type: 'returned', at }) }
    if (L === 'cover') { p.health = Math.min(g.most, p.health + 1.5); for (const x of g.foes) if (x !== e && x.pos.distanceTo(e.pos) < 7) x.health = Math.min(x.most, x.health + n * 0.25) }
    if (L === 'grace') { g.events.push({ type: 'marked', at }); this.after(2, () => g.damage(e, n * 2, dir, e.chest().add(g.center), crit, undefined, d.element)); return }
    if (d.sticky) { if (this.darts.length < STICK.most) this.darts.push({ on: e, at: at.clone().sub(g.center).sub(e.pos), damage: n, def: d, age: 0 }); n *= STICK.hit }
    g.damage(e, n, dir, at, crit, undefined, d.element)
  }
  after(t: number, run: () => void) { this.later.push({ t, run }) }

  /** Every dart goes off, one after another so you can hear how many there were. */
  setOff() {
    this.darts.forEach((x, i) => this.after(0.02 + i * 0.03, () => {
      const at = this.where(x), { g } = this
      g.shotBy.clear()
      for (const e of g.foes) { const n = e === x.on ? 1 : Math.max(0, 1 - e.chest().distanceTo(at) / x.def.blast0!) * 0.6; if (n > 0) g.damage(e, x.damage * STICK.blast * n, e.chest().sub(at).normalize(), e.chest().add(g.center), false, undefined, x.def.element) }
      g.events.push({ type: 'boom', at: at.add(g.center), size: 0.8, element: x.def.element })
    }))
    this.darts.forEach((x) => { x.def = { ...x.def, blast0: x.def.shell ? x.def.shell.blast : STICK.radius } }); this.darts = []
  }
  where(x: Dart) { return x.on ? x.at.clone().add(x.on.pos) : x.at.clone() }

  /** Something heavy lands here in a moment. */
  private meteor(at: V3, d: GunDef) {
    this.g.events.push({ type: 'meteor', at: at.clone().add(this.g.center) })
    this.after(0.7, () => this.boom(at, 4, d.damage * 4.5, d, 16))
  }
  /** An explosion. `self` is what it does to you at the middle of it. */
  boom(at: V3, size: number, damage: number, d?: GunDef, self = 0, crit = false) {
    const { g } = this, p = g.player
    g.shotBy.clear(); g.hear(at, 1); if (d?.element === 'shock') g.rules.shocked(at)
    for (const e of g.foes) {
      const n = Math.min(e.chest().distanceTo(at), e.pos.distanceTo(at) + 0.3)
      if (n > size || !g.phys.sees(at, e.chest(), 0.5)) continue
      g.damage(e, damage * (1 - 0.55 * (n / size)) * (crit && d ? d.crit : 1), e.chest().sub(at).addScaledVector(e.up, 0.6).normalize(), e.chest().add(g.center), crit, undefined, d?.element)
    }
    const me = p.pos.clone().addScaledVector(p.up, 0.9).distanceTo(at)
    if (self && me < size) { g.hurtPlayer(self * (1 - 0.6 * (me / size)), at.clone().add(g.center), true); p.vel.addScaledVector(p.pos.clone().addScaledVector(p.up, 1.2).sub(at).normalize(), 7) }
    g.events.push({ type: 'boom', at: at.clone().add(g.center), size, element: d?.element })
  }

  /** Everything that flies, waits or burns. */
  tick(dt: number) {
    const { g } = this
    for (const l of [...this.later]) if ((l.t -= dt) <= 0) { this.later.splice(this.later.indexOf(l), 1); l.run() }
    this.darts = this.darts.filter((x) => { x.age += dt; return x.age < 12 && !(x.on && x.on.gone > 1.2) })
    this.shells = this.shells.filter((s) => {
      const len = s.vel.length() * dt, dir = s.vel.clone().normalize(); g.rules.bend(s.pos, dir, len); s.vel.copy(dir).multiplyScalar(len / dt)
      let wall = g.phys.ray(s.pos, dir, len), foe: Grunt | null = null
      for (const e of g.foes) { const n = Math.min(raySphere(s.pos, dir, e.chest(), 0.6), raySphere(s.pos, dir, e.head(), 0.4)); if (n < Math.min(wall, len)) { wall = n; foe = e } }
      if (wall <= len) {
        const at = s.pos.clone().addScaledVector(dir, Math.max(0, wall - 0.1))
        if (!foe && !s.turned) { const to = this.nearest(at, BOUNCE.range); if (to) { s.turned = true; s.pos.copy(at); s.vel.copy(to.chest().sub(at).normalize().multiplyScalar(s.vel.length() * 0.9)).addScaledVector(g.player.up, 1.5); g.events.push({ type: 'spark', at: at.add(g.center) }); return true } }
        if (s.def.sticky && s.def.legend !== 'refund') { this.darts.push({ on: foe, at: foe ? at.sub(foe.pos) : at, damage: s.damage * 1.15, def: s.def, age: 0 }); g.events.push({ type: 'spark', at: this.where(this.darts[this.darts.length - 1]).add(g.center) }); return false }
        if (foe && s.def.price && !g.paid.has(foe)) { g.paid.add(foe); g.earn(Math.round(s.def.price * COIN.back), at.clone().add(g.center)) }
        this.boom(at, s.def.shell!.blast, s.damage, s.def, 12, s.crit)
        if (s.split > 1) for (let i = 0; i < s.split; i++) { const side = flatten(v3(Math.sin(i * 2.1 + 1), Math.cos(i * 2.1), Math.sin(i * 4.2)), g.player.up).normalize(); this.shells.push({ ...s, pos: at.clone().addScaledVector(g.player.up, 0.3), vel: side.multiplyScalar(4.5).addScaledVector(g.player.up, 5), life: 2, damage: s.damage * 0.35, split: 1, turned: true }) }
        return false
      }
      s.pos.addScaledVector(dir, len); s.vel.addScaledVector(g.player.up, -11 * dt * (s.def.shell!.speed > 60 ? 0.35 : 1))
      return (s.life -= dt) > 0
    })
  }
}
const p0 = (n: number) => n >= STICK.most
