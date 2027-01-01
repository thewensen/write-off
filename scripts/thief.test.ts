// How much stealing is worth: the same player in the arena without tricks, and as somebody who steals whenever possible. Usage: npx vitest run --dir scripts thief --disable-console-intercept
import { beforeAll, test } from 'vitest'
import { Bot } from '../src/sim/bot'
import { Game } from '../src/sim/game'
import { noInput } from '../src/sim/input'
import { initPhysics } from '../src/world/physics'
beforeAll(() => initPhysics())
test('thief', () => {
  for (const skill of [0.5, 1]) for (const thief of [false, true]) {
    let time = 0, kills = 0, theirs = 0, takes = 0, waves = 0; const N = 8
    for (let s = 0; s < N; s++) {
      const g = new Game(), bot = new Bot(g, skill); g.arena.start(); g.time = s * 0.37; let held = 0
      for (let t = 0; t < 60 * 300 && !g.arena.over; t++) {
        const p = g.player, i = p.dead ? noInput() : bot.fight(true, false)
        if (thief && !p.dead) {
          if (!p.loot && p.repoRest <= 0) { i.z = 1; if (t % 15 === 0 && g.grabTarget()) i.grab = true } // goes in for it
          if (p.loot) { held++; if (p.loot.spent && t % 15 === 0) i.grab = true }
        }
        g.events.length = 0; g.tick(i)
        for (const e of g.events) { if (e.type === 'grab') takes++; if (e.type === 'hit' && e.kill) { kills++; if (p.stolen) theirs++ } }
      }
      time += g.arena.time; waves += g.arena.n
    }
    console.log(`skill ${skill} ${thief ? 'thief ' : 'honest'} lasts ${(time / N).toFixed(0)} s, wave ${(waves / N).toFixed(1)}, kills a minute ${((kills / time) * 60).toFixed(1)}, with a stolen gun ${theirs}/${kills}, takes ${takes}`)
  }
}, 900000)
