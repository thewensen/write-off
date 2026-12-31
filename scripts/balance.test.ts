// Every maker and gun type against the same people on all six kinds of planet. Usage: npx vitest run --dir scripts balance --disable-console-intercept
import { beforeAll, test } from 'vitest'
import { deal } from '../src/sim/dealer'
import { MAKERS } from '../src/data/guns'
import { Bot } from '../src/sim/bot'
import { Game } from '../src/sim/game'
import { contract, crowd } from '../src/sim/jobs'
import { roll } from '../src/sim/loot'
import { carry } from '../src/sim/player'
import { initPhysics } from '../src/world/physics'
beforeAll(() => initPhysics())
const RULE = ['light', 'loud', 'static', 'day', 'magnet', 'echo'], TYPES = ['pistol', 'shotgun', 'rifle', 'launcher'] as const, env = (globalThis as any).process.env, N = +(env.N ?? 2), SKILL = +(env.SKILL ?? 1)
const hand = (rule: string) => { for (let i = 0; ; i++) { const h = deal('bal' + i); if (h.rule === rule) return h } }
test('balance', () => {
  for (const rule of env.RULE ? [env.RULE] : RULE) for (let m = 0; m < MAKERS.length; m++) for (const type of TYPES) for (let s = 0; s < N; s++) {
    const g = new Game(), bot = new Bot(g, SKILL); g.level = 3; g.next = { mission: contract(hand(rule)), from: 4 }; for (let i = 0; i < 4; i++) g.tick(bot.play())
    for (const e of g.grunts[g.job]) e.health = 0; g.grunts[g.job].length = 0
    g.player.guns = [carry(roll(`b${s}${type}`, 3, { type, maker: m, rarity: 1 }))]; g.player.slot = 0
    g.spawn('bal', { site: 'first', x: 0, z: 0 }, crowd('gang', 6), { awake: true, spread: 10 }); const t0 = g.time; let down = 0
    // No stealing here: this is about the guns themselves.
    while (g.time - t0 < 90 && g.group('bal').some((e) => e.alive)) { const i = bot.fight(true, false); g.tick(i); for (const e of g.events) if (e.type === 'down') down++; g.events.length = 0 }
    console.log(['RUN', rule, MAKERS[m].name, type, (g.time - t0).toFixed(1), down].join(','))
  }
}, 600000)
