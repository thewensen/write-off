import * as THREE from 'three'
import { v3 } from '../core/math'
import type { Prop } from '../world/planet'
import { Kit, type Mark } from './kit'

/**
 * Small parts that are the same everywhere: each is modelled once and drawn many times in one go, so a wall can have all its bolts.
 * Every part sits on a surface at z = 0 and sticks out along +z. Bolts put themselves on metal sheets and beams (Kit.box); the rest is placed below.
 */
export const TRIM = ['bolt', 'patch', 'vent', 'fuse', 'block', 'chip', 'shell', 'shingle', 'pipe', 'lamp', 'brace'] as const
export type Trim = (typeof TRIM)[number]
const DARK = 0x34322f, STEEL = 0x7d7c74, metal = { metal: 0.25, rough: 0.5 } as const, rock = { skin: 'rock', rough: 0.9 } as const
export function buildTrim(stone: number): THREE.BufferGeometry[] {
  const make: Record<Trim, (k: Kit) => void> = {
    bolt: (k) => k.paint(0xa39c8c, { metal: 0.1, rough: 0.5 }).lathe([[0.05, 0], [0.046, 0.022], [0.026, 0.034]], 6, { rot: [1.571, 0, 0] }),
    patch: (k) => { k.paint(0x8f8a7c, metal).box(0.62, 0.44, 0.04, { at: [0, 0, 0.015], cut: 0.012 }).paint(DARK, metal); for (const x of [-1, 1]) for (const y of [-1, 1]) k.lathe([[0.034, 0], [0.022, 0.02]], 5, { at: [x * 0.25, y * 0.16, 0.034], rot: [1.571, 0, 0] }) },
    vent: (k) => { k.paint(0x121012).box(0.46, 0.32, 0.03, { at: [0, 0, 0.01], cut: 0 }).paint(DARK, metal); for (const s of [-1, 1]) k.box(0.52, 0.04, 0.07, { at: [0, s * 0.17, 0.03], cut: 0.01 }).box(0.04, 0.36, 0.07, { at: [s * 0.24, 0, 0.03], cut: 0.01 }); k.paint(STEEL, metal).repeat(4, (i) => k.box(0.44, 0.05, 0.012, { at: [0, -0.11 + i * 0.073, 0.035], rot: [0.6, 0, 0], cut: 0 })) },
    fuse: (k) => { k.paint(0x6c6f62, metal).box(0.26, 0.36, 0.12, { at: [0, 0, 0.06], cut: 0.015 }).paint(DARK, metal).box(0.03, 0.1, 0.03, { at: [0.08, 0, 0.13], cut: 0 }).tube([[-0.06, -0.17, 0.06], [-0.06, -0.95, 0.05]], 0.022, 5).tube([[0.05, 0.17, 0.06], [0.05, 0.5, 0.05]], 0.022, 5).paint(0xffa030, { glow: 1.3 }).box(0.04, 0.04, 0.02, { at: [-0.07, 0.11, 0.125], cut: 0 }) },
    block: (k) => k.paint(0x7a7164, rock).box(0.46, 0.32, 0.26, { at: [0, 0, 0.03], cut: 0.045 }),
    chip: (k) => k.paint(stone, rock).ball(0.2, 0.17, 0.14, { at: [0, 0, 0.07], detail: 1, rough: 0.22, soft: false }),
    shingle: (k) => k.paint(0x6b3a26, metal).box(0.34, 0.42, 0.03, { at: [0, -0.17, 0.02], cut: 0.01 }).paint(0xa39c8c, metal).lathe([[0.026, 0], [0.016, 0.018]], 5, { at: [0, -0.03, 0.035], rot: [1.571, 0, 0] }),
    pipe: (k) => k.paint(0x8a5a34, metal).tube([[-0.5, 0, 0.1], [0.5, 0, 0.1]], 0.045, 6).paint(DARK, metal).box(0.07, 0.17, 0.15, { at: [0, 0, 0.075], cut: 0.012 }).lathe([[0.062, -0.04], [0.062, 0.04]], 6, { at: [0.48, 0, 0.1], rot: [0, 0, 1.571] }),
    lamp: (k) => { k.paint(DARK, metal).box(0.16, 0.2, 0.06, { at: [0, 0, 0.03], cut: 0.015 }).tube([[0, 0.04, 0.04], [0, 0.1, 0.16], [0, 0.04, 0.24]], 0.02, 5).lathe([[0.13, 0], [0.05, 0.09]], 7, { at: [0, -0.04, 0.24] }).paint(0xffc870, { glow: 1.5 }).ball(0.07, 0.08, 0.07, { at: [0, -0.07, 0.24], detail: 0 }) },
    brace: (k) => { k.paint(DARK, metal).box(0.5, 0.12, 0.04, { at: [0.2, 0, 0.015], cut: 0.012 }).box(0.12, 0.5, 0.04, { at: [0, -0.19, 0.02], cut: 0.012 }).paint(0xa39c8c, metal); for (const [x, y] of [[0, 0], [0.36, 0], [0, -0.36]]) k.lathe([[0.034, 0], [0.022, 0.02]], 5, { at: [x, y, 0.038], rot: [1.571, 0, 0] }) },
    shell: (k) => k.paint(0xa97c34, { metal: 0.5, rough: 0.35 }).lathe([[0.013, -0.035], [0.013, 0.025], [0.008, 0.035]], 5, { at: [0, 0, 0.014] }),
  }
  return TRIM.map((t) => { const k = new Kit('trim-' + t); make[t](k); return k.done() })
}

/** What belongs on one building. Its dice depend only on the building, so it looks the same every time. */
export function trim(k: Kit, p: Prop) {
  const { x, y, z } = p.half; let n = p.tint * 977 + x * 31 + z * 7
  const r = () => { const s = Math.sin((n += 1.37) * 127.1) * 43758.5; return s - Math.floor(s) }
  /** Four walls: `make` gets half the length of the wall and how far out it is. Wall 0 is the front. */
  const walls = (make: (w: number, d: number, side: number) => void) => { for (let s = 0; s < 4; s++) k.group({ rot: [0, s * 1.5708, 0] }, () => make(s % 2 ? z : x, s % 2 ? x : z, s)) }
  const footing = (out: number, top: number, gap: [number, number] | null) => walls((w, d, s) => { for (let X = -w * out + 0.2; X < w * out; X += 0.48) { if (s === 0 && gap && X > gap[0] && X < gap[1]) continue; k.mark('block', [X + (r() - 0.5) * 0.04, top - 0.1 - r() * 0.03, d * out], [(r() - 0.5) * 0.1, (r() - 0.5) * 0.14, (r() - 0.5) * 0.06], 0.9 + r() * 0.16) } })
  if (p.kind === 'hut') {
    footing(1.04, -y + 0.45, [-x * 0.35 - 1.1, -x * 0.35 + 1.1])
    walls((w, d, s) => {
      const at = d * 0.97 + 0.045; k.mark('vent', [w * 0.72, y * 0.6, d * 0.96 + 0.01], [0, 0, 0]); if (w > 2.5) k.mark('vent', [-w * 0.7, y * 0.6, d * 0.96 + 0.01], [0, 0, 0])
      for (let i = 0; i < 2; i++) k.mark('patch', [(r() - 0.5) * w * 1.5, -y * (0.2 + r() * 0.45), at], [0, 0, (r() - 0.5) * 0.24], 0.8 + r() * 0.5)
      // Loose sheets along the eaves, a pipe round three sides, brackets in the corners, and a light on the walls without a door
      if (s === 0) for (let X = -w * 1.1; X < w * 1.1; X += 0.37) k.mark('shingle', [X, y + 0.24, d * 1.125 + 0.57], [0.16 + r() * 0.12, 0, (r() - 0.5) * 0.16], 0.92 + r() * 0.25); else for (let X = -w * 1.04; X < w * 1.05; X += 0.37) k.mark('shingle', [X, y + 0.17, d * 1.065], [0.1 + r() * 0.12, 0, (r() - 0.5) * 0.16], 0.92 + r() * 0.25)
      if (s) { for (let X = -w + 0.6; X < w - 0.4; X += 1) k.mark('pipe', [X, y * 0.42, at + 0.01], [0, 0, 0]); k.mark('lamp', [w * 0.05, y * 0.64, at], [0, 0, 0], 1.3) }
      for (const a of [-1, 1]) { k.mark('brace', [a * (w - 0.36), y * 0.78, at], [0, 0, a > 0 ? -1.5708 : 0], 1).mark('patch', [a * w * 0.8, -y * 0.72, at], [0, 0, 0], 0.7) }
      if (s === 0) k.mark('fuse', [-x * 0.35 + 0.98, -y + 1.75, at], [0, 0, 0]); else if (s === 2) k.mark('fuse', [-w * 0.75, -y + 1.6, at], [0, 0, 0], 1.15)
    })
  } else if (p.kind === 'tower') {
    footing(1.15, -y + 0.52, null)
    walls((w, d, s) => { for (let i = 0; i < 4; i++) k.mark('patch', [(r() - 0.5) * w * 1.1, -y + 1.4 + r() * y * 1.5, d * 0.9 + 0.055], [0.02, 0, (r() - 0.5) * 0.3], 0.9 + r() * 0.5); k.mark('lamp', [0, y * 0.5, d * 0.9 + 0.06], [0, 0, 0], 1.4); for (let Y = -y + 1; Y < y - 0.6; Y += 1) if (s === 2) k.mark('pipe', [-w * 0.55, Y, d * 1.02], [0, 0, 1.5708]); if (s === 1) k.mark('fuse', [0, -y + 1.8, d * 0.9 + 0.05], [0, 0, 0], 1.1) })
  } else if (p.kind === 'pad') {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const a of [-1, 1]) for (const b of [-1, 1]) k.mark('bolt', [(i - 1.5) * x * 0.5 + a * (x * 0.25 - 0.22), y * 0.95 + 0.005, (j - 1.5) * z * 0.5 + b * (z * 0.25 - 0.22)], [-1.5708, 0, 0], 1.7)
  } else if (p.kind === 'wall' && y < 2) {
    for (let i = 0; i < 14; i++) k.mark('shell', [(r() - 0.5) * x * 1.8, -y + 0.36, -z - 0.35 - r() * 0.9], [-1.5708, 0, r() * 6.28], 1.1) // somebody has been shooting from behind this
  } else if (p.kind === 'crate' && p.tint >= 0.55) {
    walls((w, d, s) => { if (s % 2) k.mark('vent', [w * 0.18, y * 0.55, d * 0.96 + 0.005], [0, 0, 0], 0.8); k.mark('patch', [-w * 0.54, -y * 0.45, d * 0.96 + 0.005], [0, 0, 0.05], 0.7) })
  } else if (p.kind === 'hull') for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.mark('patch', [s * x * 0.975, -y * (0.55 + r() * 0.25), (r() - 0.5) * z * 1.6], [0, s * 1.5708, (r() - 0.5) * 0.2], 1 + r() * 0.5)
}

/** Broken stone round the foot of something: how many pieces, and how far from the middle they lie. */
export const rubble = (p: Prop): [number, number] => p.kind === 'rock' ? [14, p.half.x * 0.95] : p.kind === 'stack' ? [16, Math.max(p.half.x, p.half.z)] : p.kind === 'mesa' ? [30, Math.max(p.half.x, p.half.z) * 0.95] : p.kind === 'hulk' ? [12, Math.max(p.half.x, p.half.z)] : p.kind === 'hut' || p.kind === 'tower' ? [14, Math.hypot(p.half.x, p.half.z) * 0.95] : [0, 0]
export const lay = (m: Mark, by: THREE.Matrix4) => { m.m.premultiply(by); return v3().setFromMatrixPosition(m.m) }
