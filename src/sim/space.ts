import { Quaternion } from 'three'
import { anyTangent, clamp, damp, frame, v3, type V3 } from '../core/math'
import { makeRng, range } from '../core/rng'
import { L, pick } from './talk'
import { power, roll } from './loot'
import type { Game } from './game'
import type { Input } from './input'

export const SKY = { hull: 100, mend: 5, rest: 6, rate: 9, damage: 9, bolt: 520, limit: 120, cone: 0.13, thumbs: 0.24, skiff: 48, hits: 5.5, hear: 260 }
export interface Skiff { pos: V3; vel: V3; quat: Quaternion; health: number; most: number; goal: V3 | null; t: number; rest: number; left: number; flash: number; from: V3 | null }
export interface Bolt { pos: V3; vel: V3; life: number; mine: boolean }
/** Something drifting: a wreck, a crate, a ship that says it needs help. */
export interface Drift { id: number; look: 'wreck' | 'crate' | 'freighter'; pos: V3; quat: Quaternion; gone: boolean; r: number }
export type SkyKind = 'skiffs' | 'wreck' | 'distress' | 'trap' | 'quiet'

/** What happens between two planets. All positions are global. */
export class Space {
  skiffs: Skiff[] = []; bolts: Bolt[] = []; drifts: Drift[] = []
  hull = SKY.hull
  private next: SkyKind | null = null; private wait = 0; private cool = 0; private since = 99; private side = 1; private n = 0
  private rng = makeRng('space'); private helping: 'real' | 'trap' | null = null; private fought = false
  constructor(private g: Game) {}
  get busy() { return this.skiffs.length > 0 || this.drifts.some((d) => !d.gone && d.look !== 'wreck') }
  /** What is planned for the next flight. */
  plan(kind: SkyKind) { this.clear(); this.next = kind; this.wait = 1.2 }
  clear() { this.skiffs = []; this.bolts = []; this.drifts = []; this.next = null; this.helping = null; this.fought = false; this.g.ship.limit = Infinity }

  private high() { const { g } = this; return g.phys.planet.altitude(v3().subVectors(g.ship.pos, g.center)) }
  private ahead(far: number, wide = 60) { const s = this.g.ship, f = s.ahead(), a = anyTangent(f); return s.pos.clone().addScaledVector(f, far).addScaledVector(a.applyAxisAngle(f, this.rng() * 6.28), this.rng() * wide) }
  private drift(look: Drift['look'], pos: V3, r: number) { const d: Drift = { id: this.n++, look, pos, r, gone: false, quat: new Quaternion().setFromAxisAngle(v3(this.rng(), this.rng(), 1).normalize(), this.rng() * 6) }; this.drifts.push(d); return d }
  attack(n: number, near?: V3) {
    for (let i = 0; i < n; i++) {
      const pos = near ? near.clone().add(v3(this.rng() - 0.5, this.rng() - 0.5, this.rng() - 0.5).multiplyScalar(120)) : this.ahead(330, 120), hp = SKY.skiff * power(this.g.level)
      this.skiffs.push({ pos, vel: v3(), quat: this.g.ship.quat.clone(), health: hp, most: hp, goal: null, t: i * 0.9, rest: 1 + i, left: 0, flash: 0, from: null })
    }
    this.fought = true
  }

  private begin(kind: SkyKind) {
    const { g } = this, play = (...l: Parameters<Game['talk']['play']>[0]) => g.talk.play(l)
    if (kind === 'skiffs') { this.attack(g.contracts > 4 ? 3 : 2); play(L('fp', 'Two skiffs. They would like to inspect our cargo. We are the cargo.')) }
    if (kind === 'wreck') {
      const at = this.ahead(420, 50); this.drift('wreck', at, 14); for (let i = 0; i < 3; i++) this.drift('crate', at.clone().add(v3(this.rng() - 0.5, this.rng() - 0.5, this.rng() - 0.5).normalize().multiplyScalar(34 + i * 12)), 9)
      play(L('fp', 'A wreck, and some crates. Fly close and I will hook them. Nobody will write in.'))
    }
    if (kind === 'distress' || kind === 'trap') {
      const trap = kind === 'trap'
      play(L('tape', trap ? 'Help. We are. Under attack. Please come. Alone. End of message.' : 'Hello? They have hit the engine twice. I have my daughter with me. Anyone?'),
        L('fp', trap ? 'I notice that this person is reading.' : 'I notice that this person is not reading.'),
        pick(
          { say: 'We are going.', act: () => { const at = this.ahead(480, 60); this.drift('freighter', at, 16); this.helping = trap ? 'trap' : 'real'; if (!trap) this.attack(2, at) }, mood: { fp: trap ? 0 : 1 } },
          { say: 'Keep flying.', then: [L('fp', trap ? 'Noted. I would have said the same, if I were allowed opinions.' : 'Noted. I will leave the channel open. It is only polite.')] },
        ))
    }
  }

  tick(inp: Input, dt: number) {
    const { g } = this, s = g.ship, flying = g.aboard && s.state === 'flying'
    this.since += dt
    if (this.since > SKY.rest) this.hull = Math.min(SKY.hull, this.hull + SKY.mend * dt)
    if (g.aboard && s.state === 'parked') this.hull = SKY.hull
    if (!flying) { if (this.skiffs.length && !g.aboard) this.skiffs = []; this.bolts = []; return }
    const high = this.high()
    if (this.next && high > 330 && g.body !== g.job && !g.talk.asking && (this.wait -= dt) < 0) { const k = this.next; this.next = null; this.begin(k) }
    // Nobody follows you all the way down.
    if (g.body === g.job && high < 420 && this.busy) { this.skiffs = []; for (const d of this.drifts) d.gone = true }
    s.limit = this.busy ? SKY.limit : Infinity
    this.shoot(inp, dt)
    for (const k of this.skiffs) this.fly(k, dt)
    this.move(dt)
    for (const d of this.drifts) {
      if (d.gone || d.pos.distanceTo(s.pos) > d.r + 14) { if (!d.gone && d.pos.distanceTo(s.pos) > 1500) d.gone = true; continue }
      if (d.look === 'crate') this.haul(d)
      if (d.look === 'freighter' && this.helping === 'trap') { this.helping = null; this.attack(3); g.talk.play([L('gang', 'Told you somebody would come. Somebody always comes.'), L('fp', 'It is a trap. I would like it noted that I noticed.')], true) }
    }
    if (this.helping === 'real' && this.fought && !this.skiffs.length) {
      this.helping = null; const f = this.drifts.find((d) => d.look === 'freighter')!
      for (let i = 0; i < 2; i++) this.drift('crate', f.pos.clone().add(v3(i ? 30 : -30, 24, 0)), 9)
      g.talk.play([L('tape', 'You came. Nobody comes. Take these, please. They are only guns. We were going to sell them.'), L('fp', 'I have logged two people as alive. It is the first time I have used that box.')]); f.r = -99
    }
  }
  private haul(d: Drift) {
    const { g } = this; d.gone = true
    const n = Math.round(range(this.rng, 30, 60) * power(g.level)); g.earn(n, d.pos.clone())
    const gun = roll(`sky-${g.kills}-${d.id}-${g.contracts}-${g.cash}`, g.level, { luck: 'chest' }); g.stash(gun); g.events.push({ type: 'took', gun })
  }

  /** Where to aim to hit something that moves. */
  lead(k: Skiff) { const s = this.g.ship, t = k.pos.distanceTo(s.pos) / SKY.bolt; return k.pos.clone().addScaledVector(k.vel, t).addScaledVector(s.vel, -t) }
  target(cone = this.g.assist ? SKY.thumbs : SKY.cone): Skiff | null {
    const s = this.g.ship, f = s.ahead(); let best: Skiff | null = null, off = cone
    for (const k of this.skiffs) { const a = f.angleTo(this.lead(k).sub(s.pos)); if (a < off && k.pos.distanceTo(s.pos) < 420) { off = a; best = k } }
    return best
  }
  private shoot(inp: Input, dt: number) {
    const { g } = this, s = g.ship, t = this.target()
    if ((this.cool -= dt) > 0 || !(inp.fire || (g.autoFire && t)) || !(this.busy || inp.fire)) return
    this.cool = 1 / SKY.rate; this.side = -this.side
    const from = s.pos.clone().add(v3(this.side * 1.5, -0.3, -3).applyQuaternion(s.quat)), dir = (t ? this.lead(t) : s.pos.clone().addScaledVector(s.ahead(), 300)).sub(from).normalize()
    this.bolts.push({ pos: from, vel: dir.multiplyScalar(SKY.bolt).add(s.vel), life: 1.1, mine: true }); g.events.push({ type: 'bolt', at: from.clone(), mine: true })
  }
  private fly(k: Skiff, dt: number) {
    const { g } = this, s = g.ship, to = v3().subVectors(s.pos, k.pos), d = to.length()
    k.flash = Math.max(0, k.flash - dt * 6); k.t -= dt; k.rest -= dt
    // Come straight in, shoot, break away, and turn up in front of you again.
    if (!k.goal && (d < 75 || k.t < -7)) { const f = s.ahead(), a = anyTangent(f).applyAxisAngle(f, this.rng() * 6.28); k.goal = f.multiplyScalar(range(this.rng, 190, 260)).addScaledVector(a, range(this.rng, 40, 110)); k.t = range(this.rng, 2.4, 3.6) }
    if (k.goal && k.t < 0) { k.goal = null; k.t = 0 }
    const want = k.goal ? s.pos.clone().add(k.goal).sub(k.pos) : to.clone(); const l = want.length(); want.normalize().multiplyScalar(k.goal ? Math.min(150, 50 + l) : clamp(d * 0.45, 45, 110)).addScaledVector(s.vel, k.goal ? 0.95 : 0.55)
    for (const o of this.skiffs) if (o !== k) { const x = v3().subVectors(k.pos, o.pos), n = x.length(); if (n < 30 && n > 0.1) want.addScaledVector(x, (30 - n) / n) }
    const local = v3().subVectors(k.pos, g.center), alt = g.phys.planet.altitude(local); if (alt < 140) want.addScaledVector(local.normalize(), 140 - alt)
    k.vel.lerp(want, damp(1.9, dt)); k.pos.addScaledVector(k.vel, dt)
    const look = (k.goal ? k.vel.clone().sub(s.vel) : to.clone()).normalize(); k.quat.slerp(frame(anyTangent(look).applyAxisAngle(look, k.vel.x * 0.01), look), damp(4, dt))
    if (!k.goal && k.rest < 0 && d < SKY.hear) {
      if (k.left <= 0) { k.left = 4; k.rest = 0.35; g.events.push({ type: 'aimed', at: k.pos.clone() }); return }
      k.left--; k.rest = k.left ? 0.14 : range(this.rng, 1.6, 2.6)
      const dir = s.pos.clone().addScaledVector(s.vel, (d / 240) * 0.8).addScaledVector(k.vel, -(d / 240) * 0.8).sub(k.pos).normalize().add(v3(this.rng() - 0.5, this.rng() - 0.5, this.rng() - 0.5).multiplyScalar(0.05)).normalize()
      this.bolts.push({ pos: k.pos.clone(), vel: dir.multiplyScalar(240).add(k.vel), life: 1.8, mine: false }); g.events.push({ type: 'bolt', at: k.pos.clone(), mine: false })
    }
  }
  private move(dt: number) {
    const { g } = this, s = g.ship
    this.bolts = this.bolts.filter((b) => {
      const a = b.pos.clone(); b.pos.addScaledVector(b.vel, dt)
      if (b.mine) {
        for (const k of this.skiffs) {
          if (gap(a.clone().addScaledVector(k.vel, dt), b.pos, k.pos) > 6.5) continue
          k.health -= SKY.damage; k.flash = 1; g.events.push({ type: 'skyHit', at: k.pos.clone(), kill: k.health <= 0 })
          if (k.health <= 0) { this.skiffs.splice(this.skiffs.indexOf(k), 1); g.earn(Math.round(22 * power(g.level)), k.pos.clone()); g.events.push({ type: 'boom', at: k.pos.clone(), size: 9 }); if (!this.skiffs.length && !this.helping) this.drift('crate', k.pos.clone(), 12) }
          return false
        }
      } else if (gap(a.clone().addScaledVector(s.vel, dt), b.pos, s.pos) < 3.4) { this.hurt(SKY.hits); return false }
      return (b.life -= dt) > 0
    })
  }
  hurt(n: number) {
    const { g } = this
    this.hull -= n; this.since = 0; g.events.push({ type: 'hull', left: this.hull })
    if (this.hull > 0) return
    // The ship does not let you die in it. It is a matter of pride.
    this.hull = 55; this.skiffs = []; this.bolts = []; this.helping = null; const lost = Math.round(g.cash * 0.15); g.cash -= lost
    for (const d of this.drifts) d.gone = true
    g.events.push({ type: 'boom', at: g.ship.pos.clone().addScaledVector(g.ship.ahead(), 12), size: 6 })
    g.talk.play([L('fp', `They have what they came for: ${lost} in cash. I told them that was everything. It was nearly true.`)], true)
  }
}
/** Nearest a line comes to a point. */
function gap(a: V3, b: V3, p: V3) { const d = v3().subVectors(b, a), t = clamp(v3().subVectors(p, a).dot(d) / (d.lengthSq() || 1), 0, 1); return a.clone().addScaledVector(d, t).distanceTo(p) }
