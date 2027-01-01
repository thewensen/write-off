import { beforeAll, expect, test } from 'vitest'
import { FOES, PLAYER, SQUAD } from '../src/data/tuning'
import { Game } from '../src/sim/game'
import { noInput } from '../src/sim/input'
import { initPhysics } from '../src/world/physics'
beforeAll(() => initPhysics())
const field = (kinds: string[]) => { const g = new Game(); g.arena.start(); g.arena.rest = 1e9; return { g, made: g.spawn('fair', { site: 'arena', x: 2, z: -14 }, kinds, { awake: true, spread: 7 }) } }
const safe = (g: Game) => { g.player.health = PLAYER.health; g.player.shield = PLAYER.shield }

test('nobody on foot outruns your walk', () => {
  for (const [k, f] of Object.entries(FOES)) if (k !== 'burrower') expect(f.run, k).toBeLessThan(PLAYER.walk)
  const { g, made } = field(['rusher', 'rusher', 'longshot']); let fast = 0, n = 0
  for (let t = 0; t < 60 * 15; t++) { safe(g); g.tick(noInput()); g.events.length = 0; for (const e of made) { n++; if (!e.jump && e.vel.length() > PLAYER.walk + 0.3) fast++ } }
  expect(fast / n).toBeLessThan(0.02)
})
test('they take turns: never more than the allowed number shoot at once, and everybody gets a turn', () => {
  const { g, made } = field(['rusher', 'rusher', 'rusher', 'rusher', 'rusher']), had = new Set<unknown>(); let most = 0
  for (let t = 0; t < 60 * 25; t++) { safe(g); g.tick({ ...noInput(), x: Math.floor(t / 50) % 2 ? 1 : -1 }); g.events.length = 0; const now = made.filter((e) => e.mood === 'shoot'); now.forEach((e) => had.add(e)); most = Math.max(most, now.length) }
  expect(most).toBeGreaterThan(0); expect(most).toBeLessThanOrEqual(SQUAD.shoot); expect(had.size).toBe(made.length)
})
test('they stop and stand in the open for a good part of a fight', () => {
  const { g, made } = field(['rusher', 'rusher', 'rusher']); let still = 0, n = 0
  for (let t = 0; t < 60 * 20; t++) { safe(g); g.tick(noInput()); g.events.length = 0; if (t > 240) for (const e of made) { n++; if (e.vel.length() < 1.2) still++ } }
  console.log('standing', (still / n * 100).toFixed(0) + '%'); expect(still / n).toBeGreaterThan(0.3)
})
test('a hard hit stops an enemy for a moment, but not over and over', () => {
  const { g, made: [e] } = field(['rusher']), hit = () => g.damage(e, e.most * 0.33, e.up.clone(), e.chest())
  for (let t = 0; t < 30; t++) g.tick(noInput())
  hit(); expect(e.stagger).toBeGreaterThan(0.5); for (let t = 0; t < 45; t++) g.tick(noInput())
  expect(e.stagger).toBeLessThanOrEqual(0); hit(); expect(e.stagger).toBeLessThanOrEqual(0); expect(e.alive).toBe(true)
})
