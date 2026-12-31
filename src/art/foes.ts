import type * as THREE from 'three'
import { Kit } from './kit'

const STEEL = 0x8b949a, DARK = 0x33363c, PAPER = 0xf5ecd2, NAVY = 0x2c3e5c, BRASS = 0xc89a40, WHITE = 0xe9e4d6, RED = 0xb63c28
const metal = { metal: 0.25, rough: 0.45 } as const, cloth = { skin: 'cloth', rough: 0.85 } as const, hide = { skin: 'bark', rough: 0.8 } as const
type G = THREE.BufferGeometry

/** The company wears navy, cream and brass. All of them face -z. */
export function buildClerk(): { body: G; rotor: G } { // a stapler that learned to fly. Middle at 0
  const k = new Kit('clerk'), r = new Kit('clerk-rotor')
  k.paint(WHITE, { rough: 0.4 }).box(0.42, 0.24, 0.56, { cut: 0.08, top: [0.8, 0.85] }).paint(NAVY, metal).box(0.46, 0.1, 0.6, { at: [0, -0.07, 0], cut: 0.03 }).box(0.3, 0.08, 0.3, { at: [0, 0.14, 0.05], cut: 0.02 })
  k.paint(DARK, metal).lathe([[0.13, 0], [0.15, 0.03], [0.13, 0.08], [0.1, 0.06]], 14, { at: [0, 0.01, -0.28], rot: [-1.57, 0, 0] }).paint(0xff4a2a, { glow: 1.3 }).ball(0.085, 0.085, 0.05, { at: [0, 0.01, -0.31], detail: 1 })
  k.paint(BRASS, metal).tube([[0, -0.1, -0.05], [0, -0.3, -0.05]], 0.03, 7).box(0.2, 0.07, 0.14, { at: [0, -0.33, -0.05], cut: 0.02 }).paint(RED).box(0.18, 0.02, 0.12, { at: [0, -0.375, -0.05], cut: 0.004 }) // the stamp
  for (const s of [-1, 1]) k.paint(NAVY, metal).tube([[s * 0.2, 0.05, 0], [s * 0.42, 0.14, 0]], 0.03, 6).paint(BRASS, metal).lathe([[0.24, 0], [0.265, 0.02], [0.265, 0.07], [0.24, 0.09]], 16, { at: [s * 0.52, 0.1, 0] })
  k.paint(PAPER).repeat(3, (i) => k.box(0.24, 0.012, 0.3, { at: [0, 0.19 + i * 0.013, 0.05], rot: [0, i * 0.12, 0], cut: 0.002 }))
  r.paint(DARK, metal); for (const s of [0, 1, 2]) r.box(0.44, 0.012, 0.05, { rot: [0.1, (s * 3.1416) / 3, 0], cut: 0.004 })
  return { body: k.done(), rotor: r.done() }
}
export function buildNotary(): { body: G; seal: G } { // robe, tall hat, and a seal carried high. Feet at 0
  const k = new Kit('notary'), s = new Kit('notary-seal')
  k.paint(NAVY, cloth).loft([[0.02, 0.36, 0.34], [0.3, 0.29, 0.27], [0.8, 0.2, 0.17], [1.05, 0.17, 0.14], [1.35, 0.21, 0.14], [1.46, 0.15, 0.11], [1.52, 0.07, 0.07]], 18, { square: 2.2, bend: (q) => { if (q.y < 0.7) { const a = Math.atan2(q.z, q.x), w = 1 + Math.sin(a * 7) * 0.09 * (1 - q.y); q.x *= w; q.z *= w } } })
  k.paint(WHITE, cloth).plate([[-0.05, 0], [0.05, 0], [0.07, -0.32], [0, -0.38], [-0.07, -0.32]], 0.02, { at: [0, 1.46, -0.15] }).loft([[1.44, 0.17, 0.14], [1.5, 0.19, 0.16], [1.53, 0.12, 0.11]], 14)
  k.paint(0xd8b898, { skin: 'flesh', rough: 0.6, glow: -0.35 }).loft([[1.52, 0.03, 0.03, 0, -0.03], [1.56, 0.055, 0.07, 0, -0.02], [1.66, 0.07, 0.092], [1.74, 0.066, 0.086]], 14, { square: 2.2 }).ball(0.016, 0.034, 0.03, { at: [0, 1.635, -0.1], detail: 1 })
  for (const x of [-1, 1]) k.paint(BRASS, metal).lathe([[0.026, 0], [0.031, 0.006], [0.026, 0.012]], 12, { at: [x * 0.032, 1.67, -0.088], rot: [-1.57, 0, 0] }).paint(0x9fe8ff, { glow: 0.9 }).cyl(0.024, 0.024, 0.006, 12, { at: [x * 0.032, 1.67, -0.094], rot: [-1.57, 0, 0] })
  k.paint(DARK, cloth).cyl(0.17, 0.17, 0.022, 18, { at: [0, 1.745, 0] }).loft([[1.75, 0.093, 0.105], [2.12, 0.105, 0.115], [2.14, 0.09, 0.1]], 16).paint(BRASS, metal).loft([[1.77, 0.1, 0.111], [1.81, 0.101, 0.112]], 16).paint(PAPER).box(0.09, 0.13, 0.006, { at: [0.045, 1.86, -0.116], rot: [0.03, 0, 0.12], cut: 0.002 })
  k.paint(NAVY, cloth).tube([[0.19, 1.38, 0], [0.32, 1.42, -0.06], [0.34, 1.62, -0.14]], [0.07, 0.075, 0.06], 10).tube([[-0.19, 1.38, 0], [-0.28, 1.18, -0.04], [-0.2, 1.04, -0.2]], [0.07, 0.075, 0.07], 10).paint(WHITE, cloth).ball(0.045, 0.05, 0.04, { at: [0.34, 1.67, -0.15], detail: 1 }).ball(0.045, 0.04, 0.05, { at: [-0.18, 1.02, -0.24], detail: 1 })
  k.paint(0x5a3a26).box(0.24, 0.32, 0.05, { at: [-0.12, 1.02, -0.29], rot: [-0.5, 0.2, 0], cut: 0.012 }).paint(PAPER).box(0.2, 0.28, 0.012, { at: [-0.12, 1.035, -0.32], rot: [-0.5, 0.2, 0], cut: 0.002 })
  s.paint(BRASS, metal).tube([[0, -0.75, 0], [0, 0.1, 0]], 0.02, 7).lathe([[0.001, -0.035], [0.17, -0.035], [0.2, -0.02], [0.2, 0.02], [0.17, 0.035], [0.001, 0.035]], 18, { at: [0, 0.28, 0], rot: [-1.57, 0, 0] }).paint(0x7fd8ff, { glow: 1.4 }).lathe([[0.001, -0.042], [0.12, -0.042], [0.12, 0.042], [0.001, 0.042]], 6, { at: [0, 0.28, 0], rot: [-1.57, 0, 0] })
  return { body: k.done(), seal: s.done() }
}
/** A wardrobe with a warrant. Torso joint at the waist (1.15), legs at the hip. Three plates apart, so they can be taken. */
export function buildBailiff(): { torso: G; leg: G; chest: G; shoulder: G } {
  const t = new Kit('bailiff'), l = new Kit('bailiff-leg'), c = new Kit('bailiff-chest'), p = new Kit('bailiff-shoulder')
  t.paint(NAVY, cloth).loft([[-0.1, 0.4, 0.32], [0.1, 0.42, 0.34], [0.55, 0.62, 0.4], [1.0, 0.66, 0.4], [1.25, 0.5, 0.32], [1.33, 0.25, 0.2]], 18, { square: 2.8 }).paint(DARK, metal).loft([[-0.06, 0.43, 0.35], [0.06, 0.44, 0.36]], 18, { square: 2.8 }).paint(BRASS, metal).box(0.22, 0.16, 0.05, { at: [0, 0, -0.36], cut: 0.02 })
  t.paint(STEEL, metal).loft([[1.28, 0.17, 0.17, 0, -0.04], [1.4, 0.2, 0.21, 0, -0.05], [1.6, 0.19, 0.2, 0, -0.04], [1.7, 0.12, 0.13, 0, -0.03]], 14, { square: 2.6 }).paint(DARK).box(0.28, 0.06, 0.05, { at: [0, 1.52, -0.24], cut: 0.01 }).paint(0xff5a2a, { glow: 1.3 }).box(0.22, 0.022, 0.03, { at: [0, 1.52, -0.262], cut: 0.004 })
  t.paint(BRASS, metal).repeat(2, (i) => t.cyl(0.07, 0.07, 0.6, 9, { at: [(i - 0.5) * 0.5, 0.85, 0.44] })).paint(RED).box(0.5, 0.18, 0.03, { at: [0, 0.98, 0.43], cut: 0.006 })
  for (const s of [-1, 1]) { t.paint(NAVY, cloth).tube([[s * 0.58, 1.02, 0], [s * 0.86, 0.85, -0.02], [s * 0.9, 0.5, -0.12], [s * 0.72, 0.36, -0.5]], [0.2, 0.22, 0.19, 0.16], 12).paint(STEEL, metal).ball(0.2, 0.2, 0.22, { at: [s * 0.7, 0.36, -0.58], detail: 1 }) }
  t.paint(DARK, metal).box(0.34, 0.36, 0.7, { at: [0.6, 0.38, -0.95], cut: 0.05 }).paint(BRASS, metal); for (const x of [-0.09, 0, 0.09]) t.cyl(0.045, 0.045, 0.4, 9, { at: [0.6 + x, 0.4, -1.42], rot: [1.57, 0, 0] })
  l.paint(NAVY, cloth).tube([[0, 0.05, 0], [0, -0.5, -0.03]], [0.22, 0.18], 12).paint(STEEL, metal).loft([[-1.0, 0.2, 0.32, 0, -0.08], [-0.86, 0.2, 0.3, 0, -0.07], [-0.78, 0.17, 0.2], [-0.42, 0.21, 0.22]], 14, { square: 2.8 }).paint(BRASS, metal).ball(0.13, 0.13, 0.08, { at: [0, -0.46, -0.2], detail: 1 })
  const slab = (k: Kit) => k.paint(0xd8c9a0, metal)
  slab(c).loft([[0.22, 0.4, 0.09, 0, 0], [0.6, 0.6, 0.13, 0, -0.02], [1.02, 0.56, 0.1, 0, 0]], 14, { square: 4 }).paint(DARK, metal); for (const s of [-1, 1]) for (const y of [0.34, 0.9]) c.ball(0.04, 0.04, 0.04, { at: [s * 0.4, y, -0.11], detail: 0 }); c.paint(RED).box(0.62, 0.15, 0.02, { at: [0, 0.66, -0.16], rot: [0, 0, 0.06], cut: 0.004 })
  slab(p).lathe([[0.28, 0.02], [0.33, -0.1], [0.36, -0.08], [0.34, 0.03], [0.2, 0.17], [0.001, 0.2]], 12).paint(BRASS, metal).lathe([[0.36, -0.1], [0.39, -0.08], [0.36, -0.05]], 12)
  return { torso: t.done(), leg: l.done(), chest: c.done(), shoulder: p.done() }
}
export function buildSkitter(back: number): { body: G; leg: G } { // low, wide and mostly legs
  const k = new Kit('skitter'), l = new Kit('skitter-leg')
  k.paint(back, hide).loft([[0.26, 0.12, 0.2, 0, 0.08], [0.36, 0.28, 0.42, 0, 0.06], [0.5, 0.26, 0.4, 0, 0.1], [0.62, 0.12, 0.22, 0, 0.16]], 14).paint(0x2c2230, hide).repeat(5, (i) => k.plate([[-0.08, 0], [0.08, 0], [0, 0.2]], 0.03, { at: [0, 0.52 - i * 0.015, -0.12 + i * 0.13], rot: [0.5, 0, 0] }))
  k.paint(0x2c2230, hide).ball(0.17, 0.12, 0.17, { at: [0, 0.42, -0.42], detail: 1 }).paint(0xffd23a, { glow: 1.6 }); for (const s of [-1, 1]) k.ball(0.045, 0.045, 0.03, { at: [s * 0.08, 0.47, -0.56], detail: 1 }).ball(0.025, 0.025, 0.02, { at: [s * 0.13, 0.42, -0.53], detail: 0 })
  k.paint(PAPER, { rough: 0.4 }); for (const s of [-1, 1]) k.tube([[s * 0.08, 0.36, -0.52], [s * 0.14, 0.3, -0.66], [s * 0.03, 0.26, -0.74]], [0.03, 0.022, 0.006], 6)
  l.paint(0x2c2230, hide).tube([[0, 0, 0], [0.34, 0.3, 0], [0.62, -0.38, 0]], [0.045, 0.035, 0.01], 7)
  return { body: k.done(), leg: l.done() }
}
export function buildBurrower(back: number): { ring: G; mouth: G; jaw: G } { // rings of a worm, a mouth, and three jaws
  const r = new Kit('burrower'), m = new Kit('burrower-mouth'), j = new Kit('burrower-jaw')
  r.paint(back, hide).lathe([[0.001, -0.28], [0.5, -0.27], [0.68, -0.05], [0.66, 0.1], [0.5, 0.26], [0.001, 0.27]], 16).paint(0x3a2c38, hide).repeat(7, (i) => { const a = i * 0.898; r.plate([[-0.1, 0], [0.1, 0], [0, 0.34]], 0.05, { at: [Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62], rot: [0.6, -a - 1.57, 0] }) })
  m.paint(back, hide).lathe([[0.5, -0.3], [0.66, -0.05], [0.62, 0.22], [0.44, 0.3], [0.4, 0.1]], 16).paint(0xc23a4a, { rough: 0.4, glow: 0.5 }).lathe([[0.42, 0.24], [0.2, 0.02], [0.001, -0.05]], 14).paint(PAPER, { rough: 0.4 }).repeat(12, (i) => { const a = i * 0.5236; m.cyl(0.05, 0.004, 0.2, 6, { at: [Math.cos(a) * 0.38, 0.28, Math.sin(a) * 0.38], rot: [Math.sin(a) * -0.5, 0, Math.cos(a) * 0.5] }) })
  j.paint(0x3a2c38, hide).tube([[0.46, 0, 0], [0.86, 0.36, 0], [0.7, 0.8, 0], [0.34, 1.0, 0]], [0.14, 0.13, 0.08, 0.015], 9)
  return { ring: r.done(), mouth: m.done(), jaw: j.done() }
}
