import type * as THREE from 'three'
import { smooth, v3, type V3 } from '../core/math'
import type { PlanetDef } from '../data/planets'
import { Clay } from './clay'
import { crown, grow, sprig, turn, type Tip } from './grow'
import type { Leaf } from './leaves'
import { Kit, type Tint } from './kit'

type Colors = PlanetDef['colors']
type P3 = [number, number, number]
export const mixHex = (a: number, b: number, k: number) => { const c = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k); return (c(16) << 16) | (c(8) << 8) | c(0) }
const stone = { skin: 'rock', rough: 0.9 } as const, bark = { skin: 'bark', rough: 0.9 } as const, metal = { metal: 0.2, rough: 0.55 } as const, wood = { skin: 'wood', rough: 0.85 } as const, bone = { skin: 'rock', rough: 0.7 } as const
const DARK = 0x3a3d42, STEEL = 0x686a68, RUST = 0x6d3820, YELLOW = 0x9c7026, RED = 0x752a1e, TEAL = 0x41544f, PALE = 0xa09274, WOOD = 0x664a32

/** Layers in the rock: a pale band, a dark one, and sand that has settled on everything flat. `many` bands per unit of height. */
const layers = (c: Colors, many: number): Tint => (q, n, col) => {
  const b = Math.sin(q.y * many + Math.sin(q.x * 2.1 + q.z * 1.7) * 0.5), hi = (x: number, k: number) => { col.r += ((((x >> 16) & 255) / 255) ** 2.2 - col.r) * k; col.g += ((((x >> 8) & 255) / 255) ** 2.2 - col.g) * k; col.b += (((x & 255) / 255) ** 2.2 - col.b) * k }
  if (b > 0.45) hi(c.high, 0.24); else if (b < -0.45) col.multiplyScalar(0.58)
  hi(c.mid, 0.62 * smooth(0.55, 0.85, n.y))
}
/** Grooves between the layers. */
const ledges = (many: number, deep: number) => (x: number, y: number, z: number) => { const t = y * many + Math.sin(x * 2.1 + z * 1.7) * 0.5, s = Math.abs(Math.sin(t / 2)); return (s < 0.35 ? -deep * (1 - s / 0.35) : 0) + Math.sin(Math.floor(t / 6.283) * 5.1) * deep * 0.7 }

/** A table mountain: one wide and one high either way, stretched to fit. */
export function buildMesa(c: Colors, n: number): THREE.BufferGeometry {
  const k = new Kit(`mesa-${n}`), clay = new Clay(0.066), a = n * 1.9
  const body = (x: number, z: number, r: number, top: number) => clay.add({ k: 0.08 }, [x, 0, z], 1.5, (X, y, Z) => {
    const t = Math.atan2(Z, X), w = 1 + 0.1 * Math.sin(t * 3 + a) + 0.07 * Math.sin(t * 7 + a * 2) + 0.035 * Math.sin(t * 13 + y * 3), side = r * w * (0.76 + 0.27 * smooth(-0.35, -1, y) + 0.07 * smooth(0.55, 0.75, y))
    return Math.max((Math.hypot(X, Z) - side) * 0.8, y - top, -y - 1)
  })
  body(0.05, 0, 0.94, 0.98); body(n ? -0.5 : 0.52, 0.3, 0.5, n ? 0.42 : 0.1); if (n) body(0.3, -0.5, 0.46, -0.15)
  return k.paint(c.rock, stone).clay(clay.fold(ledges(15, 0.03)), { tint: layers(c, 15) }).done()
}
/** A bridge nobody built: 2 wide, 2 high, 2 deep, stretched to fit. */
export function buildArch(c: Colors): THREE.BufferGeometry {
  const clay = new Clay(0.058), pts: P3[] = [[-0.8, -1, 0], [-0.78, -0.2, 0.05], [-0.62, 0.42, 0.02], [-0.2, 0.74, -0.04], [0.28, 0.78, 0.0], [0.66, 0.46, 0.05], [0.77, -0.2, 0], [0.76, -1, 0]]
  clay.limb(pts, [0.31, 0.22, 0.2, 0.16, 0.17, 0.2, 0.21, 0.33], { deep: 2.5, k: 0.1 }).ball([0.3, 0.9, 0], [0.34, 0.12, 0.4], { k: 0.08 }).ball([-0.78, 0.35, 0.1], [0.24, 0.3, 0.5], { k: 0.1 })
  return new Kit('arch').paint(c.rock, stone).clay(clay.fold(ledges(17, 0.026)), { tint: layers(c, 17) }).done()
}
/** Boulders one metre in radius, split along flat planes, with room to stand on top. */
export function buildBoulders(c: Colors): THREE.BufferGeometry[] {
  return [0, 1, 2].map((n) => {
    const k = new Kit(`boulder-${n}`), clay = new Clay(0.09).ball([0, -0.05, 0], [1.1, 1.12, 1.08]), r = (a: number) => { const s = Math.sin(a * 127.1 + n * 311.7) * 43758.5; return s - Math.floor(s) }
    if (n === 1) clay.ball([0.5, -0.35, 0.3], [0.72, 0.6, 0.7], { k: 0.05 })
    const cuts: P3[] = [[0, 1, 0.04]]; for (let i = 0; i < 9; i++) { const t = i * 2.4 + r(i), y = -0.35 + r(i + 20) * 0.95, h = Math.sqrt(1 - y * y); cuts.push([Math.cos(t) * h, y, Math.sin(t) * h]) }
    cuts.forEach(([x, y, z], i) => { const d = i ? 0.7 + r(i + 40) * 0.2 : 0.88; clay.add({ cut: true, k: 0.008 }, [x * (d + 0.9), y * (d + 0.9), z * (d + 0.9)], 1.35, (X, Y, Z) => -(X * x + Y * y + Z * z) - 0.9) })
    return k.paint(mixHex(c.rock, c.high, 0.08), stone).clay(clay.fold(n === 2 ? ledges(13, 0.045) : (x, y, z) => { const q = Math.abs(Math.sin(x * 2.2 + y * 1.5 + n * 2) + 0.5 * Math.sin(z * 3.7 - y * 2.2)); return q < 0.09 ? -0.06 * (1 - q / 0.09) : 0.015 * Math.sin(x * 9) * Math.sin(y * 8) * Math.sin(z * 9) }), { tint: layers(c, 9) }).done()
  })
}
/** Two metres of fallen trunk along x, half a metre thick or so. Real size: stretched only in length. */
export function buildLog(c: Colors, biome: number): THREE.BufferGeometry {
  const k = new Kit('log'), clay = new Clay(0.05).limb([[-1, 0.0, 0], [-0.3, 0.02, 0.03], [0.4, 0.0, -0.02], [1, 0.03, 0.02]], [0.31, 0.28, 0.26, 0.21], { k: 0.05 }).limb([[-0.2, 0.15, 0.1], [-0.12, 0.5, 0.25]], [0.1, 0.05], { k: 0.06 }).limb([[0.45, 0.05, -0.15], [0.55, 0.2, -0.45]], [0.08, 0.04], { k: 0.05 }).ball([-1.24, 0, 0], [0.2, 0.25, 0.25], { cut: true, k: 0.02 }).ball([1.22, 0.03, 0], [0.16, 0.22, 0.22], { cut: true, k: 0.02 })
    .fold((x, y, z) => Math.sin(Math.atan2(y, z) * 8 + x * 2.5) * 0.014)
  k.paint(biome ? 0x42303c : 0x4c382a, bark).clay(clay, { tint: (q, n, col) => { if (Math.abs(n.x) > 0.8 && Math.abs(q.x) > 0.8) col.setHex(biome ? 0x8a6c74 : 0x9a7a50).multiplyScalar(0.75 + 0.25 * Math.sin(Math.hypot(q.y, q.z) * 70)); else if (n.y > 0.5 && Math.sin(q.x * 5 + 1) > -0.2) col.lerp(col.clone().setHex(mixHex(c.leaf, 0x50502c, 0.4)), 0.6) } })
  return k.paint(biome ? 0x8a6a70 : 0x8a7048, { rough: 0.8 }).repeat(4, (i) => k.lathe([[0.02, 0], [0.11 - i * 0.012, 0.015], [0.085, 0.05], [0.001, 0.06]], 8, { at: [-0.5 + i * 0.16, 0.06 + (i % 2) * 0.09, 0.27], rot: [0.5, 0, 0] })).done()
}
/** A power pole in real size. y = 0 is its middle, the wires leave at the top, along z. */
export const WIRES: P3[] = [[-0.95, 3.25, 0], [0.95, 3.25, 0], [0, 3.78, 0]]
export function buildPole(): THREE.BufferGeometry {
  const k = new Kit('pole'); k.paint(0x4f3b2c, wood).tube([[0, -3.8, 0], [0.03, 0, 0], [0, 3.7, 0]], [0.17, 0.14, 0.11], 7).box(2.3, 0.16, 0.13, { at: [0, 3.05, 0.1], rot: [0, 0, 0.04], cut: 0.02 }).box(0.09, 1.0, 0.07, { at: [0.35, 2.75, 0.1], rot: [0, 0, -0.75], cut: 0.01 }).box(0.09, 1.0, 0.07, { at: [-0.35, 2.75, 0.1], rot: [0, 0, 0.75], cut: 0.01 })
  k.paint(0x5d7068, { rough: 0.3 }); for (const [x, y] of WIRES) k.lathe([[0.03, -0.16], [0.07, -0.12], [0.045, -0.08], [0.065, -0.05], [0.03, 0.02]], 7, { at: [x, y, x ? 0.1 : 0] })
  k.paint(STEEL, metal).cyl(0.26, 0.26, 0.7, 10, { at: [0.3, 1.9, 0.06], cut: 0.05 }).paint(DARK, metal).repeat(3, (i) => k.box(0.03, 0.5, 0.05, { at: [0.3 + Math.cos(i - 1) * 0.27, 1.9, 0.06 + Math.sin(i - 1) * 0.27] })).tube([[0.3, 2.25, 0.06], [0.5, 2.6, 0.06], [0.95, 3.1, 0.1]], 0.02, 4)
  return k.paint(YELLOW).box(0.34, 0.34, 0.03, { at: [0, -1.4, -0.17], rot: [0, 0, 0.785], cut: 0.005 }).paint(0x1d1a1e).box(0.05, 0.2, 0.02, { at: [0, -1.38, -0.19], rot: [0, 0, 0.3], cut: 0.004 }).done()
}
/** Part of something that used to fly: real size, 4.2 wide, 2.5 high, 6.8 long. */
export function buildHulk(c: Colors): THREE.BufferGeometry {
  const k = new Kit('hulk'), paint = RUST, ring = (z: number, r: number): [number, number, number, number, number] => [z, r, r * 0.66, 0, 0]
  k.group({ rot: [1.5708, 0, 0.12], at: [0, 0.1, 0] }, () => {
    k.paint(PALE, metal).loft([ring(-3.3, 1.5), ring(-3.1, 1.95), ring(-1.2, 2.1), ring(-1.15, 2.02), ring(0.7, 2.02), ring(0.75, 2.1), ring(1.9, 1.9), ring(2.7, 1.45), ring(3.1, 0.9)], 14, { square: 2.6 })
    k.paint(paint, metal).loft([ring(-1.0, 2.07), ring(-0.95, 2.1), ring(0.5, 2.1), ring(0.55, 2.07)], 14, { square: 2.6 })
  })
  k.paint(0x14202a, { rough: 0.2 }).box(1.9, 0.5, 0.9, { at: [0.12, 0.98, -2.1], rot: [0.42, 0, 0.1], cut: 0.1 }).paint(DARK, metal).box(0.1, 0.56, 1.0, { at: [0.12, 1.0, -2.1], rot: [0.42, 0, 0.1], cut: 0.02 })
  k.paint(0x1a1618); for (let i = 0; i < 3; i++) k.box(0.1, 0.4, 0.62, { at: [2.0, 0.42, -0.9 + i * 1.0], rot: [0, 0, 0.2], cut: 0.06 }).box(0.1, 0.4, 0.62, { at: [-2.0, 0.28, -0.9 + i * 1.0], rot: [0, 0, 0.0], cut: 0.06 })
  k.paint(paint, metal).plate([[0, -0.9], [2.6, -0.1], [2.5, 0.5], [0, 1.0]], 0.16, { at: [1.5, 1.0, 0.9], rot: [1.45, 0.5, 0], cut: 0.03 }).paint(YELLOW, metal).plate([[0, 0], [1.3, 0], [0.9, 1.9], [0.45, 1.9]], 0.14, { at: [-0.1, 0.9, 3.2], rot: [0, 1.5, 0.15], cut: 0.03 })
  k.paint(DARK, metal).cyl(0.75, 0.6, 1.4, 12, { at: [-1.9, -0.1, 2.3], rot: [1.5, 0.2, 0], cut: 0.08 }).paint(0x15131a).cyl(0.5, 0.5, 0.1, 12, { at: [-1.76, -0.05, 3.03], rot: [1.5, 0.2, 0] }).paint(STEEL, metal).repeat(5, (i) => k.plate([[-0.2, 0], [0.25, 0.05], [0.1, 0.6 + k.r() * 0.5]], 0.05, { at: [-1.1 + i * 0.55, -0.2 + k.r() * 0.7, 3.1], rot: [0.5 + k.r() * 0.6, 0, (k.r() - 0.5) * 2] }))
  k.paint(RED, metal).tube([[0.5, 0.4, 3.1], [0.7, -0.2, 3.7], [0.5, -0.9, 3.9]], 0.05, 5).paint(YELLOW, metal).tube([[-0.3, 0.5, 3.1], [-0.5, 0.0, 3.6], [-0.2, -0.9, 4.1]], 0.05, 5)
  return k.paint(c.mid, { skin: 'sand', rough: 0.95 }).ball(2.9, 0.5, 2.1, { at: [0.6, -0.95, -1.8], detail: 2, rough: 0.05 }).ball(2.2, 0.42, 1.9, { at: [-1.4, -0.95, 1.4], detail: 2, rough: 0.05 }).done()
}
/** What is left of something very large, lying along z. y = 0 is the ground. */
export function buildBones(): THREE.BufferGeometry {
  const clay = new Clay(0.085), both = true
  for (let i = 0; i < 6; i++) { const z = -2 + i * 1.15, s = 1 - Math.abs(i - 1.8) * 0.13, w = 2.5 * s, h = 3.5 * s; if (i === 3) { clay.limb([[0.2, 0.25, z], [w * 0.8, h * 0.25, z + 0.1], [w, h * 0.5, z + 0.15]], [0.2, 0.18, 0.1], { k: 0.1 }); clay.limb([[-0.2, 0.25, z], [-w * 0.8, h * 0.25, z + 0.1], [-w, h * 0.7, z], [-w * 0.5, h, z]], [0.2, 0.17, 0.13, 0.05], { k: 0.1 }) } else clay.limb([[0.2, 0.2, z], [w * 0.75, h * 0.2, z + 0.05], [w, h * 0.6, z + 0.12], [w * 0.55, h * 0.98, z + 0.22]], [0.2, 0.17, 0.14, 0.05], { k: 0.1, both }) }
  for (let i = 0; i < 11; i++) { const z = -2.5 + i * 0.72; clay.ball([0, 0.12, z], [0.34 - i * 0.012, 0.3, 0.27], { k: 0.05 }); if (i < 8) clay.limb([[0, 0.3, z], [0, 0.72 - i * 0.04, z + 0.12]], [0.13, 0.06], { k: 0.06 }) }
  // Skull, with a mouth you could park in
  clay.ball([0, 0.7, -4.3], [0.85, 0.72, 1.0], { k: 0.1 }).limb([[0, 0.5, -4.8], [0, 0.32, -6.2]], [0.62, 0.34], { k: 0.2, wide: 1.1 }).ball([0.5, 0.92, -4.75], [0.3, 0.27, 0.34], { cut: true, k: 0.06, both }).ball([0.16, 0.66, -6.35], [0.1, 0.1, 0.2], { cut: true, k: 0.04, both }).limb([[0.55, 1.2, -4.0], [1.15, 1.75, -3.7], [1.3, 2.3, -4.1]], [0.22, 0.15, 0.05], { k: 0.1, both })
  clay.ball([0, 0.05, -5.8], [0.5, 0.3, 1.0], { cut: true, k: 0.05 }); for (let i = 0; i < 4; i++) clay.limb([[0.4 - i * 0.03, 0.42, -5.2 - i * 0.28], [0.42 - i * 0.03, 0.02, -5.25 - i * 0.28]], [0.09, 0.03], { k: 0.03, both })
  return new Kit('bones').paint(0xbfae8e, bone).clay(clay, { tint: (q, n, col) => { const k = smooth(1.0, 0.0, q.y) * 0.45 + (n.y > 0.7 ? 0 : 0.06); col.r *= 1 - k * 0.3; col.g *= 1 - k * 0.5; col.b *= 1 - k * 0.7 } }).done()
}

/** Things that fell off the back of something. y = 0 is the ground. They stop nobody, so they are low. */
export function buildJunk(c: Colors): THREE.BufferGeometry[] {
  const tyre = (k: Kit, at: P3, rot: P3, s = 1) => { k.paint(0x2c282b, { rough: 0.9 }).lathe([[0.2 * s, -0.1 * s], [0.36 * s, -0.12 * s], [0.42 * s, -0.06 * s], [0.42 * s, 0.06 * s], [0.36 * s, 0.12 * s], [0.2 * s, 0.1 * s], [0.2 * s, -0.1 * s]], 13, { at, rot }) }
  const drum = (k: Kit, color: number, at: P3, rot: P3 = [0, 0, 0]) => k.group({ at, rot }, () => { k.paint(color, metal).lathe([[0.28, 0], [0.3, 0.02], [0.285, 0.05], [0.285, 0.28], [0.3, 0.3], [0.285, 0.32], [0.285, 0.56], [0.3, 0.58], [0.285, 0.6], [0.285, 0.84], [0.3, 0.87], [0.27, 0.88], [0.26, 0.85]], 13).paint(DARK, metal).cyl(0.05, 0.05, 0.03, 7, { at: [0.14, 0.86, 0] }) })
  return [
    (k: Kit) => { tyre(k, [0, 0.11, 0], [0.05, 0, 0]); tyre(k, [0.06, 0.33, 0.04], [-0.06, 0.4, 0.04]); tyre(k, [0.72, 0.3, 0.2], [1.2, 0.5, 0]) },
    (k: Kit) => { drum(k, RED, [0, -0.02, 0], [0.06, 0, 0.04]); drum(k, TEAL, [0.66, -0.03, 0.14]); drum(k, YELLOW, [-0.35, 0.26, 0.75], [1.57, 0.5, 0]); k.paint(0x231a20, { rough: 0.15 }).ball(0.55, 0.012, 0.42, { at: [-0.5, 0.03, 1.3], detail: 2 }) },
    (k: Kit) => { k.group({ at: [0, 0.62, 0], rot: [1.5, 0, 0.2] }, () => { k.paint(WOOD, wood).cyl(0.72, 0.72, 0.08, 16, { at: [0, 0.34, 0] }).cyl(0.72, 0.72, 0.08, 16, { at: [0, -0.34, 0] }).paint(DARK, { rough: 0.7 }); for (let i = 0; i < 5; i++) k.cyl(0.42, 0.42, 0.115, 14, { at: [0, -0.25 + i * 0.125, 0], cut: 0.03 }); k.paint(DARK, metal).cyl(0.1, 0.1, 0.9, 8) }) }, // a cable drum
    (k: Kit) => { k.paint(WOOD, wood); for (const y of [0.08, 0.28]) { for (let i = 0; i < 5; i++) k.box(0.18, 0.035, 1.1, { at: [-0.46 + i * 0.23, y + 0.06, 0], rot: [0, (k.r() - 0.5) * 0.06, 0], cut: 0.008 }); for (const z of [-0.45, 0, 0.45]) k.box(1.12, 0.09, 0.1, { at: [0, y, z], cut: 0.01 }) } k.paint(0x7d6c4e, { skin: 'cloth', rough: 0.9 }).box(0.5, 0.16, 0.36, { at: [0.15, 0.44, 0.1], rot: [0, 0.4, 0], cut: 0.06 }).box(0.5, 0.15, 0.34, { at: [-0.2, 0.44, -0.3], rot: [0, -0.3, 0.05], cut: 0.06 }) }, // pallets and sacks
    (k: Kit) => { k.paint(0x4f3b2c, wood).tube([[0, -0.2, 0], [0.06, 1.15, 0.02]], 0.055, 6).paint(PALE, wood).plate([[-0.6, -0.16], [0.45, -0.16], [0.68, 0], [0.45, 0.16], [-0.6, 0.16]], 0.05, { at: [0.1, 1.02, -0.07], rot: [0, 0, 0.09] }).paint(RED, wood).plate([[-0.62, 0], [-0.4, -0.13], [0.4, -0.13], [0.4, 0.13], [-0.4, 0.13]], 0.05, { at: [-0.02, 0.66, -0.07], rot: [0, 0, -0.07] }).paint(0x2a2226).box(0.7, 0.05, 0.02, { at: [0.05, 1.03, -0.1], rot: [0, 0, 0.09], cut: 0.004 }).box(0.5, 0.045, 0.02, { at: [0.0, 0.66, -0.1], rot: [0, 0, -0.07], cut: 0.004 }).paint(c.rock, stone).ball(0.25, 0.17, 0.22, { at: [0.1, 0.05, 0.1], detail: 1, rough: 0.1, soft: false }).ball(0.16, 0.12, 0.17, { at: [-0.18, 0.04, -0.05], detail: 1, rough: 0.1, soft: false }) }, // a signpost
    (k: Kit) => { k.paint(STEEL, metal).plate([[-0.7, -0.4], [0.6, -0.5], [0.75, 0.3], [0.1, 0.55], [-0.6, 0.4]], 0.05, { at: [0, 0.14, 0], rot: [-1.35, 0, 0.2] }).paint(RUST, metal).tube([[-0.5, 0.05, 0.5], [0.2, 0.3, 0.2], [0.8, 0.02, -0.3]], 0.05, 6).lathe([[0.1, -0.04], [0.19, -0.04], [0.19, 0.04], [0.1, 0.04], [0.1, -0.04]], 10, { at: [0.5, 0.1, 0.45], rot: [0.3, 0, 0.2] }).paint(YELLOW, metal).box(0.5, 0.3, 0.36, { at: [-0.5, 0.12, -0.45], rot: [0.1, 0.5, 0.15], cut: 0.04 }).paint(DARK, metal).tube([[-0.3, 0.2, -0.4], [0.1, 0.1, -0.5], [0.4, 0.03, -0.2]], 0.018, 4) },
  ].map((make, i) => { const k = new Kit('junk' + i); make(k); return k.done() })
}

/** Small plants and stones round your feet. They stop nobody. */
export const PLANTS = ['tuft', 'stones', 'bush', 'tall', 'shrub', 'flower', 'twigs', 'reed'] as const
export type Plant = (typeof PLANTS)[number]
export function buildPlants(c: Colors, biome: number): THREE.BufferGeometry[] {
  const dry = biome ? 0x6e3436 : 0x8c713c, pale = mixHex(dry, 0xc8b488, 0.35), green = biome ? 0x4a4250 : 0x5e5a36
  const stem = biome ? 0x4a3038 : 0x5a4630
  /**
   * A clump of grass. Blades start close together and lean out, the whole clump is combed one way, a few are bent over or dead. Dark at the root, where little light gets, and pale at the tip.
   * From far off three cards with a picture of grass on them do the same.
   */
  const grass = (k: Kit, n: number, h: number, wide: number, lean: number, w: number, a: number, b: number, card: 'tuft' | 'tall' = 'tuft') => {
    const comb = k.r() * 6.28, cx = Math.cos(comb), cz = Math.sin(comb), up = (p: V3) => v3(p.x * 0.8, 1, p.z * 0.8).normalize()
    if (Kit.far) { for (let i = 0; i < 3; i++) { const t = i * 1.047 + k.r() * 0.4; k.paint(i ? a : b).card(card, [v3(cx * 0.03, -0.04, cz * 0.03), v3(cx * h * lean * 0.3, h * 1.05, cz * h * lean * 0.3)], [wide * 2 + h * 0.75, wide * 2 + h * 0.75], v3(Math.cos(t), 0, Math.sin(t)), { light: up, deep: [0.3, 1], give: [0, 1], tone: [0.6, 1.25] }) } return }
    for (let i = 0; i < n; i++) {
      const t = i * 2.4 + k.r(), d = Math.sqrt((i + 0.5) / n), H = h * (0.45 + k.r() * 0.65) * (1.1 - d * 0.3), out = lean * (0.25 + d * 0.9) * (0.6 + k.r() * 0.8), fall = k.r() < 0.16 ? 0.6 : 0.12 + out * 0.3
      const dx = Math.cos(t) * out + cx * lean * 0.45, dz = Math.sin(t) * out + cz * lean * 0.45, x = Math.cos(t) * d * wide, z = Math.sin(t) * d * wide, pts = [0, 0.4, 0.75, 1].map((q) => v3(x + dx * H * q * q, -0.05 + H * q * (1 - fall * q * q), z + dz * H * q * q)), side = t + 1.57 + (k.r() - 0.5) * 1.4, W = w * (0.7 + k.r() * 0.6)
      k.paint(k.r() < 0.35 ? b : a).card('blade', pts, [W * 0.8, W, W * 0.62, 0], v3(Math.cos(side - 1.57), 0.25, Math.sin(side - 1.57)), { light: up, deep: [0.2, 1], give: [0, 0.8], tone: [0.45, 1.3], through: 0.5 })
    }
  }
  /** A bush: wood from the ground up with sprigs on it. */
  const bush = (k: Kit, seed: string, kind: Leaf, leaf: number, size: number, cards: number, way: V3, dense: number) => {
    const far = Kit.far, body = crown(v3(0, size * 0.42, 0), v3(size * 0.75, size * 0.55, size * 0.75)), stems = 4, tips: Tip[] = []
    for (let i = 0; i < stems; i++) { const a = i * 1.571 + 0.4; tips.push(...grow(k.paint(stem, bark), v3(Math.cos(a) * 0.03, -0.05, Math.sin(a) * 0.03), v3(Math.cos(a) * way.x, way.y, Math.sin(a) * way.x), 0.012 * size, { seed: seed + i, long: [size * 0.42, size * 0.28, size * 0.16], fork: [2, 2], spread: [0.5, 0.6], crooked: 0.7, steer: (_p, d) => { d.y += 0.06 } }, 1, far ? (i % 2 ? -1 : 0) : 2, far ? 3 : 4)) }
    tips.forEach((t, i) => { if (far ? i % 4 : (i * 7) % 10 >= dense * 10) return; for (let j = 0; j < (far ? 1 : cards); j++) { const s = size * (0.15 + t.r() * 0.09) * (far ? 2.3 : 1); sprig(k.paint(i % 4 ? leaf : mixHex(leaf, 0xa08a50, 0.4)), kind, t.at, turn(t.way, t.r() * 6.28, 0.3 + t.r() * 0.8), s, s, t.r, { body, far, flat: 0.3, droop: 0.1 }) } })
  }
  const MAKE: Record<Plant, (k: Kit) => void> = {
    tuft: (k) => { // one clump, and its young scattered round it
      grass(k, 34, 0.46, 0.15, 0.75, 0.011, dry, pale)
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + k.r(), d = 0.28 + k.r() * 0.3; if (!Kit.far || i < 2) k.group({ at: [Math.cos(a) * d, 0, Math.sin(a) * d] }, () => grass(k, 7, 0.2 + k.r() * 0.14, 0.07, 0.8, 0.009, i % 2 ? dry : pale, pale)) }
    },
    tall: (k) => { grass(k, 42, 0.95, 0.17, 0.5, 0.012, dry, pale, 'tall'); if (!Kit.far) for (let i = 0; i < 7; i++) { const a = i * 2.4, o = 0.1 + k.r() * 0.2, h = 0.85 + k.r() * 0.3, x = Math.cos(a), z = Math.sin(a), at = v3(x * (0.06 + o * 0.7), h * 0.72, z * (0.06 + o * 0.7)); k.paint(pale).card('blade', [v3(x * 0.05, -0.04, z * 0.05), v3(x * (0.05 + o * 0.3), h * 0.4, z * (0.05 + o * 0.3)), at], [0.007, 0.006, 0.005], v3(z, 0, x), { deep: [0.3, 1], give: [0, 0.6] }).paint(mixHex(pale, 0xe0d0a8, 0.4)).card('plume', [at, v3(at.x + x * o * 0.35, h * 0.9, at.z + z * o * 0.35), v3(at.x + x * o, h * 1.02, at.z + z * o)], [0.2, 0.2, 0.2], v3(Math.cos(a * 3), 0.1, Math.sin(a * 3)), { deep: [0.8, 1], give: [0.6, 1] }) } },
    reed: (k) => {
      grass(k, 30, 1.35, 0.16, 0.26, 0.02, green, mixHex(green, 0xa09058, 0.4), 'tall')
      const plumes = Kit.far ? 2 : 6; for (let i = 0; i < plumes; i++) { const a = i * 2.4 + 0.5, h = 1.25 + k.r() * 0.45, x = Math.cos(a) * 0.13, z = Math.sin(a) * 0.13; if (!Kit.far) k.paint(green).card('blade', [v3(x * 0.7, -0.05, z * 0.7), v3(x, h * 0.5, z), v3(x * 1.3, h, z * 1.3)], [0.014, 0.011, 0.008], v3(z, 0, x), { deep: [0.3, 1], give: [0, 0.6] }); k.paint(biome ? 0x9a6a68 : 0xa08c68).card('plume', [v3(x * 1.25, h * 0.9, z * 1.25), v3(x * 1.5, h * 1.12, z * 1.5), v3(x * 2.3, h * 1.28, z * 2.3)], [0.34, 0.34, 0.34], v3(Math.cos(a * 2), 0, Math.sin(a * 2)), { deep: [0.8, 1], give: [0.6, 1] }) }
    },
    stones: (k) => { for (let i = 0; i < 7; i++) { const a = i * 1.4 + k.r(), d = 0.12 + k.r() * 0.55, r = 0.05 + k.r() ** 2 * 0.2; if (Kit.far && r < 0.09) continue; k.paint(i % 2 ? c.rock : mixHex(c.rock, c.high, 0.4), stone).ball(r, r * 0.7, r * 0.9, { at: [Math.cos(a) * d, r * 0.3, Math.sin(a) * d], detail: i ? 0 : 1, rough: 0.12, soft: false }) } },
    bush: (k) => { // a rosette of thick, pointed leaves: new ones stand up in the middle, old ones lie on the ground
      const n = Kit.far ? 13 : 30, leaf = biome ? 0x6a3a44 : 0x64704e, edge = biome ? 0x8a5a50 : 0x8a8a5c
      for (let i = 0; i < n; i++) { const a = i * 2.4, old = i / n, L = 0.5 * (0.6 + old * 0.5) * (0.85 + k.r() * 0.3), up = 1.45 - old * 1.35, pts = [v3()], p = v3(0, 0.02, 0), m = Kit.far ? 2 : 4, W = 0.085 * (Kit.far ? 1.5 : 1); for (let j = 1; j <= m; j++) { const e = up - (j / m) * 0.35; p.add(v3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(L / m)); pts.push(p.clone()) }
        k.paint(old > 0.88 ? dry : i % 3 ? leaf : mixHex(leaf, edge, 0.4)).card('blade', pts, Kit.far ? [W * 0.8, W, 0] : [W * 0.7, W, W * 0.85, W * 0.5, 0], v3(0, 1, 0), { deep: [0.25, 1], give: [0, 0.15], tone: [0.7, 1.15], through: 0.15 }) }
    },
    shrub: (k) => bush(k, 'shrub' + biome, 'sprig', mixHex(biome ? 0x5a2c30 : 0x5c6038, c.leaf, 0.35), 1, 4, v3(0.75, 1, 0), 0.9),
    flower: (k) => { // a low thorn bush gone to seed
      bush(k, 'flower' + biome, 'feather', mixHex(dry, green, 0.45), 0.62, 3, v3(1, 0.8, 0), 0.8)
      if (!Kit.far) for (let i = 0; i < 6; i++) { const a = i * 2.4, h = 0.42 + k.r() * 0.22, x = Math.cos(a) * 0.16, z = Math.sin(a) * 0.16; k.paint(stem).card('blade', [v3(x * 0.3, -0.03, z * 0.3), v3(x, h, z)], [0.008, 0.005], v3(z, 0, x), { give: [0, 0.5] }).paint(biome ? 0x8a3a3c : 0xa8683a).card('plume', [v3(x, h * 0.9, z), v3(x * 1.3, h * 1.3, z * 1.3)], [0.17, 0.17], v3(Math.cos(a * 2), 0, Math.sin(a * 2)), { deep: [0.8, 1], give: [0.5, 1] }) }
    },
    twigs: (k) => { const col = biome ? 0x6a5660 : 0x7c6a54, far = Kit.far; for (let i = 0; i < (far ? 2 : 3); i++) grow(k.paint(col, bark), v3(-0.45 + i * 0.2, 0.03, (i - 1) * 0.28), v3(1, 0.06, (i - 1) * 0.5), 0.02 - i * 0.003, { seed: 'twigs' + i, long: [0.6, 0.3, 0.16], fork: [2, 2], spread: [0.5, 0.6], crooked: 0.5, steer: (p, d) => { d.y += (0.07 - p.y) * 1.5 } }, 1, far ? 0 : 2, far ? 3 : 6) },
  }
  return PLANTS.map((n) => { const k = new Kit(`${n}-${biome}`); MAKE[n](k); return k.done() })
}
