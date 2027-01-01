// Can a person keep up with these enemies? Plays fights with human limits: it sees everything a fifth of a second late and turns only so fast.
// Usage: npx vitest run --dir scripts fair --disable-console-intercept
import { beforeAll, test } from 'vitest'
import { flatten, v3, type V3 } from '../src/core/math'
import { ASSIST } from '../src/data/tuning'
import { Game } from '../src/sim/game'
import { noInput } from '../src/sim/input'
import { issue } from '../src/sim/player'
import { initPhysics } from '../src/world/physics'
beforeAll(() => initPhysics())
const FIGHTS = [['rusher', 'rusher', 'rusher'], ['rusher', 'rusher', 'doorman', 'longshot'], ['clerk', 'clerk', 'clerk', 'clerk'], ['skitter', 'skitter', 'skitter', 'skitter'], ['notary', 'rusher', 'rusher', 'longshot']]
/** Seconds of delay, fastest turn in radians a second, how unsteady the hand is. */
const HANDS = { mouse: { late: 0.2, turn: 5, shake: 0.018 }, touch: { late: 0.26, turn: 2.6, shake: 0.03 } }
export function fight(kinds: string[], hand: keyof typeof HANDS, seed: number) {
  const g = new Game(), H = HANDS[hand]; g.arena.start(); g.arena.rest = 1e9; g.assist = hand === 'touch'; g.time = seed
  g.player.guns = [issue('rifle')]; g.player.slot = 0
  const made = g.spawn('f' + seed, { site: 'arena', x: 2, z: -14 }, kinds, { awake: true, spread: 6 }), past: Map<unknown, V3>[] = []
  let t = 0, on = 0, sight = 0, seen = 0, swing = 0, hurt = 0, shots = 0, hits = 0, downs = 0, cur: unknown = null; const was = new Map<unknown, V3>()
  for (; t < 60 * 60 && made.some((e) => e.alive); t++) {
    const p = g.player, eye = p.eye(), foes = g.foes.filter((e) => g.phys.sees(eye, e.chest())), i = noInput()
    past.push(new Map(g.foes.map((e) => [e, e.chest()]))); const old = past[Math.max(0, past.length - 1 - Math.round(H.late * 60))]
    const near = foes.filter((e) => old.has(e)).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos)), e = near.find((x) => x === cur) ?? near[0]
    for (const f of foes) { const d = f.chest().sub(eye).normalize(), w = was.get(f); if (w) swing += w.angleTo(d) * 60; was.set(f, d); seen++ }
    if (e) {
      cur = e; sight++; const aim = old.get(e)!.clone().sub(eye), d = aim.length(), side = v3().crossVectors(aim, p.up).normalize()
      aim.addScaledVector(side, Math.sin(t * 0.045 + seed) * H.shake * d).addScaledVector(p.up, Math.sin(t * 0.061) * H.shake * 0.5 * d)
      const flat = flatten(aim.clone(), p.up), yaw = Math.atan2(v3().crossVectors(p.facing, flat).dot(p.up), p.facing.dot(flat)), pitch = Math.atan2(aim.dot(p.up), flat.length()) - p.pitch
      const most = (H.turn / 60) * (g.assistTarget() ? ASSIST.slow : 1), c = (x: number) => Math.max(-most, Math.min(most, x * 0.2)); g.look(c(yaw), c(pitch))
      i.fire = hand === 'touch' ? g.onCrosshair() : Math.abs(yaw) + Math.abs(pitch) < 0.09; if (g.onFoe(eye, p.aim())) on++
      i.x = Math.sin(t * 0.03 + seed) > 0 ? 1 : -1; i.z = d < 7 ? -0.7 : d > 18 ? 0.7 : 0
    } else { cur = null; const n = [...g.foes].sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0]; if (n) { i.z = 1; i.jump = t % 50 === 0; i.x = Math.floor(t / 90) % 3 - 1; const f = flatten(n.pos.clone().sub(p.pos), p.up).normalize(); g.look(Math.atan2(v3().crossVectors(p.facing, f).dot(p.up), p.facing.dot(f)) * 0.08, -p.pitch * 0.1) } }
    g.tick(i)
    for (const x of g.events) { if (x.type === 'hurt') hurt++; if (x.type === 'down') downs++; if (x.type === 'shot' && x.first) shots++; if (x.type === 'hit') hits++ }
    g.events.length = 0; if (p.down || p.dead) { p.down = 0; p.dead = 0; p.health = 60; p.shield = 50 }
  }
  return { time: t / 60, on: on / Math.max(1, sight), hit: hits / Math.max(1, shots), swing: swing / Math.max(1, seen), hurt, downs }
}
test('fair', () => {
  for (const hand of ['mouse', 'touch'] as const) for (const k of FIGHTS) {
    const r = [1, 2, 3, 4, 5, 6].map((s) => fight(k, hand, s)), m = (f: (x: (typeof r)[0]) => number) => r.reduce((a, x) => a + f(x), 0) / r.length
    console.log('FAIR', hand, k.join('+').padEnd(36), `cleared ${m((x) => x.time).toFixed(1)} s, hits ${(m((x) => x.hit) * 100).toFixed(0)}%, on target ${(m((x) => x.on) * 100).toFixed(0)}%, enemies cross the view at ${(m((x) => x.swing) * 57.3).toFixed(0)} deg/s, hurt ${m((x) => x.hurt).toFixed(1)}, downs ${m((x) => x.downs).toFixed(1)}`)
  }
}, 600000)
