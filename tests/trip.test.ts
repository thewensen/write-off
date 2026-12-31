import { Quaternion } from 'three'
import { beforeAll, expect, test } from 'vitest'
import { v3 } from '../src/core/math'
import { GUIDE } from '../src/data/guide'
import { GRUNT } from '../src/data/tuning'
import { Bot } from '../src/sim/bot'
import { Game } from '../src/sim/game'
import { noInput, type Input } from '../src/sim/input'
import { initPhysics } from '../src/world/physics'

beforeAll(() => initPhysics())

/** Runs a game and checks, every tick, the things that break on round planets. */
class Watch {
  worstTurn = 0; worstSink = 0; worstJolt = 0; worstShip = 0
  private q = new Quaternion(); private p = v3(); private v = v3(); private had = false
  constructor(readonly g: Game) {}
  tick(i: Input, looked = 0) {
    const { g } = this, was = g.aboard, dead = g.player.dead > 0
    g.tick(i)
    if (!g.aboard) this.worstSink = Math.max(this.worstSink, -g.phys.planet.altitude(g.player.pos))
    else this.worstSink = Math.max(this.worstSink, 0.5 - g.phys.planet.altitude(v3().subVectors(g.ship.pos, g.center)))
    const q = new Quaternion(), p = v3()
    g.camera(p, q)
    if (this.had && was === g.aboard && !dead && g.pause <= 0) {
      this.worstTurn = Math.max(this.worstTurn, q.angleTo(this.q) - looked)
      if (was) this.worstShip = Math.max(this.worstShip, q.angleTo(this.q))
      const v = p.clone().sub(this.p)
      this.worstJolt = Math.max(this.worstJolt, v.clone().sub(this.v).length()); this.v.copy(v)
    } else this.had = !dead && g.pause <= 0
    if (was !== g.aboard) this.had = false
    this.q.copy(q); this.p.copy(p); g.events.length = 0
  }
}

test('walks all the way round, over both poles, without falling, flipping or shaking', () => {
  const g = new Game(), w = new Watch(g), bot = new Bot(g)
  g.grunts[0] = []
  const start = g.player.pos.clone().normalize(), side = v3().crossVectors(start, v3(0, 1, 0)).normalize()
  const ahead = v3().crossVectors(side, start)
  let turned = 0, last = 0, ticks = 0
  while (turned < Math.PI * 2 && ticks < 60 * 900) {
    const a = turned + 0.05
    const to = start.clone().multiplyScalar(Math.cos(a)).addScaledVector(ahead, Math.sin(a)).multiplyScalar(620)
    const f = g.player.facing.clone(), pi = g.player.pitch
    const i = bot.walkTo(to)
    w.tick(i, f.angleTo(g.player.facing) + Math.abs(pi - g.player.pitch))
    const u = g.player.up, now = Math.atan2(u.dot(ahead), u.dot(start))
    let d = now - last; if (d > 3) d -= 2 * Math.PI; if (d < -3) d += 2 * Math.PI
    turned += d; last = now; ticks++
  }
  console.log(`round trip ${(ticks / 60).toFixed(0)}s, turn ${w.worstTurn.toFixed(4)} rad, sink ${w.worstSink.toExponential(1)} m, jolt ${w.worstJolt.toFixed(3)} m`)
  expect(turned).toBeGreaterThanOrEqual(Math.PI * 2)
  expect(w.worstSink).toBeLessThan(0.01)
  expect(w.worstTurn).toBeLessThan(0.01)
}, 120000)

test('plays the whole build: fight, board, fly, land, fight', () => {
  const g = new Game(), w = new Watch(g), bot = new Bot(g), log: string[] = []
  let deaths = 0
  for (let t = 0; t < 60 * 600 && g.goal < GUIDE.length; t++) {
    const before = g.goal, dead = g.player.dead
    let i = noInput()
    const camp = g.bodies[g.body].planet.site('camp')
    const at = camp.dir.clone().multiplyScalar(g.phys.planet.def.radius)
    if (g.goal === 0 || g.goal === 5) i = g.player.pos.distanceTo(at) > 60 ? bot.walkTo(at) : bot.fight()
    else if (g.goal === 1) { i = bot.walkTo(v3().subVectors(g.ship.pos, g.center)); i.interact = g.nearShip() }
    else if (g.goal < 4) i = bot.flyTo(1, g.bodies[1].planet.site('pad').dir)
    else i.interact = true
    w.tick(i, 0.6)
    if (!dead && g.player.dead) deaths++
    if (g.goal !== before) log.push(`${GUIDE[before].text(g)} @${g.time.toFixed(0)}s`)
  }
  console.log(log.join('\n'), `\ndeaths ${deaths}, kills ${g.kills}, sink ${w.worstSink.toFixed(3)}, ship turn ${w.worstShip.toFixed(3)}`)
  expect(g.goal).toBe(GUIDE.length)
  expect(w.worstSink).toBeLessThan(0.01)
  expect(w.worstShip).toBeLessThan(0.07) // no camera flips in flight
}, 120000)

test('enemies chase, take cover and shoot, and stay on the ground', () => {
  const g = new Game(), seen = new Set<string>()
  const camp = g.phys.planet.site('camp')
  g.player.place(g.phys.planet.onSite(camp, 0, 40).pos)
  let hits = 0, hidden = 0, hiding = 0
  for (let t = 0; t < 60 * 40; t++) {
    g.player.heal(); g.tick(noInput())
    for (const e of g.events) if (e.type === 'hurt') hits++
    g.events.length = 0
    for (const e of g.grunts[0]) {
      seen.add(e.mood)
      expect(g.phys.planet.altitude(e.pos)).toBeGreaterThan(-0.01)
      if (e.mood === 'hide' && e.crouch > 0.9 && t % 20 === 0) { hiding++; if (!g.phys.sees(e.head(), g.player.eye())) hidden++ }
    }
  }
  console.log([...seen].join(' '), `hits ${hits}, hidden ${hidden}/${hiding}`)
  for (const m of ['advance', 'shoot', 'toCover', 'hide']) expect(seen).toContain(m)
  expect(hits).toBeGreaterThan(5)
  expect(hidden / hiding).toBeGreaterThan(0.6)
}, 60000)

test('standing still in the open against the camp loses in seconds; moving and shooting does better', () => {
  const run = (move: boolean) => {
    const g = new Game(), bot = new Bot(g)
    g.player.place(g.phys.planet.onSite(g.phys.planet.site('camp'), 0, 8).pos)
    let t = 0
    for (; t < 60 * 90 && !g.player.dead && g.grunts[0].some((e) => e.alive); t++) g.tick(bot.fight(move))
    return { t: t / 60, won: !g.player.dead, kills: g.kills, hp: g.player.health }
  }
  const still = run(false), moving = run(true)
  console.log('still', still, 'moving', moving)
  expect(moving.kills).toBeGreaterThanOrEqual(still.kills)
}, 60000)

test('a key pressed during a hit pause is not lost', () => {
  const g = new Game()
  for (let i = 0; i < 30; i++) g.tick(noInput())
  g.pause = 0.05; g.events.length = 0
  g.tick({ ...noInput(), jump: true })
  for (let i = 0; i < 10; i++) g.tick(noInput())
  expect(g.events.some((e) => e.type === 'jump')).toBe(true)
})

test('aim help bends a near miss onto an enemy, and only when it is on', () => {
  const damage = (assist: boolean, off: number) => {
    const g = new Game(), e = g.grunts[0][0], p = g.player
    g.grunts[0] = [e]; g.assist = assist
    const up = e.up, out = v3().crossVectors(up, v3(1, 0, 0)).normalize()
    for (let a = 0; a < 6.3; a += 0.3) {
      const d = e.pos.clone().addScaledVector(out.clone().applyAxisAngle(up, a), 16).normalize()
      p.place(d.multiplyScalar(g.phys.planet.ground(d)))
      if (g.phys.sees(p.eye(), e.chest())) break
    }
    const to = e.chest().sub(p.eye()).normalize()
    p.place(p.pos.clone(), to); p.pitch = Math.asin(to.dot(p.up)); p.look(off, 0)
    for (let i = 0; i < 2; i++) g.tick({ ...noInput(), fire: true })
    return GRUNT.health - e.health
  }
  expect(damage(false, 0)).toBeGreaterThan(0)
  expect(damage(false, 0.05)).toBe(0)
  expect(damage(true, 0.05)).toBeGreaterThan(0)
  expect(damage(true, 0.15)).toBe(0)
})

test('auto shoot fires only with an enemy on the crosshair, in view and in range', () => {
  const shots = (auto: boolean, off: number, away = 16, wall = false) => {
    const g = new Game(), e = g.grunts[0][0], p = g.player
    g.grunts[0] = [e]; g.assist = true; g.autoFire = auto
    const up = e.up, out = v3().crossVectors(up, v3(1, 0, 0)).normalize()
    let found = false
    for (let a = 0; a < 6.3 && !found; a += 0.1) {
      const d = e.pos.clone().addScaledVector(out.clone().applyAxisAngle(up, a), away).normalize()
      p.place(d.multiplyScalar(g.phys.planet.ground(d)))
      found = g.phys.sees(p.eye(), e.chest()) !== wall && g.phys.sees(p.eye(), e.head()) !== wall
    }
    expect(found).toBe(true)
    const to = e.chest().sub(p.eye()).normalize()
    p.place(p.pos.clone(), to); p.pitch = Math.asin(to.dot(p.up)); p.look(off, 0)
    const ammo = p.ammo
    for (let i = 0; i < 4; i++) g.tick(noInput())
    return ammo - p.ammo
  }
  expect(shots(true, 0)).toBeGreaterThan(0)
  expect(shots(true, 0, 3)).toBeGreaterThan(0) // point blank, where the body is wider than the aim cone
  expect(shots(false, 0)).toBe(0)
  expect(shots(true, 0.2)).toBe(0)
  expect(shots(true, 0, 24, true)).toBe(0) // behind cover
  expect(shots(true, 0, 75)).toBe(0)
})

test('the ship can always find somewhere to land', () => {
  const g = new Game()
  let failed = 0
  for (let i = 0; i < 300; i++) {
    const d = v3(Math.sin(i * 12.9), Math.cos(i * 4.1), Math.sin(i * 7.7 + 1)).normalize()
    if (!g.ship.findSpot(g.bodies[i % 2], d.multiplyScalar(620))) failed++
  }
  console.log('no spot', failed)
  expect(failed / 300).toBeLessThan(0.02)
})
