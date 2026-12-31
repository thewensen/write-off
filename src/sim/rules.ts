import { flatten, v3, type V3 } from '../core/math'
import { makeRng, range } from '../core/rng'
import type { RuleId } from '../data/rules'
import type { FoeId, GunDef } from '../data/tuning'
import { makeFoe } from './foes'
import type { Game } from './game'
import type { Grunt } from './grunt'

export const STORM = { every: 52, warn: 3, live: 4.5, you: 11, them: 65 }
export const DAY = { long: 240, night: 62, dusk: 12 }
export const PULL = { reach: 13, high: 3.4, bend: 0.1 }
export const ECHO = { wait: 4.4, health: 0.5 }
const HORN = 13

/** Runs what is different about the planet you are on. */
export class Rules {
  /** How loud it has been lately, 0 to 1. */
  din = 0
  /** Seconds until the next storm; below zero it is here. */
  storm = 34
  /** Time of day in seconds. The night is at the end. */
  clock = 60
  /** How dark it is, 0 to 1. */
  dark = 0
  /** Most burrowers or skitters at once; a mission can raise it. */
  most = 1
  /** Whether enemies have learnt the rule as well. */
  wise = false
  /** Puddles that a shock gun has set off, by number, and how long for. */
  lit = new Map<number, number>()
  private pools: { at: V3; r: number }[] = []; private pylons: V3[] = []; private of = ''
  private beat = 0; private pack = 4; private rng = makeRng('rules'); private horn = 0; private wasWarn = false
  constructor(private g: Game) {}

  get id() { return this.g.arena.on ? undefined : (this.g.phys.planet.def.rule as RuleId | undefined) }
  get warning() { return this.id === 'static' && this.storm > 0 && this.storm < STORM.warn }
  get live() { return this.id === 'static' && this.storm <= 0 }
  /** Where the puddles are, and which of them would hurt right now. */
  get puddles() { this.look(); return this.pools.map((p, i) => ({ ...p, hot: this.live || (this.lit.get(i) ?? 0) > 0 })) }
  get magnets() { this.look(); return this.id === 'magnet' ? this.pylons : [] }
  start() { this.din = 0; this.storm = 34; this.clock = 60; this.dark = 0; this.most = 1; this.wise = false; this.lit.clear(); this.horn = 0; this.of = '' }

  /** Find this planet's puddles and pylons. */
  private look() {
    const { planet } = this.g.phys, key = planet.def.id + planet.def.seed
    if (key === this.of) return
    this.of = key; const on = (s: { site: string; x: number; z: number }, lift = 0) => planet.onSite(planet.site(s.site), s.x, s.z, lift).pos
    this.pools = (planet.def.pools ?? []).map((p) => ({ at: on(p), r: p.r }))
    this.pylons = planet.def.rule === 'magnet' ? (planet.def.posts ?? []).map((p) => on(p, PULL.high)) : []
  }

  /** The way a shot really goes, in straight pieces. */
  path(from: V3, dir: V3, far: number): { from: V3; dir: V3; len: number }[] {
    const near = this.magnets.filter((m) => m.distanceTo(from) < Math.min(far, 70) + PULL.reach)
    if (!near.length) return [{ from, dir, len: far }]
    const out: { from: V3; dir: V3; len: number }[] = [], p = from.clone(), d = dir.clone(), step = 1.4
    let gone = 0
    for (; gone < Math.min(far, 80); gone += step) { this.bend(p, d, step, near); out.push({ from: p.clone(), dir: d.clone(), len: step }); p.addScaledVector(d, step) }
    if (gone < far) out.push({ from: p, dir: d, len: far - gone })
    return out
  }
  /** Turn a direction towards the pylons, for a flight of `step` metres. */
  bend(p: V3, d: V3, step: number, near = this.magnets) {
    for (const m of near) {
      const to = v3().subVectors(m, p), n = to.length()
      if (n > PULL.reach || n < 1.2) continue
      const k = 1 - n / PULL.reach
      d.addScaledVector(to.divideScalar(n), k * PULL.bend * step).normalize()
    }
  }
  /** Which way to aim so that a shot arrives at `at`. */
  aimFor(from: V3, at: V3): V3 {
    const dir = v3().subVectors(at, from), far = dir.length(); dir.divideScalar(far || 1)
    if (!this.magnets.length) return dir
    const right = v3().crossVectors(dir, from.clone().normalize()).normalize(), over = v3().crossVectors(right, dir)
    /** How far to the side and how far above it goes past, aiming a little off. */
    const miss = (x: number, y: number) => {
      const d = dir.clone().addScaledVector(right, x).addScaledVector(over, y).normalize(); let best = Infinity, u = 0, v = 0, past = false
      for (const s of this.path(from, d, far * 1.3)) {
        const t = Math.max(0, Math.min(s.len, v3().subVectors(at, s.from).dot(s.dir))); best = Math.min(best, s.from.clone().addScaledVector(s.dir, t).distanceTo(at))
        const deep = far - v3().subVectors(s.from, from).dot(dir), along = s.dir.dot(dir); if (past) continue
        const k = along > 0.05 ? deep / along : s.len; if (k <= s.len) past = true
        const q = s.from.clone().addScaledVector(s.dir, Math.min(k, s.len)).sub(at); u = q.dot(right); v = q.dot(over)
      }
      return { d, best, u, v }
    }
    let good = miss(0, 0), x = 0, y = 0
    for (let i = 0; i < 7 && good.best > 0.15; i++) {
      const a = miss(x, y), b = miss(x + 0.01, y), c = miss(x, y + 0.01); if (a.best < good.best) good = a
      const m = [(b.u - a.u) / 0.01, (c.u - a.u) / 0.01, (b.v - a.v) / 0.01, (c.v - a.v) / 0.01], det = m[0] * m[3] - m[1] * m[2]
      if (Math.abs(det) < far * far * 0.02) { x -= a.u * 0.4 / far; y -= a.v * 0.4 / far; continue }
      const dx = (a.u * m[3] - a.v * m[1]) / det, dy = (m[0] * a.v - m[2] * a.u) / det, l = Math.hypot(dx, dy), k = l > 0.15 ? 0.15 / l : 1
      x -= dx * k; y -= dy * k
    }
    const end = miss(x, y); return end.best < good.best ? end.d : good.d
  }

  /** You fired. */
  fired(d: GunDef, aim: V3) {
    const { g } = this, p = g.player
    this.din = Math.min(1, this.din + (d.pellets > 1 || d.shell ? 0.16 : 0.05))
    if (this.id !== 'light') return
    // Every gun is also a small engine.
    const push = Math.min(7.5, d.damage * d.pellets * 0.055), up = -aim.dot(p.up) * push
    if (p.grounded && up < 1.2) return
    if (up > 1.2) p.grounded = false
    p.vel.addScaledVector(aim, -push)
    const fast = p.vel.length(); if (fast > 17) p.vel.multiplyScalar(17 / fast)
  }
  /** A shot with electricity in it landed here. */
  shocked(at: V3) { if (this.id === 'static') this.puddles.forEach((p, i) => { if (p.at.distanceTo(at) < p.r + 0.8) this.lit.set(i, 2.2) }) }
  /** Somebody died. On an echo planet that is not always the end of it. */
  died(e: Grunt) { if (this.id === 'echo' && e.team !== 'beast' && !e.risen && !e.robbed) e.waits = ECHO.wait }

  tick(dt: number) {
    const { g } = this, id = this.id
    this.dark = 0
    if (!id) return
    const p = g.player, walking = !g.aboard && !p.dead && g.body === g.job
    this.look()
    this.din = Math.max(0, this.din - dt * 0.045)
    if (id === 'loud') {
      const horn = g.things.find((t) => t.look === 'bait' && t.body === g.body && !!t.data)
      if (horn) { this.horn += dt; g.hear(horn.pos, 1.6); this.din = Math.max(this.din, 0.75); if (this.horn > HORN) { horn.data = null; horn.verb = 'Switch on'; this.horn = 0 } }
      const list = g.grunts[g.body].filter((e) => e.kind === 'burrower' && e.alive)
      if (walking && this.din > 0.55 && list.length < this.most && (this.pack -= dt) < 0) { this.pack = 9; this.arrive('burrower', 1, g.noise?.pos ?? p.pos, 24) }
      if (!g.noise && this.din < 0.05) for (const e of list) if (e.group === 'wild') this.leave(e)
    }
    if (id === 'static') {
      this.storm -= dt
      if (this.warning && !this.wasWarn) g.events.push({ type: 'omen', what: 'storm' })
      this.wasWarn = this.warning
      if (this.storm < -STORM.live) this.storm = STORM.every - STORM.warn
      for (const [i, t] of this.lit) if (t - dt <= 0) this.lit.delete(i); else this.lit.set(i, t - dt)
      if ((this.beat -= dt) <= 0) {
        this.beat = 0.4
        for (const w of this.puddles) if (w.hot) {
          g.events.push({ type: 'zap', at: w.at.clone().add(g.center), size: w.r })
          if (walking && p.grounded && p.pos.distanceTo(w.at) < w.r) g.hurtPlayer(STORM.you * 0.4, w.at.clone().add(g.center))
          for (const e of g.foes) if (e.kind !== 'clerk' && e.pos.distanceTo(w.at) < w.r) { g.shotBy.add(e); g.damage(e, STORM.them * 0.4, e.up, e.chest().add(g.center), false, 'lured', 'shock', true) }
        }
      }
      // Whoever has read the forecast steps out of the water.
      if (this.wise && (this.warning || this.live)) for (const e of g.foes) for (const w of this.pools) if (e.pos.distanceTo(w.at) < w.r + 1) e.vel.addScaledVector(flatten(e.pos.clone().sub(w.at), e.up).normalize(), 26 * dt)
    }
    if (id === 'day') {
      const was = this.clock; this.clock = (this.clock + dt) % DAY.long
      const left = DAY.long - this.clock, into = this.clock - (DAY.long - DAY.night)
      this.dark = Math.max(0, Math.min(1, into / DAY.dusk + 1, left / DAY.dusk))
      if (was < DAY.long - DAY.night - DAY.dusk && this.clock >= DAY.long - DAY.night - DAY.dusk) g.events.push({ type: 'omen', what: 'night' })
      const list = g.grunts[g.body].filter((e) => e.kind === 'skitter' && e.alive && e.group === 'wild')
      if (into > 0 && left > 8) { if (walking && list.length < 3 + this.most * 2 && (this.pack -= dt) < 0) { this.pack = 11; this.arrive('skitter', 3, p.pos, 26) } } else if (into <= 0 && this.clock > 2) for (const e of list) this.leave(e)
      g.lamps = g.things.filter((t) => t.look === 'lamp' && t.body === g.body && !!t.data).map((t) => ({ at: t.pos, r: 10 }))
    } else if (g.lamps.length) g.lamps = []
    if (id === 'echo') for (const e of g.grunts[g.body]) {
      if (e.alive || e.waits <= 0) continue
      e.gone = Math.min(e.gone, 0.95)
      if ((e.waits -= dt) <= 0) { e.waits = 0; e.risen = true; e.health = e.most * ECHO.health; e.gone = 0; e.awake = true; e.burning = 0; e.vel.set(0, 0, 0); g.events.push({ type: 'arrive', at: e.pos.clone().add(g.center) }) }
    }
    if (id === 'light' && this.wise) for (const e of g.foes) if (e.awake && e.grounded && e.team === 'gang' && this.rng() < dt * 0.3) { e.grounded = false; e.vel.addScaledVector(e.up, range(this.rng, 5, 7.5)) }
  }
  /** Creatures turn up out of sight. */
  private arrive(kind: FoeId, n: number, near: V3, far: number) {
    const { g } = this, up = near.clone().normalize(), side = v3(up.y, up.z, -up.x); flatten(side, up).normalize()
    const a = this.rng() * 6.28
    for (let i = 0; i < n; i++) {
      const at = near.clone().addScaledVector(side.clone().applyAxisAngle(up, a + i * 0.16), far + i * 1.5).normalize(); at.multiplyScalar(g.phys.planet.ground(at))
      if (g.lamps.some((l) => l.at.distanceTo(at) < l.r)) continue
      const e = makeFoe(g.nextId(), kind, at, [], makeRng(kind + g.time + i)); e.group = 'wild'; e.camp = false; e.awake = true; g.toughen(e); g.grunts[g.body].push(e)
    }
  }
  private leave(e: Grunt) { const l = this.g.grunts[this.g.body]; l.splice(l.indexOf(e), 1) }
}
