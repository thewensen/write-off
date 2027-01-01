import { v3, type V3 } from '../core/math'
import { makeRng, type Rng } from '../core/rng'
import { POINTS, wave, type Style } from '../data/arena'
import { PLANETS } from '../data/planets'
import { ARENA, GUNS, PLAYER, SLOTS, type FoeId } from '../data/tuning'
import type { Game } from './game'
import { makeFoe } from './foes'
import { coverSpots } from './grunt'
import type { Input } from './input'
import { issue, type Held } from './player'

/** Wave after wave in one place, for as long as you last. */
export class Arena {
  on = false; over = false
  n = 0; score = 0; best = 0; bestWave = 0
  /** Seconds this run has lasted. */
  time = 0
  /** Seconds until the next wave. */
  rest = 0
  private queue: string[] = []
  private own: Held[] = []
  private phys: unknown = null
  private covers: V3[] | null = null
  private rng: Rng = makeRng('arena')
  private ids = 1000
  constructor(private g: Game) {}

  get site() { return this.g.bodies[0].planet.site('arena') }
  get left() { return this.queue.length + this.g.grunts[0].filter((e) => e.alive).length }

  start() {
    const { g } = this
    if (!this.on) { this.own = g.player.guns; g.player.guns = [...this.own, ...SLOTS.filter((id) => !this.own.some((h) => h.def.look?.type === GUNS[id].look!.type)).map(issue)].slice(0, 3) }
    g.print(0, PLANETS[0])
    const phys = g.bodies[0]
    if (this.phys !== phys) { this.phys = phys; this.covers = null }
    this.covers ??= coverSpots(phys, this.site.dir.clone().multiplyScalar(phys.planet.def.radius + this.site.height), this.site.radius)
    this.on = true; this.over = false; this.n = 0; this.score = 0; this.time = 0; this.rest = 2.2; this.queue = []; this.rng = makeRng('arena')
    g.job = 0; g.soon = null; g.things = []; g.story.mission = null; g.talk.hush()
    g.body = 0; g.aboard = false; g.grunts[0] = []; g.bullets = []; g.thrown = []; g.guns.clear(); g.pause = 0
    g.player.heal(); g.player.slot = 0
    const { pos } = phys.planet.onSite(this.site, 2, 9), mid = phys.planet.onSite(this.site, 2, -20).pos
    g.player.place(pos, mid.sub(pos))
  }
  /** Gives you back your own guns. Whoever calls this puts you somewhere. */
  leave() {
    if (!this.on) return
    const { g } = this
    this.on = this.over = false; g.grunts[0] = []; g.bullets = []; g.thrown = []; g.guns.clear(); g.player.guns = this.own; g.player.slot = 0; g.player.heal()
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
      g.grunts[0] = g.grunts[0].filter((e) => e.gone < 5)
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
    const e = makeFoe(this.ids++, who.replace('+', '') as FoeId, best, this.covers!, makeRng(`arena-${this.ids}`))
    if (who.endsWith('+')) e.plate = true; e.awake = true; e.camp = false; e.arrive = ARENA.warn
    g.grunts[0].push(e)
    g.events.push({ type: 'arrive', at: best.clone().add(g.center) })
  }
}
