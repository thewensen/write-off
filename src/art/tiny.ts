import type * as THREE from 'three'
import { Kit, type Mark } from './kit'

/** The smallest parts of a gun: modelled once, drawn many times in one go. Each lies on a surface at z = 0 and sticks out along +z; x runs along the gun. Metres. */
export const TINY = ['screw', 'tooth', 'slot', 'rib', 'round', 'pin'] as const
type Tiny = (typeof TINY)[number]
const dark = { metal: 0.095, rough: 0.5 } as const
const MAKE: Record<Tiny, (k: Kit) => void> = {
  screw: (k) => k.paint(0xb9b3a4, { metal: 0.095, rough: 0.4 }).lathe([[0.0042, 0], [0.0038, 0.0014], [0.0026, 0.002]], 7, { rot: [1.571, 0, 0] }).paint(0x1a1717).box(0.0056, 0.001, 0.0006, { at: [0, 0, 0.0021], rot: [0, 0, 0.6], cut: 0 }),
  tooth: (k) => k.paint(0x34363a, dark).box(0.0052, 0.019, 0.0036, { at: [0, 0, 0.0018], cut: 0.0008 }),
  slot: (k) => k.paint(0x6d6a66, dark).box(0.0205, 0.0105, 0.0012, { at: [0, 0, 0.0004], cut: 0.0005 }).paint(0x0c0a0b, { rough: 1 }).box(0.0165, 0.0066, 0.0012, { at: [0, 0, 0.0009], cut: 0.0004 }),
  rib: (k) => k.paint(0x2a2829, { rough: 0.9 }).box(0.0042, 0.03, 0.003, { at: [0, 0, 0.0014], cut: 0.001 }),
  round: (k) => k.paint(0xa83224, { rough: 0.45 }).cyl(0.0072, 0.0072, 0.03, 8, { at: [0, 0.006, 0.006], cut: 0.001 }).paint(0xc89a40, dark).cyl(0.0079, 0.0079, 0.011, 8, { at: [0, -0.0135, 0.006], cut: 0.001 }),
  pin: (k) => k.paint(0x26272a, dark).lathe([[0.0034, 0], [0.0034, 0.0012], [0.0022, 0.0022]], 6, { rot: [1.571, 0, 0] }),
}
let made: THREE.BufferGeometry[] | null = null
export const tinies = () => (made ??= TINY.map((t) => { const k = new Kit('tiny-' + t); MAKE[t](k); return k.done() }))
/** For guns that many people carry at once: the same parts, welded on, so each gun stays one draw. */
export function weldOn(k: Kit) { const list: Mark[] = k.marks ?? []; k.marks = null; for (const o of list) k.frame(o.m, () => MAKE[o.kind as Tiny](k)) }

type P2 = [number, number]; type P3 = [number, number, number]
/** A plate seen from the side: corners as [along the gun, up], in a convex ring. */
export const side = (k: Kit, ring: P2[], thick: number, x = 0, cut = 0.004) => k.plate(ring.map(([z, y]): P2 => [-z, y]), thick, { at: [x, 0, 0], rot: [0, 1.5708, 0], cut })
/** A small part on both flanks, or on one. */
export const flank = (k: Kit, kind: Tiny, x: number, y: number, z: number, size = 1, only = 0) => { for (const s of only ? [only] : [-1, 1]) k.mark(kind, [s * x, y, z], [0, s * 1.5708, 0], size) }
/** A rail along the top (or the underside) with its teeth. */
export const rail = (k: Kit, y: number, from: number, to: number, up = 1) => { const n = Math.round(Math.abs(to - from) / 0.0098); for (let i = 0; i <= n; i++) k.mark('tooth', [0, y, from + ((to - from) * i) / n] as P3, [0, 1.5708, 0].map((v, j) => (j === 0 ? -1.5708 * up : j === 1 ? 0 : 1.5708)) as P3) }
/** Round a barrel: `n` in a ring at radius `r`, between two angles. */
export const round = (k: Kit, kind: Tiny, y: number, z: number, r: number, n: number, from: number, to: number, size = 1, x = 0) => { for (let i = 0; i < n; i++) k.group({ at: [x, y, z], rot: [0, 0, from + ((to - from) * i) / Math.max(1, n - 1)] }, () => k.mark(kind, [r, 0, 0], [0, 1.5708, 0], size)) }
