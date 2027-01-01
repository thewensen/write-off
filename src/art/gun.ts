import type * as THREE from 'three'
import { scoped, type GunLook } from '../data/tuning'
import { Kit, type Mark } from './kit'
import { flank, rail, round, side } from './tiny'

const YELLOW = 0xe0a02c, PAPER = 0xf5ecd2, GLOVE = 0x6a5a4a, PAD = 0x3d322c, SLEEVE = 0x4a6676
// Under 0.1 no rust grows on it (surface.ts): on parts this small it would be all rust or none.
const metal = { metal: 0.095, rough: 0.34 } as const, leather = { skin: 'cloth', rough: 0.75 } as const
type P3 = [number, number, number]

/**
 * The Standard Issue: the pistol the company hands out, held together by its own warning labels.
 * Real size, in metres. It points along -z and the web of the right hand is at the origin.
 */
function buildPistol(L: GunLook): GunParts {
  const [YELLOW, STEEL, DARK, RED] = INK[L.maker]
  const f = new Kit('gun-frame'), s = new Kit('gun-slide'), m = new Kit('gun-mag'); for (const k of [f, s, m]) k.marks = []
  f.paint(YELLOW, { rough: 0.5 }).box(0.03, 0.024, 0.19, { at: [0, 0.021, -0.082], cut: 0.005 }).box(0.026, 0.018, 0.075, { at: [0, 0.004, -0.137], cut: 0.004 })
  f.paint(DARK, metal).box(0.029, 0.008, 0.06, { at: [0, -0.008, -0.137], cut: 0.002 }).repeat(5, (i) => f.box(0.031, 0.004, 0.005, { at: [0, -0.012, -0.115 - i * 0.011], cut: 0.001 }))
  f.tube([[0, 0.0, -0.1], [0, -0.024, -0.097], [0, -0.031, -0.078], [0, -0.028, -0.05], [0, -0.015, -0.04]], 0.0035, 6).box(0.006, 0.022, 0.006, { at: [0, -0.006, -0.066], rot: [0.35, 0, 0], cut: 0.002 }).box(0.034, 0.008, 0.024, { at: [0, 0.022, -0.05], cut: 0.002 })
  // Grip: turned from a table leg
  f.paint(0x8a5a36, { skin: 'wood', rough: 0.7 }).loft([[-0.1, 0.0165, 0.027, 0, 0.032], [-0.06, 0.0155, 0.024, 0, 0.02], [-0.02, 0.0165, 0.023, 0, 0.004], [0.012, 0.015, 0.026, 0, -0.004]], 14, { square: 3 })
  f.paint(DARK, metal).box(0.02, 0.008, 0.028, { at: [0, 0.024, 0.024], rot: [0.25, 0, 0], cut: 0.003 }).box(0.01, 0.022, 0.012, { at: [0, 0.044, 0.028], rot: [-0.5, 0, 0], cut: 0.003 }).box(0.036, 0.008, 0.056, { at: [0, -0.103, 0.033], cut: 0.003 })
  // Barrel
  f.cyl(0.0085, 0.0085, 0.05, 12, { at: [0, 0.048, -0.195], rot: [1.57, 0, 0] }).lathe([[0.01, 0], [0.0135, 0.003], [0.0135, 0.035], [0.012, 0.038], [0.0065, 0.038], [0.006, 0.02]], 12, { at: [0, 0.048, -0.205], rot: [-1.57, 0, 0] }).paint(0x0b090c).cyl(0.006, 0.006, 0.003, 10, { at: [0, 0.048, -0.236], rot: [1.57, 0, 0] })
  // Labels
  f.paint(PAPER, { rough: 0.95 }).box(0.0015, 0.016, 0.042, { at: [-0.0155, 0.02, -0.13], cut: 0.0004, rot: [0.05, 0, 0] }).paint(0x241c20).repeat(3, (i) => f.box(0.001, 0.0018, 0.032 - i * 0.007, { at: [-0.0163, 0.024 - i * 0.004, -0.13], cut: 0.0002, rot: [0.05, 0, 0] })).paint(RED).box(0.0015, 0.013, 0.022, { at: [0.0155, 0.02, -0.14], cut: 0.0004, rot: [-0.08, 0, 0] })

 // Side plates, a take-down lever, a thumb rest, and what holds it all together
  f.paint(STEEL, metal); for (const x of [-1, 1]) side(f, [[-0.035, 0.03], [-0.03, 0.012], [-0.088, 0.011], [-0.1, 0.02], [-0.095, 0.03]], 0.0024, x * 0.0158, 0.0007)
  f.paint(DARK, metal).box(0.004, 0.006, 0.026, { at: [-0.0185, 0.027, -0.1], rot: [0.12, 0, 0], cut: 0.0012 }).box(0.005, 0.005, 0.03, { at: [-0.018, 0.026, -0.012], rot: [-0.1, 0, 0], cut: 0.0015 })
  for (const x of [-1, 1]) side(f, [[-0.006, 0.0], [0.013, 0.002], [0.045, -0.086], [0.014, -0.088]], 0.004, x * 0.0165, 0.0012)
  flank(f, 'screw', 0.0184, -0.012, 0.008, 0.9); flank(f, 'screw', 0.0184, -0.075, 0.029, 0.9); flank(f, 'pin', 0.017, 0.016, -0.04); flank(f, 'pin', 0.017, 0.015, -0.083); flank(f, 'pin', 0.0131, 0.002, -0.165, 0.8)
  for (let i = 0; i < 5; i++) flank(f, 'rib', 0.0182, -0.028 - i * 0.0085, 0.013 + i * 0.0034, 0.42)
  s.paint(STEEL, metal).box(0.031, 0.034, 0.212, { cut: 0.006, top: [0.84, 1] })
  s.paint(DARK, metal).repeat(6, (i) => s.box(0.0325, 0.024, 0.0035, { at: [0, -0.001, 0.092 - i * 0.0075], cut: 0.001, rot: [0.18, 0, 0] })).box(0.014, 0.003, 0.18, { at: [0, 0.017, -0.004], cut: 0.001 })
  s.paint(0x15110f).box(0.01, 0.014, 0.042, { at: [0.0115, 0.008, -0.012], cut: 0.002 }).paint(0xc89a40, metal).box(0.008, 0.009, 0.03, { at: [0.0105, 0.007, -0.012], cut: 0.002 })
  s.paint(DARK, metal).box(0.0045, 0.011, 0.01, { at: [0, 0.0215, -0.098], cut: 0.001 }); for (const x of [-1, 1]) s.box(0.0065, 0.01, 0.011, { at: [x * 0.0072, 0.021, 0.095], cut: 0.0015 })
  s.paint(0xff7a30, { glow: 0.9 }).box(0.0026, 0.0026, 0.002, { at: [0, 0.0245, -0.0925], cut: 0.0005 }).paint(0x7ff0b0, { glow: 0.8 }); for (const x of [-1, 1]) s.box(0.0022, 0.0022, 0.002, { at: [x * 0.0072, 0.0235, 0.101], cut: 0.0004 })
  s.paint(PAPER, { skin: 'cloth', rough: 0.95 }).box(0.0325, 0.0355, 0.024, { at: [0, 0, -0.072], cut: 0.006, top: [0.84, 1] })

  for (let i = 0; i < 4; i++) flank(s, 'rib', 0.0148, 0.0, -0.045 - i * 0.0062 - 0.038, 0.62)
  for (let i = 0; i < 3; i++) flank(s, 'slot', 0.0146, 0.006, -0.032 + i * 0.017 - (i ? 0 : 0.002), 0.62, -1); flank(s, 'pin', 0.0152, -0.008, 0.055); s.paint(DARK, metal).box(0.033, 0.006, 0.2, { at: [0, -0.0145, -0.002], cut: 0.0015 })
  m.paint(DARK, metal).box(0.02, 0.095, 0.032, { rot: [-0.28, 0, 0], cut: 0.004 }).paint(YELLOW, metal).box(0.03, 0.01, 0.048, { at: [0, -0.052, 0.017], cut: 0.003 }).paint(0xd0a040, metal).cyl(0.0048, 0.0035, 0.024, 8, { at: [0, 0.05, -0.014], rot: [1.57, 0, 0] })

  if (L.barrel) f.paint(STEEL, metal).cyl(0.0125, 0.0125, L.barrel === 1 ? 0.1 : 0.05, 12, { at: [0, 0.048, L.barrel === 1 ? -0.28 : -0.255], rot: [1.57, 0, 0] })
  sight(s, L, 0.0195, -0.02); badge(f, L, 0.02, 0.03, -0.1)
  return { frame: f.done(), slide: s.done(), mag: m.done(), slideAt: [0, 0.05, -0.07], magAt: [0, -0.055, 0.012], left: [0, 0, 0], muzzle: [0, 0.048, L.barrel === 1 ? -0.34 : -0.27], long: false, marks: [f.marks!, s.marks!, m.marks!] }
}

/** Main colour, steel, dark and accent for each maker. 0 is company issue. */
const INK: [number, number, number, number][] = [
  [0xe0a02c, 0x737c84, 0x363b41, 0xb23a28],
  [0xc23a24, 0x4a4446, 0x241f22, 0xf08a24], // Tantrum: red, black and hot
  [0xe8e4d8, 0x8fb8b4, 0x3a5a5c, 0x2f9c94], // Second Opinion: surgery white and teal
  [0x4f7a44, 0xc09a48, 0x3c3a2c, 0xe8c35a], // Lowball: baize green and brass
  [0x6e3f24, 0xb8bcc0, 0x2c2622, 0x8a2f3a], // Hark & Daughters: walnut and silver
  [0xe79aa0, 0xf0e2cc, 0x7a5560, 0x6fb7a8], // Kindly: nursery pink and cream
]
export interface GunParts { frame: THREE.BufferGeometry; slide: THREE.BufferGeometry; mag: THREE.BufferGeometry; slideAt: P3; magAt: P3; left: P3; muzzle: P3; long: boolean; /** A piece of its own, so it can keep out of your eye while you aim. */ stock?: THREE.BufferGeometry; /** Small parts of the frame, the slide, the magazine and the stock, in that order. */ marks: Mark[][] }

function sight(k: Kit, L: GunLook, y: number, z: number) {
  const [main, steel, dark, hot] = INK[L.maker]
  if (L.sight === 1) k.paint(dark, metal).box(0.026, 0.008, 0.04, { at: [0, y + 0.004, z], cut: 0.002 }).tube([[-0.014, y + 0.006, z], [-0.016, y + 0.036, z], [0, y + 0.044, z], [0.016, y + 0.036, z], [0.014, y + 0.006, z]], 0.0028, 6).paint(hot, { glow: 1 }).ball(0.0022, 0.0022, 0.0022, { at: [0, y + 0.024, z], detail: 0 })
  if (L.sight === 2) k.paint(steel, metal).box(0.014, 0.016, 0.04, { at: [0, y + 0.007, z], cut: 0.002 }).lathe([[0.011, -0.05], [0.015, -0.05], [0.016, -0.03], [0.012, -0.015], [0.012, 0.03], [0.017, 0.045], [0.017, 0.062], [0.013, 0.062], [0.01, 0.03]], 12, { at: [0, y + 0.03, z], rot: [-1.57, 0, 0] }).paint(dark, metal).cyl(0.0075, 0.0075, 0.012, 9, { at: [0, y + 0.046, z], cut: 0.0015 }).cyl(0.0065, 0.0065, 0.012, 9, { at: [0.016, y + 0.03, z], rot: [0, 0, 1.57], cut: 0.0015 }).box(0.03, 0.006, 0.008, { at: [0, y + 0.018, z - 0.016], cut: 0.0015 }).box(0.03, 0.006, 0.008, { at: [0, y + 0.018, z + 0.016], cut: 0.0015 }).paint(0x3fa0a8, { rough: 0.1, glow: 0.15 }).cyl(0.0135, 0.0135, 0.002, 12, { at: [0, y + 0.03, z - 0.058], rot: [1.57, 0, 0] }).paint(main).lathe([[0.0125, -0.006], [0.0145, -0.004], [0.0145, 0.006], [0.0125, 0.008]], 12, { at: [0, y + 0.03, z], rot: [-1.57, 0, 0] })
}
/** The one thing you know a maker by. */
function badge(k: Kit, L: GunLook, x: number, y: number, z: number) {
  const [main, steel, , hot] = INK[L.maker]
  if (L.maker === 1) for (const s of [-1, 1]) k.paint(steel, metal).tube([[s * x, y, z + 0.07], [s * (x + 0.014), y + 0.004, z + 0.03], [s * (x + 0.014), y + 0.006, z - 0.05], [s * (x + 0.008), y + 0.03, z - 0.08]], 0.0065, 7).paint(hot, { glow: 0.7 }).cyl(0.0055, 0.0055, 0.004, 7, { at: [s * (x + 0.008), y + 0.032, z - 0.081], rot: [0.5, 0, 0] })
  if (L.maker === 2) k.paint(steel, metal).tube([[-x, y, z], [-x - 0.016, y + 0.02, z]], 0.0028, 5).lathe([[0.003, 0], [0.02, 0.008], [0.026, 0.018], [0.018, 0.009]], 12, { at: [-x - 0.016, y + 0.02, z], rot: [-1.2, 0, 0.3] }).paint(hot, { glow: 0.8 }).ball(0.004, 0.004, 0.004, { at: [-x - 0.02, y + 0.03, z - 0.018], detail: 0 }).paint(hot).box(0.002, 0.022, 0.007, { at: [x, y - 0.004, z], cut: 0.0004 }).box(0.002, 0.007, 0.022, { at: [x, y - 0.004, z], cut: 0.0004 })
  if (L.maker === 3) k.paint(steel, metal).lathe([[0.012, 0], [0.024, 0.026], [0.026, 0.03], [0.02, 0.026]], 10, { at: [-x - 0.004, y + 0.012, z + 0.02] }).paint(hot, { metal: 0.095, rough: 0.3 }).repeat(4, (i) => k.cyl(0.0085, 0.0085, 0.003, 9, { at: [-x - 0.004 + (i % 2) * 0.007 - 0.003, y + 0.036 + i * 0.003, z + 0.02 + (i % 3) * 0.005], rot: [0.3 * i, 0, 0.4] })).cyl(0.009, 0.009, 0.003, 10, { at: [x + 0.001, y - 0.002, z], rot: [0, 0, 1.57] })
  if (L.maker === 4) k.paint(steel, metal).tube(Array.from({ length: 15 }, (_, i): P3 => [Math.cos(i * 1.05) * (x + 0.005), y + 0.002 + Math.sin(i * 1.05) * 0.017, z + 0.03 - i * 0.006]), 0.0026, 6).paint(hot, { glow: 0.5 }).ball(0.006, 0.006, 0.006, { at: [0, y + 0.028, z + 0.03], detail: 1 })
  if (L.maker === 5) k.paint(hot).ball(0.013, 0.013, 0.006, { at: [x, y + 0.002, z - 0.005], rot: [0, 1.57, 0], detail: 1 }).ball(0.013, 0.013, 0.006, { at: [x, y + 0.002, z + 0.011], rot: [0, 1.57, 0], detail: 1 }).paint(main, { skin: 'cloth', rough: 0.9 }).tube([[-x, y - 0.008, z - 0.03], [-x - 0.008, y - 0.03, z - 0.02], [-x - 0.004, y - 0.05, z - 0.024]], 0.0045, 6).paint(PAPER).box(0.002, 0.026, 0.018, { at: [-x - 0.006, y - 0.06, z - 0.022], rot: [0.2, 0, 0], cut: 0.0004 })
}

/** Everything held with two hands: the grip at the origin, and a second grip under the front for the left hand. */
function buildLong(L: GunLook): GunParts {
  const [main, steel, dark, hot] = INK[L.maker], kind = L.type, wood = { skin: 'wood', rough: 0.7 } as const, soft = L.maker === 5, body = L.maker === 4 ? wood : { rough: 0.5 } as const
  const f = new Kit(`long-${kind}`), s = new Kit('long-slide'), m = new Kit('long-mag'), b = new Kit('long-stock'), fat = kind === 'launcher' ? 1.35 : 1, front = -0.27, W = 0.022 * fat, bevel = soft ? 0.011 : 0.006
  for (const k of [f, s, m, b]) k.marks = []
  const old = L.maker === 4 || L.grip === 0, GRIP = L.grip === 1 ? dark : 0x8a5a36, grip = L.grip === 1 ? { rough: 0.9 } as const : wood
  // Receiver: an upper that slopes at both ends, a dark lower with a well for the magazine, and a steel plate let into each side
  f.paint(main, body); side(f, [[0.052, 0.026], [0.06, 0.046], [0.04, 0.069], [-0.19, 0.072], [-0.213, 0.06], [-0.213, 0.026], [-0.195, 0.016], [0.03, 0.016]], W * 2, 0, bevel)
  f.paint(dark, metal); side(f, [[0.05, 0.02], [-0.2, 0.02], [-0.2, 0.006], [-0.19, 0.0], [0.035, 0.0], [0.05, 0.008]], 0.038 * fat, 0, 0.004)
  if (kind !== 'shotgun') side(f, [[-0.095, 0.006], [-0.175, 0.006], [-0.17, -0.02], [-0.102, -0.02]], 0.034 * fat, 0, 0.004)
  f.paint(steel, metal); side(f, [[0.02, 0.026], [0.034, 0.044], [0.02, 0.06], [-0.068, 0.06], [-0.084, 0.046], [-0.074, 0.026]], W * 2 + 0.004, 0, 0.0014)
  for (const [y, z] of [[0.031, 0.012], [0.055, 0.013], [0.055, -0.064], [0.031, -0.066]]) flank(f, 'screw', W + 0.0019, y, z)
  flank(f, 'pin', W, 0.032, -0.2, 1.2); flank(f, 'pin', W, 0.058, -0.2, 1.2); flank(f, 'pin', 0.019 * fat, 0.01, 0.022, 1.2); flank(f, 'pin', 0.019 * fat, 0.01, -0.05); flank(f, 'pin', 0.019 * fat, 0.011, -0.185)
  // Where the empties come out, a selector, and a strip of the maker's other colour
  f.paint(0x15110f).box(0.004, 0.018, 0.062, { at: [W - 0.0006, 0.05, -0.135], cut: 0.0012 }).paint(0xc89a40, metal).cyl(0.0055, 0.0055, 0.04, 8, { at: [W - 0.0025, 0.049, -0.135], rot: [1.57, 0, 0] }).paint(dark, metal).box(0.006, 0.005, 0.07, { at: [W + 0.0012, 0.0385, -0.135], cut: 0.0015 })
  f.cyl(0.0062, 0.0062, 0.004, 9, { at: [-W - 0.002, 0.024, -0.012], rot: [0, 0, 1.57] }).box(0.004, 0.005, 0.022, { at: [-W - 0.0045, 0.0215, -0.02], rot: [0.5, 0, 0], cut: 0.001 }).paint(hot); side(f, [[-0.098, 0.03], [-0.108, 0.062], [-0.118, 0.062], [-0.108, 0.03]], W * 2 + 0.0015, 0, 0.0005)
  f.paint(dark, metal).box(0.017, 0.006, 0.2, { at: [0, 0.0715, -0.088], cut: 0.0015 }); rail(f, 0.0744, 0.005, -0.182)
  // Grip, with cheeks screwed on
  f.paint(GRIP, grip).loft([[-0.1, 0.0165, 0.025, 0, 0.03], [-0.06, 0.0155, 0.023, 0, 0.019], [-0.02, 0.0165, 0.022, 0, 0.004], [0.01, 0.015, 0.025, 0, -0.004]], 14, { square: 3 }).paint(dark, metal).box(0.034, 0.006, 0.05, { at: [0, -0.102, 0.031], cut: 0.002 })
  flank(f, 'screw', 0.0168, -0.022, 0.006, 0.9); flank(f, 'screw', 0.0162, -0.082, 0.026, 0.9)
  f.tube([[0, 0.002, -0.088], [0, -0.024, -0.086], [0, -0.031, -0.066], [0, -0.028, -0.045], [0, -0.012, -0.03]], 0.0036, 6).box(0.006, 0.022, 0.006, { at: [0, -0.006, -0.054], rot: [0.35, 0, 0], cut: 0.002 })
  // Stock
  if (L.grip === 2) { // bare pipe, bent by hand
    b.paint(steel, metal); for (const x of [-1, 1]) b.tube([[x * 0.012, 0.05, 0.05], [x * 0.013, 0.046, 0.17], [x * 0.013, -0.018, 0.182]], 0.0058, 7)
    b.tube([[0, 0.016, 0.045], [0, 0.0, 0.1], [0, -0.012, 0.175]], 0.005, 6).paint(dark, { rough: 0.9 }); side(b, [[0.176, 0.058], [0.172, -0.026], [0.184, -0.027], [0.19, 0.057]], 0.034, 0, 0.005); b.paint(0x6a5a44, leather).box(0.034, 0.02, 0.06, { at: [0, 0.048, 0.115], cut: 0.006 }); for (let i = 0; i < 4; i++) b.mark('rib', [0, 0.0585, 0.095 + i * 0.013], [-1.5708, 0, 1.5708], 0.95)
  } else {
    b.paint(old ? 0x8a5a36 : dark, old ? wood : { rough: 0.85 }); side(b, [[0.044, 0.056], [0.046, 0.016], [0.07, 0.008], [0.172, -0.024], [0.178, 0.05], [0.16, 0.057]], 0.03, 0, 0.008)
    b.paint(old ? 0x6e4528 : steel, old ? wood : metal); side(b, [[0.085, 0.064], [0.082, 0.04], [0.15, 0.036], [0.158, 0.06], [0.15, 0.065]], 0.034, 0, 0.007) // for the cheek
    b.paint(0x8a6a50, leather); side(b, [[0.17, 0.057], [0.168, -0.027], [0.18, -0.029], [0.187, 0.02], [0.186, 0.057]], 0.034, 0, 0.005)
    b.paint(steel, metal); side(b, [[0.05, 0.06], [0.05, 0.012], [0.062, 0.008], [0.062, 0.06]], 0.0345, 0, 0.0015); flank(b, 'screw', 0.0172, 0.048, 0.056, 0.9); flank(b, 'screw', 0.0172, 0.02, 0.056, 0.9); flank(b, 'screw', 0.017, 0.05, 0.097, 0.9); flank(b, 'screw', 0.017, 0.048, 0.145, 0.9)
    for (let i = 0; i < 6; i++) b.mark('rib', [0, -0.018 + i * 0.013, 0.1835 - Math.abs(i - 2.5) * 0.0008], [0, 0, 1.5708], 0.95)
    if (kind === 'shotgun' || L.barrel === 2) { b.paint(0x5a4630, leather).box(0.033, 0.03, 0.058, { at: [0, 0.018, 0.105], rot: [0.28, 0, 0], cut: 0.004 }); for (let i = 0; i < 4; i++) b.mark('round', [-0.0165, 0.02 - i * 0.004, 0.084 + i * 0.0155], [0, -1.5708, 0], 0.85) }
  }
  // Front grip
  f.paint(GRIP, grip).loft([[-0.09, 0.015, 0.018, 0, front + 0.004], [-0.04, 0.0145, 0.017, 0, front], [0.004, 0.016, 0.02, 0, front]], 12, { square: 3 }).paint(dark, metal).box(0.034, 0.016, 0.06, { at: [0, 0.012, front], cut: 0.004 }).box(0.033, 0.005, 0.04, { at: [0, -0.092, front + 0.004], cut: 0.0015 }); flank(f, 'screw', 0.0169, 0.012, front - 0.018, 0.9); flank(f, 'screw', 0.0169, 0.012, front + 0.018, 0.9)
  let end = -0.5
  const tube = (r: number, len: number, x = 0, y = 0.05, from = -0.2) => f.cyl(r, r, len, 12, { at: [x, y, from - len / 2], rot: [1.57, 0, 0] })
  if (kind === 'shotgun') {
    const len = [0.34, 0.26, 0.42][L.barrel]; end = -0.2 - len - 0.01
    f.paint(steel, metal); if (L.barrel === 1) { for (const x of [-1, 1]) tube(0.0185, len, x * 0.019); f.paint(dark, metal).box(0.09, 0.012, 0.02, { at: [0, 0.05, -0.2 - len + 0.03], cut: 0.003 }).paint(0x0b090c); for (const x of [-1, 1]) f.cyl(0.0145, 0.0145, 0.003, 10, { at: [x * 0.019, 0.05, end + 0.009], rot: [1.57, 0, 0] }) } else { tube(0.0185, len, 0, 0.058); f.paint(dark, metal); tube(0.014, len * 0.82, 0, 0.024); f.paint(0x0b090c).cyl(0.0145, 0.0145, 0.003, 10, { at: [0, 0.058, end + 0.009], rot: [1.57, 0, 0] }).paint(hot, { glow: 0.6 }).ball(0.004, 0.004, 0.004, { at: [0, 0.079, end + 0.03], detail: 0 }) }
    if (L.barrel === 1) { f.paint(dark, metal).box(0.012, 0.008, len - 0.02, { at: [0, 0.066, -0.2 - len / 2], cut: 0.002 }).box(0.082, 0.05, 0.016, { at: [0, 0.05, -0.215], cut: 0.004 }).paint(hot, metal).box(0.02, 0.006, 0.03, { at: [0, 0.0755, -0.215], rot: [0.1, 0.3, 0], cut: 0.002 }); flank(f, 'screw', 0.041, 0.06, -0.215); flank(f, 'screw', 0.041, 0.04, -0.215); for (let i = 0; i < 5; i++) for (const x of [-1, 1]) round(f, 'slot', 0.05, -0.25 - i * 0.036, 0.0184, 1, x > 0 ? 0.9 : 2.24, 0, 0.7, x * 0.019) }
    else { // a shield over the barrel, full of holes, and a cap on the tube of shells below it
      const l = len * 0.66; f.paint(dark, metal).lathe([[0.0195, 0], [0.0218, 0], [0.0218, l], [0.0195, l]], 14, { at: [0, 0.058, -0.212], rot: [-1.5708, 0, 0], arc: 0.5 })
      for (let i = 0; i < Math.floor(l / 0.03); i++) { round(f, 'slot', 0.058, -0.232 - i * 0.03, 0.0213, 3, 0.45, 2.69, 0.8) }
      f.paint(steel, metal).lathe([[0.0145, 0], [0.0172, 0.003], [0.0172, 0.016], [0.011, 0.024]], 12, { at: [0, 0.024, -0.19 - len * 0.82], rot: [-1.57, 0, 0] }).box(0.012, 0.05, 0.012, { at: [0, 0.041, -0.2 - len * 0.74], cut: 0.003 }).box(0.044, 0.012, 0.014, { at: [0, 0.058, -0.2 - len * 0.74], cut: 0.003 }); flank(f, 'screw', 0.022, 0.058, -0.2 - len * 0.74, 0.9)
      f.paint(dark, metal).lathe([[0.0188, 0], [0.0225, 0.004], [0.0225, 0.03], [0.0195, 0.034]], 12, { at: [0, 0.058, -0.2 - len + 0.034], rot: [-1.57, 0, 0] }); round(f, 'slot', 0.058, -0.2 - len + 0.017, 0.022, 4, 0.3, 2.84, 0.75)
    }
    f.paint(dark, metal).box(0.006, 0.05, 0.11, { at: [0.0255, 0.046, -0.05], cut: 0.0015 }) // what the spare shells are clipped to
    for (let i = 0; i < 9; i++) flank(s, 'rib', 0.025, 0, -0.054 + i * 0.0135, 1)
    s.paint(main, body).box(0.05, 0.042, 0.13, { cut: soft ? 0.016 : 0.01 }).paint(steel, metal).box(0.052, 0.01, 0.136, { at: [0, -0.0175, 0], cut: 0.003 })
    m.paint(hot, { rough: 0.4 }).repeat(L.mag === 2 ? 5 : 4, (i) => m.cyl(0.0085, 0.0085, 0.034, 9, { at: [0, 0, -i * 0.022] })).paint(0xc89a40, metal).repeat(L.mag === 2 ? 5 : 4, (i) => m.cyl(0.0092, 0.0092, 0.01, 9, { at: [0, -0.02, -i * 0.022] }))
  } else if (kind === 'rifle') {
    const len = [0.3, 0.2, 0.42][L.barrel]; end = -0.22 - len - 0.05
    f.paint(main, body); side(f, [[-0.205, 0.07], [-0.205, 0.024], [-0.34, 0.026], [-0.366, 0.042], [-0.36, 0.066], [-0.35, 0.07]], 0.038, 0, soft ? 0.012 : 0.006)
    f.paint(dark, metal); side(f, [[-0.21, 0.03], [-0.214, 0.02], [-0.325, 0.02], [-0.335, 0.03]], 0.034, 0, 0.003); side(f, [[-0.3535, 0.073], [-0.36, 0.03], [-0.372, 0.034], [-0.368, 0.073]], 0.04, 0, 0.002)
    for (let i = 0; i < 5; i++) { flank(f, 'slot', 0.0187, 0.058, -0.228 - i * 0.026); flank(f, 'slot', 0.0187, 0.042, -0.238 - i * 0.024, 0.85) } rail(f, 0.0695, -0.222, -0.335); rail(f, 0.021, -0.31, -0.333, -1)
    f.paint(steel, metal).tube([[0, 0.066, -0.36], [0, 0.066, -0.37 - len * 0.35], [0, 0.056, -0.385 - len * 0.35]], 0.0048, 7).paint(dark, metal).box(0.022, 0.03, 0.014, { at: [0, 0.057, -0.375 - len * 0.35], cut: 0.003 }); flank(f, 'pin', 0.011, 0.062, -0.375 - len * 0.35)
    if (L.barrel === 2) for (const x of [-1, 1]) f.paint(dark, metal).tube([[x * 0.012, 0.034, -0.37], [x * 0.02, 0.03, -0.5], [x * 0.022, 0.028, -0.56]], [0.005, 0.0042, 0.006], 6) // legs, folded
    round(f, 'slot', 0.05, -0.22 - len - 0.024, 0.0162, 5, -0.5, 3.64, 0.62); f.paint(steel, metal).cyl(0.0125, 0.0125, 0.07, 12, { at: [0, 0.05, -0.395], rot: [1.57, 0, 0] })
    f.paint(steel, metal); tube(0.0095, len + 0.03, 0, 0.05, -0.22); f.paint(dark, metal).lathe([[0.011, 0], [0.0165, 0.004], [0.0165, 0.045], [0.0145, 0.05], [0.008, 0.05]], 12, { at: [0, 0.05, -0.22 - len], rot: [-1.57, 0, 0] }).paint(0x0b090c).cyl(0.008, 0.008, 0.003, 10, { at: [0, 0.05, end - 0.001], rot: [1.57, 0, 0] }).paint(dark, metal).box(0.006, 0.026, 0.012, { at: [0, 0.076, -0.35], cut: 0.002 })
    s.paint(steel, metal).box(0.012, 0.014, 0.05, { at: [0.022, 0, 0], cut: 0.003 }).cyl(0.006, 0.006, 0.026, 8, { at: [0.036, 0, 0.01], rot: [0, 0, 1.57] })
    const h = [0.13, 0.09, 0.17][L.mag]; if (L.mag !== 2) for (let i = 0; i < Math.round(h / 0.022) - 1; i++) flank(m, 'rib', 0.0118, 0.03 - i * 0.019, -0.0045 - i * 0.003, 0.9); else { for (let i = 0; i < 6; i++) for (const x of [-1, 1]) m.mark('screw', [x * 0.025, -0.02 + Math.sin(i * 1.047) * 0.037, Math.cos(i * 1.047) * 0.037], [0, x * 1.5708, 0]) }
    if (L.mag === 2) m.paint(steel, metal).cyl(0.052, 0.052, 0.05, 14, { at: [0, -0.02, 0], rot: [0, 0, 1.57], cut: 0.01 }).paint(hot, metal).cyl(0.02, 0.02, 0.054, 9, { at: [0, -0.02, 0], rot: [0, 0, 1.57] }); else m.paint(dark, metal).box(0.024, h, 0.05, { at: [0, -h / 2 + 0.05, -0.006], rot: [0.16, 0, 0], cut: 0.005 }).paint(hot, metal).box(0.026, 0.014, 0.054, { at: [0, -h + 0.055, 0.002], rot: [0.16, 0, 0], cut: 0.004 })
  } else {
    const len = [0.3, 0.22, 0.36][L.barrel], r = L.barrel === 1 ? 0.052 : 0.044; end = -0.17 - len
    f.paint(steel, metal).lathe([[r, 0], [r, len - 0.04], [r * 1.18, len - 0.03], [r * 1.18, len], [r * 0.86, len], [r * 0.82, len - 0.12]], 14, { at: [0, 0.06, -0.17], rot: [-1.57, 0, 0] }).paint(0x0b090c).cyl(r * 0.8, r * 0.8, 0.004, 12, { at: [0, 0.06, end + 0.1], rot: [1.57, 0, 0] })
    f.paint(main, body).repeat(2, (i) => f.lathe([[r + 0.001, -0.012], [r + 0.007, -0.009], [r + 0.007, 0.009], [r + 0.001, 0.012]], 14, { at: [0, 0.06, -0.21 - i * 0.12], rot: [-1.57, 0, 0] }))
    for (const z of [-0.21, -0.33]) round(f, 'screw', 0.06, z, r + 0.0066, 5, 0.1, 3.04); for (let i = 0; i < 3; i++) round(f, 'slot', 0.06, -0.235 - i * 0.028, r - 0.0006, 6, -0.3, 3.44, 1.1); round(f, 'pin', 0.06, end + 0.014, r * 1.175, 8, -0.4, 3.54, 1.5)
    f.paint(dark, metal).tube([[-0.03, 0.03, -0.1], [-0.062, 0.022, -0.16], [-0.06, 0.03, -0.24], [-0.04, 0.045, -0.29]], 0.0065, 7).lathe([[0.009, 0], [0.0105, 0.003], [0.0105, 0.016], [0.008, 0.019]], 9, { at: [-0.039, 0.045, -0.284], rot: [-1.57, 0, 0] }).paint(hot).repeat(4, (i) => f.box(0.02, 0.0025, 0.009, { at: [0, 0.06 + r + 0.0012, -0.245 - i * 0.02], rot: [0, 0.6, 0], cut: 0.0005 }))
    f.paint(steel, metal).lathe([[0.016, 0], [0.018, 0.002], [0.018, 0.009], [0.015, 0.011]], 12, { at: [-W - 0.001, 0.045, -0.155], rot: [0, 0, 1.5708] }).paint(PAPER).cyl(0.0145, 0.0145, 0.001, 12, { at: [-W - 0.0125, 0.045, -0.155], rot: [0, 0, 1.5708] }).paint(0xc22820).box(0.001, 0.012, 0.002, { at: [-W - 0.0135, 0.049, -0.152], rot: [0.6, 0, 0], cut: 0 }) // a dial nobody reads
    for (let i = 0; i < 6; i++) round(s, 'pin', 0, 0.037, 0.055, 1, i * 1.047 + 0.52, 0, 1.3)
    s.paint(dark, metal).cyl(0.056, 0.056, 0.075, 12, { rot: [1.57, 0, 0], cut: 0.01 }).paint(hot).repeat(6, (i) => s.cyl(0.014, 0.014, 0.079, 9, { at: [Math.cos(i * 1.047) * 0.035, Math.sin(i * 1.047) * 0.035, 0], rot: [1.57, 0, 0] }))
    m.paint(hot, { rough: 0.4 }).cyl(0.018, 0.018, 0.06, 10, {}).paint(0xc89a40, metal).ball(0.018, 0.016, 0.018, { at: [0, 0.03, 0], detail: 1 })
  }
  f.paint(PAPER, { rough: 0.95 }).box(0.0015, 0.024, 0.05, { at: [-W - 0.0026, 0.043, -0.026], cut: 0.0004 }).paint(0x241c20).repeat(3, (i) => f.box(0.001, 0.0022, 0.038 - i * 0.008, { at: [-W - 0.0035, 0.049 - i * 0.006, -0.026], cut: 0.0002 }))
  if (!L.sight && !scoped(L)) {
    f.paint(dark, metal).box(0.03, 0.007, 0.02, { at: [0, 0.0745, 0.03], cut: 0.002 }).box(0.014, 0.006, 0.018, { at: [0, 0.0755, -0.17], cut: 0.0015 }).box(0.0034, 0.013, 0.008, { at: [0, 0.0815, -0.17], cut: 0.0008 })
    for (const x of [-1, 1]) { f.box(0.0075, 0.011, 0.01, { at: [x * 0.0088, 0.0825, 0.03], cut: 0.0015 }); side(f, [[-0.162, 0.077], [-0.178, 0.077], [-0.174, 0.088], [-0.168, 0.088]], 0.0022, x * 0.0085, 0.0004) }
    f.paint(0x7ff0b0, { glow: 0.8 }); for (const x of [-1, 1]) f.box(0.0028, 0.0028, 0.001, { at: [x * 0.0088, 0.0845, 0.0354], cut: 0.0004 }); f.paint(0xff7a30, { glow: 1 }).box(0.0026, 0.0026, 0.001, { at: [0, 0.0862, -0.1655], cut: 0.0004 }) }
  sight(f, scoped(L) ? { ...L, sight: 2 } : L, 0.071, -0.06); badge(f, L, 0.022 * fat, 0.05, -0.12)
  const slideAt: P3 = kind === 'shotgun' ? [0, 0.028, -0.36] : kind === 'rifle' ? [0, 0.056, -0.07] : [0, 0.05, -0.13], magAt: P3 = kind === 'shotgun' ? [0.034, 0.05, -0.02] : kind === 'rifle' ? [0, -0.02, -0.135] : [0, -0.02, -0.13]
  return { frame: f.done(), slide: s.done(), mag: m.done(), slideAt, magAt, left: [0.004, 0.012, front + 0.002], muzzle: [0, 0.052, end - 0.02], long: true, stock: b.done(), marks: [f.marks!, s.marks!, m.marks!, b.marks!] }
}

export function buildGun(L: GunLook): GunParts { return L.type === 'pistol' ? buildPistol(L) : buildLong(L) }

export function buildHands() {
  // Gloved hands on a real grip: the right one holds, the left one wraps round it. Fingers are chains of three bones.
  const finger = (k: Kit, pts: P3[], r = 0.0098) => { k.paint(GLOVE, leather).tube(pts, pts.map((_, i) => r * (1.05 - i * 0.05)), 8); const e = pts[pts.length - 1]; k.ball(r * 0.88, r * 0.88, r * 0.88, { at: e, detail: 1 }); k.paint(PAD, leather).ball(r * 1.02, r * 0.72, r * 1.02, { at: [pts[1][0], pts[1][1], pts[1][2]], detail: 1 }) }
  const arm = (k: Kit, wrist: P3, elbow: P3) => {
    const at = (t: number): P3 => [0, 1, 2].map((i) => wrist[i] + (elbow[i] - wrist[i]) * t) as P3
    k.paint(PAD, leather).tube([at(0.02), at(0.1), at(0.17)], [0.0335, 0.036, 0.0365], 14)
    k.paint(YELLOW, leather).tube([at(0.125), at(0.15)], 0.0385, 14)
    k.paint(SLEEVE, leather).tube([at(0.16), at(0.3), at(0.45), at(0.75), at(1)], [0.041, 0.046, 0.05, 0.058, 0.06], 14)
    k.paint(0x3a5160, leather).tube([at(0.155), at(0.2)], [0.0435, 0.0445], 14)
  }
  const r = new Kit('hand-r')
  r.paint(GLOVE, leather).loft([[-0.094, 0.011, 0.022, 0.018, 0.05], [-0.07, 0.016, 0.034, 0.02, 0.036], [-0.035, 0.018, 0.038, 0.02, 0.022], [-0.004, 0.0165, 0.034, 0.017, 0.012], [0.012, 0.01, 0.018, 0.012, 0.014]], 12, { square: 2.4 }) // back of the hand
  r.loft([[-0.09, 0.022, 0.014, 0.004, 0.066], [-0.05, 0.026, 0.017, 0.002, 0.052], [-0.012, 0.024, 0.016, 0.001, 0.034], [0.008, 0.014, 0.01, 0.0, 0.026]], 12, { square: 2.4 }) // heel
  for (let i = 0; i < 3; i++) { const y = -0.022 - i * 0.0205, z = -0.016 + i * 0.008; finger(r, [[0.031, y, z + 0.022], [0.03, y, z - 0.012], [0.008, y - 0.001, z - 0.0235], [-0.016, y - 0.002, z - 0.017], [-0.023, y - 0.002, z + 0.002]], 0.0104 - i * 0.0004) }
  finger(r, [[0.031, 0.0, -0.004], [0.027, 0.004, -0.04], [0.018, 0.0, -0.066], [0.004, -0.004, -0.0755]], 0.0098)
  finger(r, [[0.014, -0.008, 0.045], [-0.012, 0.004, 0.036], [-0.0245, 0.01, 0.008], [-0.024, 0.012, -0.022]], 0.0112)
  r.paint(GLOVE, leather).tube([[0.012, -0.05, 0.05], [0.018, -0.078, 0.086], [0.024, -0.094, 0.118]], [0.03, 0.029, 0.031], 12)
  arm(r, [0.022, -0.089, 0.11], [0.12, -0.21, 0.42])
  r.paint(PAD, leather).box(0.006, 0.05, 0.042, { at: [0.0385, -0.034, 0.024], rot: [-0.25, 0, 0], cut: 0.002 })

  const l = new Kit('hand-l')
  l.paint(GLOVE, leather).loft([[-0.108, 0.012, 0.024, -0.034, 0.036], [-0.08, 0.016, 0.037, -0.038, 0.024], [-0.045, 0.017, 0.04, -0.039, 0.01], [-0.012, 0.014, 0.033, -0.036, 0.0]], 12, { square: 2.4 })
  for (let i = 0; i < 4; i++) { const y = -0.026 - i * 0.0205, z = -0.036 + i * 0.008; finger(l, [[-0.041, y, z + 0.022], [-0.037, y - 0.001, z - 0.012], [-0.01, y - 0.003, z - 0.0265], [0.021, y - 0.004, z - 0.0235], [0.04, y - 0.004, z - 0.004]], 0.0104 - i * 0.0004) }
  finger(l, [[-0.034, -0.018, 0.022], [-0.037, 0.0, 0.0], [-0.032, 0.008, -0.03], [-0.026, 0.009, -0.058]], 0.0112)
  l.paint(GLOVE, leather).tube([[-0.036, -0.07, 0.034], [-0.05, -0.092, 0.07], [-0.063, -0.108, 0.098]], [0.03, 0.029, 0.031], 12)
  arm(l, [-0.06, -0.104, 0.09], [-0.26, -0.24, 0.36])
  l.paint(PAD, leather).box(0.006, 0.05, 0.044, { at: [-0.056, -0.055, 0.012], rot: [-0.2, 0, 0], cut: 0.002 })
  return { right: r.done(), left: l.done() }
}
