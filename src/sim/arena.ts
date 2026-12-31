import { v3, type V3 } from '../core/math'
import { makeRng, type Rng } from '../core/rng'
import { POINTS, wave, type Style } from '../data/arena'
import { ARENA, PLAYER, type FoeId } from '../data/tuning'
import type { Game } from './game'
import { Grunt, coverSpots } from './grunt'
import type { Input } from './input'

/** Wave after wave in one place, for as long as you last. */
export class Arena {
  on = false; over = false
  n = 0; score = 0; best = 0; bestWave = 0
  /** Seconds this run has lasted. */
  time = 0
  /** Seconds until the next wave. */
  rest = 0
  private queue: string[] = []
  private camp: Grunt[] = []
  private covers: V3[] | null = null
  private rng: Rng = makeRng('arena')
  private ids = 1000
  constructor(private g: Game) {}

  get site() { return this.g.bodies[0].planet.site('arena') }
  get left() { return this.queue.length + this.g.grunts[0].filter((e) => e.alive).length }

  start() {
    const { g } = this, phys = g.bodies[0]
    if (!this.on) this.camp = g.grunts[0]
    this.covers ??= coverSpots(phys, this.site.dir.clone().multiplyScalar(phys.planet.def.radius + this.site.height), this.site.radius)
    this.on = true; this.over = false; this.n = 0; this.score = 0; this.time = 0; this.rest = 2.2; this.queue = []; this.rng = makeRng('arena')
    g.body = 0; g.aboard = false; g.grunts[0] = []; g.bullets = []; g.thrown = []; g.pause = 0
    g.player.heal(); g.player.slot = 0
    const { pos } = phys.planet.onSite(this.site, 2, 9), mid = phys.planet.onSite(this.site, 2, -20).pos
    g.player.place(pos, mid.sub(pos))
  }
  /** Back to the pad, with the camp as it was. */
  leave() {
    if (!this.on) return
    const { g } = this, p = g.bodies[0].planet, pad = p.site('pad')
    this.on = false; g.grunts[0] = this.camp; g.bullets = []; g.thrown = []
    g.player.heal()
    g.player.place(p.onSite(pad, 9, 9).pos, p.site('camp').dir.clone().sub(pad.dir))
  }

  scored(styles: Style[]) {
    if (!this.on || this.over) return
    const points = POINTS.kill + styles.reduce((s, k) => s + POINTS[k], 0)
    this.score += points
    this.g.events.push({ type: 'style', styles, points })
  }

  tick(inp: Input, dt: number) {
    const { g } = this, p = g.player
    if (this.over) { if (inp.interact) { this.start(); g.events.push({ type: 'respawn' }) } return }
    if (p.dead > 0) {
      const best = this.score > this.best
      this.over = true; this.best = Math.max(this.best, this.score); this.bestWave = Math.max(this.bestWave, this.n)
      g.events.push({ type: 'over', best }); return
    }
    this.time += dt
    if (this.rest > 0) {
      if ((this.rest -= dt) > 0) return
      this.queue = [...wave(this.n)]; this.n++
      g.events.push({ type: 'wave', n: this.n })
    }
    const here = g.grunts[0].filter((e) => e.alive).length
    if (this.queue.length && here < ARENA.most) this.arrive(this.queue.shift()!)
    else if (!this.queue.length && !here) {
      this.rest = ARENA.rest
      p.health = Math.min(PLAYER.health, p.health + ARENA.heal)
      g.grunts[0] = g.grunts[0].filter((e) => e.gone < 1.5)
      g.events.push({ type: 'settled' })
    }
  }

  private arrive(who: string) {
    const { g } = this, phys = g.bodies[0]
    let best = v3(), score = -1
    // Somewhere on the edge, away from you and from each other.
    for (let i = 0; i < 14; i++) {
      const a = this.rng() * 6.28, r = ARENA.spawnAt * (0.75 + this.rng() * 0.25), { pos, up } = phys.planet.onSite(this.site, Math.cos(a) * r, Math.sin(a) * r)
      if (phys.nearest(pos.clone().addScaledVector(up, 0.9)) < 0.9) continue
      const near = Math.min(14, ...g.grunts[0].map((e) => e.pos.distanceTo(pos))), you = pos.distanceTo(g.player.pos), s = near + Math.min(you, 30) - Math.max(0, you - 42) + this.rng() * 8
      if (s > score) { score = s; best = pos }
    }
    const e = new Grunt(this.ids++, who.replace('+', '') as FoeId, best, this.covers!, makeRng(`arena-${this.ids}`))
    e.plate = who.endsWith('+'); e.awake = true; e.camp = false; e.arrive = ARENA.warn
    g.grunts[0].push(e)
    g.events.push({ type: 'arrive', at: best.clone().add(g.center) })
  }
}
