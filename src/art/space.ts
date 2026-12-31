import type * as THREE from 'three'
import { Kit } from './kit'

const STEEL = 0x7f8a90, DARK = 0x3a3d42, YELLOW = 0xeaa92a, RED = 0xb63c28, TEAL = 0x3b8a88, PALE = 0xe6d9b8
const metal = { metal: 0.25, rough: 0.5 } as const
/** Things that hang in the dark between planets. They look along -z. */
const MAKE: Record<string, (k: Kit) => void> = {
  /** A repossession skiff: all engine and claw. */
  skiff(k) {
    k.paint(RED, metal).box(1.6, 1.1, 4.6, { at: [0, 0, 0], cut: 0.35, top: [0.6, 0.8] }).paint(DARK, metal).box(1.0, 0.6, 1.5, { at: [0, 0.45, -0.7], cut: 0.2 }).paint(0xffd060, { glow: 1 }).box(0.7, 0.2, 0.3, { at: [0, 0.55, -1.5], cut: 0.06 })
    for (const s of [-1, 1]) k.paint(YELLOW, metal).box(2.4, 0.18, 1.5, { at: [s * 1.8, 0, 0.8], rot: [0, s * 0.35, s * 0.2], cut: 0.07 }).paint(DARK, metal).tube([[s * 0.7, -0.2, -1.6], [s * 1.6, -0.3, -2.9], [s * 0.8, -0.3, -4]], 0.16, 6).paint(STEEL, metal).cyl(0.42, 0.5, 1.5, 10, { at: [s * 0.75, 0.05, 2.6], rot: [1.57, 0, 0] })
  },
  crate(k) { k.paint(YELLOW, metal).box(3, 3, 3, { cut: 0.3 }).paint(DARK, metal); for (const x of [-1, 1]) k.box(0.4, 3.2, 3.2, { at: [x, 0, 0], cut: 0.08 }); k.paint(0x7dffd0, { glow: 1.6 }).box(0.7, 0.7, 3.3, { cut: 0.05 }) },
  wreck(k) {
    k.paint(PALE, metal).box(7, 6, 14, { at: [0, 0, -7], rot: [0.1, 0.05, 0.2], cut: 0.9, top: [0.8, 0.9] }).box(6.5, 5.4, 9, { at: [2.5, 1.6, 9], rot: [-0.25, 0.4, -0.3], cut: 0.9 }).paint(RED, metal).box(7.3, 1.2, 14.2, { at: [0, 0.4, -7], rot: [0.1, 0.05, 0.2], cut: 0.2 }).paint(DARK, metal).box(5, 4, 1, { at: [0.3, 0.2, 0.6], rot: [0.1, 0.05, 0.2], cut: 0.1 })
    k.paint(STEEL, metal); for (let i = 0; i < 5; i++) k.tube([[i - 2, 1, 0], [i * 1.4 - 2, 2 - i * 0.6, 2.4], [i * 0.8 - 1, 1.5, 4.6]], 0.14, 5); k.paint(TEAL, metal).box(9, 0.4, 4, { at: [-6, 0, -5], rot: [0.2, 0.3, 0.5], cut: 0.12 }).paint(DARK, metal).cyl(1.4, 1.7, 3, 10, { at: [3.4, 1.6, 14], rot: [1.3, 0.4, 0] })
  },
  freighter(k) {
    k.paint(TEAL, metal).box(6, 5, 7, { at: [0, 1, -11], cut: 1, top: [0.7, 0.8] }).paint(0xffd890, { glow: 0.8 }).box(4.4, 1, 0.4, { at: [0, 2.2, -14.5], cut: 0.2 }).paint(DARK, metal).box(2.4, 2, 24, { at: [0, 0, 0], cut: 0.3 })
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.paint([YELLOW, RED, PALE][(i + (s > 0 ? 1 : 0)) % 3], metal).box(4, 4, 5.4, { at: [s * 3.4, 0, -4 + i * 6], cut: 0.25 })
    k.paint(STEEL, metal); for (const x of [-2.4, 2.4]) k.cyl(1.5, 1.9, 4, 12, { at: [x, 0.4, 15], rot: [1.57, 0, 0] })
  },
}
export function buildSpace(id: string): THREE.BufferGeometry { const k = new Kit(); MAKE[id](k); return k.done() }
