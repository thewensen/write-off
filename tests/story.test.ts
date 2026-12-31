import { beforeAll, expect, test } from 'vitest'
import { v3 } from '../src/core/math'
import { ACT1 } from '../src/data/missions'
import { Bot } from '../src/sim/bot'
import { Game } from '../src/sim/game'
import { load, save } from '../src/sim/save'
import { initPhysics } from '../src/world/physics'

beforeAll(() => initPhysics())

/** Play one mission from one step, to its end. */
export function playMission(id: string, from = 0, max = 900, ready?: (g: Game) => void) {
  const g = new Game(), m = ACT1.find((x) => x.id === id)!, bot = new Bot(g), log: string[] = [], lines: string[] = []
  let deaths = 0, firstGun = -1, firstFight = -1, sink = 0, ended = false, busy = 0, idle = 0, worst = 0
  ready?.(g); g.next = { mission: m, from }
  g.tick(bot.play())
  let n = -1
  for (let t = 0; t < 60 * max && !ended; t++) {
    const was = g.player.dead > 0
    g.tick(bot.play())
    if (g.story.mission !== m) { ended = true; g.next = null }
    if (!was && g.player.dead > 0) deaths++
    if (firstGun < 0 && !g.player.empty) firstGun = g.time
    if (firstFight < 0 && g.fighting) firstFight = g.time
    for (const e of g.events) if (e.type === 'line') lines.push(`${e.who}: ${e.text}`)
    if (g.events.some((e) => e.type === 'hit' || e.type === 'line' || e.type === 'used' || e.type === 'goal' || e.type === 'hurt')) { worst = Math.max(worst, idle); idle = 0 } else idle += 1 / 60
    if (g.fighting) busy += 1 / 60
    if (!g.aboard) sink = Math.max(sink, -g.phys.planet.altitude(g.player.pos))
    else sink = Math.max(sink, 0.5 - g.phys.planet.altitude(v3().subVectors(g.ship.pos, g.center)))
    if (g.story.n !== n) { n = g.story.n; log.push(`${g.time.toFixed(0)}s ${g.story.text}`) }
    g.events.length = 0
  }
  return { g, log, lines, deaths, firstGun, firstFight, sink, ended, time: g.time, busy, worst }
}

const REPORT = !!(globalThis as { process?: { env: Record<string, string> } }).process?.env.LOG
test.each(ACT1.map((m) => m.id))('%s can be played from start to finish', (id) => {
  const r = playMission(id)
  console.log(id, `${r.time.toFixed(0)}s, fighting ${r.busy.toFixed(0)}s, deaths ${r.deaths}, longest quiet ${r.worst.toFixed(0)}s, first gun ${r.firstGun.toFixed(0)}s, first fight ${r.firstFight.toFixed(0)}s`, REPORT || !r.ended ? '\n' + r.log.join('\n') : '')
  expect(r.ended).toBe(true)
  expect(r.sink).toBeLessThan(0.05)
  if (id === 'declared-dead') { expect(r.firstGun).toBeLessThan(60); expect(r.firstFight).toBeLessThan(90) }
}, 180000)

test.each(ACT1.flatMap((m) => m.steps.map((s, i) => [m.id, i, !!s.check] as const).filter((x) => x[2] && x[1] > 0)))('%s can be picked up again at step %i', (id, i) => {
  expect(playMission(id, i).ended).toBe(true)
}, 180000)

test('a saved game comes back as it was, and a broken one is refused', () => {
  const { g } = playMission('declared-dead', 0, 40), text = save(g), h = new Game()
  expect(load(h, text)).toBe(true)
  h.tick(new Bot(h).play())
  expect(h.story.mission?.id).toBe('declared-dead')
  expect(h.player.guns.map((x) => x.id)).toEqual(g.player.guns.map((x) => x.id))
  expect(load(new Game(), '{"v":99}')).toBe(false); expect(load(new Game(), 'not json')).toBe(false)
})
