import { beforeAll, expect, test } from 'vitest'
import { v3 } from '../src/core/math'
import { GUNS, HOOK, type FoeId, type GunId } from '../src/data/tuning'
import { Bot } from '../src/sim/bot'
import { Game } from '../src/sim/game'
import { Grunt } from '../src/sim/grunt'
import { carry } from '../src/sim/player'
import { starter } from '../src/sim/loot'
import { noInput, type Input } from '../src/sim/input'
import { makeRng } from '../src/core/rng'
import { initPhysics } from '../src/world/physics'

beforeAll(() => initPhysics())
const press = (o: Partial<Input>): Input => ({ ...noInput(), ...o })
const run = (g: Game, n: number, i: Partial<Input> = {}) => { for (let k = 0; k < n; k++) g.tick(press(i)) }
const speed = (g: Game) => g.player.vel.length()
/** The arena with nobody in it, or only the ones asked for, standing `d` metres ahead. */
function ring(foes: FoeId[] = [], d = 6) {
  const g = new Game(); g.arena.start(); g.arena.rest = 1e9
  // Clear ground outside the walls: nothing solid on the line that is walked and shot along.
  const { planet } = g.phys, line = (a: number, x: number, z: number) => planet.onSite(g.arena.site, Math.cos(a) * x - Math.sin(a) * z, Math.sin(a) * x + Math.cos(a) * z).pos
  let a = 0; for (; a < 400; a++) if (![-6, 0, 6, 12, 18, 24].some((z) => [-3, 3].some((x) => planet.props.some((p) => !p.soft && p.pos.distanceTo(line(a * 0.1, 40 + Math.floor(a / 63) * 12 + x, z)) < Math.max(p.half.x, p.half.z) + 4)))) break
  expect(a).toBeLessThan(400); const pos = line(a * 0.1, 40 + Math.floor(a / 63) * 12, 0)
  g.player.place(pos, line(a * 0.1, 40 + Math.floor(a / 63) * 12, 10).sub(pos)); run(g, 20)
  const list = foes.map((k, i) => {
    const at = g.player.pos.clone().addScaledVector(g.player.facing, d).addScaledVector(v3().crossVectors(g.player.facing, g.player.up), i * 3).normalize()
    const e = new Grunt(i, k, at.multiplyScalar(g.phys.planet.ground(at)), [], makeRng('t' + i)); e.camp = false
    e.facing.copy(g.player.facing).negate(); g.grunts[0].push(e); return e
  })
  const at = (e: Grunt) => { const to = e.chest().sub(g.player.eye()).normalize(); g.player.facing.copy(to).addScaledVector(g.player.up, -to.dot(g.player.up)).normalize(); g.player.pitch = Math.asin(to.dot(g.player.up)) }
  if (list[0]) at(list[0])
  return { g, list, at }
}

test('moves: slide is fast and ends, one double jump, one air dash, all back on landing', () => {
  const { g } = ring()
  run(g, 20, { z: 1 }); run(g, 1, { z: 1, dash: true })
  expect(speed(g)).toBeGreaterThan(11); expect(g.player.sliding).toBe(true)
  for (let i = 0; i < 300 && g.player.sliding; i++) run(g, 1, { z: 1 }); expect(g.player.sliding).toBe(false)
  const how = () => { const l = g.events.flatMap((e) => (e.type === 'moved' ? [e.how] : [])); g.events.length = 0; return l }
  how()
  run(g, 1, { jump: true }); run(g, 15); run(g, 1, { jump: true }); run(g, 8); run(g, 1, { jump: true }); run(g, 1, { dash: true, z: 1 }); run(g, 12); run(g, 1, { dash: true, z: 1 })
  expect(how()).toEqual(['jump', 'jump2', 'dash'])
  run(g, 120); expect(g.player.grounded).toBe(true)
  run(g, 1, { jump: true }); run(g, 10); run(g, 1, { jump: true }); expect(how()).toEqual(['jump', 'jump2'])
})

test('grapple pulls you to a tower and lets go; a miss costs nothing', () => {
  const { g } = ring(), p = g.player
  const tower = g.phys.planet.props.filter((x) => x.kind === 'tower').sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0]
  p.pitch = 1.4; run(g, 1, { hook: true }); expect(p.hook).toBe(null); expect(p.hookRest).toBeLessThanOrEqual(0)
  const top = tower.pos.clone().addScaledVector(tower.pos.clone().normalize(), 3)
  const out = v3().subVectors(tower.pos, g.phys.planet.onSite(g.arena.site, 0, 0).pos).normalize(), foot = tower.pos.clone().addScaledVector(out, 16).normalize()
  p.place(foot.multiplyScalar(g.phys.planet.ground(foot)))
  const to = top.clone().sub(p.eye()); expect(to.length()).toBeLessThan(HOOK.range); to.normalize()
  p.facing.copy(to).addScaledVector(p.up, -to.dot(p.up)).normalize(); p.pitch = Math.asin(to.dot(p.up))
  run(g, 1, { hook: true }); expect(p.hook).not.toBe(null)
  const d0 = p.pos.distanceTo(top); let near = d0, high = 0
  for (let i = 0; i < 100; i++) { run(g, 1); near = Math.min(near, p.pos.distanceTo(top)); high = Math.max(high, g.phys.planet.altitude(p.pos)) }
  expect(near).toBeLessThan(6); expect(high).toBeGreaterThan(4); expect(p.hook).toBe(null)
})

test('Repossess takes a door, a gun or a plate, then throws it', () => {
  for (const [kind, plate, what] of [['doorman', false, 'door'], ['rusher', false, 'gun'], ['rusher', true, 'plate']] as const) {
    const { g, list: [e], at } = ring([kind], 7); e.plate = plate
    if (what === 'gun') { e.awake = true; run(g, 1, { grab: true }); expect(g.player.loot).toBe(null); e.health = e.most * 0.5 } // held tight until it is hurt
    run(g, 1, { grab: true })
    expect(g.player.loot?.what).toBe(what); expect(e.mood).toBe('scramble')
    expect(what === 'door' ? e.door : what === 'gun' ? e.armed : e.plate).toBe(false)
    if (what === 'gun') { expect(g.player.gun.name).toBe(GUNS.scatter.name); run(g, 60 * 6 + 20); expect(g.player.stolen).toBe(false); expect(g.player.loot?.spent).toBe(true) }
    if (!e.alive) continue
    const hp = e.health; g.player.heal === undefined || (g.player.health = 60)
    at(e); run(g, 1, { grab: true }); for (let i = 0; i < 60 && e.health === hp; i++) run(g, 1)
    expect(e.health).toBeLessThan(hp - 50)
    g.events.length = 0; run(g, 12); run(g, 1, { grab: true })
    expect(g.player.loot).toBe(null) // still recharging
  }
})

test('a door stops bullets from the front and not from behind', () => {
  const { g, list: [e], at } = ring(['doorman'], 9), hp = e.health
  g.player.slot = 0; run(g, 1); at(e); run(g, 2, { fire: true }); expect(e.health).toBe(hp)
  e.facing.negate(); at(e); g.player.cooldown = 0; run(g, 1, { fire: true }); expect(e.health).toBeLessThan(hp)
})

test('ordinary enemies die in 1 to 2.5 seconds of accurate fire', () => {
  const rows: string[] = []
  for (const kind of ['rusher', 'doorman', 'longshot'] as FoeId[]) for (const [gun, d] of [['pistol', 14], ['shotgun', 5], ['rifle', 14]] as [GunId, number][]) {
    const { g, list: [e], at } = ring([kind], d); e.door = false
    g.player.slot = ['pistol', 'shotgun', 'rifle'].indexOf(gun)
    let t = 0
    for (; t < 600 && e.alive; t++) { e.pos.copy(g.player.pos).addScaledVector(g.player.facing, d); at(e); g.player.health = 60; run(g, 1, { fire: true }) }
    rows.push(`${kind} ${gun} ${(t / 60).toFixed(2)}s`)
    expect(t / 60).toBeLessThan(2.6)
  }
  console.log(rows.join('\n'))
})

test('down: a kill inside 6 seconds stands you up, or else it is over; guns are kept', () => {
  const { g, list: [e], at } = ring(['rusher'], 6)
  g.hurtPlayer(500, v3()); expect(g.player.down).toBeGreaterThan(5)
  g.player.guns[0].ammo = 7
  for (let i = 0; i < 300 && e.alive; i++) { at(e); run(g, 1, { fire: true }) }
  expect(e.alive).toBe(false); expect(g.player.down).toBe(0); expect(g.player.health).toBeGreaterThan(20)
  g.hurtPlayer(500, v3()); run(g, 60 * 6 + 12); expect(g.player.dead).toBeGreaterThan(0)
  run(g, 2); expect(g.arena.over).toBe(true)
  run(g, 1, { interact: true }); expect(g.arena.over).toBe(false); expect(g.player.guns.length).toBe(3)
})

test('three enemies in the open kill someone standing there in about 4 seconds', () => {
  const times: number[] = []
  for (let k = 0; k < 6; k++) {
    const { g } = ring(['rusher', 'longshot', 'doorman'], 11 + k)
    let t = 0; for (; t < 60 * 20 && !g.player.down; t++) run(g, 1)
    times.push(t / 60)
  }
  const mean = times.reduce((a, b) => a + b) / times.length
  console.log('survives', times.map((t) => t.toFixed(1)).join(' '), 'mean', mean.toFixed(1))
  expect(mean).toBeGreaterThan(2.5); expect(mean).toBeLessThan(6)
})

test('in the arena, standing still loses and moving wins', () => {
  const play = (move: boolean, tricks: boolean, skill: number, seed: number) => {
    const g = new Game(), bot = new Bot(g, skill); g.arena.start(); g.time = seed
    for (let t = 0; t < 60 * 240 && !g.arena.over; t++) { g.events.length = 0; g.tick(g.player.dead ? noInput() : bot.fight(move, tricks)) }
    return { wave: g.arena.n, t: g.arena.time, score: g.arena.score }
  }
  const mean = (l: { wave: number; t: number; score: number }[]) => ({ wave: l.reduce((s, x) => s + x.wave, 0) / l.length, t: l.reduce((s, x) => s + x.t, 0) / l.length, score: l.reduce((s, x) => s + x.score, 0) / l.length })
  const seeds = [0, 0.31, 0.77, 1.13], still = mean(seeds.map((s) => play(false, false, 1, s))), walk = mean(seeds.map((s) => play(true, false, 1, s))), full = mean(seeds.map((s) => play(true, true, 1, s)))
  console.log('still', still, '\nstrafe only', walk, '\nall moves', full)
  expect(walk.t).toBeGreaterThan(still.t * 1.5)
  expect(full.score).toBeGreaterThan(still.score * 3)
  expect(full.score).toBeGreaterThan(walk.score)
}, 180000)

test('aiming: comes up, walks slower, never sprints, kinder spread, drops for a reload', () => {
  const { g } = ring(), p = g.player, wide = p.spread
  run(g, 40, { z: 1, sprint: true }); expect(speed(g)).toBeGreaterThan(9)
  run(g, 40, { z: 1, sprint: true, aim: true }); expect(p.sight).toBe(1); expect(speed(g)).toBeLessThan(4.5); expect(p.zoom).toBeCloseTo(1.35); expect(p.spread).toBeLessThan(wide * 0.6)
  run(g, 1, { fire: true, aim: true }); run(g, 20, { aim: true, reload: true }); expect(p.reloading).toBeGreaterThan(0); expect(p.sight).toBe(0)
  run(g, 120, { aim: true }); expect(p.sight).toBe(1); run(g, 30); expect(p.sight).toBe(0); expect(p.zoom).toBe(1)
})
test('a long rifle always has a scope, and with auto shoot it takes a head at once and a body after a moment', () => {
  const { g, list: [e], at } = ring(['rusher'], 22), p = g.player; e.think = () => []
  p.guns[p.slot] = carry({ ...starter('rifle'), barrel: 2 }); expect(p.gun.scoped).toBe(true); expect(p.gun.zoom).toBe(5)
  const point = (up: number) => { at(e); const to = e.head().addScaledVector(e.up, up).sub(p.eye()).normalize(); p.facing.copy(to).addScaledVector(p.up, -to.dot(p.up)).normalize(); p.pitch = Math.asin(to.dot(p.up)) }
  g.assist = g.autoFire = true; p.look(1, 0); run(g, 30, { aim: true }); expect(p.zoom).toBeCloseTo(5)
  const ticks = (aim: () => void) => { const was = p.held.ammo; for (let i = 0; i < 90; i++) { aim(); e.health = e.most; run(g, 1, { aim: true }); if (p.held.ammo < was) return i } return 99 }
  const body = ticks(() => at(e)); expect(body).toBeGreaterThan(20); expect(body).toBeLessThan(40)
  p.look(1, 0); run(g, 60, { aim: true }); expect(ticks(() => point(0))).toBeLessThan(3)
  // Beside him the crosshair touches nobody, so it stays quiet.
  p.look(1, 0); run(g, 60, { aim: true }); expect(ticks(() => { at(e); p.look(0.045, 0) })).toBe(99)
})

test('a stolen gun runs out after a few shots, and the next one waits until your hands are empty', () => {
  const { g, list: [e], at } = ring(['rusher'], 6), p = g.player; e.awake = true; e.health = e.most * 0.5
  run(g, 1, { grab: true }); expect(p.held.ammo).toBe(3); e.health = e.most = 9999
  run(g, 100, { fire: true }); expect(p.loot?.spent).toBe(true); expect(p.repoRest).toBe(12)
  at(e); run(g, 1, { grab: true }); run(g, 60); expect(p.repoRest).toBeLessThan(11.1); expect(p.repoRest).toBeGreaterThan(10.8)
})
test('on the rope you shoot wide, and a hit past the shield cuts it', () => {
  const { g } = ring(), p = g.player, wide = p.spread
  p.hook = p.pos.clone().addScaledVector(p.up, 20); expect(p.spread).toBeGreaterThan(wide + 0.05)
  g.hurtPlayer(10, v3()); expect(p.hook).not.toBe(null)
  p.shield = 0; g.hurtPlayer(10, v3()); expect(p.hook).toBe(null)
})
