import type * as THREE from 'three'
import { Kit } from './kit'
const STEEL = 0x7f8a90, DARK = 0x33363c, YELLOW = 0xeaa92a, RED = 0xb63c28, PALE = 0xe6d9b8, PAPER = 0xf5ecd2, BLUE = 0x2f4a78
const metal = { metal: 0.25, rough: 0.5 } as const
/** The Loss Assessor, in parts. Metres, looking along -z. */
const MAKE: Record<string, (k: Kit) => void> = {
  /** A filing cabinet with a tie. Its middle is the origin. */
  body(k) {
    k.paint(BLUE, metal).box(3.4, 3.4, 2.6, { cut: 0.3, top: [0.92, 0.9] }).paint(DARK, metal).box(3.0, 0.5, 2.2, { at: [0, -1.85, 0], cut: 0.15 }).box(3.7, 0.36, 2.9, { at: [0, 1.65, 0], cut: 0.1 })
    k.paint(STEEL, metal).repeat(3, (i) => k.box(2.6, 0.82, 0.24, { at: [0, 0.95 - i * 0.98, -1.32], cut: 0.06 })); k.paint(DARK, metal).repeat(3, (i) => k.box(0.8, 0.12, 0.16, { at: [0, 1.02 - i * 0.98, -1.5], cut: 0.03 })); k.paint(PAPER).repeat(3, (i) => k.box(0.6, 0.22, 0.04, { at: [-0.85, 1.05 - i * 0.98, -1.46], cut: 0.003 })).box(0.7, 0.5, 0.03, { at: [0.6, 1.5, -1.42], rot: [0.3, 0.1, 0.2], cut: 0.003 }).box(0.5, 0.6, 0.03, { at: [1.2, 0.5, -1.5], rot: [0.4, -0.2, -0.3], cut: 0.003 })
    k.paint(YELLOW, metal); for (const s of [-1, 1]) k.cyl(0.62, 0.62, 0.5, 14, { at: [s * 1.95, 0.9, 0], rot: [0, 0, 1.57] }).cyl(0.7, 0.7, 0.5, 14, { at: [s * 1.35, -1.9, 0], rot: [0, 0, 1.57] })
    k.paint(DARK, metal); for (const s of [-1, 1]) k.cyl(0.18, 0.24, 1.7, 9, { at: [s * 0.9, 2.2, 0.9] }).tube([[s * 1.7, 1.2, 0.6], [s * 2.1, 0.2, 1.2], [s * 1.5, -1.3, 0.9]], 0.12, 6)
    k.paint(RED, metal).box(3.44, 0.26, 2.66, { at: [0, -1.35, 0], cut: 0.05 })
  },
  /** A desk lamp for a head, with an eye that reads. */
  head(k) { k.paint(DARK, metal).tube([[0, -0.9, 0.9], [0, 0, 1.0], [0, 0.35, 0.3]], 0.2, 8).paint(YELLOW, metal).lathe([[0.35, 0.7], [0.55, 0.55], [1.05, -0.35], [0.95, -0.35], [0.001, 0.4]], 16, { at: [0, 0.1, 0], rot: [1.25, 0, 0] }).paint(0xff5030, { glow: 1.8 }).ball(0.5, 0.5, 0.3, { at: [0, 0.02, -0.2], detail: 2 }).paint(DARK, metal).box(1.5, 0.16, 0.5, { at: [0, 0.78, -0.2], rot: [0.2, 0, 0], cut: 0.05 }) },
  thigh(k) { k.paint(STEEL, metal).box(0.75, 2.0, 0.9, { at: [0, -0.9, 0], cut: 0.15, top: [1.15, 1.1] }).paint(YELLOW, metal).cyl(0.5, 0.5, 0.95, 12, { at: [0, -1.85, 0], rot: [0, 0, 1.57] }).paint(DARK, metal).tube([[0.3, -0.2, 0.5], [0.3, -1.6, 0.6]], 0.1, 6) },
  shin(k) { k.paint(BLUE, metal).box(0.62, 1.7, 0.7, { at: [0, -0.8, 0], cut: 0.12, top: [1.1, 1.2] }).paint(DARK, metal).box(1.3, 0.4, 2.0, { at: [0, -1.75, -0.25], cut: 0.14, top: [0.8, 0.8] }).paint(RED, metal).box(1.36, 0.12, 2.06, { at: [0, -1.88, -0.25], cut: 0.04 }) },
  /** The arm that stamps. */
  arm(k) { k.paint(STEEL, metal).box(0.5, 1.7, 0.5, { at: [0, -0.8, 0], cut: 0.1 }).paint(YELLOW, metal).cyl(0.34, 0.34, 0.6, 12, { at: [0, -1.6, 0], rot: [0, 0, 1.57] }).paint(DARK, metal).box(0.4, 0.4, 1.7, { at: [0, -1.65, -0.8], cut: 0.08 }).paint(RED, metal).box(1.2, 1.2, 0.5, { at: [0, -1.65, -1.75], cut: 0.12 }).paint(PALE).box(0.95, 0.95, 0.1, { at: [0, -1.65, -2.02], cut: 0.02 }) },
  /** Armour. Comes off by hand. */
  plate(k) { k.paint(PALE, metal).box(1.5, 1.7, 0.22, { cut: 0.12, top: [0.86, 1] }).paint(RED, metal).box(1.2, 0.3, 0.26, { at: [0, 0.3, 0], cut: 0.04 }).paint(DARK, metal); for (const x of [-0.58, 0.58]) for (const y of [-0.65, 0.65]) k.cyl(0.08, 0.08, 0.3, 7, { at: [x, y, 0], rot: [1.57, 0, 0] }) },
}
export function buildBoss(part: string): THREE.BufferGeometry { const k = new Kit('boss-' + part); MAKE[part](k); return k.done() }
