import type * as THREE from 'three'
import { smooth, v3 } from '../core/math'
import { B, boots, buildHead, coatWeigh, drape, grime, hand, JOINTS, legWeigh, locks, trousers, type Body, type P3 } from './body'
import { bunch, Clay } from './clay'
import { Kit } from './kit'

/** Colours a crew wears. Every planet has its own. */
export interface Crew { coats: number[]; trim: number; dark: number; cloth: number }
export const CREWS: Crew[] = [
  { coats: [0xa84430, 0x35707a, 0xb07a34], trim: 0xe0a83a, dark: 0x453c38, cloth: 0x857455 },
  { coats: [0xc8923a, 0x4a8a7c, 0xa84c66], trim: 0xe0cc70, dark: 0x403850, cloth: 0x75688a },
]
const SKINTONES = [0xc98d62, 0x8a5638, 0xdba684], STEEL = 0x8b949a, PAPER = 0xf5ecd2, GUN = 0x565e66, GUNDARK = 0x383d43

/** Three sorts, told apart by their outline alone: a welder behind a bucket, a breather with tanks, and a clerk in a long coat. Each has three people in it. */
export const FACES = 3
const metal = { metal: 0.25, rough: 0.45 } as const, leather = { skin: 'cloth', rough: 0.75 } as const, worn = { skin: 'cloth', rough: 0.88 } as const, flesh = { skin: 'flesh', rough: 0.6, glow: -0.35 } as const

export function buildGrunt(sort: number, look: Crew, who = 0, fine = 1): Body {
  const crew = { ...look, coat: look.coats[(sort + who) % 3], other: look.coats[(sort + who + 1) % 3] }, skin = SKINTONES[(sort + who) % 3], name = `grunt-${sort}-${who}`, k = (n: string) => new Kit(`${name}-${n}`), W = JOINTS.waist, neck = W + JOINTS.neck
  const big = sort === 0, parts: Body['parts'] = []

  // Legs: heavy work trousers, pads strapped on the knees, boots that have walked a long way.
  const t = k('trousers'); t.paint(sort === 1 ? crew.dark : crew.cloth, worn); trousers(t, big ? 1.1 : 1, fine)
  const boot = k('boots'); boots(boot, sort === 2 ? 0x5a3a28 : 0x34302f, 0x1d1a1c, sort === 1 ? crew.trim : 0xb8a888, sort === 2 ? 0.34 : 0.27, fine)
  const pads = k('pads'), knee = JOINTS.hip - JOINTS.knee
  for (const s of [-1, 1]) { const x = s * JOINTS.side, c = new Clay(0.012 * fine).ball([x, knee + 0.005, -0.052], [0.056, 0.074, 0.034]).ball([x, knee + 0.01, -0.02], [0.05, 0.08, 0.04], { cut: true, k: 0.006 }).limb([[x - 0.05, knee + 0.038, -0.05], [x + 0.05, knee + 0.038, -0.05]], 0.007, { cut: true, k: 0.004 }).limb([[x - 0.05, knee - 0.03, -0.05], [x + 0.05, knee - 0.03, -0.05]], 0.007, { cut: true, k: 0.004 })
    if (s > 0 || who !== 1) pads.paint(big ? STEEL : crew.trim, metal).clay(c)
    pads.paint(0x2a2426, worn).loft([[knee + 0.034, 0.072, 0.075, x, 0], [knee + 0.056, 0.073, 0.076, x, 0]], 12).loft([[knee - 0.06, 0.07, 0.074, x, 0.002], [knee - 0.04, 0.071, 0.075, x, 0.002]], 12)
  }
  if (sort !== 1) pads.paint(crew.dark, leather).loft([[0.715, 0.092, 0.095, 0.101, -0.004], [0.755, 0.095, 0.098, 0.1, -0.004]], 12).box(0.034, 0.13, 0.085, { at: [0.196, 0.69, -0.01], cut: 0.01 }).paint(GUN, metal).box(0.022, 0.1, 0.05, { at: [0.202, 0.79, -0.015], rot: [0.1, 0, 0], cut: 0.008 })

  // Body. Chest, back and shoulders first, then whatever is worn over them.
  const c = new Clay(0.0185 * fine), both = true, m = big ? 1.1 : 1, o = k('torso')
  c.ball([0, W + 0.27, 0.008], [0.158 * m, 0.185, 0.118 * m]).ball([0.072, W + 0.33, -0.055], [0.082 * m, 0.066, 0.058 * m], { k: 0.03, both }).ball([0, W + 0.08, 0], [0.142 * m, 0.14, 0.105 * m], { k: 0.05 }).ball([0, W - 0.03, 0.002], [0.165 * m, 0.095, 0.12 * m], { k: 0.04 })
    .limb([[0.03, W + 0.465, 0.03], [0.165, W + 0.435, 0.014]], [0.05 * m, 0.056 * m], { k: 0.035, both }).ball([0.11, W + 0.3, 0.06], [0.06 * m, 0.12, 0.05], { k: 0.04, both }).ball([0.205, W + 0.425, 0.01], [0.066 * m, 0.064 * m, 0.066 * m], { k: 0.035, both })
  const R: P3[] = [[0.205, W + 0.425, 0.012], [0.242, W + 0.31, 0.024], [0.256, W + 0.195, 0.038]], L: P3[] = [[-0.205, W + 0.425, 0.006], [-0.24, W + 0.31, -0.036], [-0.234, W + 0.195, -0.09]], r2: P3[] = [[0.256, W + 0.19, 0.042], [0.215, W + 0.188, -0.045], [0.125, W + 0.207, -0.155]], l2: P3[] = [[-0.234, W + 0.19, -0.09], [-0.17, W + 0.192, -0.185], [-0.035, W + 0.216, -0.325]]
  const arms = (q: Clay, a: number, b: number) => q.limb(R, [0.06 * a, 0.055 * a, 0.045 * a], { k: 0.03 }).limb(L, [0.06 * a, 0.055 * a, 0.045 * a], { k: 0.03 }).limb(r2, [0.045 * b, 0.047 * b, 0.034 * b], { k: 0.02 }).limb(l2, [0.045 * b, 0.047 * b, 0.034 * b], { k: 0.02 })
  const elbows = (q: Clay, deep = 0.011) => q.fold(bunch(v3(...R[2]), v3(0.3, -1, 0.2), 0.12, 0.042, deep)).fold(bunch(v3(...L[2]), v3(0, -1, -0.6), 0.12, 0.042, deep)).fold(bunch(v3(0.16, W + 0.36, -0.03), v3(1, 0.7, 0), 0.11, 0.045, deep * 0.4)).fold(bunch(v3(-0.16, W + 0.36, -0.04), v3(-1, 0.7, 0), 0.11, 0.045, deep * 0.4))
  if (big) { // bare arms that have carried doors for years
    o.paint(0xcfc4ae, worn).clay(c.fold(drape(0.16, 0.006, W - 0.06, W + 0.36)), { tint: (q, _n, col) => { if (Math.abs(q.x) > 0.165 + 0.03 * smooth(W + 0.34, W + 0.47, q.y)) col.setHex(skin).multiplyScalar(0.96); col.multiplyScalar(1 - 0.3 * smooth(W + 0.3, W + 0.1, q.y) * smooth(-0.02, -0.1, q.z)) } })
    const a = arms(new Clay(0.0155 * fine), 1.16, 1.18).ball([0.222, W + 0.4, 0.008], [0.07, 0.078, 0.07], { k: 0.02 }).ball([-0.222, W + 0.4, -0.002], [0.07, 0.078, 0.07], { k: 0.02 }).ball([0.232, W + 0.3, -0.018], [0.044, 0.07, 0.04], { k: 0.02 }).ball([-0.226, W + 0.3, -0.066], [0.044, 0.07, 0.04], { k: 0.02 }).ball([0.24, W + 0.2, 0.0], [0.044, 0.038, 0.055], { k: 0.02 }).ball([-0.215, W + 0.2, -0.13], [0.044, 0.038, 0.055], { k: 0.02 })
    o.paint(skin, flesh).clay(a, { tint: (q, _n, col) => { if (q.x > 0.1 && q.y > W + 0.3 && q.y < W + 0.36 && Math.sin(q.y * 190 + Math.sin(q.z * 60) * 1.4) > 0.1) col.lerp(col.clone().setHex(0x24333c), 0.75) } }) // a tattoo of something official
  } else if (sort === 1) { // a ragged jacket with the sleeves rolled, and a quilted vest over it
    o.paint(crew.other, worn).clay(elbows(arms(c, 1.04, 1.06)).fold(drape(0.15, 0.006, W - 0.1, W + 0.4)), { tint: grime(W - 0.1, W + 0.25, 0.3) })
  } else { // the coat
    o.paint(crew.coat, leather).clay(elbows(arms(c, 1.08, 1.08), 0.013).fold(drape(0.14, 0.008, W - 0.1, W + 0.42)), { tint: grime(W - 0.15, W + 0.2, 0.25) })
    const tail = k('tail'), q = new Clay(0.0185 * fine).add({ k: 0.01 }, [0, 0.78, 0.01], 0.36, (x, y, z) => { const h = 0.26, w = 0.168 + (0.23 - y) * 0.2, d = 0.126 + (0.23 - y) * 0.19; return Math.max((Math.hypot(x / w, z / d) - 1) * Math.min(w, d) * 0.9, Math.abs(y) - h + Math.sin(Math.atan2(x, z) * 9) * 0.014) })
      .add({ k: 0.012, cut: true }, [0, 0.68, -0.2], 0.36, (x, y, z) => Math.max(Math.abs(x) - 0.03 - Math.max(0, 0.16 - y) * 0.24, z - 0.12, y - 0.22)).fold(drape(0.11, 0.016, 0.46, 1.16)).fold(drape(0.24, 0.012, 0.4, 1.1))
    parts.push([tail.paint(crew.coat, leather).clay(q, { tint: grime(0.5, 0.95, 0.6) }).done(), coatWeigh])
  }
  if (sort === 1) {
    const v = new Clay(0.0165 * fine).ball([0, W + 0.27, 0.006], [0.178, 0.185, 0.14]).ball([0, W + 0.1, 0.0], [0.166, 0.13, 0.13], { k: 0.05 }).ball([0.1, W + 0.42, 0.01], [0.075, 0.05, 0.085], { k: 0.04, both }).limb([[0, W + 0.5, -0.03], [0, W + 0.5, -0.03]], 0.068, { cut: true, k: 0.012 }).block([0, W + 0.24, -0.15], [0.016, 0.28, 0.05], { cut: true, k: 0.008 }).block([0, W - 0.07, 0], [0.3, 0.06, 0.3], { cut: true, k: 0.01 }).ball([0.25, W + 0.35, 0], [0.055, 0.11, 0.1], { cut: true, k: 0.01, both })
      .fold((_x, y) => (Math.abs(Math.sin(((y - W) / 0.078) * 3.1416)) - 0.55) * 0.017)
    o.paint(crew.coat, { skin: 'cloth', rough: 0.5 }).clay(v, { tint: grime(W, W + 0.3, 0.25) })
  }
  // Collar and scarf, belt, buckle, pouches
  const sc = new Clay(0.0125 * fine).limb([[0.06, W + 0.475, -0.045], [0.088, W + 0.49, 0.03], [0, W + 0.5, 0.082], [-0.088, W + 0.49, 0.03], [-0.06, W + 0.475, -0.045], [0, W + 0.455, -0.085], [0.06, W + 0.475, -0.045]], 0.027, { k: 0.02 }).limb([[0.07, W + 0.515, -0.03], [0.078, W + 0.525, 0.03], [0, W + 0.53, 0.07], [-0.078, W + 0.52, 0.03], [-0.055, W + 0.51, -0.05], [0.01, W + 0.495, -0.075], [0.07, W + 0.515, -0.03]], 0.021, { k: 0.012 }).limb([[-0.02, W + 0.45, -0.1], [-0.045, W + 0.37, -0.125], [-0.04, W + 0.3, -0.13]], [0.024, 0.027, 0.018], { k: 0.015, deep: 0.6 }).fold((x, y, z) => Math.sin(Math.atan2(x, z) * 11 + y * 120) * 0.0035)
  o.paint(sort === 1 ? crew.trim : sort === 2 ? 0x8a3a30 : crew.cloth, worn).clay(sc)
  o.group({ at: [0, W, 0] }, () => {
    o.paint(crew.dark, leather).loft([[-0.075, 0.176 * m, 0.13 * m, 0, 0.002], [-0.07, 0.182 * m, 0.136 * m, 0, 0.002], [-0.034, 0.179 * m, 0.133 * m, 0, 0.002], [-0.029, 0.172 * m, 0.126 * m, 0, 0.002]], 18, { square: 2.3 }).paint(crew.trim, metal).box(0.058, 0.05, 0.014, { at: [0, -0.052, -0.137 * m], cut: 0.006 }).paint(0x201c1e).box(0.036, 0.028, 0.008, { at: [0, -0.052, -0.143 * m], cut: 0.003 })
    const pouch = (x: number, z: number, a: number, w: number, h: number) => o.group({ at: [x * m, -0.085, z * m], rot: [0, a, 0] }, () => o.paint(crew.cloth, leather).box(w, h, 0.042, { at: [0, 0, 0], cut: 0.01, top: [0.94, 0.85] }).box(w * 1.06, h * 0.36, 0.05, { at: [0, h * 0.33, -0.001], cut: 0.008 }).paint(crew.trim, metal).ball(0.006, 0.006, 0.004, { at: [0, h * 0.2, -0.027], detail: 0 }))
    pouch(-0.098, -0.118, 0.45, 0.066, 0.086); pouch(0.1, -0.116, -0.45, 0.056, 0.076); pouch(-0.182, 0.0, 1.5, 0.075, 0.1); pouch(-0.15, 0.085, 2.3, 0.07, 0.085)
    if (who === 2) o.paint(0x6f8a4a, metal).repeat(3, (i) => o.cyl(0.02, 0.022, 0.05, 8, { at: [0.155 - i * 0.022, -0.09, 0.07 + i * 0.022] }))
  })
  // Straps across the chest, and the form that says they are dead
  o.group({ at: [0, W, 0] }, () => {
    const z = sort === 1 ? -0.022 : big ? -0.014 : 0
    if (!big) { o.paint(crew.dark, leather).tube([[-0.14, -0.02, -0.108 + z], [-0.07, 0.12, -0.122 + z], [0.05, 0.3, -0.131 + z], [0.125, 0.43, -0.085 + z * 0.5], [0.13, 0.5, 0.015], [0.06, 0.37, 0.142], [-0.13, 0.0, 0.125]], 0.0135, 6).paint(crew.trim, metal).box(0.036, 0.04, 0.012, { at: [-0.01, 0.208, -0.141 + z], rot: [0.05, 0, -0.55], cut: 0.004 })
      o.paint(0xc9a04a, metal).repeat(5, (i) => o.cyl(0.0075, 0.006, 0.04, 6, { at: [-0.11 + i * 0.019, 0.045 + i * 0.03, -0.128 + z - i * 0.0015], rot: [0.1, 0, 1.0] })) }
    o.paint(PAPER, { rough: 0.95 }).plate([[-0.04, -0.055], [0.036, -0.052], [0.042, 0.046], [0.014, 0.056], [-0.038, 0.054]], 0.005, { at: [-0.085, 0.27, -0.128 + z * 1.2], rot: [0.05, 0.3, 0.1] }).paint(0x2a2226).repeat(4, (i) => o.box(0.05 - (i % 2) * 0.016, 0.0045, 0.004, { at: [-0.088, 0.298 - i * 0.014, -0.131 + z * 1.2], rot: [0.05, 0.3, 0.1], cut: 0.0005 })).paint(0xc22820).box(0.034, 0.014, 0.004, { at: [-0.072, 0.237, -0.1335 + z * 1.2], rot: [0.05, 0.3, 0.4], cut: 0.0005 })
    if (big) { // the welder's apron, and braces over the shoulders
      o.paint(0x7c4a2c, leather).clay(new Clay(0.0165 * fine).add({ k: 0.01 }, [0, 0.04, -0.07], 0.38, (x, y, z2) => { const w = 0.158 + Math.max(0, 0.06 - y) * 0.06 - Math.max(0, y - 0.12) * 0.3, r = 0.1 + 0.055 * smooth(0.3, -0.1, y); return Math.max(Math.abs(Math.hypot(x * 0.62, z2 + 0.0) - r + 0.03 - 0.03 * smooth(0.24, 0.1, y) ) - 0.0135, Math.abs(x) - w, Math.abs(y) - 0.285, z2 - 0.02) * 0.85 }).fold((x, y, z) => 0.005 + drape(0.1, 0.007, -0.3, 0.3)(x, y, z)), { tint: (q, _n, col) => col.multiplyScalar(0.75 + 0.3 * Math.abs(Math.sin(q.x * 17 + q.y * 9))) })
      o.paint(crew.trim, leather); for (const s of [-1, 1]) o.tube([[s * 0.09, 0.3, -0.15], [s * 0.12, 0.46, -0.08], [s * 0.115, 0.5, 0.02], [s * 0.07, 0.38, 0.13], [s * 0.04, 0.1, 0.13], [s * 0.05, -0.04, 0.128]], 0.014, 6).paint(STEEL, metal).ball(0.016, 0.016, 0.008, { at: [s * 0.09, 0.29, -0.158], detail: 1 }).paint(crew.trim, leather)
      o.paint(STEEL, metal).box(0.03, 0.15, 0.014, { at: [0.07, -0.02, -0.178], rot: [0, 0, 0.12], cut: 0.005 }).box(0.06, 0.035, 0.02, { at: [0.062, 0.06, -0.18], rot: [0, 0, 0.12], cut: 0.006 }).paint(0x6a3d24, leather).box(0.11, 0.1, 0.03, { at: [0.065, -0.07, -0.176], cut: 0.008 })
    }
  })
  // On the back
  o.group({ at: [0, W, sort === 1 ? 0.03 : big ? 0.01 : 0.004] }, () => {
    if (sort === 1) { o.paint(STEEL, metal); for (const s of [-1, 1]) o.cyl(0.052, 0.052, 0.36, 14, { at: [s * 0.06, 0.25, 0.17], cut: 0.022 }).cyl(0.015, 0.015, 0.05, 8, { at: [s * 0.06, 0.45, 0.17] }).paint(crew.coat, metal).cyl(0.0535, 0.0535, 0.07, 14, { at: [s * 0.06, 0.31, 0.17] }).paint(STEEL, metal); o.paint(crew.trim, metal).box(0.23, 0.026, 0.12, { at: [0, 0.38, 0.165], cut: 0.006 }).box(0.23, 0.026, 0.12, { at: [0, 0.14, 0.165], cut: 0.006 }); o.paint(crew.dark).tube([[0.057, 0.47, 0.17], [0.14, 0.53, 0.09], [0.125, 0.57, -0.06], [0.06, 0.6, -0.125]], 0.012, 7).tube([[-0.057, 0.47, 0.17], [-0.15, 0.51, 0.07], [-0.12, 0.55, -0.07], [-0.06, 0.59, -0.125]], 0.012, 7) } else {
      const p = new Clay(0.017 * fine).block([0, 0.24, 0.18], [0.135, 0.165, 0.068], { round: 0.05 }).block([0, 0.17, 0.25], [0.09, 0.07, 0.03], { round: 0.022, k: 0.014 }).ball([0.14, 0.2, 0.18], [0.035, 0.08, 0.05], { k: 0.016, both }).block([0, 0.39, 0.19], [0.14, 0.03, 0.078], { round: 0.024, k: 0.006 }).fold(bunch(v3(0, 0.3, 0.24), v3(0.2, 1, 0), 0.2, 0.07, 0.008))
      o.paint(crew.dark, leather).clay(p); o.paint(crew.trim, metal); for (const s of [-1, 1]) o.box(0.022, 0.03, 0.01, { at: [s * 0.07, 0.3, 0.252], cut: 0.003 })
      o.paint(crew.cloth, worn).clay(new Clay(0.016 * fine).limb([[-0.19, 0.465, 0.17], [0.19, 0.465, 0.17]], 0.056).fold((x, y, z) => Math.sin(Math.atan2(y - 0.465, z - 0.17) * 3 + x * 30) * 0.006)); o.paint(crew.dark, leather); for (const x of [-0.09, 0.09]) o.lathe([[0.058, -0.01], [0.062, -0.008], [0.062, 0.008], [0.058, 0.01]], 12, { at: [x, 0.465, 0.17], rot: [0, 0, 1.57] })
      o.paint(PAPER, { rough: 0.95 }).repeat(3, (i) => o.cyl(0.014, 0.014, 0.24, 8, { at: [0.1 + i * 0.02, 0.42, 0.2 + (i % 2) * 0.03], rot: [0.12 * i, 0, -0.12 - i * 0.06] })); if (who === 1) o.paint(STEEL, metal).tube([[-0.11, 0.3, 0.2], [-0.13, 0.75, 0.22]], 0.004, 5).paint(0xc22820).ball(0.01, 0.01, 0.01, { at: [-0.13, 0.755, 0.22], detail: 1 })
    }
  })
  // Gloves, cuffs, pads and plates on the arms
  const glove = big ? 0x8a5a34 : crew.dark
  o.paint(glove, leather); hand(o, { at: [0.1, W + 0.207, -0.19], half: [0.02, 0.043, 0.042], rot: [-0.2, 0.35, 0.1] }, [...[0, 1, 2].map((i): P3[] => [[0.106, W + 0.228 - i * 0.022, -0.222], [0.077, W + 0.225 - i * 0.022, -0.245], [0.049, W + 0.223 - i * 0.022, -0.225]]), [[0.102, W + 0.245, -0.2], [0.095, W + 0.251, -0.235], [0.09, W + 0.251, -0.266]]], 0.0118, fine)
  hand(o, { at: [0.034, W + 0.222, -0.378], half: [0.042, 0.02, 0.046], rot: [0, -0.5, 0.05] }, [...[0, 1, 2, 3].map((i): P3[] => [[0.07, W + 0.222, -0.354 - i * 0.022], [0.104, W + 0.24, -0.36 - i * 0.022], [0.1, W + 0.267, -0.361 - i * 0.022]]), [[0.022, W + 0.232, -0.352], [0.03, W + 0.25, -0.37], [0.038, W + 0.27, -0.38]]], 0.0118, fine)
  const cuff = new Clay(0.0135 * fine).limb([[0.175, W + 0.196, -0.098], [0.128, W + 0.206, -0.152]], [0.052, 0.043], { k: 0.01 }).limb([[-0.115, W + 0.203, -0.243], [-0.045, W + 0.214, -0.316]], [0.052, 0.043], { k: 0.01 }).limb([[0.18, W + 0.195, -0.092], [0.172, W + 0.196, -0.101]], 0.056, { k: 0.006 }).limb([[-0.122, W + 0.202, -0.236], [-0.113, W + 0.204, -0.245]], 0.056, { k: 0.006 }); o.clay(cuff)
  o.paint(crew.dark, leather); for (const [x, y, z] of [[0.266, W + 0.19, 0.062], [-0.254, W + 0.185, -0.078]]) o.ball(0.046, 0.054, 0.034, { at: [x, y, z], rot: [0, x > 0 ? 0.6 : -0.9, 0], detail: 2 })
  o.group({ at: [0, W, 0] }, () => {
    if (sort === 1) { o.paint(0x3a3638, { rough: 0.85 }).lathe([[0.045, -0.03], [0.08, -0.036], [0.096, -0.018], [0.096, 0.018], [0.08, 0.036], [0.045, 0.03]], 18, { at: [0.232, 0.435, 0.012], rot: [0.1, 0, -1.0] }).repeat(12, (i) => { const a = (i / 12) * 6.283; o.group({ at: [0.232, 0.435, 0.012], rot: [0.1, 0, -1.0] }, () => o.box(0.014, 0.034, 0.02, { at: [Math.cos(a) * 0.097, 0, Math.sin(a) * 0.097], rot: [0, -a, 0], cut: 0.004 })) }) } else if (who !== 1 || big) {
      o.paint(sort ? crew.trim : STEEL, metal).group({ at: [0.218, 0.458, 0.012], rot: [0, 0, -0.62], scale: [1.08, 1.08, 1.08] }, () => { o.loft([[-0.03, 0.082, 0.09], [0.0, 0.08, 0.087], [0.026, 0.06, 0.068], [0.038, 0.03, 0.036]], 14, { square: 2.8 }).loft([[-0.03, 0.074, 0.082, 0.03], [-0.052, 0.076, 0.084, 0.034], [-0.03, 0.08, 0.088, 0.03]], 14, { square: 2.8 }).loft([[-0.055, 0.07, 0.076, 0.06], [-0.078, 0.071, 0.078, 0.064], [-0.055, 0.075, 0.082, 0.06]], 14, { square: 2.8 }); o.paint(GUNDARK, metal); for (const [x, z] of [[-0.045, 0.05], [-0.045, -0.05], [0.045, 0.05], [0.045, -0.05]]) o.ball(0.008, 0.006, 0.008, { at: [x, 0.018, z], detail: 0 }) }) }
  })
  parts.push([t.done(), legWeigh], [boot.done(), legWeigh], [pads.done(), legWeigh], [o.done(), B.torso], ...headOf(sort, who, crew, look, skin, neck, name, fine))
  return { parts, neck }
}

/** Nine heads. What covers each one is something the company left lying about. */
function headOf(sort: number, who: number, crew: Crew & { coat: number; other: number }, look: Crew, skin: number, neck: number, name: string, fine: number): Body['parts'] {
  if (sort === 0) {
    const slit = (glow: number, y: number, z: number, w: number): Body['parts'][number] => { const l = new Kit(name + '-lids'); l.paint(glow, { glow: 1 }).box(w, 0.013, 0.012, { at: [0, neck + y, z], cut: 0.002 }); return [l.done(), B.lids] }
    const all = buildHead(name, neck, { skin, lips: skin, brow: 0, eye: 0, mask: 'all' }, (h) => {
      h.paint(crew.coat, leather).loft([[-0.02, 0.105, 0.115, 0, 0.01], [0.015, 0.115, 0.12, 0, 0.004], [0.045, 0.1, 0.105]], 14)
      if (who === 0) { // a bucket, cut and hinged
        h.paint(STEEL, metal).lathe([[0.121, 0.03], [0.127, 0.035], [0.127, 0.052], [0.121, 0.057], [0.113, 0.18], [0.117, 0.184], [0.116, 0.194], [0.112, 0.198], [0.109, 0.31], [0.116, 0.315], [0.116, 0.332], [0.1, 0.345], [0.001, 0.352]], 20, { rot: [0.05, 0, 0.03] })
        h.paint(crew.trim, metal).box(0.168, 0.088, 0.03, { at: [0, 0.217, -0.112], cut: 0.01, rot: [0.05, 0, 0.03] }).paint(0x120d10).box(0.136, 0.046, 0.02, { at: [0, 0.217, -0.124], cut: 0.005, rot: [0.05, 0, 0.03] }).paint(GUNDARK, metal).repeat(6, (i) => h.box(0.011, 0.036, 0.01, { at: [-0.045 + i * 0.018, 0.105, -0.122], rot: [0.05, 0, 0.2], cut: 0.002 })).repeat(8, (i) => h.ball(0.006, 0.006, 0.004, { at: [-0.073 + (i % 4) * 0.0487, 0.187 + Math.floor(i / 4) * 0.061, -0.13], detail: 0 }))
        h.tube([[-0.118, 0.3, 0], [-0.1, 0.38, 0.02], [0, 0.415, 0.03], [0.1, 0.38, 0.02], [0.118, 0.3, 0]], 0.0065, 7)
      } else if (who === 1) { // a mailbox, flag still up
        h.paint(0x3f6aa0, metal).cyl(0.131, 0.131, 0.3, 24, { at: [0, 0.245, 0], rot: [1.5708, 0, 0], cut: 0.008 }).box(0.262, 0.2, 0.3, { at: [0, 0.145, 0], cut: 0.016 }).box(0.266, 0.02, 0.31, { at: [0, 0.245, 0], cut: 0.006 })
        h.paint(PAPER, metal).box(0.2, 0.062, 0.012, { at: [0, 0.212, -0.153], cut: 0.004 }).paint(0x120d10).box(0.17, 0.036, 0.012, { at: [0, 0.212, -0.158], cut: 0.004 }).paint(crew.trim, metal).box(0.12, 0.05, 0.01, { at: [0, 0.12, -0.154], cut: 0.003 }).paint(0x2a2226).repeat(3, (i) => h.box(0.09 - i * 0.02, 0.005, 0.004, { at: [0, 0.132 - i * 0.012, -0.161], cut: 0.001 }))
        h.paint(0xc22820, metal).box(0.012, 0.15, 0.022, { at: [0.14, 0.3, 0.02], cut: 0.003 }).box(0.012, 0.05, 0.075, { at: [0.14, 0.355, -0.012], cut: 0.003 }).paint(STEEL, metal).ball(0.016, 0.016, 0.01, { at: [0.14, 0.235, 0.02], detail: 1 })
      } else { // an old screen with the back knocked out
        h.paint(0xc9bc9a, { rough: 0.6 }).clay(new Clay(0.0115 * fine).block([0, 0.2, 0.02], [0.14, 0.125, 0.12], { round: 0.022 }).block([0, 0.205, 0.14], [0.09, 0.08, 0.05], { round: 0.02, k: 0.03 }).block([-0.022, 0.208, -0.125], [0.092, 0.086, 0.04], { round: 0.02, cut: true, k: 0.008 }).ball([0, 0.06, 0.01], [0.085, 0.06, 0.085], { cut: true, k: 0.01 }))
        h.paint(0x152420, { rough: 0.15 }).box(0.188, 0.176, 0.01, { at: [-0.022, 0.208, -0.088], cut: 0.004 }).paint(GUNDARK, metal).cyl(0.014, 0.012, 0.02, 9, { at: [0.11, 0.26, -0.104], rot: [-1.57, 0, 0] }).cyl(0.014, 0.012, 0.02, 9, { at: [0.11, 0.215, -0.104], rot: [-1.57, 0, 0] }).repeat(4, (i) => h.box(0.03, 0.005, 0.006, { at: [0.11, 0.17 - i * 0.012, -0.101], cut: 0.001 })).tube([[0.03, 0.32, 0.03], [0.1, 0.5, 0.06]], 0.0035, 5).tube([[-0.02, 0.32, 0.03], [-0.12, 0.47, 0.02]], 0.0035, 5)
        h.paint(0x6fe0a0, { glow: 0.5 }).repeat(5, (i) => h.box(0.15, 0.003, 0.002, { at: [-0.022, 0.146 + i * 0.03, -0.0945], cut: 0.0005 }))
      }
    }, fine)
    all.push(who === 0 ? slit(0xffa52e, 0.218, -0.131, 0.112) : who === 1 ? slit(0xffd060, 0.212, -0.162, 0.13) : slit(0x7dffb0, 0.214, -0.096, 0.13))
    return all
  }
  if (sort === 1) return buildHead(name, neck, { skin, lips: skin, brow: 0, eye: 0, mask: 'half' }, (h) => { // rubber mask and goggles
    const m = new Clay(0.0088 * fine).ball([0, 0.145, -0.05], [0.06, 0.058, 0.064]).ball([0, 0.17, -0.085], [0.036, 0.04, 0.034], { k: 0.02 }).limb([[0, 0.122, -0.1], [0, 0.116, -0.128]], [0.03, 0.026], { k: 0.012 }).limb([[0.05, 0.13, -0.085], [0.066, 0.12, -0.105]], 0.028, { k: 0.014, both: true }).limb([[0.03, 0.186, -0.098], [0.058, 0.172, -0.07]], 0.009, { k: 0.008, both: true })
    h.paint(0x4a4446, { rough: 0.45 }).clay(m).paint(GUNDARK, metal).cyl(0.021, 0.024, 0.02, 12, { at: [0, 0.115, -0.15], rot: [-1.45, 0, 0] }).repeat(3, (i) => h.box(0.034, 0.004, 0.006, { at: [0, 0.122 - i * 0.008, -0.162], rot: [-0.1, 0, 0], cut: 0.001 }))
    for (const s of [-1, 1]) {
      h.paint(STEEL, metal).cyl(0.036, 0.036, 0.034, 16, { at: [s * 0.072, 0.114, -0.112], rot: [-1.5, 0, s * -0.65] }).paint(GUNDARK, metal).cyl(0.027, 0.027, 0.01, 12, { at: [s * 0.0845, 0.1145, -0.128], rot: [-1.5, 0, s * -0.65] })
      if (who !== 2) h.paint(STEEL, metal).lathe([[0.033, -0.016], [0.036, -0.012], [0.036, 0.01], [0.031, 0.015], [0.027, 0.01]], 16, { at: [s * 0.036, 0.209, -0.099], rot: [-1.5, 0, s * -0.2] }).paint(look.trim === crew.trim && who ? 0xffb040 : 0x5fc8b8, { glow: 0.55, rough: 0.2 }).ball(0.0265, 0.006, 0.0265, { at: [s * 0.0385, 0.2095, -0.1085], rot: [-1.5, 0, s * -0.2], detail: 2 })
      h.paint(crew.dark, leather).tube([[s * 0.055, 0.15, -0.06], [s * 0.078, 0.155, 0.0], [s * 0.06, 0.16, 0.085], [0, 0.165, 0.105]], 0.007, 5)
    }
    if (who === 2) h.paint(crew.trim, metal).box(0.15, 0.058, 0.04, { at: [0, 0.21, -0.088], cut: 0.014 }).paint(0xffb040, { glow: 0.6, rough: 0.2 }).box(0.124, 0.034, 0.02, { at: [0, 0.21, -0.104], cut: 0.008 })
    h.paint(crew.dark, leather).loft([[0.193, 0.078, 0.1, 0, 0.006], [0.197, 0.082, 0.104, 0, 0.006], [0.221, 0.083, 0.106, 0, 0.007], [0.225, 0.079, 0.102, 0, 0.007]], 18, { square: 2.1 })
    if (who === 0) { const c = new Clay(0.0095 * fine); for (let i = 0; i < 8; i++) { const a = -0.8 + i * 0.3, l = 0.06 + Math.sin(i * 0.5 + 0.4) * 0.035; c.limb([[0, 0.235 + Math.cos(a) * 0.075, 0.01 + Math.sin(a) * 0.09], [(i % 2 - 0.5) * 0.01, 0.235 + Math.cos(a) * (0.08 + l), 0.018 + Math.sin(a) * (0.095 + l)]], [0.021, 0.006], { k: 0.01 }) } locks(h, look.coats[0], c, 8, 0.002); h.paint(0x2a1c1a, { skin: 'bark', rough: 0.95 }).clay(new Clay(0.011 * fine).ball([0, 0.243, 0.022], [0.0775, 0.081, 0.093]).block([0, 0.18, -0.06], [0.2, 0.08, 0.09], { cut: true, k: 0.01, rot: [0.5, 0, 0] })) }
    if (who === 1) { // a hood, pulled up
      const c = new Clay(0.0125 * fine).ball([0, 0.225, 0.018], [0.102, 0.118, 0.122]).ball([0, 0.3, 0.085], [0.05, 0.05, 0.07], { k: 0.04 }).limb([[0.085, 0.09, 0.03], [0.1, 0.01, 0.03]], [0.05, 0.05], { k: 0.04, both: true }).ball([0, 0.185, -0.07], [0.0815, 0.115, 0.13], { cut: true, k: 0.012 }).fold(drape(0.16, 0.007, 0.0, 0.33)); h.paint(crew.other, worn).clay(c)
    }
    if (who === 2) { // a traffic cone. It was there.
      h.paint(0xe8642a, { rough: 0.5 }).lathe([[0.115, 0], [0.09, 0.015], [0.022, 0.24], [0.014, 0.245], [0.001, 0.245]], 18, { at: [0, 0.275, 0.015], rot: [0.16, 0, -0.1] }).box(0.25, 0.022, 0.25, { at: [0, 0.272, 0.014], rot: [0.16, 0.3, -0.1], cut: 0.008 }).paint(PAPER, { rough: 0.4 }).lathe([[0.0705, 0.07], [0.0525, 0.13]], 18, { at: [0, 0.2765, 0.015], rot: [0.16, 0, -0.1] })
    }
  }, fine)
  const beard = who === 1 ? 0x8a8480 : who === 2 ? 0x1f1614 : 0x5a3320, hair = (h: Kit, c: Clay, n?: number) => locks(h, beard, c, n)
  const all = buildHead(name, neck, { skin, lips: 0x8a4a3c, brow: beard, eye: who === 1 ? 0x4a7a90 : 0x4a3018, jaw: 1.06, nose: who === 1 ? 1.25 : 1.1, ridge: 1.2, crooked: who === 1 ? 0 : 0.003, age: who === 1 ? 1.3 : 0.6, open: 0.82 }, (h) => {
    if (who === 0) { // eyeshade and a pencil behind the ear
      hair(h, new Clay(0.0095 * fine).ball([0, 0.25, 0.022], [0.081, 0.085, 0.099]).ball([0.066, 0.2, 0.01], [0.016, 0.04, 0.028], { k: 0.014, both: true }).block([0, 0.17, -0.09], [0.2, 0.09, 0.06], { cut: true, k: 0.014, rot: [0.3, 0, 0] }).ball([0, 0.1, 0.05], [0.1, 0.07, 0.1], { cut: true, k: 0.01 }))
      h.paint(crew.dark, leather).loft([[0.248, 0.083, 0.106, 0, 0.006], [0.252, 0.087, 0.11, 0, 0.006], [0.274, 0.084, 0.106, 0, 0.007], [0.278, 0.079, 0.1, 0, 0.007]], 18, { square: 2.1 }).paint(0x3f9f56, { rough: 0.2, glow: 0.08 }).plate([[-0.083, 0], [0.083, 0], [0.095, 0.03], [0.086, 0.066], [0.05, 0.092], [-0.05, 0.092], [-0.086, 0.066], [-0.095, 0.03]], 0.006, { at: [0, 0.258, -0.07], rot: [-1.28, 0, 0] }).paint(0xe0a83a).cyl(0.004, 0.004, 0.13, 6, { at: [0.09, 0.215, -0.015], rot: [1.35, 0, 0.06] })
    } else if (who === 1) { // a wide hat that has been sat on
      h.paint(0x6a4a34, leather).clay(new Clay(0.0118 * fine).add({ k: 0.02 }, [0, 0.262, 0.008], 0.2, (x, y, z) => Math.max(Math.abs(y - (x * x * 3.2 - z * z * 1.0) + 0.006) - 0.0085, Math.hypot(x, z * 0.94) - 0.172) * 0.8).ball([0, 0.3, 0.012], [0.083, 0.075, 0.098], { k: 0.016 }).limb([[0, 0.385, -0.05], [0, 0.372, 0.07]], 0.022, { cut: true, k: 0.03 })).paint(crew.trim, leather).loft([[0.272, 0.085, 0.1, 0, 0.011], [0.294, 0.0855, 0.1005, 0, 0.011]], 18, { square: 2 })
      hair(h, new Clay(0.0095 * fine).ball([0, 0.225, 0.03], [0.08, 0.08, 0.093]).limb([[0.066, 0.2, 0.03], [0.06, 0.1, 0.05]], [0.026, 0.02], { k: 0.02, both: true }).block([0, 0.19, -0.09], [0.2, 0.12, 0.085], { cut: true, k: 0.014 }))
    } else { // a knitted cap, a headset and one tired eye under a patch
      h.paint(crew.trim, worn).clay(new Clay(0.0105 * fine).ball([0, 0.262, 0.014], [0.0845, 0.082, 0.103]).block([0, 0.2, 0], [0.2, 0.046, 0.2], { cut: true, k: 0.006, rot: [-0.16, 0, 0] }).fold((x, y, z) => Math.sin(Math.atan2(x, z - 0.014) * 26) * 0.0026 + (y < 0.268 - z * 0.16 ? 0.005 : 0))).ball(0.026, 0.024, 0.026, { at: [0, 0.352, 0.02], detail: 2, rough: 0.1 })
      h.paint(0x141012, leather).ball(0.021, 0.0165, 0.008, { at: [0.033, 0.2055, -0.0985], detail: 2 }).tube([[0.05, 0.214, -0.088], [0.083, 0.228, 0.0], [0.05, 0.245, 0.1]], 0.0028, 5).tube([[0.018, 0.214, -0.1], [-0.04, 0.24, -0.094], [-0.084, 0.25, 0.0]], 0.0028, 5)
      h.paint(GUNDARK, metal).cyl(0.034, 0.034, 0.03, 14, { at: [-0.09, 0.185, 0.01], rot: [0, 0, 1.57] }).tube([[-0.095, 0.165, 0], [-0.085, 0.12, -0.06], [-0.045, 0.11, -0.108]], 0.0036, 5).ball(0.008, 0.007, 0.007, { at: [-0.043, 0.11, -0.11], detail: 1 })
    }
  }, fine)
  // Beards move with the jaw.
  const j = new Kit(name + '-beard'), c = new Clay(0.0088 * fine).ball([0, 0.103, -0.05], [0.054, 0.034, 0.052])
  if (who === 2) c.ball([0, 0.09, -0.066], [0.03, 0.03, 0.03], { k: 0.02 }); else c.ball([0, 0.07, -0.072], [0.036, 0.05, 0.03], { k: 0.03 }).ball([0.004, 0.032, -0.084], [0.018, 0.034, 0.016], { k: 0.024 })
  c.limb([[0.052, 0.12, -0.045], [0.068, 0.165, -0.012]], [0.019, 0.01], { k: 0.02, both: true }).ball([0, 0.135, -0.103], [0.024, 0.012, 0.03], { cut: true, k: 0.008 }).ball([0, 0.125, 0.02], [0.056, 0.06, 0.058], { cut: true, k: 0.01 })
  j.group({ at: [0, neck, 0] }, () => locks(j, beard, c, 20, 0.0035)); all.push([j.done(), B.jaw])
  const st = new Kit(name + '-stache'); st.group({ at: [0, neck, 0] }, () => locks(st, beard, new Clay(0.0078 * fine).limb([[0, 0.1525, -0.108], [0.02, 0.1495, -0.103], [0.037, 0.1365, -0.083]], [0.0078, 0.0088, 0.0038], { k: 0.006, both: true }), 30, 0.0015)); all.push([st.done(), B.head])
  return all
}

/** What each sort carries. It rests in the hands at HELD, and points along -z. */
export const HELD: [number, number, number] = [0.076, 0.262, -0.3]
export function buildArm(sort: number, look: Crew): THREE.BufferGeometry {
  const k = new Kit(`arm-${sort}`), metal = { metal: 0.25, rough: 0.45 } as const, wood = { skin: 'wood', rough: 0.7 } as const
  if (sort === 1) { // short, fat and loud
    k.paint(GUN, metal).box(0.05, 0.07, 0.2, { at: [0, 0, 0.03], cut: 0.01 })
    k.paint(look.coats[0], metal); for (const x of [-1, 1]) k.cyl(0.028, 0.024, 0.3, 10, { at: [x * 0.027, 0.012, -0.2], rot: [1.57, 0, 0] })
    k.paint(GUNDARK, metal).lathe([[0.03, 0], [0.034, 0.02], [0.05, 0.075], [0.046, 0.08], [0.026, 0.03]], 12, { at: [-0.027, 0.012, -0.33], rot: [-1.57, 0, 0] }).lathe([[0.03, 0], [0.034, 0.02], [0.05, 0.075], [0.046, 0.08], [0.026, 0.03]], 12, { at: [0.027, 0.012, -0.33], rot: [-1.57, 0, 0] })
    k.paint(look.trim, metal).box(0.12, 0.018, 0.03, { at: [0, 0.03, -0.12], cut: 0.004 }).box(0.12, 0.018, 0.03, { at: [0, 0.03, -0.26], cut: 0.004 })
    k.paint(0x7c5334, wood).box(0.05, 0.036, 0.12, { at: [0, -0.03, -0.16], cut: 0.012 }).box(0.032, 0.09, 0.04, { at: [0, -0.065, 0.1], rot: [0.4, 0, 0], cut: 0.01 }).box(0.034, 0.05, 0.12, { at: [0.004, -0.02, 0.18], rot: [0.2, 0, 0], cut: 0.01 })
    k.paint(PAPER, { skin: 'cloth' }).box(0.056, 0.076, 0.03, { at: [0, 0, -0.02], cut: 0.008 })
    return k.done()
  }
  if (sort === 2) { // as long as a complaint
    k.paint(GUN, metal).box(0.036, 0.056, 0.26, { at: [0, 0, 0.02], cut: 0.008 }).cyl(0.012, 0.011, 0.72, 10, { at: [0, 0.01, -0.46], rot: [1.57, 0, 0] })
    k.paint(GUNDARK, metal).box(0.034, 0.032, 0.07, { at: [0, 0.01, -0.84], cut: 0.006 }).tube([[0, -0.01, -0.42], [-0.07, -0.13, -0.47]], 0.007, 6).tube([[0, -0.01, -0.42], [0.07, -0.13, -0.47]], 0.007, 6)
    k.paint(look.trim, metal).cyl(0.026, 0.026, 0.19, 12, { at: [0, 0.07, 0.0], rot: [1.57, 0, 0] }).lathe([[0.026, 0], [0.036, 0.03], [0.036, 0.055], [0.03, 0.055]], 12, { at: [0, 0.07, -0.09], rot: [-1.57, 0, 0] }).paint(0xff4a30, { glow: 0.9 }).cyl(0.03, 0.03, 0.006, 12, { at: [0, 0.07, -0.14], rot: [1.57, 0, 0] }).paint(GUNDARK, metal).box(0.016, 0.03, 0.02, { at: [0, 0.038, -0.05], cut: 0.003 }).box(0.016, 0.03, 0.02, { at: [0, 0.038, 0.05], cut: 0.003 })
    k.paint(0x7c5334, wood).box(0.036, 0.04, 0.24, { at: [0, -0.016, -0.2], cut: 0.01 }).box(0.032, 0.055, 0.2, { at: [0.004, -0.02, 0.23], rot: [0.12, 0, 0], cut: 0.01 }).box(0.036, 0.11, 0.028, { at: [0.006, -0.03, 0.33], cut: 0.01 }).box(0.03, 0.08, 0.036, { at: [0, -0.06, 0.1], rot: [0.4, 0, 0], cut: 0.008 })
    k.paint(PAPER, { skin: 'cloth' }).box(0.044, 0.05, 0.05, { at: [0, -0.002, -0.33], cut: 0.008 }).box(0.03, 0.03, 0.03, { at: [0, 0.01, -0.6], cut: 0.006 })
    return k.done()
  }
  k.paint(GUN, metal).box(0.04, 0.062, 0.25, { at: [0, 0, 0.02], cut: 0.008 }).box(0.034, 0.042, 0.2, { at: [0, 0.006, -0.19], cut: 0.008 })
  k.paint(look.trim, metal).box(0.043, 0.024, 0.12, { at: [0, 0.02, 0.03], cut: 0.005 })
  k.paint(GUNDARK, metal).cyl(0.011, 0.011, 0.16, 10, { at: [0, 0.01, -0.36], rot: [1.57, 0, 0] }).cyl(0.018, 0.016, 0.05, 10, { at: [0, 0.01, -0.43], rot: [1.57, 0, 0] }).box(0.006, 0.026, 0.012, { at: [0, 0.036, -0.28], cut: 0.002 }).box(0.018, 0.02, 0.014, { at: [0, 0.042, 0.1], cut: 0.003 }).box(0.018, 0.012, 0.18, { at: [0, 0.035, -0.04], cut: 0.003 })
  k.box(0.028, 0.075, 0.036, { at: [0.0, -0.06, 0.1], rot: [0.35, 0, 0], cut: 0.008 }).tube([[0, -0.03, 0.05], [0, -0.06, 0.055], [0, -0.056, 0.085]], 0.004, 5)
  k.paint(0x7c5334, { skin: 'wood', rough: 0.7 }).box(0.032, 0.05, 0.17, { at: [0.004, -0.018, 0.22], rot: [0.12, 0.03, 0], cut: 0.01, top: [0.9, 1] }).box(0.034, 0.105, 0.028, { at: [0.008, -0.034, 0.305], rot: [0.05, 0, 0], cut: 0.01 }).box(0.037, 0.03, 0.13, { at: [0, -0.018, -0.16], cut: 0.008 })
  k.paint(look.coats[0], metal).cyl(0.05, 0.05, 0.042, 14, { at: [0, -0.07, 0], rot: [0, 0, 1.57], cut: 0.01 }).paint(PAPER, { skin: 'cloth' }).box(0.037, 0.048, 0.03, { at: [0, 0.006, -0.25], cut: 0.006 })
  return k.done()
}

/** An actual door, with the handle, the letterbox and the notice still on it. It is held in front, handle on the back. */
export function buildDoor(look: Crew): THREE.BufferGeometry {
  const k = new Kit('door'), metal = { metal: 0.25, rough: 0.45 } as const
  k.paint(look.coats[1], { rough: 0.6 }).box(0.94, 1.72, 0.07, { cut: 0.02 })
  k.paint(STEEL, metal); for (const s of [-1, 1]) k.box(0.06, 1.78, 0.1, { at: [s * 0.45, 0, 0], cut: 0.015 }).box(0.98, 0.08, 0.1, { at: [0, s * 0.85, 0], cut: 0.015 })
  k.box(0.9, 0.3, 0.03, { at: [0, -0.62, -0.045], cut: 0.01 }).box(0.9, 0.09, 0.03, { at: [0, 0.12, -0.045], cut: 0.01 })
  k.paint(0x8fd0d8, { rough: 0.2, glow: 0.12 }).box(0.5, 0.16, 0.09, { at: [0, 0.6, 0], cut: 0.01 }).paint(GUNDARK, metal).repeat(4, (i) => k.box(0.02, 0.2, 0.11, { at: [-0.18 + i * 0.12, 0.6, 0], cut: 0.004 })).box(0.56, 0.03, 0.12, { at: [0, 0.69, 0], cut: 0.006 }).box(0.56, 0.03, 0.12, { at: [0, 0.51, 0], cut: 0.006 })
  k.paint(look.trim, metal).box(0.26, 0.07, 0.03, { at: [0, -0.12, -0.05], cut: 0.008 }).ball(0.045, 0.045, 0.04, { at: [0.34, -0.12, -0.075], detail: 1 }).tube([[-0.2, 0.15, 0.06], [-0.2, 0.12, 0.13], [-0.2, -0.12, 0.13], [-0.2, -0.15, 0.06]], 0.018, 7)
  k.paint(PAPER, { rough: 0.95 }).box(0.34, 0.24, 0.012, { at: [-0.05, 0.32, -0.045], rot: [0, 0, 0.06], cut: 0.002 }).paint(0xc22820).box(0.26, 0.05, 0.006, { at: [-0.05, 0.36, -0.054], rot: [0, 0, 0.06], cut: 0.001 }).paint(0x2a2226).repeat(3, (i) => k.box(0.24 - i * 0.04, 0.014, 0.006, { at: [-0.06, 0.305 - i * 0.03, -0.054], rot: [0, 0, 0.06], cut: 0.001 }))
  k.paint(GUNDARK, metal); for (const [x, y] of [[-0.3, -0.3], [0.2, 0.0], [0.1, -0.45], [-0.15, 0.78]]) k.lathe([[0.03, 0], [0.034, 0.012], [0.012, 0.004]], 7, { at: [x, y, -0.037], rot: [-1.57, 0, 0] })
  return k.done()
}
/** A breastplate cut from a filing cabinet. You can see the drawer label, and the handle you will pull it off by. */
export function buildPlate(look: Crew): THREE.BufferGeometry {
  const k = new Kit('plate'), metal = { metal: 0.3, rough: 0.4 } as const
  k.paint(0xaab4ba, metal).box(0.4, 0.44, 0.05, { cut: 0.02, top: [1.12, 1] }).box(0.36, 0.17, 0.03, { at: [0, 0.1, -0.03], cut: 0.01 }).box(0.36, 0.17, 0.03, { at: [0, -0.1, -0.03], cut: 0.01 })
  k.paint(GUNDARK, metal); for (const y of [0.1, -0.1]) k.tube([[-0.06, y - 0.03, -0.04], [-0.06, y - 0.03, -0.075], [0.06, y - 0.03, -0.075], [0.06, y - 0.03, -0.04]], 0.009, 6)
  k.paint(PAPER, { rough: 0.95 }); for (const y of [0.1, -0.1]) k.box(0.1, 0.045, 0.01, { at: [0, y + 0.035, -0.047], cut: 0.002 })
  k.paint(look.trim, metal); for (const s of [-1, 1]) k.box(0.05, 0.1, 0.07, { at: [s * 0.17, 0.24, 0.0], cut: 0.012 }).box(0.06, 0.05, 0.07, { at: [s * 0.18, -0.2, 0], cut: 0.012 })
  return k.done()
}
