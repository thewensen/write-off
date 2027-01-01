import type { V3 } from '../core/math'
import { SQUAD } from '../data/tuning'
import type { Grunt } from './grunt'

const job = (g: Grunt) => (g.kind === 'skitter' ? 'bite' : g.kind === 'longshot' && g.armed ? 'long' : 'shoot')

/**
 * Enemies take turns. Only so many may attack at once; whoever has no turn moves to a better place instead.
 * The turn goes to the one you can see best and who has waited longest, so what hits you is mostly in front of you.
 */
export class Squad {
  private busy = new Map<Grunt, number>()
  private want = new Map<Grunt, number>()
  private last = new Map<Grunt, number>()
  private now = 0
  /** More at once the further you get. */
  extra = 0

  tick(dt: number, all: Grunt[]) {
    this.now += dt
    for (const [g, until] of this.busy) if (!g.alive || g.stagger > 0 || g.mood === 'scramble' || until < this.now) this.busy.delete(g)
    for (const [g, at] of this.want) if (!g.alive || at < this.now - 0.1) this.want.delete(g)
    for (const g of this.last.keys()) if (!all.includes(g)) this.last.delete(g)
  }
  private score(g: Grunt, at: V3, facing: V3) {
    const to = g.pos.clone().sub(at), d = to.length() || 1
    return to.dot(facing) / d * SQUAD.front + Math.min(6, this.now - (this.last.get(g) ?? this.now - 6)) * 0.5 - d * 0.04
  }
  /** May this one attack now, for about `time` seconds? */
  ask(g: Grunt, time: number, at: V3, facing: V3) {
    const j = job(g); this.want.set(g, this.now)
    if ([...this.busy.keys()].filter((o) => o !== g && job(o) === j).length >= SQUAD[j] + (j === 'shoot' ? this.extra : 0)) return false
    const s = this.score(g, at, facing)
    for (const o of this.want.keys()) if (o !== g && job(o) === j && !this.busy.has(o) && this.score(o, at, facing) > s) return false
    this.busy.set(g, this.now + time); this.last.set(g, this.now); return true
  }
}
