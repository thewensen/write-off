import { armWeigh, B, boots, buildHead, drape, grime, hand, JOINTS, legWeigh, locks, trousers, trunkWeigh, type Body, type P3 } from './body'
import { bunch, Clay } from './clay'
import { smooth, v3 } from '../core/math'
import { Kit } from './kit'

const STEEL = 0x6c6f6e, DARK = 0x2c2d30, YELLOW = 0xa8782a, TEAL = 0x3f5a56
const metal = { metal: 0.25, rough: 0.5 } as const, cloth = { skin: 'cloth', rough: 0.85 } as const, flesh = { skin: 'flesh', rough: 0.6, glow: -0.35 } as const, leather = { skin: 'cloth', rough: 0.65 } as const

/** The people you travel with. They stand at 0 and look along -z. */
export function buildPerson(who: string): Body { return who === 'od' ? odalys() : dez() }

const W = JOINTS.waist, both = true
/** Odalys: broad, sixty, and never without the apron. */
function odalys(): Body {
  const neck = 1.415, skin = 0x85543a, shirt = 0x3f4a50, parts: Body['parts'] = [], k = (n: string) => new Kit('od-' + n)
  const t = k('trousers'); t.paint(0x453a30, cloth); trousers(t, 1.12); const b = k('boots'); boots(b, 0x33261f, 0x171416, 0x6a5840, 0.25); parts.push([t.done(), legWeigh], [b.done(), legWeigh])
  const joints = ([-1, 1] as const).map((s): P3[] => [[s * 0.19, W + 0.36, 0.01], [s * 0.264, W + 0.09, 0.018], [s * 0.165, W - 0.012, -0.18], [s * 0.1, W - 0.01, -0.26]]) as [P3[], P3[]], A = k('limbs'), o = k('body'), c = new Clay(0.016).ball([0, W + 0.24, 0.01], [0.16, 0.18, 0.118]).ball([0.07, W + 0.24, -0.075], [0.08, 0.074, 0.062], { k: 0.035, both }).ball([0, W + 0.06, -0.012], [0.16, 0.14, 0.128], { k: 0.05 }).ball([0, W - 0.06, 0.006], [0.176, 0.1, 0.132], { k: 0.04 }).limb([[0.03, W + 0.415, 0.026], [0.15, W + 0.375, 0.012]], [0.046, 0.054], { k: 0.035, both })
    .ball([0.19, W + 0.358, 0.01], [0.06, 0.06, 0.06], { k: 0.035, both }), sl = new Clay(0.015).limb([[0.19, W + 0.36, 0.01], [0.245, W + 0.235, 0.022], [0.262, W + 0.15, 0.028]], [0.062, 0.062, 0.06], { k: 0.03, both }).limb([[0.262, W + 0.152, 0.027], [0.265, W + 0.13, 0.027]], 0.0655, { k: 0.006, both })
  for (const s of [-1, 1]) sl.fold(bunch(v3(s * 0.25, W + 0.2, 0.02), v3(s * 0.2, -1, 0), 0.12, 0.045, 0.009)).fold(bunch(v3(s * 0.15, W + 0.3, -0.03), v3(s, 0.7, 0), 0.11, 0.045, 0.004))
  o.paint(shirt, cloth).clay(c.fold(drape(0.15, 0.006, W - 0.15, W + 0.36)), { tint: (q, _n, col) => { if (Math.sin(q.y * 150) > 0.72) col.multiplyScalar(0.72) } }); A.paint(shirt, cloth).clay(sl, { tint: (q, _n, col) => { if (Math.sin(q.y * 150) > 0.72) col.multiplyScalar(0.72) } })
  // Forearms of somebody who lifts engines, and the gloves she forgets to take off
  const a = new Clay(0.0125).limb([[0.264, W + 0.16, 0.026], [0.266, W + 0.095, 0.012], [0.215, W - 0.008, -0.1], [0.172, W - 0.012, -0.175]], [0.047, 0.05, 0.047, 0.032], { k: 0.02, both }); A.paint(skin, flesh).clay(a)
  for (const s of [-1, 1]) { A.paint(0x7a4a30, leather); hand(A, { at: [s * 0.135, W - 0.012, -0.222], half: [0.021, 0.042, 0.042], rot: [0.3, s * 0.55, 0] }, [...[0, 1, 2, 3].map((i): P3[] => [[s * 0.112, W + 0.022 - i * 0.021, -0.252], [s * 0.078, W + 0.014 - i * 0.021, -0.262], [s * 0.062, W - i * 0.021, -0.238]]), [[s * 0.118, W + 0.03, -0.215], [s * 0.095, W + 0.046, -0.235], [s * 0.078, W + 0.046, -0.25]]], 0.0122); A.clay(new Clay(0.0125).limb([[s * 0.19, W - 0.012, -0.145], [s * 0.168, W - 0.012, -0.185]], [0.05, 0.041])) }
  // The apron: a bib, a skirt that hangs over the knees, pockets with things in them
  const ap = new Clay(0.0165).add({ k: 0.01 }, [0, W - 0.04, -0.06], 0.5, (x, y, z) => { const r = 0.138 + 0.04 * smooth(0.28, 0.0, y) + 0.025 * smooth(0, -0.3, y), w = 0.115 + 0.075 * smooth(0.16, 0.0, y) + 0.02 * smooth(0, -0.35, y); return Math.max(Math.abs(Math.hypot(x * 0.66, z + 0.0) - r + 0.018) - 0.0135, Math.abs(x) - w, (y > 0 ? y : -y + Math.abs(((x + 1) * 9) % 1 - 0.5) * 0.06) - 0.36, z - 0.02) * 0.85 }).fold((x, y, z) => 0.006 + drape(0.12, 0.009, 0.6, 1.1)(x, y, z))
  o.paint(0x553826, leather); const bib = k('apron'); bib.paint(0x553826, leather).clay(ap, { tint: (q, n, col) => { grime(0.55, 0.95, 0.4)(q, n, col); col.multiplyScalar(0.78 + 0.28 * Math.abs(Math.sin(q.x * 15 + q.y * 7))) } })
  parts.push([bib.done(), (x, y) => y > 1 ? trunkWeigh(x, y, 0) : [B.hips, B.legs[x < 0 ? 0 : 1][0], 0.55 * smooth(0.95, 0.68, y) * smooth(0, 0.08, Math.abs(x))]])
  o.group({ at: [0, W, 0] }, () => {
    o.group({ at: [0, 0, -0.024] }, () => {
    o.paint(0x6e452a, leather); for (const s of [-1, 1]) o.box(0.115, 0.11, 0.034, { at: [s * 0.08, -0.06, -0.182], rot: [0, s * -0.28, 0], cut: 0.01 }).box(0.12, 0.03, 0.04, { at: [s * 0.08, -0.01, -0.183], rot: [0, s * -0.28, 0], cut: 0.008 })
    o.paint(STEEL, metal).box(0.024, 0.19, 0.014, { at: [0.095, 0.055, -0.192], rot: [0, -0.25, 0.12], cut: 0.004 }).lathe([[0.014, -0.008], [0.03, -0.008], [0.03, 0.008], [0.014, 0.008]], 9, { at: [0.083, 0.16, -0.19], rot: [1.57, 0, 0] }).tube([[-0.06, 0.0, -0.195], [-0.065, 0.1, -0.2]], 0.006, 6).paint(0xc22820).tube([[-0.065, 0.1, -0.2], [-0.068, 0.15, -0.2]], 0.012, 7).paint(YELLOW).tube([[-0.1, 0.0, -0.19], [-0.105, 0.07, -0.19]], 0.007, 6)
    o.paint(0xf5ecd2, { rough: 0.9 }).plate([[-0.03, -0.02], [0.03, -0.02], [0.03, 0.02], [-0.03, 0.02]], 0.004, { at: [-0.055, 0.25, -0.143], rot: [-0.1, 0.15, 0.05] }).paint(0x2a2226).box(0.04, 0.008, 0.003, { at: [-0.055, 0.25, -0.147], rot: [-0.1, 0.15, 0.05], cut: 0.0005 })
    })
    o.paint(0x3e2a1e, leather); for (const s of [-1, 1]) o.tube([[s * 0.095, 0.29, -0.135], [s * 0.1, 0.38, -0.085], [s * 0.085, 0.435, 0.01], [s * 0.05, 0.38, 0.1]], 0.013, 6)
    o.paint(0xc7a262, leather).loft([[-0.035, 0.172, 0.142, 0, -0.008], [-0.005, 0.17, 0.14, 0, -0.008]], 18, { square: 2.2 })
  })
  const col = new Clay(0.0115).limb([[0.03, W + 0.4, -0.085], [0.07, W + 0.44, -0.03], [0.055, W + 0.455, 0.05], [0, W + 0.46, 0.07]], [0.018, 0.021, 0.021, 0.021], { k: 0.01, both, deep: 1 }); o.paint(shirt, cloth).clay(col)
  parts.push([o.done(), trunkWeigh], [A.done(), armWeigh(joints, 1.1)], ...buildHead('od', neck, { skin, lips: 0x6a3c30, brow: 0x9a9690, eye: 0x2e1c10, jaw: 1.08, nose: 1.12, full: 0.72, ridge: 1.15, age: 1.3, open: 0.7, hard: 0.8, crooked: 0.003, scars: [[[-0.055, 0.256, -0.084], [-0.036, 0.205, -0.1], [-0.045, 0.145, -0.09]], [[0.03, 0.162, -0.098], [0.056, 0.13, -0.075]]] }, (h) => { // grey hair up in a bun with a pencil through it, goggles pushed up
    locks(h, 0x8f8a84, new Clay(0.009).ball([0, 0.25, 0.022], [0.083, 0.087, 0.101]).ball([0.064, 0.205, 0.0], [0.016, 0.038, 0.026], { k: 0.016, both }).ball([0, 0.325, 0.085], [0.052, 0.046, 0.05], { k: 0.012 }).block([0, 0.165, -0.09], [0.2, 0.094, 0.062], { cut: true, k: 0.016, rot: [0.36, 0, 0] }).ball([0, 0.09, 0.02], [0.09, 0.075, 0.1], { cut: true, k: 0.012 }), 30)
    h.paint(YELLOW).cyl(0.005, 0.005, 0.19, 6, { at: [0, 0.335, 0.085], rot: [0, 0.3, 1.2] })
    h.paint(0x5a3a26, leather).loft([[0.262, 0.086, 0.108, 0, 0.012], [0.286, 0.083, 0.104, 0, 0.014]], 18, { square: 2.1 }); for (const s of [-1, 1]) h.paint(0x6e5630, metal).lathe([[0.029, -0.016], [0.033, -0.012], [0.032, 0.011], [0.028, 0.016], [0.024, 0.011]], 16, { at: [s * 0.036, 0.285, -0.092], rot: [-1.2, 0, s * -0.22] }).paint(0x6a5a38, { rough: 0.2, glow: 0.1 }).ball(0.0235, 0.007, 0.0235, { at: [s * 0.038, 0.289, -0.102], rot: [-1.2, 0, s * -0.22], detail: 2 })
    h.paint(0xd8b050, metal); for (const s of [-1, 1]) h.ball(0.006, 0.006, 0.006, { at: [s * 0.083, 0.148, -0.004], detail: 1 })
  }))
  return { parts, neck, arms: joints }
}

/** Dez: nineteen, a flight jacket two sizes too large, and hair that has never been told no. */
function dez(): Body {
  const neck = 1.412, skin = 0xb98764, coat = 0x5c3024, trim = 0x8a7a60, parts: Body['parts'] = [], k = (n: string) => new Kit('dez-' + n)
  const t = k('trousers'); t.paint(0x353536, cloth); trousers(t, 0.95); const b = k('boots'); boots(b, 0x3a3029, 0x171416, 0x6a5c48, 0.26); parts.push([t.done(), legWeigh], [b.done(), legWeigh])
  const o = k('body'), c = new Clay(0.016).ball([0, W + 0.24, 0.012], [0.158, 0.19, 0.126]).ball([0, W + 0.05, 0.004], [0.162, 0.13, 0.13], { k: 0.05 }).ball([0.07, W + 0.29, -0.055], [0.07, 0.06, 0.055], { k: 0.04, both }).ball([0, W - 0.07, 0.004], [0.165, 0.06, 0.13], { k: 0.03 }).limb([[0.03, W + 0.43, 0.025], [0.15, W + 0.395, 0.012]], [0.048, 0.056], { k: 0.035, both }).ball([0.185, W + 0.378, 0.01], [0.064, 0.064, 0.066], { k: 0.035, both })
  const R: P3[] = [[0.19, W + 0.375, 0.01], [0.262, W + 0.24, 0.028], [0.33, W + 0.1, 0.045]], r2: P3[] = [[0.33, W + 0.1, 0.045], [0.268, W + 0.02, 0.0], [0.212, W - 0.03, -0.04]], L: P3[] = [[-0.19, W + 0.375, 0.01], [-0.252, W + 0.24, 0.006], [-0.278, W + 0.09, -0.012], [-0.268, W - 0.08, -0.085]]
  const joints: [P3[], P3[]] = [[L[0], L[2], [-0.268, W - 0.095, -0.09], [-0.255, W - 0.22, -0.13]], [R[0], R[2], [0.205, W - 0.033, -0.046], [0.13, W - 0.09, -0.1]]], A = k('limbs')
  const sl = new Clay(0.015); sl.limb(R, [0.068, 0.069, 0.06], { k: 0.03 }).limb(r2, [0.06, 0.06, 0.05], { k: 0.025 }).limb(L, [0.068, 0.068, 0.061, 0.05], { k: 0.03 })
  sl.fold(bunch(v3(...R[2]), v3(0.4, -1, 0), 0.14, 0.05, 0.015)).fold(bunch(v3(...L[2]), v3(0, -1, -0.3), 0.14, 0.05, 0.014)).fold(bunch(v3(-0.27, W - 0.04, -0.07), v3(0, 1, 0.4), 0.09, 0.034, 0.01)).fold(bunch(v3(0.16, W + 0.3, -0.02), v3(1, 0.7, 0), 0.12, 0.05, 0.005)).fold(bunch(v3(-0.16, W + 0.3, -0.02), v3(-1, 0.7, 0), 0.12, 0.05, 0.005)); c.fold(drape(0.15, 0.009, W - 0.14, W + 0.4)).fold(bunch(v3(0, W - 0.03, -0.1), v3(0, 1, 0), 0.24, 0.06, 0.008))
  o.paint(coat, cloth).clay(c, { tint: (q, _n, col) => { if (q.y > W + 0.3 && Math.abs(q.x) < 0.2 && q.y < W + 0.325) col.multiplyScalar(0.6) } }); A.paint(coat, cloth).clay(sl)
  // Fleece: a collar that stands up, cuffs, and the band round the bottom
  const wool = (x: number, y: number, z: number) => Math.sin(x * 210) * Math.sin(y * 190 + 1) * Math.sin(z * 200) * 0.0045
  const f = new Clay(0.0115).limb([[0.028, W + 0.37, -0.118], [0.068, W + 0.43, -0.075], [0.098, W + 0.455, 0.01], [0.055, W + 0.475, 0.085], [0, W + 0.48, 0.1]], [0.024, 0.031, 0.034, 0.034, 0.034], { k: 0.015, both }).fold(wool); o.paint(trim, { skin: 'cloth', rough: 0.95 }).clay(f)
  const cuffs = new Clay(0.0115).limb([[0.218, W - 0.026, -0.036], [0.2, W - 0.038, -0.052]], 0.056, { k: 0.01 }).limb([[-0.268, W - 0.08, -0.085], [-0.266, W - 0.1, -0.095]], 0.055, { k: 0.01 }).fold(wool); A.paint(trim, { skin: 'cloth', rough: 0.95 }).clay(cuffs)
  o.loft([[W - 0.135, 0.158, 0.126, 0, 0.004], [W - 0.125, 0.168, 0.136, 0, 0.004], [W - 0.09, 0.17, 0.138, 0, 0.004], [W - 0.08, 0.162, 0.13, 0, 0.004]], 20, { square: 2.2 })
  o.group({ at: [0, W, 0] }, () => {
    o.paint(0x2f3a4a, metal).tube([[0, 0.36, -0.124], [0, 0.29, -0.139], [0, 0.15, -0.137], [0, 0.03, -0.133], [0, -0.1, -0.134]], 0.0062, 6).paint(YELLOW, metal).box(0.012, 0.03, 0.008, { at: [0, 0.28, -0.147], cut: 0.002 })
    o.paint(YELLOW).plate([[-0.036, -0.028], [0.036, -0.028], [0.036, 0.02], [0, 0.034], [-0.036, 0.02]], 0.007, { at: [-0.082, 0.245, -0.132], rot: [0, 0.28, 0] }).paint(0x2f3a4a).box(0.044, 0.007, 0.004, { at: [-0.083, 0.25, -0.1365], rot: [0, 0.28, 0], cut: 0.001 }).paint(TEAL).cyl(0.03, 0.03, 0.007, 14, { at: [0.085, 0.24, -0.131], rot: [1.57, 0, -0.28] }).paint(trim).ball(0.011, 0.011, 0.004, { at: [0.0855, 0.24, -0.1355], detail: 1 })
    o.paint(0x3c1d15, cloth); for (const s of [-1, 1]) o.box(0.1, 0.014, 0.014, { at: [s * 0.1, 0.02, -0.117], rot: [0, s * -0.42, s * 0.5], cut: 0.004 })
    o.paint(DARK, leather).tube([[-0.12, 0.4, -0.05], [-0.02, 0.22, -0.145], [0.14, 0.0, -0.1], [0.17, -0.06, 0.0], [0.1, 0.1, 0.13], [-0.11, 0.38, 0.1], [-0.12, 0.42, 0.0]], 0.0115, 6).paint(0x6a5a44, cloth).box(0.13, 0.12, 0.055, { at: [0.2, -0.13, 0.02], rot: [0, 1.5, 0], cut: 0.018 }).box(0.135, 0.05, 0.062, { at: [0.201, -0.09, 0.02], rot: [0, 1.5, 0], cut: 0.014 }).paint(YELLOW, metal).ball(0.008, 0.008, 0.005, { at: [0.233, -0.112, 0.02], detail: 1 })
  })
  A.paint(skin, flesh); hand(A, { at: [0.172, W - 0.052, -0.065], half: [0.03, 0.019, 0.04], rot: [0.2, 0.7, -0.3] }, [0, 1, 2, 3].map((i): P3[] => [[0.152 - i * 0.002, W - 0.06 - i * 0.009, -0.098 + i * 0.019], [0.13, W - 0.082 - i * 0.008, -0.108 + i * 0.019], [0.122, W - 0.108 - i * 0.006, -0.104 + i * 0.019]]), 0.0095)
  hand(A, { at: [-0.264, W - 0.15, -0.112], half: [0.018, 0.04, 0.036], rot: [0.25, 0.1, 0] }, [...[0, 1, 2, 3].map((i): P3[] => [[-0.262, W - 0.188, -0.14 + i * 0.019], [-0.256, W - 0.222, -0.138 + i * 0.018], [-0.245, W - 0.245, -0.125 + i * 0.017]]), [[-0.258, W - 0.13, -0.148], [-0.248, W - 0.158, -0.162], [-0.24, W - 0.182, -0.158]]], 0.0095)
  parts.push([o.done(), trunkWeigh], [A.done(), armWeigh(joints, 1.1)], ...buildHead('dez', neck, { skin, lips: 0x8c5444, brow: 0x1c1210, eye: 0x4a6a54, jaw: 0.97, nose: 0.98, full: 0.9, ridge: 1.05, open: 0.98, hard: 0.26, stubble: 0.2, crooked: 0.004, scars: [[[0.014, 0.25, -0.1], [0.034, 0.228, -0.1], [0.06, 0.2, -0.075]], [[-0.03, 0.17, -0.1], [-0.056, 0.13, -0.07]]], war: [0x1a1412, (x: number, y: number, z: number) => z < -0.05 && Math.abs(y - 0.19 + Math.abs(x) * 0.12) < 0.006 && Math.abs(x) > 0.02 && Math.abs(x) < 0.07] }, (h) => {
    const c = new Clay(0.0098).ball([0, 0.256, 0.02], [0.085, 0.088, 0.101]).block([0, 0.165, -0.09], [0.2, 0.09, 0.06], { cut: true, k: 0.012, rot: [0.34, 0, 0] }).ball([0, 0.09, 0.02], [0.09, 0.075, 0.1], { cut: true, k: 0.012 })
    for (let i = 0; i < 30; i++) { const a = i * 2.4, r = Math.sqrt(i / 30), y = 0.335 - r * r * 0.085, x = Math.cos(a) * r * 0.082, z = 0.02 + Math.sin(a) * r * 0.097; if (z < -0.05 && y < 0.27) continue; c.limb([[x, y, z], [x * 1.22 + Math.sin(i * 5) * 0.016, y + 0.03 - r * 0.006, z * 1.1 + Math.cos(i * 3) * 0.016], [x * 1.42 + Math.sin(i * 7) * 0.02, y + 0.036 - r * 0.03, z * 1.2 + Math.cos(i * 4) * 0.016]], [0.027, 0.02, 0.007], { k: 0.008 }) }
    for (const [x, y, l, s] of [[-0.04, 0.288, 0.05, -0.02], [-0.012, 0.296, 0.056, 0.016], [0.022, 0.294, 0.044, 0.03], [0.05, 0.28, 0.046, 0.016]]) c.limb([[x, y, -0.065], [x + s * 0.5, y - l * 0.35, -0.104], [x + s, y - l, -0.108]], [0.021, 0.015, 0.004], { k: 0.008 })
    locks(h, 0x1f1513, c, 20, 0.003)
    h.paint(TEAL, metal).tube([[-0.096, 0.2, 0.01], [-0.108, 0.28, 0.01], [-0.085, 0.36, 0.012], [0, 0.398, 0.014], [0.085, 0.36, 0.012], [0.108, 0.28, 0.01], [0.096, 0.2, 0.01]], 0.0095, 8); for (const s of [-1, 1]) h.cyl(0.039, 0.036, 0.026, 16, { at: [s * 0.1, 0.188, 0.008], rot: [0, 0, s * -1.57] }).paint(DARK, leather).lathe([[0.02, 0], [0.036, -0.002], [0.038, 0.009], [0.03, 0.014]], 16, { at: [s * 0.088, 0.188, 0.008], rot: [0, 0, s * 1.57] }).paint(YELLOW, metal).cyl(0.016, 0.016, 0.006, 12, { at: [s * 0.1145, 0.188, 0.008], rot: [0, 0, 1.57] }).paint(TEAL, metal)
    h.paint(DARK, metal).tube([[-0.102, 0.168, -0.01], [-0.094, 0.128, -0.06], [-0.052, 0.113, -0.106]], 0.0034, 6).ball(0.008, 0.007, 0.007, { at: [-0.05, 0.1125, -0.108], detail: 1 })
    h.paint(0xf5dcc0, { rough: 0.8 }).box(0.03, 0.009, 0.002, { at: [0.046, 0.183, -0.0865], rot: [0, -0.5, 0.5], cut: 0.0008 }) // a plaster
  }))
  return { parts, neck, arms: joints }
}
