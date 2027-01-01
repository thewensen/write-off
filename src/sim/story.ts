import { v3, type V3 } from '../core/math'
import type { PlanetDef } from '../data/planets'
import type { Game } from './game'
import type { Line } from './talk'

/** A place: a site and metres right and back from its middle, or wherever something is. */
export type Spot = { site: string; x?: number; z?: number } | 'ship' | ((g: Game) => V3 | null)
/** One thing to do. The first of the conditions that is given decides when it is done. */
export interface Step {
  text: string | ((g: Game) => string)
  /** Where the marker points. */
  at?: Spot
  /** Walk to within this many metres. */
  reach?: number
  /** Until nobody of this group is left. */
  kill?: string
  /** Use the thing with this id. */
  use?: string
  /** Sit in the ship; be off the ground; be landed on the job's planet; be on foot there. */
  ship?: 'board' | 'fly' | 'arrive' | 'land' | 'out'
  /** Last this many seconds. */
  last?: number
  /** Wait for the talking to stop. */
  hear?: boolean
  done?: (g: Game) => boolean
  start?: (g: Game) => void
  /** Runs all the while. */
  tick?: (g: Game, dt: number) => void
  end?: (g: Game) => void
  /** From here on the next mission's planet is there, so you can land on it while people are still talking. */
  prints?: boolean
  /** Progress is saved here, and this is where you come back if you have no ship. */
  check?: Spot
}
export interface Mission { id: string; name: string; planet: PlanetDef; /** Which slot it must be printed in. Normally: the one you are not at. */ home?: number; intro?: Line[]; steps: Step[]; /** Built once, whenever the mission starts or is loaded again. */ setup?: (g: Game, from: number) => void; end?: (g: Game) => void; /** The mission this one leads to. */ then?: Mission }

/** Runs one mission: what to do now, when it is done, and what happens then. */
export class Story {
  mission: Mission | null = null
  n = 0
  /** Seconds in this step. */
  t = 0
  used = new Set<string>()
  /** The last place that was safe. */
  safe: V3 | null = null
  onSave: () => void = () => {}
  constructor(private g: Game) {}

  get step(): Step | null { return this.mission?.steps[this.n] ?? null }
  get text() { const t = this.step?.text; return typeof t === 'function' ? t(this.g) : t ?? '' }

  start(m: Mission, from = 0) {
    this.mission = m; this.n = from; this.used.clear(); this.safe = null
    m.setup?.(this.g, from)
    if (from === 0 && m.intro) this.g.talk.play(m.intro)
    this.enter()
  }
  /** The step to come back to if the game is closed now. */
  get check() { for (let i = this.n; i >= 0; i--) if (this.mission?.steps[i]?.check) return i; return 0 }

  private enter() {
    const s = this.step
    this.t = 0
    if (!s) return
    if (s.use) this.used.delete(s.use) // talking to somebody once does not count for the next time
    this.g.mercy = 0; s.start?.(this.g)
    if (s.prints && this.mission?.then) this.g.soon = this.mission.then.planet
    if (s.check) { this.safe = this.place(s.check); this.onSave() }
  }
  place(s: Spot | undefined): V3 | null {
    const { g } = this
    if (!s) return null
    if (s === 'ship') return v3().subVectors(g.ship.pos, g.center)
    if (typeof s === 'function') return s(g)
    const b = g.bodies[g.job], site = b.planet.sites.find((x) => x.id === s.site)
    return site ? b.planet.onSite(site, s.x ?? 0, s.z ?? 0).pos : null
  }
  /** Where the marker goes, global. */
  marker(): V3 | null {
    const { g } = this, s = this.step
    if (!s) return null
    if (s.kill) {
      const left = g.group(s.kill).filter((e) => e.real)
      if (left.length && left.length <= 2) return left.sort((a, b) => a.pos.distanceTo(g.player.pos) - b.pos.distanceTo(g.player.pos))[0].head().add(g.center)
    }
    if (s.use) { const t = g.things.find((x) => x.id === s.use); if (t && !t.gone) return t.pos.clone().addScaledVector(t.up, 1.6).add(g.bodies[t.body].planet.center) }
    const lost = g.things.find((x) => x.id === 'safe' && !x.gone && !!x.data); if (lost && !g.player.load && g.job === lost.body) return lost.pos.clone().addScaledVector(lost.up, 1.6).add(g.bodies[lost.body].planet.center)
    const at = this.place(s.at)
    if (!at) return null
    return at.clone().addScaledVector(at.clone().normalize(), 2.5).add(s.at === 'ship' ? g.center : g.bodies[g.job].planet.center)
  }
  private finished(s: Step) {
    const { g } = this, p = g.player
    if (s.done) return s.done(g)
    if (s.kill) return this.t > 0.2 && g.group(s.kill).every((e) => !e.alive && e.waits <= 0)
    if (s.use) return this.used.has(s.use)
    if (s.reach) { const at = this.place(s.at); return !g.aboard && g.body === g.job && !!at && p.pos.distanceTo(at) < s.reach }
    if (s.ship) return s.ship === 'board' ? g.aboard : s.ship === 'fly' ? g.aboard && g.ship.state === 'flying' : s.ship === 'arrive' ? g.body === g.job : s.ship === 'land' ? g.body === g.job && g.ship.state === 'parked' : !g.aboard
    if (s.last) return this.t >= s.last
    if (s.hear) return !g.talk.busy
    return false
  }
  tick(dt: number) {
    const m = this.mission, s = this.step
    if (!m || !s) return
    this.t += dt; s.tick?.(this.g, dt)
    if (this.mission !== m || !this.finished(s)) return
    s.end?.(this.g)
    if (this.mission !== m) return // the end of this step began another mission
    this.n++; this.g.events.push({ type: 'goal' })
    if (this.n >= m.steps.length) { this.mission = null; m.end?.(this.g); this.onSave() } else this.enter()
  }
}
