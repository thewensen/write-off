import { beforeAll, expect, test } from 'vitest'
import { v3 } from '../src/core/math'
import { OUTFITS } from '../src/data/deal'
import { Bot } from '../src/sim/bot'
import { CHART, chart, world } from '../src/sim/chart'
import { Game } from '../src/sim/game'
import { noInput } from '../src/sim/input'
import { crowd } from '../src/sim/jobs'
import { load, save } from '../src/sim/save'
import { initPhysics } from '../src/world/physics'
import { Planet } from '../src/world/planet'

beforeAll(() => initPhysics())
const wait = (g: Game, n: number) => { for (let i = 0; i < n; i++) g.tick(noInput()) }
function idle() { const g = new Game(); g.choose(); wait(g, 2); return g }
/** Fly to a planet on the chart and set the ship down by its pad. */
function visit(g: Game, n: number) {
  const bot = new Bot(g), w = world(g.salt, n), slot = () => g.bodies.findIndex((b) => b.planet.def.id === w.def.id), c = v3(...w.def.center)
  g.aboard = true; g.tick({ ...noInput(), up: true }); let t = 0
  for (; t < 60 * 300 && slot() < 0; t++) { const s = g.ship, up = s.pos.clone().sub(g.center), low = g.phys.planet.altitude(up) < 400; g.sky.skiffs = []; s.state = 'flying'; const to = low ? up.normalize() : c.clone().sub(s.pos).normalize(); s.pos.addScaledVector(to, 5); g.tick(noInput()) }
  expect(slot()).toBeGreaterThanOrEqual(0)
  for (t = 0; t < 60 * 240 && !(t > 5 && g.ship.state === 'parked'); t++) { g.sky.skiffs = []; g.tick(bot.flyTo(slot(), g.bodies[slot()].planet.site('pad').dir)) }
  expect(g.ship.state).toBe('parked'); expect(g.phys.planet.def.id).toBe(w.def.id); g.tick(noInput()); return g.phys.planet
}

test('space holds six open planets or more, each in a place of its own, and finishing one brings another', () => {
  for (const salt of ['a', 'b', 'k3']) {
    const all = chart(salt, new Set()); expect(all.length).toBe(CHART.open + 1)
    const more = chart(salt, new Set([1, 2, 3])); expect(more.length).toBe(CHART.open + 4); all.forEach((w, i) => expect(more[i]).toBe(w))
    for (const a of more) for (const b of more) if (a !== b) expect(v3(...a.def.center).distanceTo(v3(...b.def.center))).toBeGreaterThan(CHART.gap - 1)
  }
})
test('neighbours differ in how they build and who lives there', () => {
  for (let n = 1; n < 40; n++) {
    const a = world('a', n), b = world('a', n + 1); expect(a.def.style).not.toBe(b.def.style); expect(a.def.folk).not.toBe(b.def.folk); expect(a.hand!.outfit).not.toBe(b.hand!.outfit)
    for (const k of [2, 3, 6]) expect(new Set(crowd(a.hand!, k)).size).toBeGreaterThan(1)
  }
  expect(new Set(Array.from({ length: 40 }, (_, n) => world('a', n + 1).hand!.outfit)).size).toBe(Object.keys(OUTFITS).length)
})
test('fly to three planets in turn and back: the first is exactly as you left it, with people on it', () => {
  const g = idle(), first = visit(g, 1), hills = first.heights.map((h) => h.slice()), props = first.props.length
  expect(g.grunts[g.body].filter((e) => e.alive).length).toBeGreaterThan(7); expect(g.things.some((t) => t.id === 'crew-board' && t.body === g.body)).toBe(true)
  visit(g, 2); visit(g, 3); expect(g.bodies.some((b) => b.planet === first)).toBe(false)
  const again = visit(g, 1); expect(again).not.toBe(first); expect(again.heights).toEqual(hills); expect(again.props.length).toBe(props); expect(again.center).toEqual(first.center)
}, 120000)
test('the board offers work on planets you can see, and the planet you took work on stays while you visit another', () => {
  const g = idle(); g.offer(); wait(g, 2); const asks = g.talk.asking!; expect(asks).toHaveLength(3)
  const names = g.worlds.map((w) => w.def.name); for (const a of asks) expect(names).toContain(a.say.split(' · ')[2])
  g.tick({ ...noInput(), swap: 1 }); wait(g, 3); const job = g.bodies[g.job].planet, seen = g.worlds.find((w) => w.def.id === job.def.id)!
  expect(job.center.toArray()).toEqual(seen.def.center)
  const other = g.worlds.find((w) => w.hand && w !== seen)!; visit(g, other.n); expect(g.bodies[g.job].planet).toBe(job)
}, 120000)
test('a save between contracts opens on the planet where the ship stands, and keeps what is finished', () => {
  const g = idle(); g.done.add(2); visit(g, 1); g.story.onSave(); const h = new Game(); expect(load(h, save(g))).toBe(true); wait(h, 3)
  expect(h.phys.planet.def.id).toBe(g.phys.planet.def.id); expect(h.done.has(2)).toBe(true); expect(h.things.some((t) => t.id === 'crew-board' && t.body === h.body)).toBe(true)
}, 60000)
test('ground is where it was before for every planet with a place of its own', () => { for (let n = 1; n < 8; n++) { const p = new Planet(world('a', n).def); for (const s of p.sites) expect(p.ground(s.dir)).toBeGreaterThan(p.def.radius + p.def.sea + 1) } })
