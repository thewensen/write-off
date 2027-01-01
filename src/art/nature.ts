import type * as THREE from 'three'
import type { PlanetDef } from '../data/planets'
import { Kit } from './kit'
import { mixHex } from './wild'

type Colors = PlanetDef['colors']
const rock = { skin: 'rock', rough: 0.9 } as const, bark = { skin: 'bark', rough: 0.9 } as const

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
    const k = new Kit(`tree-${planet}-${n}`), dark = mixHex(c.leaf, 0x1c1814, 0.45), light = mixHex(c.leaf, 0xa89860, 0.3), leaf = { skin: 'leaf', rough: 0.8, glow: -0.8 } as const
    if (planet === 0) { // umbrella trees, bent by one wind that never stopped
      const lean = n ? 0.14 : -0.08
      k.paint(0x4a3629, bark).tube([[0, -0.08, 0], [0.01, 0.12, 0], [lean * 0.4, 0.55, 0.02], [lean, 0.98, 0]], [0.115, 0.075, 0.058, 0.05], 7)
      for (let i = 0; i < 5; i++) { const a = i * 1.256 + k.r() * 0.5, d = 0.3 + k.r() * 0.16; k.tube([[lean * 0.8, 0.78, 0], [lean + Math.cos(a) * d * 0.5, 1.02, Math.sin(a) * d * 0.5], [lean + Math.cos(a) * d, 1.2, Math.sin(a) * d]], [0.045, 0.035, 0.02], 5) }
      // Snapped limbs that never grew back, and thorns as long as an arm
      for (let i = 0; i < (Kit.far ? 3 : 5); i++) { const a = i * 2.3 + n, y = 0.38 + i * 0.11, d = 0.2 + k.r() * 0.16; k.tube([[lean * y * 0.7, y, 0], [lean * y + Math.cos(a) * d * 0.6, y + 0.1, Math.sin(a) * d * 0.6], [lean * y + Math.cos(a) * d, y + 0.06 + k.r() * 0.2, Math.sin(a) * d]], [0.03, 0.02, 0.002], 4) }
      for (let i = 0; i < 6; i += Kit.far ? 2 : 1) { const a = i * 1.05 + 0.3, d = 0.5 + k.r() * 0.34; k.tube([[lean + Math.cos(a) * 0.25, 1.16, Math.sin(a) * 0.25], [lean + Math.cos(a) * d, 1.34 + k.r() * 0.22, Math.sin(a) * d]], [0.02, 0.001], 3) }
      for (let i = 0; i < 3; i++) { const a = i * 2.09; k.tube([[0, 0.05, 0], [Math.cos(a) * 0.16, -0.05, Math.sin(a) * 0.16]], [0.07, 0.03], 5) }
      const pad = (x: number, y: number, z: number, r: number, h: number, col: number) => k.paint(col, leaf).ball(r, h, r * 0.94, { at: [x, y, z], detail: 1, rough: 0.3, rot: [(k.r() - 0.5) * 0.3, 0, (k.r() - 0.5) * 0.3], bend: (q) => { if (q.y < 0) q.y *= 0.35 } })
      pad(lean + 0.06, 1.27, 0.02, 0.42, 0.13, c.leaf); pad(lean + 0.42, 1.2, 0.26, 0.28, 0.09, dark); pad(lean - 0.44, 1.3, -0.12, 0.33, 0.1, dark); pad(lean + 0.02, 1.16, -0.44, 0.27, 0.085, dark); if (n) pad(lean - 0.14, 1.46, 0.06, 0.25, 0.09, light)
    } else if (n === 0) { // coral lamps
      for (let i = 0; i < 9; i++) { const a = i * 0.698 + k.r() * 0.3, d = 0.34 + k.r() * 0.34, h = 0.75 + k.r() * 0.65; k.paint(0x3c2a36, bark).tube([[0, -0.08, 0], [Math.cos(a) * d * 0.75, h * 0.4, Math.sin(a) * d * 0.75], [Math.cos(a) * d, h * 0.85, Math.sin(a) * d], [Math.cos(a) * d * 0.45, h * 1.3, Math.sin(a) * d * 0.45]], [0.085, 0.06, 0.04, 0.002], 5)
        if (!Kit.far) for (let j = 0; j < 3; j++) { const t = 0.35 + j * 0.2; k.lathe([[0.016, 0], [0.0006, 0.13]], 4, { at: [Math.cos(a) * d * (0.85 + t * 0.15), h * (0.3 + t * 0.6), Math.sin(a) * d * (0.85 + t * 0.15)], rot: [Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3] }) } if (i % 3 === 0) k.paint(c.leaf, { ...leaf, glow: -1 }).ball(0.1, 0.17, 0.1, { at: [Math.cos(a) * d * 0.5, h * 0.72, Math.sin(a) * d * 0.5], detail: 1, rough: 0.2 }) }
    } else { // giant curled ferns
      k.paint(0x33242f, bark).tube([[0, -0.08, 0], [0.02, 0.4, 0], [0, 1.0, 0]], [0.13, 0.085, 0.07], 7)
      for (let i = 0; i < 9; i++) { const a = i * 0.698 + k.r() * 0.2, L = 0.62 + k.r() * 0.2, up = i % 2 ? 0.32 : 0.5; k.paint(i % 3 ? c.leaf : light, leaf).plate([[0, -0.05], [L * 0.35, -0.15], [L * 0.75, -0.12], [L, 0], [L * 0.75, 0.12], [L * 0.35, 0.15], [0, 0.05]], 0.03, { at: [0, 1.0, 0], rot: [0, a, 0], bend: (q) => { const x = q.x, fold = Math.abs(q.y) * -0.35; q.set(x * 0.95, up * Math.sin((x / L) * 2.3) + q.z + fold, -q.y) } }) }
      k.paint(dark, { ...leaf, glow: -1 }).ball(0.14, 0.18, 0.14, { at: [0, 1.1, 0], detail: 1, rough: 0.1 })
    }
    return k.done()
  })
}
