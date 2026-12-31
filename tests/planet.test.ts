import { expect, test } from 'vitest'
import { v3 } from '../src/core/math'
import { makeRng } from '../src/core/rng'
import { PLANETS } from '../src/data/planets'
import { GRID, Planet } from '../src/world/planet'

const planets = PLANETS.map((d) => new Planet(d))

test('the same seed gives the same planet, and another seed does not', () => {
  const again = new Planet(PLANETS[0])
  expect(again.heights).toEqual(planets[0].heights)
  expect(again.props.length).toBe(planets[0].props.length)
  expect(again.props.at(-1)!.pos).toEqual(planets[0].props.at(-1)!.pos)
  expect(new Planet({ ...PLANETS[0], seed: 'x' }).heights[0]).not.toEqual(planets[0].heights[0])
})

test('the ground under your feet is exactly the ground that is drawn', () => {
  const rng = makeRng(1), p = planets[1], A = v3(), B = v3(), C = v3()
  for (let k = 0; k < 4000; k++) {
    const f = Math.floor(rng() * 6), i = Math.floor(rng() * GRID), j = Math.floor(rng() * GRID)
    p.vertex(f, i, j, A); p.vertex(f, i + 1, j + 1, C)
    if (rng() < 0.5) p.vertex(f, i + 1, j, B); else p.vertex(f, i, j + 1, B)
    let a = rng(), b = rng(); if (a + b > 1) { a = 1 - a; b = 1 - b }
    const q = A.clone().multiplyScalar(1 - a - b).addScaledVector(B, a).addScaledVector(C, b)
    expect(p.altitude(q)).toBeCloseTo(0, 6)
  }
})

test('ground is continuous everywhere, seams between faces included', () => {
  const rng = makeRng(2), p = planets[0]
  for (let k = 0; k < 20000; k++) {
    // Half the samples hug the cube edges, where seams would be.
    const d = v3(rng() - 0.5, rng() - 0.5, rng() - 0.5)
    if (k % 2) { d.y = d.x * (rng() < 0.5 ? 1 : -1) }
    d.normalize()
    const e = d.clone().add(v3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(1e-5)).normalize()
    expect(Math.abs(p.ground(d) - p.ground(e))).toBeLessThan(0.05)
  }
})

test('building sites are flat', () => {
  for (const p of planets) for (const s of p.sites) for (let a = 0; a < 6; a += 0.5) {
    expect(Math.abs(p.onSite(s, Math.cos(a) * s.radius * 0.8, Math.sin(a) * s.radius * 0.8).pos.length() - p.ground(s.dir))).toBeLessThan(0.6)
  }
})
