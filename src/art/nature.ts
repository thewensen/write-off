import type * as THREE from 'three'
import type { PlanetDef } from '../data/planets'
import { v3 } from '../core/math'
import { makeRng } from '../core/rng'
import { crown, grow, sprig, turn } from './grow'
import { Kit } from './kit'
import { mixHex } from './wild'

type Colors = PlanetDef['colors']
const rock = { skin: 'rock', rough: 0.9 } as const, bark = { skin: 'bark', rough: 0.9 } as const, soft = { skin: 'leaf', rough: 0.85 } as const

/** Tall stacks far from anywhere. One metre wide and high, stretched to fit. */
export function buildStack(c: Colors, planet: number) {
  const k = new Kit(`stack-${planet}`), light = mixHex(c.rock, c.high, 0.4), dark = mixHex(c.rock, 0x201018, 0.22); let y = -1, x = 0, z = 0
  for (let i = 0; y < 1; i++) { // thick slabs and thin ones, each slid a little off the one below, with a heavy head
    const thin = i % 2 === 1, h = thin ? 0.07 + k.r() * 0.06 : 0.26 + k.r() * 0.3, r = (y < -0.6 ? 1.08 : y > 0.35 ? 0.86 : 0.7 + k.r() * 0.12) + (thin ? 0.08 : 0), turn = k.r() * 6, wob = Array.from({ length: 9 }, () => 0.84 + k.r() * 0.28)
    k.paint(thin ? light : k.r() < 0.4 ? dark : c.rock, rock).lathe([[r * 0.88, 0], [r, h * 0.22], [r * (0.9 + k.r() * 0.12), h * 0.7], [r * 0.82, h]], 9, { at: [x, y, z], rot: [(k.r() - 0.5) * 0.1, turn, (k.r() - 0.5) * 0.1], bend: (q) => { const w = wob[Math.round((Math.atan2(q.z, q.x) / 6.2832 + 1) * 9) % 9]; q.x *= w; q.z *= w } })
    y += h * 0.95; x += (k.r() - 0.5) * 0.16; z += (k.r() - 0.5) * 0.16
  }
  return k.done()
}

/**
 * Trees with a trunk about half a metre high and a crown above one metre, from the ground at y = 0. Everything scales with the trunk of a prop, some six times.
 * They are wood that forks (grow.ts) with sprigs of real leaves on the twigs (leaves.ts).
 */
export function buildTrees(c: Colors, planet: number): THREE.BufferGeometry[] {
  return [0, 1].map((n) => {
    const k = new Kit(`tree-${planet}-${n}`), far = Kit.far, seed = `tree-${planet}-${n}`, r = makeRng(seed), BIG = 6, seg = far ? 5 : 9
    if (planet === 0) { // umbrella thorns, combed by one wind that never stopped
      const lean = n ? 0.22 : -0.14, top = n ? 1.3 : 1.2
      const tips = grow(k.paint(0x5a4636, bark), v3(0, -0.1, 0), v3(lean * 0.6, 1, 0.05), 0.047, {
        seed, long: n ? [0.62, 0.42, 0.3, 0.2] : [0.5, 0.46, 0.32, 0.2], fork: [3, 3, 2], spread: [0.62, 0.6, 0.6], crooked: 0.34, flare: 0.045, shoots: { from: 1, n: 1 },
        steer: (p, d, level) => { if (level) { d.y *= Math.max(0.1, Math.min(1, (top - p.y) * 3.2)); d.x += lean * 0.25; if (p.y > top) d.y -= 0.2 } },
      }, BIG, far ? 2 : 3, seg), body = crown(v3(lean * 1.5, top - 0.14, 0), v3(0.78, 0.26, 0.78)), leaf = mixHex(c.leaf, 0x66753a, 0.45), dry = mixHex(c.leaf, 0xa08a50, 0.35)
      tips.forEach((t, i) => { if (far && i % 2) return
        for (let j = 0, m = far ? 2 : 6; j < m; j++) { const d = turn(t.way, t.r() * 6.28, 0.35 + t.r() * 0.9); d.y = d.y * 0.45 + 0.12; const s = (0.12 + t.r() * 0.06) * (far ? 1.9 : 1); sprig(k.paint(i % 5 ? leaf : dry, soft), 'feather', t.at, d, s, s * 0.95, t.r, { body, far, flat: 0.62, droop: 0.18 }) } })
    } else if (n === 0) { // weeping trees: a crooked trunk, and long red strands that hang from every limb
      const tips = grow(k.paint(0x46343a, bark), v3(0, -0.1, 0), v3(0.18, 1, -0.06), 0.06, { seed, long: [0.66, 0.42, 0.3, 0.17], fork: [3, 2, 2], spread: [0.6, 0.62, 0.7], crooked: 0.6, flare: 0.055, shoots: { from: 1, n: 1 }, steer: (p, d, level) => { if (level > 1) d.y -= 0.16; else if (level) d.y += 0.1 } }, BIG, far ? 2 : 3, seg)
      const body = crown(v3(0.08, 1.0, 0), v3(0.66, 0.5, 0.66)), red = mixHex(c.leaf, 0x8a2a24, 0.35), pale = mixHex(c.leaf, 0xb06a48, 0.4)
      tips.forEach((t, i) => { if (far && i % 2) return
        for (let j = 0, m = far ? 2 : 4; j < m; j++) { const d = turn(v3(0, -1, 0), t.r() * 6.28, 0.12 + t.r() * 0.45), s = (0.24 + t.r() * 0.22) * (far ? 1.2 : 1); sprig(k.paint((i + j) % 4 ? red : pale, soft), 'vine', t.at, d, s, s * (far ? 0.95 : 0.7), t.r, { body, far, droop: 0.05 }) } })
    } else { // tree ferns: a shaggy trunk, and a wheel of fronds that bend under their own weight
      const top = grow(k.paint(0x3d2c30, bark), v3(0, -0.1, 0), v3(0.08, 1, 0.04), 0.07, { seed, long: [1.1], fork: [], spread: [], crooked: 0.2, flare: 0.05 }, BIG, 0, seg).at(-1)!.at, body = crown(top.clone().add(v3(0, -0.1, 0)), v3(0.75, 0.4, 0.75)), leaf = mixHex(c.leaf, 0x6a4430, 0.3), N = far ? 11 : 20
      for (let i = 0; i < N; i++) {
        const a = i * 2.4 + r() * 0.3, old = i / N, L = 0.62 + r() * 0.2, up = 1.15 - old * 1.25, pts = [top.clone()], p = top.clone(), m = far ? 3 : 6, W = 0.3 * (far ? 1.3 : 1)
        for (let j = 1; j <= m; j++) { const t = j / m, e = up - t * (1.5 + old * 0.5); p.add(v3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(L / m)); pts.push(p.clone()) }
        k.paint(old > 0.85 ? mixHex(leaf, 0x7a5a3a, 0.6) : leaf, soft).card('frond', pts, pts.map(() => W), v3(0, 1, 0).addScaledVector(v3(-Math.sin(a), 0, Math.cos(a)), (r() - 0.5) * 0.5), { light: body.light, deep: [0.45, 1], give: [0.05, 1] })
      }
    }
    return k.done()
  })
}
/** A tree that died standing: bare limbs, most of the twigs long gone. */
export function buildDead(biome: number): THREE.BufferGeometry {
  const k = new Kit('dead-' + biome), far = Kit.far
  grow(k.paint(biome ? 0x6a5660 : 0x84725e, bark), v3(0, -0.1, 0), v3(-0.1, 1, 0.06), 0.05, { seed: 'dead' + biome, long: [0.6, 0.4, 0.27, 0.17], fork: [3, 2, 2], spread: [0.5, 0.65, 0.75], crooked: 0.62, flare: 0.05, shoots: { from: 0, n: 1 }, steer: (_p, d) => { d.y += 0.07 } }, 6, far ? 2 : 3, far ? 5 : 9)
  return k.done()
}
