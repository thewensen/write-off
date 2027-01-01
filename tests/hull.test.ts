import { beforeAll, expect, test } from 'vitest'
import { v3 } from '../src/core/math'
import { HULL } from '../src/data/tuning'
import { Game } from '../src/sim/game'
import { noInput } from '../src/sim/input'
import { initPhysics } from '../src/world/physics'

beforeAll(() => initPhysics())
/** How deep a point of the walker's middle line is inside the ship, seen from above: 0 is outside. */
const inside = (g: Game) => {
  const q = g.ship.quat.clone().invert(); let deep = 0
  for (const h of [0.5, 0.9, 1.3]) { const p = g.player.pos.clone().addScaledVector(g.player.up, h).add(g.center).sub(g.ship.pos).applyQuaternion(q); for (const [x, y, z, a, b, c] of HULL) deep = Math.max(deep, Math.min(a - Math.abs(p.x - x), b - Math.abs(p.y - y), c - Math.abs(p.z - z))) }
  return deep
}
/** Put somebody `off` metres out at an angle round the ship, facing it. */
const around = (g: Game, a: number, off: number) => {
  const mid = v3().subVectors(g.ship.pos, g.center), up = mid.clone().normalize(), out = g.ship.ahead().addScaledVector(up, -g.ship.ahead().dot(up)).normalize().applyAxisAngle(up, a)
  const d = mid.clone().addScaledVector(out, off).normalize()
  g.player.place(d.multiplyScalar(g.phys.planet.ground(d)), out.negate())
}
/** Spots to park: the pad, and wild ground of every slope the ship accepts. */
const parked = (i: number) => { const g = new Game(); g.grunts[0] = []; if (i) g.bringShip(v3(Math.sin(i * 12.9), Math.cos(i * 4.1), Math.sin(i * 7.7 + 1)).normalize().multiplyScalar(600)); g.tick(noInput()); return g }

test('nobody walks, runs, slides or jumps through the parked ship, from any side', () => {
  let worst = 0, reached = 0
  for (let i = 0; i < 8; i++) {
    const g = parked(i)
    for (let k = 0; k < 16; k++) for (const how of ['walk', 'slide', 'jump'] as const) {
      around(g, (k / 16) * Math.PI * 2, 9)
      let board = false
      for (let t = 0; t < 150; t++) { g.tick({ ...noInput(), z: 1, sprint: how !== 'walk', dash: how === 'slide' && t % 45 === 30, jump: how === 'jump' && t % 50 === 20 }); worst = Math.max(worst, inside(g)); board ||= g.nearShip(); g.events.length = 0 }
      if (board) reached++
    }
  }
  console.log('deepest', worst.toFixed(3))
  expect(worst).toBeLessThan(0.02)
  expect(reached).toBe(8 * 16 * 3)
})

test('the ship stops shots while parked, and leaves nothing behind when it goes', () => {
  const g = parked(0), at = v3().subVectors(g.ship.pos, g.center), up = at.clone().normalize(), side = v3(1, 0, 0).applyQuaternion(g.ship.quat), from = at.clone().addScaledVector(side, 12)
  const through = () => g.phys.rayProps(from, side.clone().negate(), 24) === Infinity
  expect(through()).toBe(false)
  g.bringShip(at.clone().addScaledVector(side, 80))
  expect(through()).toBe(true)
  const to = v3().subVectors(g.ship.pos, g.center); g.bringShip(to); g.bringShip(to)
  // Parking twice in one place does not stack the ship on itself.
  expect(v3().subVectors(g.ship.pos, g.center).distanceTo(to)).toBeLessThan(0.2)
  expect(up.length()).toBeCloseTo(1)
})

test('board, take off, land and get out again, clear of the hull', () => {
  const g = parked(0)
  around(g, 1.57, 5); g.tick({ ...noInput(), interact: true }); expect(g.aboard).toBe(true)
  const old = g.ship.pos.clone()
  for (let t = 0; t < 90; t++) g.tick({ ...noInput(), up: true })
  expect(g.ship.state).toBe('flying')
  expect(g.ship.pos.distanceTo(old)).toBeGreaterThan(13)
  expect(g.phys.nearest(old.clone().sub(g.center))).toBeGreaterThan(0.5)
  for (let t = 0; t < 120; t++) g.tick({ ...noInput(), z: 1 })
  g.tick({ ...noInput(), interact: true }); expect(g.ship.state).toBe('landing')
  for (let t = 0; t < 200; t++) g.tick(noInput())
  expect(g.ship.state).toBe('parked')
  g.tick({ ...noInput(), interact: true }); expect(g.aboard).toBe(false)
  expect(inside(g)).toBe(0)
  const was = g.player.pos.clone()
  for (let t = 0; t < 40; t++) g.tick({ ...noInput(), z: 1 })
  expect(g.player.pos.distanceTo(was)).toBeGreaterThan(2)
})

test('a ship that comes down where you stand puts you beside it, free to walk away', () => {
  const g = parked(0), to = g.player.pos.clone().addScaledVector(g.ship.ahead(), 30)
  g.player.place(to.normalize().multiplyScalar(g.phys.planet.ground(to))); g.bringShip(g.player.pos.clone())
  g.player.place(v3().subVectors(g.ship.pos, g.center)); g.bringShip(g.player.pos.clone())
  expect(inside(g)).toBe(0)
  const was = g.player.pos.clone(); g.player.facing.copy(was).sub(v3().subVectors(g.ship.pos, g.center)); g.player.place(was, g.player.facing.clone())
  for (let t = 0; t < 60; t++) g.tick({ ...noInput(), z: 1 })
  expect(g.player.pos.distanceTo(was)).toBeGreaterThan(3)
})
