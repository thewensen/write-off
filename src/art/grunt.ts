import { flank, rail, round, side, weldOn } from './tiny'
import type * as THREE from 'three'
import { smooth, v3, type V3 } from '../core/math'
import { armWeigh, B, boots, buildHead, coatWeigh, drape, grime, hand, hangWeigh, JOINTS, legWeigh, locks, trousers, trunkWeigh, type Body, type P3, type Weigh } from './body'
import { bunch, Clay } from './clay'
import { Kit } from './kit'

/** Colours a crew wears. Every planet has its own. */
export interface Crew { coats: number[]; trim: number; dark: number; cloth: number }
export const CREWS: Crew[] = [
  { coats: [0x5e2a1e, 0x3d4a46, 0x6b5232], trim: 0xa5742a, dark: 0x2e2725, cloth: 0x5f523e },
  { coats: [0x7a5a2c, 0x3b4c4a, 0x552a30], trim: 0x9a8a52, dark: 0x2b2630, cloth: 0x544a50 },
  // Those who live on the planets you find yourself: undyed wool, sea blue, moss, chalk
  { coats: [0x8a7c62, 0x4a3a2e, 0x6e2f24], trim: 0x3f5a5e, dark: 0x332a24, cloth: 0x6b5f4a },
  { coats: [0x2c4a5e, 0x4e6068, 0x8a6a2c], trim: 0xb0542a, dark: 0x22282e, cloth: 0x46505a },
  { coats: [0x46552e, 0x6a6238, 0x3a3f36], trim: 0xa8862e, dark: 0x272a22, cloth: 0x55523a },
  { coats: [0x9a9484, 0x55504c, 0x7a5240], trim: 0x8a2c20, dark: 0x2c2a2c, cloth: 0x77705f },
]
const SKINTONES = [0xb07a56, 0x754830, 0xbd8a6c], STEEL = 0x6f7270, PAPER = 0xc8ba98, GUN = 0x4c5054, GUNDARK = 0x2d2f33, BONE = 0xc9b893, BLOOD = 0x5a1410, PIT = 0x0d0a0b

/** Something sharp: `l` long, pointing along `rot`. */
const spike = (k: Kit, at: P3, l: number, r: number, rot: P3 = [0, 0, 0]) => k.lathe([[r, -0.008], [0.0006, l]], Kit.far ? 3 : 5, { at, rot })
/** Links along a line. */
const chain = (k: Kit, pts: P3[], r = 0.012) => { if (Kit.far) { k.tube(pts, r * 0.6, 3); return } for (let i = 0; i < pts.length - 1; i++) { const a = v3(...pts[i]), b = v3(...pts[i + 1]), n = Math.max(1, Math.round(a.distanceTo(b) / (r * 2.1))); for (let j = 0; j < n; j++) { const q = a.clone().lerp(b, (j + 0.5) / n); k.lathe([[r * 0.55, -r * 0.24], [r * 1.05, -r * 0.24], [r * 1.05, r * 0.24], [r * 0.55, r * 0.24], [r * 0.55, -r * 0.24]], 6, { at: [q.x, q.y, q.z], rot: [1.57 * ((i + j) % 2) + 0.4, (i + j) % 2 ? 0.5 : 0, 0.9] }) } } }
/** A small skull, somebody's or something's. Looks along -z. */
const trophy = (k: Kit, at: P3, s: number, rot: P3 = [0, 0, 0]) => k.group({ at, rot, scale: [s, s, s] }, () => { k.paint(BONE, { rough: 0.8 }).ball(0.05, 0.05, 0.058, { at: [0, 0.01, 0], detail: 1 }).box(0.05, 0.04, 0.04, { at: [0, -0.038, -0.03], cut: 0.008, top: [1.2, 1.1] }).paint(PIT).ball(0.015, 0.016, 0.012, { at: [0.02, 0.0, -0.049], detail: 0 }).ball(0.015, 0.016, 0.012, { at: [-0.02, 0.0, -0.049], detail: 0 }).box(0.01, 0.014, 0.01, { at: [0, -0.02, -0.052], cut: 0.001 }).repeat(4, (i) => k.box(0.002, 0.016, 0.006, { at: [-0.015 + i * 0.01, -0.05, -0.0515], cut: 0.0004 })) })
/** What does not wash out: dark patches, thickest at `y`. */
const stained = (y: number, reach: number, color: number, much = 0.75) => (q: V3, c: THREE.Color) => { const m = Math.sin(q.x * 27 + q.y * 13 + 1) + Math.sin(q.y * 31 - q.x * 11) + Math.sin(q.x * 61 + q.y * 53) * 0.5; c.lerp(c.clone().setHex(color), much * smooth(0.35, 0.75, m + 1 - Math.abs(q.y - y) / reach)) }

/** Three sorts, told apart by their outline alone: a welder behind a bucket, a breather with tanks, and a clerk in a long coat. Each has three people in it. */
export const FACES = 3
const metal = { metal: 0.25, rough: 0.45 } as const, leather = { skin: 'cloth', rough: 0.75 } as const, worn = { skin: 'cloth', rough: 0.88 } as const, flesh = { skin: 'flesh', rough: 0.6, glow: -0.35 } as const

export function buildGrunt(sort: number, look: Crew, who = 0, fine = 1): Body {
  const crew = { ...look, coat: look.coats[(sort + who) % 3], other: look.coats[(sort + who + 1) % 3] }, skin = SKINTONES[(sort + who) % 3], name = `grunt-${sort}-${who}`, k = (n: string) => new Kit(`${name}-${n}`), W = JOINTS.waist, neck = W + JOINTS.neck
  const big = sort === 0, parts: Body['parts'] = []

  // Legs: heavy work trousers, pads strapped on the knees, boots that have walked a long way.
  const t = k('trousers'); t.paint(sort === 1 ? crew.dark : crew.cloth, worn); trousers(t, big ? 1.1 : 1, fine)
  const boot = k('boots'); boots(boot, sort === 2 ? 0x40291d : 0x2b2624, 0x171416, 0x6a5c48, sort === 2 ? 0.34 : 0.27, fine)
  const pads = k('pads'), knee = JOINTS.hip - JOINTS.knee
  for (const s of [-1, 1]) { const x = s * JOINTS.side, c = new Clay(0.012 * fine).ball([x, knee + 0.005, -0.052], [0.056, 0.074, 0.034]).ball([x, knee + 0.01, -0.02], [0.05, 0.08, 0.04], { cut: true, k: 0.006 }).limb([[x - 0.05, knee + 0.038, -0.05], [x + 0.05, knee + 0.038, -0.05]], 0.007, { cut: true, k: 0.004 }).limb([[x - 0.05, knee - 0.03, -0.05], [x + 0.05, knee - 0.03, -0.05]], 0.007, { cut: true, k: 0.004 })
    if (s > 0 || who !== 1) pads.paint(big ? STEEL : sort === 1 ? 0x59504a : 0x5c3f26, metal).clay(c)
    pads.paint(0x2a2426, worn).loft([[knee + 0.034, 0.072, 0.075, x, 0], [knee + 0.056, 0.073, 0.076, x, 0]], 12).loft([[knee - 0.06, 0.07, 0.074, x, 0.002], [knee - 0.04, 0.071, 0.075, x, 0.002]], 12)
  }
  if (sort !== 1) pads.paint(crew.dark, leather).loft([[0.715, 0.092, 0.095, 0.101, -0.004], [0.755, 0.095, 0.098, 0.1, -0.004]], 12).box(0.034, 0.13, 0.085, { at: [0.196, 0.69, -0.01], cut: 0.01 }).paint(GUN, metal).box(0.022, 0.1, 0.05, { at: [0.202, 0.79, -0.015], rot: [0.1, 0, 0], cut: 0.008 })

  // Body. Chest, back and shoulders first, then whatever is worn over them.
  const c = new Clay(0.0185 * fine), both = true, m = big ? 1.1 : 1, o = k('torso'), A = k('limbs'), hang = k('hang'), pack = k('pack'), pads2 = [k('padL'), k('padR')]
  c.ball([0, W + 0.27, 0.008], [0.158 * m, 0.185, 0.118 * m]).ball([0.072, W + 0.33, -0.055], [0.082 * m, 0.066, 0.058 * m], { k: 0.03, both }).ball([0, W + 0.08, 0], [0.142 * m, 0.14, 0.105 * m], { k: 0.05 }).ball([0, W - 0.03, 0.002], [0.165 * m, 0.095, 0.12 * m], { k: 0.04 })
    .limb([[0.03, W + 0.465, 0.03], [0.165, W + 0.435, 0.014]], [0.05 * m, 0.056 * m], { k: 0.035, both }).ball([0.11, W + 0.3, 0.06], [0.06 * m, 0.12, 0.05], { k: 0.04, both }).ball([0.205, W + 0.425, 0.01], [0.066 * m, 0.064 * m, 0.066 * m], { k: 0.035, both })
  const R: P3[] = [[0.205, W + 0.425, 0.012], [0.242, W + 0.31, 0.024], [0.256, W + 0.195, 0.038]], L: P3[] = [[-0.205, W + 0.425, 0.006], [-0.24, W + 0.31, -0.036], [-0.234, W + 0.195, -0.09]], r2: P3[] = [[0.256, W + 0.19, 0.042], [0.215, W + 0.188, -0.045], [0.125, W + 0.207, -0.155]], l2: P3[] = [[-0.234, W + 0.19, -0.09], [-0.17, W + 0.192, -0.185], [-0.035, W + 0.216, -0.325]]
  const joints: [P3[], P3[]] = [[L[0], L[2], [-0.045, W + 0.214, -0.316], [0.034, W + 0.23, -0.43]], [R[0], R[2], [0.125, W + 0.207, -0.155], [0.08, W + 0.215, -0.25]]]
  const sleeves = (q: Clay, a: number, b: number) => q.limb(R, [0.06 * a, 0.055 * a, 0.045 * a], { k: 0.03 }).limb(L, [0.06 * a, 0.055 * a, 0.045 * a], { k: 0.03 }).limb(r2, [0.045 * b, 0.047 * b, 0.034 * b], { k: 0.02 }).limb(l2, [0.045 * b, 0.047 * b, 0.034 * b], { k: 0.02 })
  const elbows = (q: Clay, deep = 0.011) => q.fold(bunch(v3(...R[2]), v3(0.3, -1, 0.2), 0.12, 0.042, deep)).fold(bunch(v3(...L[2]), v3(0, -1, -0.6), 0.12, 0.042, deep)).fold(bunch(v3(0.16, W + 0.36, -0.03), v3(1, 0.7, 0), 0.11, 0.045, deep * 0.4)).fold(bunch(v3(-0.16, W + 0.36, -0.04), v3(-1, 0.7, 0), 0.11, 0.045, deep * 0.4))
  if (big) { // bare arms that have carried doors for years
    o.paint(0x8d8068, worn).clay(c.fold(drape(0.16, 0.006, W - 0.06, W + 0.36)), { tint: (q, _n, col) => { if (Math.abs(q.x) > 0.165 + 0.03 * smooth(W + 0.34, W + 0.47, q.y)) col.setHex(skin).multiplyScalar(0.96); else stained(W + 0.28, 0.16, 0x3a2418, 0.7)(q, col); col.multiplyScalar(1 - 0.3 * smooth(W + 0.3, W + 0.1, q.y) * smooth(-0.02, -0.1, q.z)) } })
    const a = sleeves(new Clay(0.0155 * fine), 1.16, 1.18).ball([0.222, W + 0.4, 0.008], [0.07, 0.078, 0.07], { k: 0.02 }).ball([-0.222, W + 0.4, -0.002], [0.07, 0.078, 0.07], { k: 0.02 }).ball([0.232, W + 0.3, -0.018], [0.044, 0.07, 0.04], { k: 0.02 }).ball([-0.226, W + 0.3, -0.066], [0.044, 0.07, 0.04], { k: 0.02 }).ball([0.24, W + 0.2, 0.0], [0.044, 0.038, 0.055], { k: 0.02 }).ball([-0.215, W + 0.2, -0.13], [0.044, 0.038, 0.055], { k: 0.02 })
    A.paint(skin, flesh).clay(a, { tint: (q, _n, col) => { if (q.x > 0.1 && q.y > W + 0.3 && q.y < W + 0.36 && Math.sin(q.y * 190 + Math.sin(q.z * 60) * 1.4) > 0.1) col.lerp(col.clone().setHex(0x1c2528), 0.8); for (const [y, t, l] of [[0.37, 0.9, 0.05], [0.33, 1.0, 0.06], [0.24, -0.7, 0.05]]) { const z = q.z + 0.02, d = Math.abs(q.y - W - y - z * t); if (q.x < -0.1 && d < 0.007 && Math.abs(z) < l) col.setHex(0x6e2a20) }; if (Math.sin(q.x * 37 + q.y * 43) + Math.sin(q.z * 51 + q.y * 17) > 0.9) col.multiplyScalar(0.62) } }) // a tattoo of something official
  } else if (sort === 1) { // a ragged jacket with the sleeves rolled, and a quilted vest over it
    o.paint(crew.other, worn).clay(c.fold(drape(0.15, 0.006, W - 0.1, W + 0.4)), { tint: grime(W - 0.1, W + 0.25, 0.3) }); A.paint(crew.other, worn).clay(elbows(sleeves(new Clay(0.0165 * fine), 1.06, 1.06)), { tint: grime(W - 0.1, W + 0.25, 0.3) })
  } else { // the coat
    o.paint(crew.coat, leather).clay(c.fold(drape(0.14, 0.008, W - 0.1, W + 0.42)), { tint: grime(W - 0.15, W + 0.2, 0.25) }); A.paint(crew.coat, leather).clay(elbows(sleeves(new Clay(0.0165 * fine), 1.1, 1.08), 0.013), { tint: grime(W - 0.15, W + 0.2, 0.25) })
    const tail = k('tail'), q = new Clay(0.0185 * fine).add({ k: 0.01 }, [0, 0.78, 0.01], 0.36, (x, y, z) => { const h = 0.26, w = 0.168 + (0.23 - y) * 0.2, d = 0.126 + (0.23 - y) * 0.19; return Math.max((Math.hypot(x / w, z / d) - 1) * Math.min(w, d) * 0.9, (y > 0 ? y - h : -y - h) + (y < 0 ? 0.03 + Math.abs((Math.atan2(x, z) * 2.07 + 20) % 1 - 0.5) * 0.15 + Math.sin(Math.atan2(x, z) * 5) * 0.035 : 0)) })
      .add({ k: 0.012, cut: true }, [0, 0.68, -0.2], 0.36, (x, y, z) => Math.max(Math.abs(x) - 0.03 - Math.max(0, 0.16 - y) * 0.24, z - 0.12, y - 0.22)).fold(drape(0.11, 0.016, 0.46, 1.16)).fold(drape(0.24, 0.012, 0.4, 1.1))
    parts.push([tail.paint(crew.coat, leather).clay(q, { tint: (p, n, col) => { grime(0.45, 1.0, 0.7)(p, n, col); stained(0.75, 0.3, 0x1c1412, 0.6)(p, col) } }).done(), coatWeigh])
  }
  if (sort === 1) {
    const v = new Clay(0.0165 * fine).ball([0, W + 0.27, 0.006], [0.178, 0.185, 0.14]).ball([0, W + 0.1, 0.0], [0.166, 0.13, 0.13], { k: 0.05 }).ball([0.1, W + 0.42, 0.01], [0.075, 0.05, 0.085], { k: 0.04, both }).limb([[0, W + 0.5, -0.03], [0, W + 0.5, -0.03]], 0.068, { cut: true, k: 0.012 }).block([0, W + 0.24, -0.15], [0.016, 0.28, 0.05], { cut: true, k: 0.008 }).block([0, W - 0.07, 0], [0.3, 0.06, 0.3], { cut: true, k: 0.01 }).ball([0.25, W + 0.35, 0], [0.055, 0.11, 0.1], { cut: true, k: 0.01, both })
      .fold((_x, y) => (Math.abs(Math.sin(((y - W) / 0.078) * 3.1416)) - 0.55) * 0.017)
    o.paint(crew.coat, { skin: 'cloth', rough: 0.5 }).clay(v, { tint: grime(W, W + 0.3, 0.25) })
  }
  // Collar and scarf, belt, buckle, pouches
  const sc = new Clay(0.0125 * fine).limb([[0.06, W + 0.475, -0.045], [0.088, W + 0.49, 0.03], [0, W + 0.5, 0.082], [-0.088, W + 0.49, 0.03], [-0.06, W + 0.475, -0.045], [0, W + 0.455, -0.085], [0.06, W + 0.475, -0.045]], 0.027, { k: 0.02 }).limb([[0.07, W + 0.515, -0.03], [0.078, W + 0.525, 0.03], [0, W + 0.53, 0.07], [-0.078, W + 0.52, 0.03], [-0.055, W + 0.51, -0.05], [0.01, W + 0.495, -0.075], [0.07, W + 0.515, -0.03]], 0.021, { k: 0.012 }).limb([[-0.02, W + 0.45, -0.1], [-0.045, W + 0.37, -0.125], [-0.04, W + 0.3, -0.13]], [0.024, 0.027, 0.018], { k: 0.015, deep: 0.6 }).fold((x, y, z) => Math.sin(Math.atan2(x, z) * 11 + y * 120) * 0.0035)
  o.paint(sort === 1 ? 0x5e5138 : sort === 2 ? 0x4a2320 : 0x3e362c, worn).clay(sc)
  o.group({ at: [0, W, 0] }, () => {
    o.paint(crew.dark, leather).loft([[-0.075, 0.176 * m, 0.13 * m, 0, 0.002], [-0.07, 0.182 * m, 0.136 * m, 0, 0.002], [-0.034, 0.179 * m, 0.133 * m, 0, 0.002], [-0.029, 0.172 * m, 0.126 * m, 0, 0.002]], 18, { square: 2.3 }).paint(crew.trim, metal).box(0.058, 0.05, 0.014, { at: [0, -0.052, -0.137 * m], cut: 0.006 }).paint(0x201c1e).box(0.036, 0.028, 0.008, { at: [0, -0.052, -0.143 * m], cut: 0.003 })
    const pouch = (x: number, z: number, a: number, w: number, h: number) => o.group({ at: [x * m, -0.085, z * m], rot: [0, a, 0] }, () => o.paint(crew.cloth, leather).box(w, h, 0.042, { at: [0, 0, 0], cut: 0.01, top: [0.94, 0.85] }).box(w * 1.06, h * 0.36, 0.05, { at: [0, h * 0.33, -0.001], cut: 0.008 }).paint(crew.trim, metal).ball(0.006, 0.006, 0.004, { at: [0, h * 0.2, -0.027], detail: 0 }))
    pouch(-0.098, -0.118, 0.45, 0.066, 0.086); pouch(0.1, -0.116, -0.45, 0.056, 0.076); pouch(-0.182, 0.0, 1.5, 0.075, 0.1); pouch(-0.15, 0.085, 2.3, 0.07, 0.085)
    hang.group({ at: [0, W, 0] }, () => {
    hang.paint(0x55524e, metal); chain(hang, big ? [[-0.16, -0.06, -0.09], [-0.1, -0.14, -0.15], [-0.01, -0.15, -0.17], [0.08, -0.06, -0.15]] : [[0.17, -0.06, -0.05], [0.15, -0.16, -0.11], [0.08, -0.17, -0.14], [0.03, -0.07, -0.14]], 0.011)
    if (who !== 1) trophy(hang, [0.168, -0.15, -0.085], 0.95, [0.1, -0.9, 0.12]); else hang.paint(0x2c211c, leather).box(0.034, 0.2, 0.03, { at: [0.185, -0.15, -0.05], rot: [0.15, 0, 0.08], cut: 0.006 }).paint(0x3c2a1e, { skin: 'wood' }).cyl(0.014, 0.014, 0.09, 7, { at: [0.178, -0.01, -0.07], rot: [0.15, 0, 0.08] })
    })
    if (who === 2) o.paint(0x4a5638, metal).repeat(3, (i) => o.cyl(0.02, 0.022, 0.05, 8, { at: [0.155 - i * 0.022, -0.09, 0.07 + i * 0.022] }))
  })
  // Straps across the chest, and the form that says they are dead
  o.group({ at: [0, W, 0] }, () => {
    const z = sort === 1 ? -0.022 : big ? -0.014 : 0
    if (!big) { o.paint(crew.dark, leather).tube([[-0.14, -0.02, -0.108 + z], [-0.07, 0.12, -0.122 + z], [0.05, 0.3, -0.131 + z], [0.125, 0.43, -0.085 + z * 0.5], [0.13, 0.5, 0.015], [0.06, 0.37, 0.142], [-0.13, 0.0, 0.125]], 0.0135, 6).paint(crew.trim, metal).box(0.036, 0.04, 0.012, { at: [-0.01, 0.208, -0.141 + z], rot: [0.05, 0, -0.55], cut: 0.004 })
      o.paint(0xc9a04a, metal).repeat(5, (i) => o.cyl(0.0075, 0.006, 0.04, 6, { at: [-0.11 + i * 0.019, 0.045 + i * 0.03, -0.128 + z - i * 0.0015], rot: [0.1, 0, 1.0] })) }
    o.paint(PAPER, { rough: 0.95 }).plate([[-0.04, -0.055], [0.036, -0.052], [0.042, 0.046], [0.014, 0.056], [-0.038, 0.054]], 0.005, { at: [-0.085, 0.27, -0.128 + z * 1.2], rot: [0.05, 0.3, 0.1] }).paint(0x2a2226).repeat(4, (i) => o.box(0.05 - (i % 2) * 0.016, 0.0045, 0.004, { at: [-0.088, 0.298 - i * 0.014, -0.131 + z * 1.2], rot: [0.05, 0.3, 0.1], cut: 0.0005 })).paint(0x7e1f18).box(0.034, 0.014, 0.004, { at: [-0.072, 0.237, -0.1335 + z * 1.2], rot: [0.05, 0.3, 0.4], cut: 0.0005 })
    if (big) { // the welder's apron, and braces over the shoulders
      o.paint(0x4d3324, leather).clay(new Clay(0.0165 * fine).add({ k: 0.01 }, [0, 0.04, -0.07], 0.38, (x, y, z2) => { const w = 0.158 + Math.max(0, 0.06 - y) * 0.06 - Math.max(0, y - 0.12) * 0.3, r = 0.1 + 0.055 * smooth(0.3, -0.1, y); return Math.max(Math.abs(Math.hypot(x * 0.62, z2 + 0.0) - r + 0.03 - 0.03 * smooth(0.24, 0.1, y) ) - 0.0135, Math.abs(x) - w, (y > 0 ? y : -y + 0.02 + Math.abs(((x + 1) * 13) % 1 - 0.5) * 0.09) - 0.285, z2 - 0.02) * 0.85 }).fold((x, y, z) => 0.005 + drape(0.1, 0.007, -0.3, 0.3)(x, y, z)), { tint: (q, _n, col) => { col.multiplyScalar(0.75 + 0.3 * Math.abs(Math.sin(q.x * 17 + q.y * 9))); stained(0.02, 0.24, BLOOD, 0.85)(q, col) } })
      o.paint(crew.trim, leather); for (const s of [-1, 1]) o.tube([[s * 0.09, 0.3, -0.15], [s * 0.12, 0.46, -0.08], [s * 0.115, 0.5, 0.02], [s * 0.07, 0.38, 0.13], [s * 0.04, 0.1, 0.13], [s * 0.05, -0.04, 0.128]], 0.014, 6).paint(STEEL, metal).ball(0.016, 0.016, 0.008, { at: [s * 0.09, 0.29, -0.158], detail: 1 }).paint(crew.trim, leather)
      o.paint(STEEL, metal).box(0.03, 0.15, 0.014, { at: [0.07, -0.02, -0.178], rot: [0, 0, 0.12], cut: 0.005 }).box(0.06, 0.035, 0.02, { at: [0.062, 0.06, -0.18], rot: [0, 0, 0.12], cut: 0.006 }).paint(0x6a3d24, leather).box(0.11, 0.1, 0.03, { at: [0.065, -0.07, -0.176], cut: 0.008 })
    }
  })
  // On the back
  pack.group({ at: [0, W, sort === 1 ? 0.03 : big ? 0.01 : 0.004] }, () => {
    if (sort === 1) { pack.paint(STEEL, metal); for (const s of [-1, 1]) pack.cyl(0.052, 0.052, 0.36, 14, { at: [s * 0.06, 0.25, 0.17], cut: 0.022 }).cyl(0.015, 0.015, 0.05, 8, { at: [s * 0.06, 0.45, 0.17] }).paint(crew.coat, metal).cyl(0.0535, 0.0535, 0.07, 14, { at: [s * 0.06, 0.31, 0.17] }).paint(STEEL, metal); pack.paint(crew.trim, metal).box(0.23, 0.026, 0.12, { at: [0, 0.38, 0.165], cut: 0.006 }).box(0.23, 0.026, 0.12, { at: [0, 0.14, 0.165], cut: 0.006 }); pack.paint(crew.dark).tube([[0.057, 0.47, 0.17], [0.14, 0.53, 0.09], [0.125, 0.57, -0.06], [0.06, 0.6, -0.125]], 0.012, 7).tube([[-0.057, 0.47, 0.17], [-0.15, 0.51, 0.07], [-0.12, 0.55, -0.07], [-0.06, 0.59, -0.125]], 0.012, 7) } else {
      const p = new Clay(0.017 * fine).block([0, 0.24, 0.18], [0.135, 0.165, 0.068], { round: 0.05 }).block([0, 0.17, 0.25], [0.09, 0.07, 0.03], { round: 0.022, k: 0.014 }).ball([0.14, 0.2, 0.18], [0.035, 0.08, 0.05], { k: 0.016, both }).block([0, 0.39, 0.19], [0.14, 0.03, 0.078], { round: 0.024, k: 0.006 }).fold(bunch(v3(0, 0.3, 0.24), v3(0.2, 1, 0), 0.2, 0.07, 0.008))
      pack.paint(crew.dark, leather).clay(p); pack.paint(crew.trim, metal); for (const s of [-1, 1]) pack.box(0.022, 0.03, 0.01, { at: [s * 0.07, 0.3, 0.252], cut: 0.003 })
      pack.paint(crew.cloth, worn).clay(new Clay(0.016 * fine).limb([[-0.19, 0.465, 0.17], [0.19, 0.465, 0.17]], 0.056).fold((x, y, z) => Math.sin(Math.atan2(y - 0.465, z - 0.17) * 3 + x * 30) * 0.006)); pack.paint(crew.dark, leather); for (const x of [-0.09, 0.09]) pack.lathe([[0.058, -0.01], [0.062, -0.008], [0.062, 0.008], [0.058, 0.01]], 12, { at: [x, 0.465, 0.17], rot: [0, 0, 1.57] })
      pack.paint(PAPER, { rough: 0.95 }).repeat(3, (i) => pack.cyl(0.014, 0.014, 0.24, 8, { at: [0.1 + i * 0.02, 0.42, 0.2 + (i % 2) * 0.03], rot: [0.12 * i, 0, -0.12 - i * 0.06] })); if (who === 1) pack.paint(STEEL, metal).tube([[-0.11, 0.3, 0.2], [-0.13, 0.75, 0.22]], 0.004, 5).paint(0xc22820).ball(0.01, 0.01, 0.01, { at: [-0.13, 0.755, 0.22], detail: 1 })
    }
  })
  // Gloves, cuffs, pads and plates on the arms
  const glove = big ? 0x4a3222 : crew.dark
  A.paint(glove, leather); hand(A, { at: [0.1, W + 0.207, -0.19], half: [0.02, 0.043, 0.042], rot: [-0.2, 0.35, 0.1] }, [...[0, 1, 2].map((i): P3[] => [[0.106, W + 0.228 - i * 0.022, -0.222], [0.077, W + 0.225 - i * 0.022, -0.245], [0.049, W + 0.223 - i * 0.022, -0.225]]), [[0.102, W + 0.245, -0.2], [0.095, W + 0.251, -0.235], [0.09, W + 0.251, -0.266]]], 0.0118, fine)
  hand(A, { at: [0.034, W + 0.222, -0.378], half: [0.042, 0.02, 0.046], rot: [0, -0.5, 0.05] }, [...[0, 1, 2, 3].map((i): P3[] => [[0.07, W + 0.222, -0.354 - i * 0.022], [0.104, W + 0.24, -0.36 - i * 0.022], [0.1, W + 0.267, -0.361 - i * 0.022]]), [[0.022, W + 0.232, -0.352], [0.03, W + 0.25, -0.37], [0.038, W + 0.27, -0.38]]], 0.0118, fine)
  const cuff = new Clay(0.0135 * fine).limb([[0.175, W + 0.196, -0.098], [0.128, W + 0.206, -0.152]], [0.052, 0.043], { k: 0.01 }).limb([[-0.115, W + 0.203, -0.243], [-0.045, W + 0.214, -0.316]], [0.052, 0.043], { k: 0.01 }).limb([[0.18, W + 0.195, -0.092], [0.172, W + 0.196, -0.101]], 0.056, { k: 0.006 }).limb([[-0.122, W + 0.202, -0.236], [-0.113, W + 0.204, -0.245]], 0.056, { k: 0.006 }); A.clay(cuff)
  if (who !== 0) A.paint(0x9a8b70, worn).clay(new Clay(0.0125 * fine).limb([[-0.232, W + 0.19, -0.1], [-0.18, W + 0.192, -0.175]], [0.053, 0.053], { k: 0.01 }).fold((x, _y, z) => Math.sin((x - z) * 190) * 0.003), { tint: (q, _n, col) => stained(W + 0.2, 0.09, BLOOD, 0.8)(q, col) })
  A.paint(crew.dark, leather); for (const [x, y, z] of [[0.266, W + 0.19, 0.062], [-0.254, W + 0.185, -0.078]]) A.ball(0.046, 0.054, 0.034, { at: [x, y, z], rot: [0, x > 0 ? 0.6 : -0.9, 0], detail: 2 })
  const pad = pads2[1]; pad.group({ at: [0, W, 0] }, () => {
    if (sort === 1) { pad.paint(0x3a3638, { rough: 0.85 }).lathe([[0.045, -0.03], [0.08, -0.036], [0.096, -0.018], [0.096, 0.018], [0.08, 0.036], [0.045, 0.03]], 18, { at: [0.232, 0.435, 0.012], rot: [0.1, 0, -1.0] }).repeat(12, (i) => { const a = (i / 12) * 6.283; pad.group({ at: [0.232, 0.435, 0.012], rot: [0.1, 0, -1.0] }, () => pad.box(0.014, 0.034, 0.02, { at: [Math.cos(a) * 0.097, 0, Math.sin(a) * 0.097], rot: [0, -a, 0], cut: 0.004 })) }); pad.paint(0x77736a, metal); for (let i = 0; i < 7; i++) { const a = -0.9 + i * 0.62; pad.group({ at: [0.232, 0.435, 0.012], rot: [0.1, 0, -1.0] }, () => spike(pad, [Math.cos(a) * 0.09, 0, Math.sin(a) * 0.09], 0.085, 0.0085, [0, -a, -1.57])) } } else if (who !== 1 || big) {
      pad.paint(sort ? 0x5c4a36 : STEEL, metal).group({ at: [0.218, 0.458, 0.012], rot: [0, 0, -0.62], scale: [1.08, 1.08, 1.08] }, () => { pad.loft([[-0.03, 0.082, 0.09], [0.0, 0.08, 0.087], [0.026, 0.06, 0.068], [0.038, 0.03, 0.036]], 14, { square: 2.8 }).loft([[-0.03, 0.074, 0.082, 0.03], [-0.052, 0.076, 0.084, 0.034], [-0.03, 0.08, 0.088, 0.03]], 14, { square: 2.8 }).loft([[-0.055, 0.07, 0.076, 0.06], [-0.078, 0.071, 0.078, 0.064], [-0.055, 0.075, 0.082, 0.06]], 14, { square: 2.8 }); pad.paint(0x8a857a, metal); for (const [x, y, z, l, t] of [[0.0, 0.03, 0.0, 0.11, 0.0], [0.05, 0.012, -0.035, 0.09, -0.6], [0.05, 0.012, 0.035, 0.09, -0.6]]) spike(pad, [x, y, z], l, 0.0125, [0, 0, t]); pad.paint(GUNDARK, metal); for (const [x, z] of [[-0.045, 0.05], [-0.045, -0.05], [0.045, 0.05], [0.045, -0.05]]) pad.ball(0.008, 0.006, 0.008, { at: [x, 0.018, z], detail: 0 }) }) }
  })
  const shoulder = (i: number): [THREE.BufferGeometry, Weigh] => [pads2[i].done(), () => [B.torso, B.arms[i][0], 0.6]]
  parts.push([t.done(), legWeigh], [boot.done(), legWeigh], [pads.done(), legWeigh], [o.done(), trunkWeigh], [A.done(), armWeigh(joints, big ? 1.15 : 1, (x, z) => x > 0.02 && z > -0.29)], [hang.done(), hangWeigh], [pack.done(), B.pack], ...headOf(sort, who, crew, look, skin, neck, name, fine))
  if (pads2[1].size) parts.push(shoulder(1))
  return { parts, neck, arms: joints }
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
        h.paint(BLOOD, { rough: 0.9 }).plate([[-0.1, 0], [-0.03, 0.02], [0.06, 0.012], [0.09, 0.03], [0.085, 0.05], [0.0, 0.045], [-0.09, 0.028]], 0.003, { at: [0, 0.27, -0.1135], rot: [0.02, 0, -0.35] })
        h.paint(0x59524a, metal).box(0.11, 0.1, 0.012, { at: [0.1, 0.13, -0.065], rot: [0, -1.0, 0.1], cut: 0.004 }).box(0.09, 0.07, 0.012, { at: [-0.095, 0.28, -0.05], rot: [0, 1.05, -0.15], cut: 0.004 }).paint(0x77736a, metal); for (const [x, t] of [[-0.085, 0.75], [-0.045, 0.35], [0, 0], [0.045, -0.35], [0.085, -0.75]]) spike(h, [x, 0.342 - Math.abs(x) * 0.25, 0.01], 0.1 - Math.abs(x) * 0.3, 0.011, [0, 0, t])
      } else if (who === 1) { // boiler plate, riveted shut, with teeth cut into it
        h.paint(0x3c3a3a, metal).loft([[0.02, 0.112, 0.12, 0, 0.0], [0.09, 0.122, 0.134, 0, -0.004], [0.2, 0.12, 0.13, 0, 0.0], [0.29, 0.104, 0.116, 0, 0.006], [0.345, 0.062, 0.072, 0, 0.012], [0.362, 0.02, 0.024, 0, 0.014]], 12, { square: 2.5 })
        h.paint(0x5c4636, metal).box(0.034, 0.3, 0.026, { at: [0, 0.2, -0.128], rot: [-0.06, 0, 0], cut: 0.007 }).box(0.212, 0.03, 0.03, { at: [0, 0.252, -0.118], rot: [0.06, 0, 0], cut: 0.008 }).box(0.212, 0.022, 0.03, { at: [0, 0.176, -0.122], cut: 0.006 }).paint(PIT).box(0.17, 0.034, 0.02, { at: [0, 0.213, -0.126], cut: 0.004 })
        h.paint(PIT).plate([[-0.09, 0.022], [0.09, 0.022], [0.075, -0.03], [-0.075, -0.03]], 0.006, { at: [0, 0.115, -0.1345] }).paint(0x8a857a, metal).repeat(7, (i) => spike(h, [-0.072 + i * 0.024, 0.14, -0.14], 0.032, 0.011, [3.14, 0, 0])).repeat(6, (i) => spike(h, [-0.06 + i * 0.024, 0.086, -0.139], 0.028, 0.01)).paint(0x8a857a, metal).repeat(10, (i) => h.ball(0.007, 0.007, 0.005, { at: [-0.096 + (i % 5) * 0.048, i < 5 ? 0.252 : 0.176, -0.136], detail: 0 }))
        for (const e of [-1, 1]) h.paint(0x4a4440, metal).tube([[e * 0.105, 0.29, 0.02], [e * 0.16, 0.33, 0.0], [e * 0.175, 0.41, -0.05]], [0.022, 0.016, 0.002], 7)
      } else { // the skull of something that had horns, over a steel mask
        h.paint(0x35302e, metal).loft([[0.02, 0.1, 0.11, 0, 0.005], [0.12, 0.1, 0.112, 0, 0.0], [0.26, 0.096, 0.112, 0, 0.008], [0.33, 0.05, 0.06, 0, 0.014]], 12)
        const q = new Clay(0.0105 * fine).ball([0, 0.262, -0.02], [0.104, 0.082, 0.118]).limb([[0, 0.225, -0.1], [0, 0.15, -0.165], [0, 0.1, -0.19]], [0.066, 0.045, 0.033], { k: 0.03 }).ball([0.07, 0.212, -0.075], [0.036, 0.024, 0.045], { k: 0.02, both: true }).limb([[0.012, 0.268, -0.128], [0.066, 0.262, -0.105]], [0.014, 0.016], { k: 0.014, both: true }).ball([0.05, 0.232, -0.13], [0.026, 0.021, 0.04], { cut: true, k: 0.006, both: true }).ball([0.013, 0.118, -0.222], [0.009, 0.02, 0.022], { cut: true, k: 0.004, both: true }).ball([0, 0.15, -0.02], [0.088, 0.1, 0.11], { cut: true, k: 0.01 })
          .limb([[0.01, 0.33, -0.09], [-0.012, 0.3, -0.12], [0.012, 0.27, -0.145]], 0.0035, { cut: true, k: 0.003 }).limb([[0.085, 0.29, 0.0], [0.17, 0.31, 0.02], [0.215, 0.38, 0.0], [0.2, 0.46, -0.05]], [0.03, 0.025, 0.016, 0.003], { k: 0.02, both: true }).fold((x, y) => (Math.abs(x) > 0.11 ? Math.sin(Math.abs(x) * 190 + y * 150) * 0.0022 : 0))
        h.paint(BONE, { skin: 'rock', rough: 0.8 }).clay(q, { tint: (p, _n, col) => { if (Math.abs(p.x) > 0.1) col.multiplyScalar(0.62 - Math.max(0, p.y - 0.36) * 2.4); stained(0.2, 0.09, BLOOD, 0.55)(p, col) } }).paint(BONE, { rough: 0.7 }).repeat(6, (i) => spike(h, [(i - 2.5) * 0.0115, 0.088 + Math.abs(i - 2.5) * 0.004, -0.2 + Math.abs(i - 2.5) * 0.006], 0.028, 0.0062, [3.14, 0, 0]))
        h.paint(0x2e2723, leather).loft([[0.255, 0.108, 0.124, 0, -0.016], [0.272, 0.107, 0.122, 0, -0.016]], 16)
      }
    }, fine)
    all.push(who === 0 ? slit(0xff7a1e, 0.218, -0.131, 0.112) : who === 1 ? slit(0xff5a1e, 0.212, -0.137, 0.13) : slit(0xff3a1a, 0.232, -0.108, 0.13))
    return all
  }
  if (sort === 1) return buildHead(name, neck, { skin, lips: skin, brow: 0, eye: 0, mask: 'half' }, (h) => { // rubber mask and goggles
    const m = new Clay(0.0088 * fine).ball([0, 0.145, -0.05], [0.06, 0.058, 0.064]).ball([0, 0.17, -0.085], [0.036, 0.04, 0.034], { k: 0.02 }).limb([[0, 0.122, -0.1], [0, 0.116, -0.128]], [0.03, 0.026], { k: 0.012 }).limb([[0.05, 0.13, -0.085], [0.066, 0.12, -0.105]], 0.028, { k: 0.014, both: true }).limb([[0.03, 0.186, -0.098], [0.058, 0.172, -0.07]], 0.009, { k: 0.008, both: true })
    h.paint(0x2f2a2a, { rough: 0.55 }).clay(m).paint(GUNDARK, metal).cyl(0.021, 0.024, 0.02, 12, { at: [0, 0.115, -0.15], rot: [-1.45, 0, 0] }).repeat(3, (i) => h.box(0.034, 0.004, 0.006, { at: [0, 0.122 - i * 0.008, -0.162], rot: [-0.1, 0, 0], cut: 0.001 }))
    h.paint(BONE, { rough: 0.9 }); for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.0165, z = -0.129 + Math.abs(x) * 0.5; h.plate([[-0.0065, 0], [0.0065, 0], [0.001, -0.022]], 0.004, { at: [x, 0.164 - Math.abs(x) * 0.25, z + 0.002], rot: [-0.25, x * -9, 0] }) }
    for (const s of [-1, 1]) {
      h.paint(STEEL, metal).cyl(0.036, 0.036, 0.034, 16, { at: [s * 0.072, 0.114, -0.112], rot: [-1.5, 0, s * -0.65] }).paint(GUNDARK, metal).cyl(0.027, 0.027, 0.01, 12, { at: [s * 0.0845, 0.1145, -0.128], rot: [-1.5, 0, s * -0.65] })
      if (who !== 2) h.paint(STEEL, metal).lathe([[0.033, -0.016], [0.036, -0.012], [0.036, 0.01], [0.031, 0.015], [0.027, 0.01]], 16, { at: [s * 0.036, 0.209, -0.099], rot: [-1.5, 0, s * -0.2] }).paint(look.trim === crew.trim && who ? 0xff8a2a : 0xd8b04a, { glow: 0.55, rough: 0.2 }).ball(0.0265, 0.006, 0.0265, { at: [s * 0.0385, 0.2095, -0.1085], rot: [-1.5, 0, s * -0.2], detail: 2 })
      h.paint(crew.dark, leather).tube([[s * 0.055, 0.15, -0.06], [s * 0.078, 0.155, 0.0], [s * 0.06, 0.16, 0.085], [0, 0.165, 0.105]], 0.007, 5)
    }
    if (who === 2) h.paint(crew.trim, metal).box(0.15, 0.058, 0.04, { at: [0, 0.21, -0.088], cut: 0.014 }).paint(0xffb040, { glow: 0.6, rough: 0.2 }).box(0.124, 0.034, 0.02, { at: [0, 0.21, -0.104], cut: 0.008 })
    h.paint(crew.dark, leather).loft([[0.193, 0.078, 0.1, 0, 0.006], [0.197, 0.082, 0.104, 0, 0.006], [0.221, 0.083, 0.106, 0, 0.007], [0.225, 0.079, 0.102, 0, 0.007]], 18, { square: 2.1 })
    if (who === 0) { const c = new Clay(0.0095 * fine); for (let i = 0; i < 8; i++) { const a = -0.8 + i * 0.3, l = 0.1 + Math.sin(i * 0.5 + 0.4) * 0.05 - (i % 3) * 0.018; c.limb([[0, 0.235 + Math.cos(a) * 0.075, 0.01 + Math.sin(a) * 0.09], [(i % 2 - 0.5) * 0.01, 0.235 + Math.cos(a) * (0.08 + l), 0.018 + Math.sin(a) * (0.095 + l)]], [0.021, 0.006], { k: 0.01 }) } locks(h, look.coats[0], c, 8, 0.002); h.paint(0x2a1c1a, { skin: 'bark', rough: 0.95 }).clay(new Clay(0.011 * fine).ball([0, 0.243, 0.022], [0.0775, 0.081, 0.093]).block([0, 0.18, -0.06], [0.2, 0.08, 0.09], { cut: true, k: 0.01, rot: [0.5, 0, 0] })) }
    if (who === 1) { // a hood, pulled up
      const c = new Clay(0.0125 * fine).ball([0, 0.225, 0.018], [0.102, 0.118, 0.122]).ball([0, 0.3, 0.085], [0.05, 0.05, 0.07], { k: 0.04 }).limb([[0.085, 0.09, 0.03], [0.1, 0.01, 0.03]], [0.05, 0.05], { k: 0.04, both: true }).ball([0, 0.185, -0.07], [0.0815, 0.115, 0.13], { cut: true, k: 0.012 }).fold(drape(0.16, 0.007, 0.0, 0.33)); h.paint(crew.other, worn).clay(c)
    }
    if (who === 2) { // a leather cap with the nails hammered out from inside
      h.paint(0x3a2a20, leather).clay(new Clay(0.0105 * fine).ball([0, 0.252, 0.014], [0.088, 0.09, 0.106]).limb([[0.078, 0.2, 0.02], [0.07, 0.12, 0.03]], [0.022, 0.018], { k: 0.02, both: true }).block([0, 0.18, -0.07], [0.2, 0.05, 0.09], { cut: true, k: 0.008 }).ball([0, 0.1, 0.02], [0.07, 0.09, 0.09], { cut: true, k: 0.01 }).fold((x, _y, z) => (Math.abs(x) < 0.006 || Math.abs(z - 0.01) < 0.005 ? 0.005 : 0)))
      h.paint(0x8a857a, metal); for (let i = 0; i < 17; i++) { const a = i * 2.4, t = 0.16 + Math.sqrt(i / 17) * 1.05, y = Math.cos(t), r = Math.sin(t), x = Math.cos(a) * r, z = Math.sin(a) * r; if (z < -0.75) continue; spike(h, [x * 0.084, 0.252 + y * 0.085, 0.014 + z * 0.101], 0.05 + (i % 3) * 0.014, 0.0055, [Math.atan2(z, y) * Math.sqrt(y * y + z * z), 0, -Math.asin(x)]) }
    }
  }, fine)
  const beard = who === 1 ? 0x77706a : who === 2 ? 0x17110f : 0x33201a, hair = (h: Kit, c: Clay, n?: number) => locks(h, beard, c, n)
  const all = buildHead(name, neck, { skin, lips: 0x6e3c32, brow: beard, eye: who === 1 ? 0x7a98a0 : 0x3a2414, jaw: 1.14, nose: who === 1 ? 1.3 : 1.15, full: 0.7, ridge: 1.45, crooked: who === 1 ? -0.003 : 0.0055, age: who === 1 ? 1.5 : 1.0, open: 0.64, hard: 1, stubble: 0.8, scars: who === 0 ? [[[-0.062, 0.25, -0.082], [-0.04, 0.205, -0.1], [-0.05, 0.15, -0.085]], [[0.01, 0.262, -0.1], [0.05, 0.25, -0.088]]] : who === 1 ? [[[0.058, 0.236, -0.075], [0.046, 0.18, -0.09], [0.022, 0.14, -0.1]]] : [[[0.01, 0.275, -0.09], [0.034, 0.21, -0.1], [0.05, 0.14, -0.08]], [[-0.07, 0.2, -0.05], [-0.03, 0.17, -0.1]]], war: who === 2 ? [0x5a1410, (x: number, y: number, z: number) => z < -0.02 && y > 0.188 && y < 0.226 + Math.sin(x * 90) * 0.006] : undefined }, (h) => {
    if (who === 0) { // rags wound round the head, soaked through on one side, hair hanging out below
      hair(h, new Clay(0.0095 * fine).ball([0, 0.215, 0.032], [0.082, 0.07, 0.095]).limb([[0.07, 0.2, 0.02], [0.073, 0.12, 0.03], [0.068, 0.05, 0.035]], [0.022, 0.018, 0.004], { k: 0.014, both: true }).limb([[0.03, 0.17, 0.1], [0.04, 0.05, 0.1]], [0.034, 0.006], { k: 0.02, both: true }).block([0, 0.19, -0.09], [0.2, 0.12, 0.08], { cut: true, k: 0.012 }))
      h.paint(0x8f8066, worn).clay(new Clay(0.0098 * fine).ball([0, 0.262, 0.014], [0.0845, 0.078, 0.103]).block([0, 0.2, 0], [0.2, 0.042, 0.2], { cut: true, k: 0.005, rot: [-0.2, 0, 0.12] }).fold((x, y, z) => Math.sin((y + x * 0.35 - z * 0.3) * 260) * 0.0035), { tint: (q, _n, col) => { col.lerp(col.clone().setHex(BLOOD), 0.85 * smooth(0.055, 0.025, Math.hypot(q.x + 0.05, q.y - 0.285, (q.z + 0.06) * 0.7))); stained(0.26, 0.07, 0x3a2a1c, 0.5)(q, col) } })
      h.paint(0x8f8066, worn).plate([[-0.012, 0], [0.014, 0], [0.02, -0.09], [0.004, -0.12], [-0.01, -0.08]], 0.005, { at: [0.05, 0.25, 0.105], rot: [-0.25, 0.3, 0.2] })
    } else if (who === 1) { // a wide hat that has been sat on
      h.paint(0x3b2a20, leather).clay(new Clay(0.0118 * fine).add({ k: 0.02 }, [0, 0.262, 0.008], 0.2, (x, y, z) => Math.max(Math.abs(y - (x * x * 3.2 - z * z * 1.0) + 0.006) - 0.0085, Math.hypot(x, z * 0.94) - 0.168 + Math.max(0, Math.sin(Math.atan2(x, z) * 5 + 1)) * 0.014 + Math.max(0, 0.03 - Math.abs(Math.atan2(x, z) - 1.9) * 0.12)) * 0.8).ball([0, 0.3, 0.012], [0.083, 0.075, 0.098], { k: 0.016 }).limb([[0, 0.385, -0.05], [0, 0.372, 0.07]], 0.022, { cut: true, k: 0.03 })).paint(0x5a2018, leather).loft([[0.272, 0.085, 0.1, 0, 0.011], [0.294, 0.0855, 0.1005, 0, 0.011]], 18, { square: 2 })
      hair(h, new Clay(0.0095 * fine).ball([0, 0.225, 0.03], [0.08, 0.08, 0.093]).limb([[0.066, 0.2, 0.03], [0.06, 0.1, 0.05]], [0.026, 0.02], { k: 0.02, both: true }).block([0, 0.19, -0.09], [0.2, 0.12, 0.085], { cut: true, k: 0.014 }))
    } else { // shaved, with a plate bolted on where the bone gave up
      h.paint(0x6b6862, metal).clay(new Clay(0.0092 * fine).ball([0, 0.243, 0.014], [0.0815, 0.0875, 0.101]).block([-0.1, 0.24, 0], [0.1, 0.2, 0.2], { cut: true, k: 0.004, rot: [0, 0, -0.18] }).block([0, 0.16, 0], [0.2, 0.072, 0.2], { cut: true, k: 0.004, rot: [-0.25, 0, -0.1] })).paint(0x2b2725, metal); for (const [x, y, z] of [[0.03, 0.322, -0.02], [0.03, 0.315, 0.055], [0.07, 0.28, -0.035], [0.076, 0.278, 0.045], [0.034, 0.284, -0.085]]) h.ball(0.0075, 0.0075, 0.0075, { at: [x, y, z], detail: 1 })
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
  const k = new Kit(`arm-${sort}`), metal = { metal: 0.095, rough: 0.4 } as const, wood = { skin: 'wood', rough: 0.7 } as const; k.marks = []
  if (sort === 1) { // short, fat and loud
    k.paint(GUN, metal).box(0.05, 0.07, 0.2, { at: [0, 0, 0.03], cut: 0.01 })
    k.paint(look.coats[0], metal); for (const x of [-1, 1]) k.cyl(0.028, 0.024, 0.3, 10, { at: [x * 0.027, 0.012, -0.2], rot: [1.57, 0, 0] })
    k.paint(GUNDARK, metal).lathe([[0.03, 0], [0.034, 0.02], [0.05, 0.075], [0.046, 0.08], [0.026, 0.03]], 12, { at: [-0.027, 0.012, -0.33], rot: [-1.57, 0, 0] }).lathe([[0.03, 0], [0.034, 0.02], [0.05, 0.075], [0.046, 0.08], [0.026, 0.03]], 12, { at: [0.027, 0.012, -0.33], rot: [-1.57, 0, 0] })
    k.paint(look.trim, metal).box(0.12, 0.018, 0.03, { at: [0, 0.03, -0.12], cut: 0.004 }).box(0.12, 0.018, 0.03, { at: [0, 0.03, -0.26], cut: 0.004 })
    k.paint(0x7c5334, wood).box(0.05, 0.036, 0.12, { at: [0, -0.03, -0.16], cut: 0.012 }).box(0.032, 0.09, 0.04, { at: [0, -0.065, 0.1], rot: [0.4, 0, 0], cut: 0.01 }).box(0.034, 0.05, 0.12, { at: [0.004, -0.02, 0.18], rot: [0.2, 0, 0], cut: 0.01 })
    k.paint(GUNDARK, metal); side(k, [[0.11, 0.03], [0.125, 0.0], [0.11, -0.03], [-0.05, -0.034], [-0.065, 0.0], [-0.05, 0.03]], 0.055, 0, 0.003); k.tube([[0, -0.032, 0.05], [0, -0.06, 0.045], [0, -0.06, 0.08]], 0.004, 5).box(0.09, 0.05, 0.02, { at: [0, 0.01, -0.06], cut: 0.005 })
    for (const [y, z] of [[0.02, 0.09], [-0.022, 0.09], [0.02, -0.035], [-0.022, -0.035]]) flank(k, 'screw', 0.0275, y, z, 1.4); flank(k, 'screw', 0.045, 0.01, -0.06, 1.5); flank(k, 'screw', 0.06, 0.03, -0.12, 1.4); flank(k, 'screw', 0.06, 0.03, -0.26, 1.4)
    for (let i = 0; i < 4; i++) { round(k, 'slot', 0.012, -0.15 - i * 0.027, 0.0262, 1, 0.9, 0, 0.9, 0.027); round(k, 'slot', 0.012, -0.15 - i * 0.027, 0.0262, 1, 2.24, 0, 0.9, -0.027) } for (let i = 0; i < 6; i++) flank(k, 'rib', 0.025, -0.03, -0.115 - i * 0.017, 0.9); for (let i = 0; i < 4; i++) k.mark('round', [-0.02, -0.012, 0.15 + i * 0.019], [0, -1.5708, 0])
    k.paint(PAPER, { skin: 'cloth' }).box(0.056, 0.076, 0.03, { at: [0, 0, -0.02], cut: 0.008 })
    weldOn(k); return k.done()
  }
  if (sort === 2) { // as long as a complaint
    k.paint(GUN, metal).box(0.036, 0.056, 0.26, { at: [0, 0, 0.02], cut: 0.008 }).cyl(0.012, 0.011, 0.72, 10, { at: [0, 0.01, -0.46], rot: [1.57, 0, 0] })
    k.paint(GUNDARK, metal).box(0.034, 0.032, 0.07, { at: [0, 0.01, -0.84], cut: 0.006 }).tube([[0, -0.01, -0.42], [-0.07, -0.13, -0.47]], 0.007, 6).tube([[0, -0.01, -0.42], [0.07, -0.13, -0.47]], 0.007, 6)
    k.paint(look.trim, metal).cyl(0.026, 0.026, 0.19, 12, { at: [0, 0.07, 0.0], rot: [1.57, 0, 0] }).lathe([[0.026, 0], [0.036, 0.03], [0.036, 0.055], [0.03, 0.055]], 12, { at: [0, 0.07, -0.09], rot: [-1.57, 0, 0] }).paint(0xff4a30, { glow: 0.9 }).cyl(0.03, 0.03, 0.006, 12, { at: [0, 0.07, -0.14], rot: [1.57, 0, 0] }).paint(GUNDARK, metal).box(0.016, 0.03, 0.02, { at: [0, 0.038, -0.05], cut: 0.003 }).box(0.016, 0.03, 0.02, { at: [0, 0.038, 0.05], cut: 0.003 })
    k.paint(0x7c5334, wood).box(0.036, 0.04, 0.24, { at: [0, -0.016, -0.2], cut: 0.01 }).box(0.032, 0.055, 0.2, { at: [0.004, -0.02, 0.23], rot: [0.12, 0, 0], cut: 0.01 }).box(0.036, 0.11, 0.028, { at: [0.006, -0.03, 0.33], cut: 0.01 }).box(0.03, 0.08, 0.036, { at: [0, -0.06, 0.1], rot: [0.4, 0, 0], cut: 0.008 })
    k.paint(PAPER, { skin: 'cloth' }).box(0.044, 0.05, 0.05, { at: [0, -0.002, -0.33], cut: 0.008 }).box(0.03, 0.03, 0.03, { at: [0, 0.01, -0.6], cut: 0.006 })
    k.paint(GUNDARK, metal); side(k, [[0.13, 0.022], [0.14, -0.01], [0.12, -0.026], [-0.09, -0.026], [-0.1, 0.0], [-0.09, 0.022]], 0.04, 0, 0.003); k.tube([[0, -0.03, 0.05], [0, -0.055, 0.05], [0, -0.05, 0.085]], 0.004, 5).cyl(0.01, 0.01, 0.014, 8, { at: [0, 0.099, 0.0] }).cyl(0.016, 0.016, 0.05, 10, { at: [0, 0.01, -0.17], rot: [1.57, 0, 0] }).box(0.026, 0.07, 0.05, { at: [0, -0.055, -0.03], rot: [0.12, 0, 0], cut: 0.005 }).paint(0xb8b4a8, metal).tube([[0.018, 0.014, 0.06], [0.04, 0.008, 0.065], [0.05, -0.01, 0.068]], [0.005, 0.0045, 0.008], 6)
    for (const [y, z] of [[0.012, 0.11], [-0.016, 0.11], [0.012, -0.075], [-0.016, -0.075]]) flank(k, 'screw', 0.02, y, z, 1.3); for (let i = 0; i < 5; i++) flank(k, 'slot', 0.0178, -0.012, -0.12 - i * 0.034, 0.95); flank(k, 'slot', 0.0168, 0.01, -0.83, 0.9); flank(k, 'slot', 0.0168, 0.01, -0.855, 0.9); for (let i = 0; i < 4; i++) k.mark('round', [-0.016, -0.02, 0.17 + i * 0.019], [0, -1.5708, 0]); for (let i = 0; i < 6; i++) k.mark('rib', [0, 0.01 - i * 0.015, 0.3435], [0, 0, 1.5708])
    weldOn(k); return k.done()
  }
  k.paint(GUN, metal).box(0.04, 0.062, 0.25, { at: [0, 0, 0.02], cut: 0.008 }).box(0.034, 0.042, 0.2, { at: [0, 0.006, -0.19], cut: 0.008 })
  k.paint(look.trim, metal).box(0.043, 0.024, 0.12, { at: [0, 0.02, 0.03], cut: 0.005 })
  k.paint(GUNDARK, metal).cyl(0.011, 0.011, 0.16, 10, { at: [0, 0.01, -0.36], rot: [1.57, 0, 0] }).cyl(0.018, 0.016, 0.05, 10, { at: [0, 0.01, -0.43], rot: [1.57, 0, 0] }).box(0.006, 0.026, 0.012, { at: [0, 0.036, -0.28], cut: 0.002 }).box(0.018, 0.02, 0.014, { at: [0, 0.042, 0.1], cut: 0.003 }).box(0.018, 0.012, 0.18, { at: [0, 0.035, -0.04], cut: 0.003 })
  k.box(0.028, 0.075, 0.036, { at: [0.0, -0.06, 0.1], rot: [0.35, 0, 0], cut: 0.008 }).tube([[0, -0.03, 0.05], [0, -0.06, 0.055], [0, -0.056, 0.085]], 0.004, 5)
  k.paint(0x7c5334, { skin: 'wood', rough: 0.7 }).box(0.032, 0.05, 0.17, { at: [0.004, -0.018, 0.22], rot: [0.12, 0.03, 0], cut: 0.01, top: [0.9, 1] }).box(0.034, 0.105, 0.028, { at: [0.008, -0.034, 0.305], rot: [0.05, 0, 0], cut: 0.01 }).box(0.037, 0.03, 0.13, { at: [0, -0.018, -0.16], cut: 0.008 })
  k.paint(look.coats[0], metal).cyl(0.05, 0.05, 0.042, 14, { at: [0, -0.07, 0], rot: [0, 0, 1.57], cut: 0.01 }).paint(PAPER, { skin: 'cloth' }).box(0.037, 0.048, 0.03, { at: [0, 0.006, -0.25], cut: 0.006 })
  k.paint(GUNDARK, metal); side(k, [[0.125, 0.026], [0.14, 0.0], [0.125, -0.028], [-0.07, -0.028], [-0.082, 0.0], [-0.07, 0.026]], 0.044, 0, 0.003); k.paint(0x15110f).box(0.004, 0.016, 0.05, { at: [0.0215, 0.01, -0.03], cut: 0.001 }).paint(0xb8b4a8, metal).tube([[0.02, 0.012, 0.03], [0.042, 0.012, 0.03]], 0.0055, 6).tube([[0, 0.024, -0.27], [0, 0.024, -0.38], [0, 0.014, -0.392]], 0.005, 6)
  for (const [y, z] of [[0.016, 0.1], [-0.018, 0.1], [0.016, -0.06], [-0.018, -0.06]]) flank(k, 'screw', 0.022, y, z, 1.3); for (let i = 0; i < 5; i++) flank(k, 'slot', 0.0172, 0.012, -0.13 - i * 0.024); rail(k, 0.041, 0.04, -0.12); round(k, 'slot', 0.01, -0.43, 0.0165, 4, 0.2, 2.94, 0.7)
  for (let i = 0; i < 6; i++) for (const x of [-1, 1]) k.mark('screw', [x * 0.021, -0.07 + Math.sin(i * 1.047) * 0.036, Math.cos(i * 1.047) * 0.036], [0, x * 1.5708, 0], 1.2); for (let i = 0; i < 6; i++) k.mark('rib', [0.008, 0.008 - i * 0.015, 0.3195], [0, 0, 1.5708])
  weldOn(k); return k.done()
}

/** An actual door, with the handle, the letterbox and the notice still on it. It is held in front, handle on the back. */
export function buildDoor(look: Crew): THREE.BufferGeometry {
  const k = new Kit('door'), metal = { metal: 0.25, rough: 0.45 } as const
  k.paint(look.coats[1], { rough: 0.6 }).box(0.94, 1.72, 0.07, { cut: 0.02 })
  k.paint(STEEL, metal); for (const s of [-1, 1]) k.box(0.06, 1.78, 0.1, { at: [s * 0.45, 0, 0], cut: 0.015 }).box(0.98, 0.08, 0.1, { at: [0, s * 0.85, 0], cut: 0.015 })
  k.box(0.9, 0.3, 0.03, { at: [0, -0.62, -0.045], cut: 0.01 }).box(0.9, 0.09, 0.03, { at: [0, 0.12, -0.045], cut: 0.01 })
  k.paint(0x4c5a58, { rough: 0.3 }).box(0.5, 0.16, 0.09, { at: [0, 0.6, 0], cut: 0.01 }).paint(GUNDARK, metal).repeat(4, (i) => k.box(0.02, 0.2, 0.11, { at: [-0.18 + i * 0.12, 0.6, 0], cut: 0.004 })).box(0.56, 0.03, 0.12, { at: [0, 0.69, 0], cut: 0.006 }).box(0.56, 0.03, 0.12, { at: [0, 0.51, 0], cut: 0.006 })
  k.paint(look.trim, metal).box(0.26, 0.07, 0.03, { at: [0, -0.12, -0.05], cut: 0.008 }).ball(0.045, 0.045, 0.04, { at: [0.34, -0.12, -0.075], detail: 1 }).tube([[-0.2, 0.15, 0.06], [-0.2, 0.12, 0.13], [-0.2, -0.12, 0.13], [-0.2, -0.15, 0.06]], 0.018, 7)
  k.paint(PAPER, { rough: 0.95 }).box(0.34, 0.24, 0.012, { at: [-0.05, 0.32, -0.045], rot: [0, 0, 0.06], cut: 0.002 }).paint(0xc22820).box(0.26, 0.05, 0.006, { at: [-0.05, 0.36, -0.054], rot: [0, 0, 0.06], cut: 0.001 }).paint(0x2a2226).repeat(3, (i) => k.box(0.24 - i * 0.04, 0.014, 0.006, { at: [-0.06, 0.305 - i * 0.03, -0.054], rot: [0, 0, 0.06], cut: 0.001 }))
  k.paint(GUNDARK, metal); for (const [x, y] of [[-0.3, -0.3], [0.2, 0.0], [0.1, -0.45], [-0.15, 0.78]]) k.lathe([[0.03, 0], [0.034, 0.012], [0.012, 0.004]], 7, { at: [x, y, -0.037], rot: [-1.57, 0, 0] })
  return k.done()
}
/** A breastplate cut from a filing cabinet. You can see the drawer label, and the handle you will pull it off by. */
export function buildPlate(look: Crew): THREE.BufferGeometry {
  const k = new Kit('plate'), metal = { metal: 0.3, rough: 0.4 } as const
  k.paint(0x6d706e, metal).box(0.4, 0.44, 0.05, { cut: 0.02, top: [1.12, 1] }).box(0.36, 0.17, 0.03, { at: [0, 0.1, -0.03], cut: 0.01 }).box(0.36, 0.17, 0.03, { at: [0, -0.1, -0.03], cut: 0.01 })
  k.paint(GUNDARK, metal); for (const y of [0.1, -0.1]) k.tube([[-0.06, y - 0.03, -0.04], [-0.06, y - 0.03, -0.075], [0.06, y - 0.03, -0.075], [0.06, y - 0.03, -0.04]], 0.009, 6)
  k.paint(PAPER, { rough: 0.95 }); for (const y of [0.1, -0.1]) k.box(0.1, 0.045, 0.01, { at: [0, y + 0.035, -0.047], cut: 0.002 })
  k.paint(look.trim, metal); for (const s of [-1, 1]) k.box(0.05, 0.1, 0.07, { at: [s * 0.17, 0.24, 0.0], cut: 0.012 }).box(0.06, 0.05, 0.07, { at: [s * 0.18, -0.2, 0], cut: 0.012 })
  return k.done()
}
