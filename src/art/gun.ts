import { Kit } from './kit'

const STEEL = 0x737c84, DARK = 0x363b41, YELLOW = 0xe0a02c, RED = 0xb23a28, PAPER = 0xf5ecd2, GLOVE = 0x6a5a4a, PAD = 0x3d322c, SLEEVE = 0x4a6676
const metal = { metal: 0.3, rough: 0.4 } as const, leather = { skin: 'cloth', rough: 0.75 } as const
type P3 = [number, number, number]

/**
 * The Standard Issue: the pistol the company hands out, held together by its own warning labels.
 * Real size, in metres. It points along -z and the web of the right hand is at the origin.
 */
export function buildGun() {
  const f = new Kit('gun-frame')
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

  const s = new Kit('gun-slide')
  s.paint(STEEL, metal).box(0.031, 0.034, 0.212, { cut: 0.006, top: [0.84, 1] })
  s.paint(DARK, metal).repeat(6, (i) => s.box(0.0325, 0.024, 0.0035, { at: [0, -0.001, 0.092 - i * 0.0075], cut: 0.001, rot: [0.18, 0, 0] })).box(0.014, 0.003, 0.18, { at: [0, 0.017, -0.004], cut: 0.001 })
  s.paint(0x15110f).box(0.01, 0.014, 0.042, { at: [0.0115, 0.008, -0.012], cut: 0.002 }).paint(0xc89a40, metal).box(0.008, 0.009, 0.03, { at: [0.0105, 0.007, -0.012], cut: 0.002 })
  s.paint(DARK, metal).box(0.0045, 0.011, 0.01, { at: [0, 0.0215, -0.098], cut: 0.001 }); for (const x of [-1, 1]) s.box(0.0065, 0.01, 0.011, { at: [x * 0.0072, 0.021, 0.095], cut: 0.0015 })
  s.paint(0xff7a30, { glow: 0.9 }).box(0.0026, 0.0026, 0.002, { at: [0, 0.0245, -0.0925], cut: 0.0005 }).paint(0x7ff0b0, { glow: 0.8 }); for (const x of [-1, 1]) s.box(0.0022, 0.0022, 0.002, { at: [x * 0.0072, 0.0235, 0.101], cut: 0.0004 })
  s.paint(PAPER, { skin: 'cloth', rough: 0.95 }).box(0.0325, 0.0355, 0.024, { at: [0, 0, -0.072], cut: 0.006, top: [0.84, 1] })

  const m = new Kit('gun-mag')
  m.paint(DARK, metal).box(0.02, 0.095, 0.032, { rot: [-0.28, 0, 0], cut: 0.004 }).paint(YELLOW, metal).box(0.03, 0.01, 0.048, { at: [0, -0.052, 0.017], cut: 0.003 }).paint(0xd0a040, metal).cyl(0.0048, 0.0035, 0.024, 8, { at: [0, 0.05, -0.014], rot: [1.57, 0, 0] })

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
  return { frame: f.done(), slide: s.done(), mag: m.done(), right: r.done(), left: l.done() }
}
