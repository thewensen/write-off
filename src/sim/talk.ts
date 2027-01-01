import type { Game } from './game'

export type Who = 'fp' | 'od' | 'dez' | 'pell' | 'you' | 'gang' | 'tape'
export interface Choice { say: string; then?: Line[]; mood?: Partial<Record<Who, number>>; set?: string; act?: (g: Game) => void }
export interface Line { who: Who; text: string; pick?: Choice[]; /** Runs when the line starts. */ act?: (g: Game) => void }
/** Short way to write a line in the data files. */
export const L = (who: Who, text: string, act?: (g: Game) => void): Line => ({ who, text, act })
export const pick = (...pick: Choice[]): Line => ({ who: 'you', text: '', pick })

/** A line somebody may say when the moment fits. `when` lists what has to be true; the more it asks for, the better it fits. */
export interface Bark { who: Who; on: string; when?: Record<string, string | number | boolean>; text: string }

/** Everything that is said. Scenes play in order and nothing cuts them off; barks fill the gaps. */
export class Talk {
  now: Line | null = null
  /** How long the current line has been up, and how long it stays. */
  t = 0; long = 0
  mood: Record<string, number> = { fp: 0, od: 0, dez: 0, pell: 0 }
  flags = new Set<string>()
  heard = new Set<string>()
  private queue: Line[] = []
  private quiet = 6
  private rest: Record<string, number> = {}
  private scene = false
  constructor(private g: Game, private barks: Bark[]) {}

  /** How many seconds the recording of a line takes, or 0 when nobody will be heard. */
  lasts: (l: Line) => number = () => 0
  /** What is about to be said, so that its recording can be fetched in time: the next lines, or what each answer leads to. */
  get coming(): Line[] { return [...(this.now?.pick ?? []).flatMap((c) => c.then?.slice(0, 1) ?? []), ...this.queue.slice(0, 2)] }

  get busy() { return this.scene && (!!this.now || this.queue.length > 0) }
  /** True while a scene has more to say or is waiting for an answer. */
  get asking() { return this.now?.pick ?? null }

  play(lines: Line[], now = false) {
    if (!this.scene || now) { this.queue = []; this.now = null }
    this.scene = true; this.queue.push(...lines)
  }
  answer(i: number) {
    const c = this.now?.pick?.[i]
    if (!c) return
    for (const [w, n] of Object.entries(c.mood ?? {})) this.mood[w] = (this.mood[w] ?? 0) + n!
    if (c.set) this.flags.add(c.set)
    c.act?.(this.g)
    this.queue.unshift({ who: 'you', text: c.say }, ...(c.then ?? [])); this.now = null
  }
  /** Skip to the next line. */
  skip() { if (this.now && !this.now.pick) this.t = this.long }
  hush() { this.queue = []; this.now = null; this.scene = false }

  /** Something happened. Say the unused line that fits it best, if there is room for one. */
  bark(on: string, facts: Record<string, string | number | boolean> = {}, chance = 1) {
    const asked = on === 'chat' // you walked up to somebody: they always answer
    if (asked ? this.busy : this.now || this.queue.length || this.quiet > 0 || (this.rest[on] ?? 0) > this.g.time || this.g.dice() > chance) return false
    const all = { ...this.g.facts(), ...facts }
    const fits = (b: Bark) => b.on === on && this.g.with(b.who) && Object.entries(b.when ?? {}).every(([k, v]) => (typeof v === 'number' && typeof all[k] === 'number' ? (all[k] as number) >= v : all[k] === v || (v === false && all[k] === undefined)))
    let list = this.barks.filter(fits)
    if (!list.length) return false
    const fresh = list.filter((b) => !this.heard.has(b.text))
    if (!fresh.length) { for (const b of list) this.heard.delete(b.text) } else list = fresh
    const top = Math.max(...list.map((b) => Object.keys(b.when ?? {}).length)), best = list.filter((b) => Object.keys(b.when ?? {}).length === top), b = best[Math.floor(this.g.dice() * best.length)]
    this.heard.add(b.text); this.rest[on] = this.g.time + 25; this.scene = false; if (asked) this.now = null; this.queue = [{ who: b.who, text: b.text }]
    return true
  }

  tick(dt: number) {
    if (this.now) {
      this.t += dt
      if (this.now.pick ? this.t > 20 : this.t >= this.long) { if (this.now.pick) this.answer(0); else this.now = null }
    }
    if (!this.now) {
      const l = this.queue.shift()
      if (l) {
        this.now = l; this.t = 0; this.long = Math.max(1.1 + l.text.length * 0.052, this.lasts(l) + 0.5); this.quiet = 9
        this.g.events.push({ type: 'line', who: l.who, text: l.text }); l.act?.(this.g)
      } else { this.scene = false; this.quiet -= dt }
    }
  }
}
