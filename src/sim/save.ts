import { ACT1, mission } from '../data/missions'
import type { Game } from './game'
import type { Not } from './dealer'
import { world } from './chart'
import { starter, type Recipe } from './loot'
import { carry } from './player'
import type { GunType } from '../data/tuning'

/** Bump this when the shape changes, and teach `load` the old one. */
const VERSION = 2
interface Saved { v: number; mission: string | null; step: number; guns: Recipe[]; pack: Recipe[]; cash: number; level: number; mood: Record<string, number>; flags: string[]; heard: string[]; kills: number; contracts?: number; last?: Not; salt?: string; done?: number[]; found?: string[]; here?: number }

export function save(g: Game): string {
  const s: Saved = { v: VERSION, mission: g.story.mission?.id ?? null, step: g.story.check, guns: g.player.guns.map((h) => h.made!), pack: g.pack, cash: g.cash, level: g.level, mood: g.talk.mood, flags: [...g.talk.flags], heard: [...g.talk.heard], kills: g.kills, contracts: g.contracts, last: g.last, salt: g.salt, done: [...g.done], found: [...g.found], here: g.world?.n }
  return JSON.stringify(s)
}
/** Older saves, brought up to date. */
function update(s: Saved): Saved {
  if (s.v === 1) return { ...s, v: 2, guns: (s.guns as unknown as string[]).map((id) => starter(id as GunType)), pack: [], cash: 40, level: 1 }
  return s
}
/** Puts a saved game back. False when it cannot be read, and then nothing has changed. */
export function load(g: Game, text: string): boolean {
  try {
    const s = update(JSON.parse(text) as Saved), m = s.mission && mission(s.mission)
    if (s.v !== VERSION || !m) return false
    const guns = s.guns.map(carry)
    g.player.guns = guns; g.pack = s.pack; g.cash = s.cash; g.level = s.level
    Object.assign(g.talk.mood, s.mood); g.talk.flags = new Set(s.flags); for (const m of s.contracts ? ACT1 : ACT1.slice(0, Math.max(0, ACT1.findIndex((m) => m.id === s.mission)))) g.talk.flags.add('done-' + m.id); g.talk.heard = new Set(s.heard); g.kills = s.kills
    g.contracts = s.contracts ?? 0; g.last = s.last ?? {}; g.salt = s.salt ?? 'a'; g.done = new Set(s.done ?? []); g.found = new Set(s.found ?? [])
    // Between two jobs you wake up on the planet where you left the ship.
    const at = m.id === 'between' && s.here ? world(g.salt, s.here).def : null
    g.next = { mission: at ? { ...m, planet: at } : m, from: Math.min(s.step, m.steps.length - 1) }
    return true
  } catch { return false }
}
