import type * as THREE from 'three'
import type { PlanetDef } from '../data/planets'
import { Kit } from './kit'

type Colors = PlanetDef['colors']
const mixHex = (a: number, b: number, k: number) => { const c = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k); return (c(16) << 16) | (c(8) << 8) | c(0) }
const rock = { skin: 'rock', rough: 0.9 } as const, bark = { skin: 'bark', rough: 0.9 } as const

/** Boulders one metre in radius, worn into ledges. Every one is flat enough on top to stand on. */
export function buildRocks(c: Colors, planet: number): THREE.BufferGeometry[] {
  return [0, 1, 2].map((n) => {
    const k = new Kit(`rock-${planet}-${n}`), light = mixHex(c.rock, c.high, 0.38)
    const ledge = (r: number, y: number, h: number, x: number, z: number, color: number) => { const seg = 7 + (n % 2), wob = Array.from({ length: seg }, () => 0.86 + k.r() * 0.26); k.paint(color, rock).lathe([[r * 0.9, y - h / 2], [r, y - h * 0.3], [r * 0.97, y + h * 0.28], [r * 0.86, y + h / 2]], seg, { at: [x, 0, z], rot: [0, k.r() * 6, (k.r() - 0.5) * 0.12], bend: (q) => { const i = Math.round((Math.atan2(q.z, q.x) / 6.2832 + 1) * seg) % seg; q.x *= wob[i]; q.z *= wob[i] } }) }
    if (n === 0) { ledge(0.98, -0.45, 0.75, 0, 0, c.rock); ledge(0.93, 0.05, 0.42, 0.04, -0.03, light); ledge(0.78, 0.42, 0.42, -0.06, 0.04, c.rock); ledge(0.55, 0.76, 0.34, 0.03, 0, light) }
    if (n === 1) k.paint(c.rock, rock).ball(1.02, 0.96, 0.98, { detail: 1, rough: 0.09, soft: false }).paint(light, rock).ball(0.6, 0.3, 0.56, { at: [0.12, 0.74, 0.05], detail: 1, rough: 0.08, soft: false }).paint(c.rock, rock).ball(0.42, 0.4, 0.4, { at: [-0.85, -0.42, 0.5], detail: 1, rough: 0.1, soft: false })
    if (n === 2) { ledge(1.0, -0.35, 0.95, 0, 0, c.rock); ledge(0.8, 0.28, 0.5, 0.12, 0.05, light); ledge(0.86, 0.66, 0.28, 0.05, 0, mixHex(c.rock, 0x201018, 0.2)); ledge(0.5, 0.86, 0.24, -0.1, 0.05, light) }
    return k.done()
  })
}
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

/** Trees with a trunk one metre high, from the ground at y = 0. Everything above scales with it. */
export function buildTrees(c: Colors, planet: number): THREE.BufferGeometry[] {
  return [0, 1].map((n) => {
    const k = new Kit(`tree-${planet}-${n}`), dark = mixHex(c.leaf, 0x18203a, 0.3), light = mixHex(c.leaf, 0xe8e060, 0.3), leaf = { skin: 'leaf', rough: 0.8, glow: -0.8 } as const
    if (planet === 0) { // umbrella trees, bent by one wind that never stopped
      const lean = n ? 0.14 : -0.08
      k.paint(0x7a5238, bark).tube([[0, -0.08, 0], [0.01, 0.12, 0], [lean * 0.4, 0.55, 0.02], [lean, 0.98, 0]], [0.115, 0.075, 0.058, 0.05], 7)
      for (let i = 0; i < 5; i++) { const a = i * 1.256 + k.r() * 0.5, d = 0.3 + k.r() * 0.16; k.tube([[lean * 0.8, 0.78, 0], [lean + Math.cos(a) * d * 0.5, 1.02, Math.sin(a) * d * 0.5], [lean + Math.cos(a) * d, 1.2, Math.sin(a) * d]], [0.045, 0.035, 0.02], 5) }
      for (let i = 0; i < 3; i++) { const a = i * 2.09; k.tube([[0, 0.05, 0], [Math.cos(a) * 0.16, -0.05, Math.sin(a) * 0.16]], [0.07, 0.03], 5) }
      const pad = (x: number, y: number, z: number, r: number, h: number, col: number) => k.paint(col, leaf).ball(r, h, r * 0.94, { at: [x, y, z], detail: 1, rough: 0.11, bend: (q) => { if (q.y < 0) q.y *= 0.45 } })
      pad(lean, 1.3, 0, 0.62, 0.24, c.leaf); pad(lean + 0.34, 1.2, 0.24, 0.36, 0.17, dark); pad(lean - 0.4, 1.24, -0.12, 0.38, 0.18, dark); pad(lean + 0.05, 1.23, -0.4, 0.34, 0.16, c.leaf); pad(lean - 0.05, 1.48, 0.04, 0.38, 0.19, light)
    } else if (n === 0) { // coral lamps
      const arm = (a: number, d: number, h: number, r: number) => { const x = Math.cos(a) * d, z = Math.sin(a) * d; k.paint(0x7a4a78, bark).tube([[x * 0.1, 0.3 * h, z * 0.1], [x * 0.8, 0.55 * h, z * 0.8], [x, h + r * 0.35, z]], [0.06, 0.05, 0.035], 6).paint(c.leaf, leaf).ball(r, r * 0.95, r, { at: [x, h + r * 0.55, z], detail: 1, rough: 0.12, bend: (q) => { if (q.y < 0) q.y *= 0.5 } }).paint(light, { ...leaf, glow: -1 }).ball(r * 0.62, r * 0.5, r * 0.62, { at: [x, h + r * 1.32, z], detail: 1, rough: 0.12 }) }
      k.paint(0x7a4a78, bark).tube([[0, -0.08, 0], [0.02, 0.3, 0], [0, 0.98, 0.02]], [0.12, 0.075, 0.05], 7)
      k.paint(c.leaf, leaf).ball(0.42, 0.36, 0.42, { at: [0, 1.15, 0], detail: 1, rough: 0.12, bend: (q) => { if (q.y < 0) q.y *= 0.5 } }).paint(light, leaf).ball(0.26, 0.2, 0.26, { at: [0.02, 1.48, 0], detail: 1, rough: 0.1 })
      arm(0.4, 0.42, 0.85, 0.22); arm(2.6, 0.46, 0.72, 0.25); arm(4.4, 0.38, 1.0, 0.2)
    } else { // giant curled ferns
      k.paint(0x5a3a6a, bark).tube([[0, -0.08, 0], [0.02, 0.4, 0], [0, 1.0, 0]], [0.13, 0.085, 0.07], 7)
      for (let i = 0; i < 9; i++) { const a = i * 0.698 + k.r() * 0.2, L = 0.62 + k.r() * 0.2, up = i % 2 ? 0.32 : 0.5; k.paint(i % 3 ? c.leaf : light, leaf).plate([[0, -0.05], [L * 0.35, -0.15], [L * 0.75, -0.12], [L, 0], [L * 0.75, 0.12], [L * 0.35, 0.15], [0, 0.05]], 0.03, { at: [0, 1.0, 0], rot: [0, a, 0], bend: (q) => { const x = q.x, fold = Math.abs(q.y) * -0.35; q.set(x * 0.95, up * Math.sin((x / L) * 2.3) + q.z + fold, -q.y) } }) }
      k.paint(light, { ...leaf, glow: -1 }).ball(0.14, 0.18, 0.14, { at: [0, 1.1, 0], detail: 1, rough: 0.1 })
    }
    return k.done()
  })
}

/** Small things round your feet. They stop nobody. */
export function buildLitter(c: Colors, planet: number): THREE.BufferGeometry[] {
  const tuft = new Kit(`tuft-${planet}`), tone = planet ? 0xc0668a : 0xb79a3e, leaf = { skin: 'cloth', rough: 0.9, glow: -0.7 } as const
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + tuft.r() * 0.4, h = 0.3 + tuft.r() * 0.35, l = 0.12 + tuft.r() * 0.2; tuft.paint(i % 3 ? tone : mixHex(tone, 0xfff0a0, 0.35), leaf).plate([[-0.035, 0], [0.035, 0], [0.025, h * 0.6], [0, h]], 0.012, { at: [Math.cos(a) * 0.06, -0.04, Math.sin(a) * 0.06], rot: [0, -a + 1.57, 0], bend: (q) => { q.z += (q.y / h) ** 2 * l } }) }
  const bones = new Kit(`stones-${planet}`)
  for (let i = 0; i < 5; i++) { const a = i * 1.4 + bones.r(), d = 0.12 + bones.r() * 0.4, r = 0.07 + bones.r() * 0.14; bones.paint(i % 2 ? c.rock : mixHex(c.rock, c.high, 0.4), rock).ball(r, r * 0.7, r * 0.9, { at: [Math.cos(a) * d, r * 0.3, Math.sin(a) * d], detail: 0, rough: 0.12, soft: false }) }
  const bush = new Kit(`bush-${planet}`)
  if (planet === 0) { // paddle cactus with a flower
    const g = { skin: 'flesh', rough: 0.7, glow: -0.3 } as const, paddle = (x: number, y: number, z: number, s: number, tilt: number, turn: number) => bush.paint(0x5f9a58, g).ball(0.17 * s, 0.25 * s, 0.065 * s, { at: [x, y, z], rot: [0, turn, tilt], detail: 1, rough: 0.05 })
    paddle(0, 0.2, 0, 1.15, 0, 0.3); paddle(0.17, 0.5, 0.02, 0.9, -0.5, 0.3); paddle(-0.14, 0.52, 0, 0.8, 0.45, 0.4); paddle(0.05, 0.6, 0.06, 0.7, 0.1, 1.2); paddle(0.31, 0.78, 0.03, 0.6, -0.4, 0.2)
    bush.paint(0xe8508a, { glow: 0.2 }); for (const [x, y] of [[-0.24, 0.72], [0.37, 0.94], [0.06, 0.8]]) bush.lathe([[0.01, 0], [0.055, 0.06], [0.04, 0.07], [0.001, 0.03]], 6, { at: [x, y, 0.04] })
  } else bush.repeat(6, (i) => { const a = i * 1.05, h = 0.35 + bush.r() * 0.5; bush.paint(i % 2 ? 0x8fe0d8 : 0xd8a0f0, { rough: 0.25, glow: 0.18 }).lathe([[0.06, -0.05], [0.085, h * 0.55], [0.001, h]], 5, { at: [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], rot: [Math.sin(a) * 0.45, a, -Math.cos(a) * 0.45] }) }) // glass spikes
  return [tuft.done(), bones.done(), bush.done()]
}
