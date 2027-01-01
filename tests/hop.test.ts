import { beforeAll, expect, test } from 'vitest'
import { ACT1 } from '../src/data/missions'
import { Bot } from '../src/sim/bot'
import { Game } from '../src/sim/game'
import { noInput } from '../src/sim/input'
import { initPhysics } from '../src/world/physics'

beforeAll(() => initPhysics())
const LEAVING = ACT1.slice(0, -1).map((m, i) => [m.id, ACT1[i + 1].id] as const)

/** Plays up to the talk in the air at the end of a mission. */
function inTheAir(id: string) {
  const g = new Game(), bot = new Bot(g), m = ACT1.find((x) => x.id === id)!
  let from = m.steps.findIndex((s) => s.ship === 'board'); while (!m.steps[from].check) from--
  g.next = { mission: m, from }
  for (let t = 0; t < 60 * 300 && !(g.aboard && g.story.n === m.steps.length - 1); t++) { g.tick(bot.play()); g.events.length = 0 }
  expect(g.story.step?.hear).toBe(true)
  return { g, bot, m }
}
/** Lands on one of the two planets and gets out, whatever is being said. Returns how far the ship ever jumped in one tick. */
function landAndGetOut(g: Game, bot: Bot, body: number, after: number) {
  let jump = 0, out = -1
  for (let t = 0; t < 60 * 240 && (out < 0 || t - out < after * 60); t++) {
    const was = g.ship.pos.clone(), foot = out >= 0, line = g.talk.now
    if (line && out < 0) g.talk.t = 0 // still talking when you touch down
    const i = foot ? noInput() : bot.flyTo(body, g.bodies[body].planet.sites[0].dir)
    if (!foot && g.ship.state === 'parked' && g.body === body) { i.up = false; i.interact = true }
    g.tick(i); g.events.length = 0
    jump = Math.max(jump, was.distanceTo(g.ship.pos))
    if (out < 0 && !g.aboard) out = t
  }
  expect(out).toBeGreaterThan(-1)
  return jump
}

test.each(LEAVING)('landing during the call at the end of %s keeps you on the ground of %s', (id, next) => {
  const { g, bot, m } = inTheAir(id), to = 1 - g.body
  const jump = landAndGetOut(g, bot, to, 90)
  expect(g.story.mission).not.toBe(m)
  expect(g.story.mission?.id).toBe(next)
  expect(jump).toBeLessThan(15)
  expect(g.aboard).toBe(false); expect(g.body).toBe(to); expect(g.job).toBe(to)
  expect(g.story.n).toBeGreaterThan(1) // the flight and getting out count
}, 120000)

test('going back down to the first planet during the call leaves you there, with the ship', () => {
  const { g, bot } = inTheAir('declared-dead'), from = g.body
  const jump = landAndGetOut(g, bot, from, 90)
  expect(g.story.mission?.id).toBe('total-loss'); expect(jump).toBeLessThan(15)
  expect(g.aboard).toBe(false); expect(g.body).toBe(from); expect(g.job).toBe(1 - from); expect(g.shipOpen).toBe(true)
}, 120000)
