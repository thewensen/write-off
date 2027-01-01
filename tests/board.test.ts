import { beforeAll, expect, test } from 'vitest'
import { v3 } from '../src/core/math'
import { Bot } from '../src/sim/bot'
import { Game } from '../src/sim/game'
import { noInput } from '../src/sim/input'
import { load, save } from '../src/sim/save'
import { initPhysics } from '../src/world/physics'

beforeAll(() => initPhysics())

const board = (g: Game) => g.things.find((t) => t.id === 'crew-board' && !t.gone)
/** Between two contracts, on the planet in this slot. */
function idle(slot: number) {
  const g = new Game(); g.patient = false; g.grunts.forEach((_, i) => (g.grunts[i] = []))
  if (slot) { const pad = g.bodies[slot].planet.site('pad'); g.body = slot; g.ship.park(g.bodies[slot], pad.dir.clone(), v3(pad.dir.y, pad.dir.z, -pad.dir.x)) }
  g.choose(); g.aboard = true
  return g
}
const wait = (g: Game, n: number) => { for (let i = 0; i < n; i++) g.tick(noInput()) }
/** Take off and land on the planet in this slot, some way from its pad. */
function hop(g: Game, slot: number) {
  const bot = new Bot(g), to = g.bodies[slot].planet.site('pad').dir.clone().add(v3(0.3, 0.1, 0.2)).normalize()
  g.tick({ ...noInput(), up: true }); let n = 0
  for (; n < 60 * 240 && !(n > 5 && g.ship.state === 'parked'); n++) { g.sky.skiffs = []; g.tick(bot.flyTo(slot, to)) }
  expect(g.ship.state).toBe('parked'); expect(g.body).toBe(slot)
}
/** Get out, walk up to the board and take a contract from it. */
function take(g: Game) {
  g.tick({ ...noInput(), interact: true }); expect(g.aboard).toBe(false)
  const b = board(g)!, bot = new Bot(g); expect(b).toBeTruthy(); expect(b.body).toBe(g.body)
  expect(g.story.marker()!.distanceTo(b.pos.clone().add(g.center))).toBeLessThan(4)
  for (let i = 0; i < 600 && g.nearThing() !== b; i++) g.tick(bot.walkTo(b.pos))
  g.tick({ ...noInput(), interact: true }); wait(g, 2); expect(g.talk.asking).toHaveLength(3)
  g.tick({ ...noInput(), swap: 1 }); wait(g, 2); expect(g.story.mission!.id).toMatch(/^deal\|/)
}

test('a save made between contracts always opens beside the board', () => {
  const g = idle(1); wait(g, 2); g.tick({ ...noInput(), up: true }); wait(g, 200); expect(board(g)).toBeUndefined()
  const h = new Game(); h.patient = false; expect(load(h, save(g))).toBe(true); wait(h, 2)
  h.aboard = true; take(h)
})
for (const [name, from, to] of [['same planet', 1, 1], ['other planet', 1, 0]] as const) test(`fly away from the board and land on the ${name}: it goes up by the ship`, () => {
  const g = idle(from); wait(g, 2); expect(g.story.text).toMatch(/board/)
  g.tick({ ...noInput(), up: true }); wait(g, 2); expect(g.story.text).toMatch(/^Land/)
  hop(g, to); g.tick(noInput()); expect(g.story.safe!.distanceTo(v3().subVectors(g.ship.pos, g.center))).toBeLessThan(1); take(g)
})
