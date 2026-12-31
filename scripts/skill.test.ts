// The whole first act by players of different skill, carrying guns on. Usage: SKILL=0.5 npx vitest run --dir scripts skill --disable-console-intercept
import { beforeAll, test } from 'vitest'
import { ACT1 } from '../src/data/missions'
import { Bot } from '../src/sim/bot'
import { Game } from '../src/sim/game'
import { initPhysics } from '../src/world/physics'
beforeAll(() => initPhysics())
const S = +((globalThis as any).process.env.SKILL ?? 1)
test('act one in one go', () => {
  const g = new Game(), bot = new Bot(g, S); g.next = { mission: ACT1[0], from: 0 }; let id = '', t0 = 0, downs = 0, deaths = 0, fight = 0, quiet = 0, worst = 0, where = '', steps = '', n = -1
  const end = () => { if (id) console.log('ACT', S, id.padEnd(16), `${(g.time - t0).toFixed(0)} s, fighting ${fight.toFixed(0)}, downs ${downs}, deaths ${deaths}, longest quiet ${worst.toFixed(0)} at "${where}", level ${g.level}, guns ${g.player.guns.map((h) => h.def.name).join(' + ')}, coins ${g.cash}${steps}`) }
  for (let k = 0; k < 60 * 2700; k++) {
    const dead = g.player.dead > 0; g.tick(bot.play()); if (!dead && g.player.dead > 0) { deaths++; steps += ` x${g.story.n}` }
    if (g.story.mission && g.story.mission.id !== id) { end(); id = g.story.mission.id; t0 = g.time; downs = deaths = fight = quiet = worst = 0; steps = ''; if (id === 'between') return }
    if (g.fighting) fight += 1 / 60
    if (g.events.some((e) => ['hit', 'line', 'used', 'goal', 'hurt', 'down', 'skyHit', 'aimed'].includes(e.type))) quiet = 0; else if ((quiet += 1 / 60) > worst) { worst = quiet; where = g.story.text }
    for (const e of g.events) if (e.type === 'down') downs++
    g.events.length = 0
  }
  end(); console.log('ACT', S, 'NOT FINISHED', g.story.n, g.story.text)
}, 300000)
