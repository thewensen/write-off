import { beforeAll, expect, test } from 'vitest'
import { makeRng } from '../src/core/rng'
import { DROPS, LEGENDS, MAKERS, TYPES, type Legend } from '../src/data/guns'
import { Bot } from '../src/sim/bot'
import { Game } from '../src/sim/game'
import { noInput } from '../src/sim/input'
import { build, dps, repair, roll, type Recipe } from '../src/sim/loot'
import { carry } from '../src/sim/player'
import { load, save } from '../src/sim/save'
import { initPhysics } from '../src/world/physics'

beforeAll(() => initPhysics())
const log = (...a: unknown[]) => console.log(...a)

test('the same seed is the same gun, and different seeds are not', () => {
  const names = new Set<string>(), looks = new Set<string>()
  for (let i = 0; i < 400; i++) { const a = roll('s' + i, 3), b = roll('s' + i, 3); expect(a).toEqual(b); expect(build(a)).toEqual(build(b)); names.add(a.name); looks.add([a.type, a.maker, a.barrel, a.grip, a.sight, a.mag, a.element].join()) }
  log('400 guns:', names.size, 'names,', looks.size, 'builds'); expect(looks.size).toBeGreaterThan(280)
})

test('a thousand hours of loot: a legendary about every hour, something useful about every five minutes', () => {
  const rng = makeRng('hours'), HOURS = 1000, count = [0, 0, 0, 0, 0]
  let kept: Recipe[] = [], useful = 0, n = 0, start = 0
  const see = (luck: 'ground' | 'chest' | 'named', level: number) => {
    const r = roll('h' + n++, level, { luck }); count[r.rarity]++
    const same = kept.find((k) => k.type === r.type), mine = same ? dps(build(same)) : 0
    // Useful: better than the one you carry of that kind, or a part worth moving onto it, or a kind you lack.
    const best = !same ? r : [r, ...(['barrel', 'grip', 'sight', 'mag'] as const).map((p) => repair(same, r, p)!)].sort((a, b) => dps(build(b)) - dps(build(a)))[0]
    if (!same || dps(build(best)) > mine * 1.12) { useful++; kept = [...kept.filter((k) => k !== same), best] }
  }
  for (let m = 0; m < HOURS * 60; m++) {
    if (m % 600 === 0) { kept = []; start = m } // a new player every ten hours
    const level = 1 + Math.floor((m - start) / 11)
    for (let k = 0; k < 4; k++) if (rng() < DROPS.gun) see('ground', level + (rng() < 0.3 ? 1 : 0))
    if (m % 5 === 4) for (let k = 0; k < 2; k++) see('chest', level)
    if (m % 12 === 11) see('named', level)
  }
  log('minutes per legendary', (HOURS * 60 / count[4]).toFixed(1), ', per useful gun', (HOURS * 60 / useful).toFixed(1), count)
  expect(HOURS * 60 / count[4]).toBeGreaterThan(42); expect(HOURS * 60 / count[4]).toBeLessThan(65)
  expect(HOURS * 60 / useful).toBeGreaterThan(3); expect(HOURS * 60 / useful).toBeLessThan(7)
})

/** Seconds for the bot to clear four enemies in the arena with nothing but this gun. */
function clear(r: Recipe, seed: number) {
  const g = new Game(); g.arena.start(); g.arena.rest = 1e9; g.player.guns = [carry(r)]; g.player.slot = 0; g.cash = 200
  for (let i = 0; i < seed * 7; i++) g.tick(noInput())
  g.spawn('t', { site: 'arena', x: 2, z: -16 }, ['rusher', 'rusher', 'longshot', 'rusher'], { awake: true, spread: 14 })
  const bot = new Bot(g); let t = 0
  for (; t < 60 * 60 && g.grunts[0].some((e) => e.alive); t++) { g.player.health = 60; g.player.shield = 50; g.player.down = 0; g.tick(bot.fight(true, false)); g.events.length = 0 }
  return t / 60
}
test('no maker and no type is simply better', () => {
  const rows = MAKERS.map((m, maker) => TYPES.map((type) => { let s = 0; for (let i = 0; i < 3; i++) s += clear({ ...roll('b' + i, 1, { rarity: 0, maker, type }), barrel: 0, grip: 0, sight: 0, mag: 0, element: undefined }, i); return s / 3 }))
  log('seconds to clear four   ' + TYPES.join('  ') + '\n' + rows.map((r, i) => MAKERS[i].name.padEnd(18) + r.map((x) => x.toFixed(1).padStart(8)).join('')).join('\n'))
  const mean = (a: number[]) => a.reduce((x, y) => x + y) / a.length, makers = rows.map(mean), types = TYPES.map((_, i) => mean(rows.map((r) => r[i]))), spread = (a: number[]) => Math.max(...a) / Math.min(...a)
  log('makers', makers.map((x) => x.toFixed(1)).join(' '), 'types', types.map((x) => x.toFixed(1)).join(' '))
  expect(Math.max(...rows.flat())).toBeLessThan(45)
  expect(spread(makers.slice(1))).toBeLessThan(1.7); expect(spread(types)).toBeLessThan(1.9)
}, 120000)

test('every legendary does what its fine print says', () => {
  for (const legend of Object.keys(LEGENDS) as Legend[]) { const t = clear(roll('L', 1, { legend }), 1); log(LEGENDS[legend].name, t.toFixed(1) + 's'); if (legend !== 'condition') expect(t).toBeLessThan(45) }
  const g = new Game(); g.player.guns = [carry(roll('L', 1, { legend: 'condition' }))]
  g.spawn('t', { site: 'camp' }, ['rusher'], {}); const e = g.grunts[0].at(-1)!, land = (n: number) => (g.guns as unknown as { land: (...a: unknown[]) => void }).land(e, n, false, e.up, e.chest(), g.player.gun)
  land(20); expect(e.health).toBe(e.most); e.health = e.most * 0.9; land(20); expect(e.alive).toBe(true); e.health = e.most * 0.4; land(1); expect(e.alive).toBe(false)
}, 60000)

test('repairs keep the name and the record, and use up the part', () => {
  const a = { ...roll('a', 1, { type: 'rifle', maker: 4, rarity: 1 }), kills: 212, worlds: ['x', 'y'] }, b = roll('b', 6, { type: 'rifle', rarity: 3 }), c = repair(a, b, 'barrel')!
  expect(c.name).toBe(a.name); expect(c.kills).toBe(212); expect(c.barrel).toBe(b.barrel); expect(c.level).toBe(6); expect(dps(build(c))).toBeGreaterThan(dps(build(a)))
  expect(repair(a, roll('c', 6, { type: 'shotgun' }), 'barrel')).toBe(null)
})

test('taking, stashing and selling never loses or copies a gun, and all of it is saved', () => {
  const g = new Game(); g.player.guns = []
  for (let i = 0; i < 25; i++) g.take(roll('t' + i, 1))
  expect(g.player.guns.length).toBe(3); expect(g.pack.length).toBe(DROPS.pack)
  const all = () => [...g.player.guns.map((h) => h.made!.seed), ...g.pack.map((r) => r.seed)].sort(), was = all(); g.equip(2, 1); g.equip(0, 0); expect(all()).toEqual(was)
  g.story.mission = null; const text = save(g), h = new Game(); expect(load(h, text)).toBe(false) // nothing to go back to
  const m = JSON.parse(text); m.mission = 'declared-dead'; expect(load(h, JSON.stringify(m))).toBe(true); expect(h.pack).toEqual(g.pack); expect(h.player.guns[0].def).toEqual(g.player.guns[0].def)
  expect(load(new Game(), JSON.stringify({ v: 1, mission: 'declared-dead', step: 5, guns: ['pistol', 'shotgun'], mood: {}, flags: [], heard: [], kills: 3 }))).toBe(true)
})
