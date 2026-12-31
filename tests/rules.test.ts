import { beforeAll, expect, test } from 'vitest'
import { v3 } from '../src/core/math'
import { PLANETS, type PlanetDef } from '../src/data/planets'
import { Bot } from '../src/sim/bot'
import { Game } from '../src/sim/game'
import { noInput, type Input } from '../src/sim/input'
import { issue } from '../src/sim/player'
import { initPhysics } from '../src/world/physics'
beforeAll(() => initPhysics())

const S = { site: 'camp', x: 0, z: 0 }
const field = (rule: string, more: Partial<PlanetDef> = {}, kinds: string[] = []) => {
  const g = new Game()
  g.print(0, { ...PLANETS[0], id: 'try-' + rule, seed: 'try', rule, sites: [{ ...PLANETS[0].sites[0] }, { ...PLANETS[0].sites[1], kind: 'none', grunts: 0 }], ...more })
  g.rules.start(); g.player.guns = (['pistol', 'shotgun', 'rifle'] as const).map(issue)
  g.player.place(g.spot({ site: 'camp', x: 0, z: 14 }), g.spot(S).clone().sub(g.spot({ site: 'camp', x: 0, z: 14 })))
  return { g, made: kinds.length ? g.spawn('t', S, kinds, { spread: 2, awake: true }) : [], bot: new Bot(g) }
}
const run = (g: Game, s: number, act: () => Input = noInput, stop = () => false) => { const seen = new Set<string>(); let t = 0; for (; t < s * 60 && !stop(); t++) { g.tick(act()); for (const e of g.events) seen.add(e.type); g.events.length = 0 } return { t: t / 60, seen } }

test('light: a shotgun at the ground lifts you higher than a jump', () => {
  const high = (rule: string, shoot: boolean) => { const { g } = field(rule, { gravity: 6.5 }); run(g, 0.5); g.player.slot = 1; let top = 0; const from = g.player.pos.length(); g.look(0, -1.5); run(g, 2.5, () => { top = Math.max(top, g.player.pos.length() - from); return { ...noInput(), fire: shoot && g.player.pos.length() - from < 6, jump: !shoot && g.time < 0.6 } }); return top }
  const lift = high('light', true), jump = high('light', false), plain = high('', true); console.log({ lift, jump, plain }); expect(lift).toBeGreaterThan(jump); expect(plain).toBeLessThan(0.2)
})
test('loud: shooting brings a burrower, quiet does not, and a horn draws it', () => {
  const quiet = field('loud'); run(quiet.g, 25); expect(quiet.g.grunts[0].length).toBe(0)
  const a = field('loud'); a.g.player.slot = 2; const r = run(a.g, 25, () => ({ ...noInput(), fire: true }), () => a.g.grunts[0].length > 0); console.log('burrower after', r.t); expect(r.t).toBeLessThan(12)
  const b = field('loud', {}, ['rusher', 'rusher']); for (const e of b.made) e.awake = false
  b.g.player.place(b.g.spot({ site: 'camp', x: 0, z: 70 })); b.g.thing('horn', 'bait', S, { data: true }); run(b.g, 30, noInput, () => b.made.some((e) => !e.alive)); expect(b.made.some((e) => !e.alive)).toBe(true)
})
test('static: a storm hurts whoever stands in the water, and a shock gun makes one', () => {
  const pools = [{ site: 'camp', x: 0, z: 0, r: 5 }]
  const { g, made } = field('static', { pools }, ['doorman']); made[0].awake = false; const hold = () => { made[0].pos.copy(g.spot(S)); g.player.health = 60; return noInput() }
  g.player.place(g.spot({ site: 'camp', x: 0, z: 60 })); g.rules.storm = 4; const r = run(g, 9, hold); expect(r.seen.has('omen')).toBe(true); expect(made[0].alive).toBe(false)
  const b = field('static', { pools }, ['doorman']); b.g.rules.shocked(b.g.spot(S)); expect(b.g.rules.puddles[0].hot).toBe(true)
})
test('day: skitters at night, none by a lamp, gone in the morning', () => {
  const { g } = field('day'); g.rules.clock = 150; g.player.place(g.spot({ site: 'camp', x: 0, z: 30 }))
  g.thing('lamp', 'lamp', { site: 'camp', x: 0, z: 30 }, { data: true }); let most = 0, inside = 0
  run(g, 75, () => { const list = g.grunts[0].filter((e) => e.kind === 'skitter' && e.alive); most = Math.max(most, list.length); if (list.some((e) => e.pos.distanceTo(g.player.pos) < 6)) inside++; return noInput() })
  console.log({ most, inside }); expect(most).toBeGreaterThan(2); expect(inside).toBeLessThan(200)
  run(g, 25); expect(g.grunts[0].length).toBe(0)
})
test('magnet: a shot goes round a corner, and the aim help finds it', () => {
  const { g } = field('magnet', { posts: [{ site: 'camp', x: 5, z: 4 }] }), from = g.player.eye(), at = g.spot({ site: 'camp', x: 2, z: -8 }).addScaledVector(g.player.up, 1.2)
  const dir = g.rules.aimFor(from, at); let best = 9
  for (const s of g.rules.path(from, dir, 40)) best = Math.min(best, s.from.distanceTo(at))
  console.log('miss', best); expect(best).toBeLessThan(1); expect(dir.angleTo(v3().subVectors(at, from))).toBeGreaterThan(0.05)
})
test('echo: the dead get up once unless robbed', () => {
  const { g, made } = field('echo', {}, ['rusher', 'rusher']), [a, b] = made, kill = (e: typeof a) => g.damage(e, 999, v3(0, 1, 0), e.chest())
  kill(a); kill(b); expect(g.bodiesDown().length).toBe(2); b.rob(); b.waits = 0; g.player.place(g.spot({ site: 'camp', x: 0, z: 90 })); run(g, 5.5)
  expect(a.alive).toBe(true); expect(b.alive).toBe(false); kill(a); run(g, 6); expect(a.alive).toBe(false)
})
test.each(['light', 'loud', 'static', 'day', 'magnet', 'echo'])('a fight on a %s planet can be won', (rule) => {
  const { g, made, bot } = field(rule, { gravity: rule === 'light' ? 6.5 : 17, posts: [{ site: 'camp', x: 6, z: 3 }, { site: 'camp', x: -8, z: -4 }], pools: [{ site: 'camp', x: 0, z: 5, r: 4 }] }, ['rusher', 'doorman', 'rusher', 'longshot'])
  let downs = 0; const r = run(g, 90, () => { if (g.player.down > 0) { downs++; g.player.heal() } return bot.fight() }, () => made.every((e) => !e.alive && e.waits <= 0))
  console.log(rule, r.t.toFixed(1), 's, downs', downs); expect(r.t).toBeLessThan(90)
})
