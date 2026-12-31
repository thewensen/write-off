import { beforeAll, expect, test } from 'vitest'
import { JOBS, type JobId } from '../src/data/deal'
import { RULES, type RuleId } from '../src/data/rules'
import { Bot } from '../src/sim/bot'
import { deal, redeal } from '../src/sim/dealer'
import { Game } from '../src/sim/game'
import { contract } from '../src/sim/jobs'
import { issue } from '../src/sim/player'
import { load, save } from '../src/sim/save'
import { Planet } from '../src/world/planet'
import { initPhysics } from '../src/world/physics'
beforeAll(() => initPhysics())

/** Plays one contract from the flight to the end. */
export function playOut(seed: string, most = 420) {
  const h = deal(seed), g = new Game(), bot = new Bot(g); g.crew.add('od'); g.crew.add('dez'); g.contracts = 3
  g.player.guns = (['pistol', 'shotgun', 'rifle'] as const).map(issue); g.next = { mission: contract(h), from: 0 }
  let t = 0, downs = 0, stuck = 0, last = -1, far = 0; const log: string[] = []
  for (; t < most * 60 && g.contracts === 3; t++) {
    g.tick(bot.play()); for (const e of g.events) if (e.type === 'down') downs++; g.events.length = 0
    if (g.story.n !== last) { log.push(`${(t / 60).toFixed(0)}s ${g.story.text}`); last = g.story.n; stuck = 0 } else if (++stuck > far) far = stuck
    if (!Number.isFinite(g.player.pos.x)) break
  }
  return { h, g, ok: g.contracts > 3, time: t / 60, downs, longest: far / 60, log }
}

test('200 planets: same words, same planet; never the same rule or job twice in a row; everything stands on solid, reachable ground', () => {
  let last: { rule?: string; job?: string } = {}; const seen = new Set<string>()
  for (let i = 0; i < 200; i++) {
    const h = deal('p' + i, last); expect(h.rule).not.toBe(last.rule); expect(h.job).not.toBe(last.job)
    const again = redeal(h.id); expect(JSON.stringify(again.planet)).toBe(JSON.stringify(h.planet))
    last = { rule: h.rule, job: h.job }; seen.add([h.claim.id, h.rule, h.job, h.side, ...h.marks].join())
    if (i % 10) continue
    const p = new Planet(h.planet); for (const s of p.sites) expect(p.ground(s.dir)).toBeGreaterThan(p.def.radius + p.def.sea + 1)
  }
  console.log('different hands', seen.size); expect(seen.size).toBeGreaterThan(195)
})
const combos = (Object.keys(RULES) as RuleId[]).flatMap((r, i) => { const j = (Object.keys(JOBS) as JobId[])[i % 5]; return [[r, j]] as [RuleId, JobId][] })
test.each(combos)('a contract can be finished: %s %s', (rule, job) => {
  let i = 0; for (; ; i++) { const h = deal('c' + i); if (h.rule === rule && h.job === job) break }
  const r = playOut('c' + i); if (!r.ok) console.log(r.log.join('\n'), r.g.player.pos, r.g.story.t)
  console.log(rule, job, r.time.toFixed(0), 's, downs', r.downs, 'longest step', r.longest.toFixed(0)); expect(r.ok).toBe(true)
})
test('a contract can be put down halfway and picked up again', () => {
  const g = new Game(), h = deal('c1'); g.next = { mission: contract(h), from: 5 }; g.patient = false; g.tick({ ...new Bot(g).play() }); const s = save(g)
  const b = new Game(); expect(load(b, s)).toBe(true); for (let i = 0; i < 5; i++) b.tick(new Bot(b).play()); expect(b.story.mission!.id).toBe(h.id); expect(b.body).toBe(b.job); expect(b.phys.planet.def.name).toBe(h.planet.name)
})
