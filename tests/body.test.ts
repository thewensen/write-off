import { beforeAll, expect, test } from 'vitest'
import { v3, type V3 } from '../src/core/math'
import { makeRng } from '../src/core/rng'
import { GruntView } from '../src/render/people'
import { Arm, Inertia, type ArmRest } from '../src/render/rig'
import { Grunt } from '../src/sim/grunt'
import { Game } from '../src/sim/game'
import { initPhysics } from '../src/world/physics'
import * as THREE from 'three'

beforeAll(() => initPhysics())

const R = 600, land = (p: V3, n: V3) => { n.copy(p).normalize(); p.copy(n).multiplyScalar(R) }
const body = (kind: 'rusher' | 'doorman' | 'longshot', seed = 'a') => { const g = new Grunt(1, kind, v3(0, R, 0), [], makeRng(seed)), v = new GruntView(kind, 0, land, 1); g.grounded = true; g.door = false; return { g, v, step: (n: number) => { for (let i = 0; i < n; i++) { if (!g.alive) g.gone += 1 / 60; v.update(g, v3(), g.pos, 1 / 60) } } } }
const points = (v: GruntView) => ((v as unknown as { doll: { p: V3[] } }).doll.p)

test('whoever is shot falls down, stays down and lies still on the ground', () => {
  for (const kind of ['rusher', 'doorman', 'longshot'] as const) for (const [x, y, z] of [[0, 1.3, 1], [0, 1.6, -1], [1, 0.5, 0], [-0.7, 1.2, 0.7]]) {
    const { g, v, step } = body(kind); step(20)
    v.struck(v3(0, R + y, 0), v3(x, 0, z).normalize(), 1.4); g.health = 0; step(66)
    const high: number[] = []; for (let i = 0; i < 60; i++) { step(1); high.push(Math.max(...points(v).map((q) => q.y))) }
    expect(Math.max(...high), `${kind} ${x} ${y} ${z}`).toBeLessThan(0.75)
    const was = points(v).map((q) => q.clone()); step(6)
    points(v).forEach((q, i) => { expect(q.distanceTo(was[i])).toBeLessThan(0.05); expect(q.y).toBeGreaterThan(-0.02); expect(Number.isFinite(q.x)).toBe(true) })
  }
})
test('a hand goes exactly where it is told', () => {
  const bones = [0, 1, 2].map(() => new THREE.Object3D()), rest: ArmRest = [v3(0.2, 0.42, 0), v3(0.256, 0.195, 0.04), v3(0.125, 0.207, -0.155), v3(0.08, 0.215, -0.25)], a = new Arm(bones, rest)
  for (const at of [rest[2], v3(0.3, 0.7, -0.1), v3(0, 0.3, -0.35)]) { a.reach(at, new THREE.Quaternion(), 0, a.pole); expect(bones[2].position.distanceTo(at)).toBeLessThan(1e-4); expect(bones[0].position.distanceTo(bones[1].position)).toBeCloseTo(rest[0].distanceTo(rest[1]), 4) }
  a.reach(rest[2], new THREE.Quaternion(), 1, a.pole); expect(2 * Math.acos(Math.min(1, Math.abs(bones[0].quaternion.w)))).toBeLessThan(0.05)
})
test('a new pose starts where the old one was, and gets there', () => {
  const b = new THREE.Object3D(), e = new Inertia([b]); for (let i = 0; i < 10; i++) { b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); e.settle(1 / 60, false) }
  let last = 0, jump = 0; for (let i = 0; i < 60; i++) { b.position.set(1, 0, 0); b.rotation.set(0, 1, 0); e.settle(1 / 60, i === 0); jump = Math.max(jump, b.position.x - last); last = b.position.x }
  expect(jump).toBeLessThan(0.12); expect(last).toBeCloseTo(1, 2); expect(b.rotation.y).toBeCloseTo(1, 2)
})

test('enemies jump over low cover: they gather first, clear it, and land on open ground behind', () => {
  const g = new Game(), { planet } = g.phys, away = { pos: v3(0, 1e4, 0), eye: v3(0, 1e4, 0), vel: v3(), alive: false, down: false }; let over = 0
  for (const p of planet.props.filter((q) => q.kind === 'wall' && !q.soft && q.half.y < 1).slice(0, 12)) {
    const U = p.pos.clone().normalize(), D = v3(0, 0, 1).applyQuaternion(p.quat); D.addScaledVector(U, -D.dot(U)).normalize()
    const from = p.pos.clone().addScaledVector(D, -p.half.z - 1.1).normalize(); from.multiplyScalar(planet.ground(from))
    const e = new Grunt(1, 'longshot', from, [], makeRng('v')); e.facing.copy(D); e.home.copy(p.pos).addScaledVector(D, 14); e.mood = 'home'; (e as unknown as { leapRest: number }).leapRest = 0
    let high = 0, set = 0; for (let i = 0; i < 130; i++) { e.think(g.phys, 9, away, [], 1 / 60); if (e.jump && e.jump.t < 0) set++; high = Math.max(high, e.pos.length() - planet.ground(e.up)); if (high > 0.5 && !e.jump) break }
    if (!set) continue
    over++; expect(set).toBeGreaterThan(5); expect(high).toBeGreaterThan(1.2); expect(e.pos.clone().sub(p.pos).dot(D)).toBeGreaterThan(p.half.z); expect(g.phys.nearest(e.pos.clone().addScaledVector(e.up, 0.9))).toBeGreaterThan(0.3)
  }
  expect(over).toBeGreaterThan(4)
})
