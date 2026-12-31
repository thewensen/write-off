import { mission } from '../data/missions'
import type { Game } from './game'
import { issue } from './player'
import type { GunId } from '../data/tuning'

/** Bump this when the shape changes, and teach `load` the old one. */
const VERSION = 1
interface Saved { v: number; mission: string | null; step: number; guns: GunId[]; mood: Record<string, number>; flags: string[]; heard: string[]; kills: number }

export function save(g: Game): string {
  const s: Saved = { v: VERSION, mission: g.story.mission?.id ?? null, step: g.story.check, guns: g.player.guns.map((h) => h.id), mood: g.talk.mood, flags: [...g.talk.flags], heard: [...g.talk.heard], kills: g.kills }
  return JSON.stringify(s)
}
/** Puts a saved game back. False when it cannot be read, and then nothing has changed. */
export function load(g: Game, text: string): boolean {
  try {
    const s = JSON.parse(text) as Saved, m = s.mission && mission(s.mission)
    if (s.v !== VERSION || !m) return false
    g.player.guns = s.guns.map(issue); Object.assign(g.talk.mood, s.mood); g.talk.flags = new Set(s.flags); g.talk.heard = new Set(s.heard); g.kills = s.kills
    g.next = { mission: m, from: Math.min(s.step, m.steps.length - 1) }
    return true
  } catch { return false }
}
