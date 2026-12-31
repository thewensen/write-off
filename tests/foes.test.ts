import { beforeAll, expect, test } from 'vitest'
import { v3 } from '../src/core/math'
import { Bot } from '../src/sim/bot'
import { Game } from '../src/sim/game'
import { Bailiff, Burrower, Notary, Skitter } from '../src/sim/foes'
import { noInput } from '../src/sim/input'
import { issue } from '../src/sim/player'
import { initPhysics } from '../src/world/physics'
beforeAll(() => initPhysics())

const field = (kinds: string[], z = -14) => {
  const g = new Game(); g.arena.start(); g.arena.rest = 1e9; g.player.guns = (['pistol', 'shotgun', 'rifle'] as const).map(issue)
  const made = g.spawn('t', { site: 'arena', x: 2, z }, kinds, { awake: true, spread: 6 })
  return { g, made, bot: new Bot(g) }
}
const run = (g: Game, s: number, act: () => ReturnType<typeof noInput>, stop = () => false) => { let t = 0, hurt = 0; for (; t < s * 60 && !stop(); t++) { g.tick(act()); hurt += g.events.filter((e) => e.type === 'hurt').length; for (const e of g.grunts[0]) expect(Number.isFinite(e.pos.x)).toBe(true); g.events.length = 0 } return { t: t / 60, hurt } }

test.each([['clerk', 'clerk', 'clerk'], ['notary', 'rusher', 'rusher'], ['bailiff'], ['skitter', 'skitter', 'skitter', 'skitter']])('%s is a threat, and can be beaten', (...kinds) => {
  const a = field(kinds), still = run(a.g, 12, () => { a.g.player.health = 60; a.g.player.shield = 50; return noInput() })
  const b = field(kinds), won = run(b.g, 60, () => { b.g.player.health = 60; b.g.player.shield = 50; b.g.player.down = 0; return b.bot.fight() }, () => b.made.every((e) => !e.alive))
  console.log(kinds.join(' '), `hits taken in 12 s standing still ${still.hurt}, cleared in ${won.t.toFixed(1)} s`)
  expect(still.hurt).toBeGreaterThan(2); expect(won.t).toBeLessThan(45)
})
test('a notary shields the others, and stops when robbed', () => {
  const { g, made } = field(['notary', 'rusher', 'rusher']), n = made[0] as Notary
  run(g, 4, noInput); expect(made.slice(1).some((e) => e.shield > 0)).toBe(true)
  n.rob(); expect(made.every((e) => e.shield === 0)).toBe(true); run(g, 7, noInput); expect(made.every((e) => e.shield === 0)).toBe(true)
})
test('bailiff plates come off one at a time and each one makes it softer', () => {
  const { g, made } = field(['bailiff']), b = made[0] as Bailiff, hit = () => { const was = b.health; g.damage(b, 50, v3(0, 1, 0), b.chest()); return was - b.health }
  expect(b.plates).toBe(3); const hard = hit(); b.rob(); b.rob(); expect(b.plates).toBe(1); b.rob(); expect(hit()).toBeGreaterThan(hard * 2); expect(b.has).toBe('gun')
})
test('a burrower goes for the loudest thing, whoever that is', () => {
  const { g, made } = field(['burrower', 'rusher', 'rusher']), w = made[0] as Burrower, r = made[1]
  for (const x of made.slice(1)) x.awake = false
  g.player.place(g.phys.planet.onSite(g.arena.site, 0, 80).pos)
  run(g, 14, () => { g.hear(r.pos, 1); return noInput() }, () => !r.alive)
  expect(r.alive).toBe(false); expect(w.alive).toBe(true)
})
test('skitters stay out of the light', () => {
  const { g, made } = field(['skitter', 'skitter', 'skitter']), at = g.player.pos.clone()
  g.lamps = [{ at, r: 9 }]; const r = run(g, 12, noInput); console.log('bites in the light', r.hurt); expect(r.hurt).toBeLessThan(2); expect(made[0]).toBeInstanceOf(Skitter)
})
