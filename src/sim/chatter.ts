import type { Game } from './game'

/** Turns what just happened into a chance for somebody to say something about it. */
const state = new WeakMap<Game, { idle: number; low: boolean }>()
export function chatter(g: Game) {
  const s = state.get(g) ?? { idle: 0, low: false }; state.set(g, s)
  s.idle += 1 / 60
  for (const e of g.events) {
    if (e.type === 'hit' && e.kill) { g.talk.bark('kill', { crit: e.crit }, 0.3); s.idle = 0 }
    if (e.type === 'style' || e.type === 'hit') s.idle = 0
    if (e.type === 'slam') g.talk.bark('throw', {}, 0.5)
    if (e.type === 'grab') g.talk.bark('grab', { what: e.what }, 0.5)
    if (e.type === 'down') g.talk.bark('down')
    if (e.type === 'up') g.talk.bark('up')
    if (e.type === 'respawn' && !g.arena.on) g.talk.bark('respawn')
    if (e.type === 'touchdown') g.talk.bark('land')
    if (e.type === 'takeoff') g.talk.bark('takeoff', {}, 0.7)
    if (e.type === 'bump') g.talk.bark('bump')
    if (e.type === 'wave') g.talk.bark('wave', { n: e.n })
  }
  const low = g.player.health < 22 && g.player.shield <= 0 && !g.player.down
  if (low && !s.low) g.talk.bark('low')
  s.low = low
  if (s.idle > 45 && !g.fighting) { s.idle = 20; g.talk.bark(g.aboard ? 'flying' : 'idle') }
}
