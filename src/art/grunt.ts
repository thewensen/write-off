import type * as THREE from 'three'
import { Kit } from './kit'

/** Colours a crew wears. Every planet has its own. */
export interface Crew { coats: number[]; trim: number; dark: number; cloth: number }
export const CREWS: Crew[] = [
  { coats: [0xa84430, 0x35707a, 0xb07a34], trim: 0xe0a83a, dark: 0x453c38, cloth: 0x857455 },
  { coats: [0xc8923a, 0x4a8a7c, 0xa84c66], trim: 0xe0cc70, dark: 0x403850, cloth: 0x75688a },
]
const SKINTONES = [0xc98d62, 0x8a5638, 0xdba684], STEEL = 0x8b949a, PAPER = 0xf5ecd2, GUN = 0x565e66, GUNDARK = 0x383d43

/** Parts of one enemy. Each has its joint at the origin; the enemy looks along -z. Built to the measure of a real person 1.83 m tall in boots. */
export interface GruntParts { head: THREE.BufferGeometry; torso: THREE.BufferGeometry; thigh: THREE.BufferGeometry; shin: THREE.BufferGeometry; foot: THREE.BufferGeometry; face: FaceParts }
/** The parts of a face that move, each with its joint at the origin. A mask or a bucket has some of them too. */
export interface FaceParts { jaw?: THREE.BufferGeometry; lids?: THREE.BufferGeometry; left?: THREE.BufferGeometry; right?: THREE.BufferGeometry }
/** Knee and ankle are lengths: hip to knee, knee to ankle. */
export const JOINTS = { hip: 0.93, knee: 0.44, ankle: 0.41, waist: 1.0, neck: 0.468, side: 0.095 }
/** Where the moving parts of a face hang, measured from the neck joint, and how far an eyelid goes up. */
export const FACE = { jaw: [0, 0.16, -0.01], eye: [0, 0.207, -0.0925], brow: [0.034, 0.2295, -0.0965], lift: 0.0125 } as const

/** Three sorts, told apart by their outline alone: a welder under a bucket, a breather with tanks, and a clerk who never took the visor off. */
export function buildGrunt(sort: number, look: Crew): GruntParts {
  const crew = { ...look, coat: look.coats[sort % 3] }, skin = SKINTONES[sort % 3], k = (n: string) => new Kit(`grunt-${sort}-${n}`)
  const leather = { skin: 'cloth', rough: 0.75 } as const, metal = { metal: 0.25, rough: 0.45 } as const, flesh = { skin: 'flesh', rough: 0.6, glow: -0.35 } as const

  // Head. Its joint is the base of the neck; the chin is at 0.09 and the crown at 0.32.
  const h = k('head'), jaw = k('jaw'), lids = k('lids'), brows = [k('left'), k('right')], J = FACE.jaw, E = FACE.eye
  h.paint(skin, flesh).tube([[0, -0.04, 0.012], [0, 0.06, 0.006], [0, 0.12, 0.0]], [0.068, 0.058, 0.056], 10)
  if (sort !== 0) {
    h.loft([[0.086, 0.026, 0.022, 0, -0.07], [0.098, 0.044, 0.048, 0, -0.05], [0.125, 0.06, 0.074, 0, -0.026], [0.16, 0.068, 0.088, 0, -0.012], [0.2, 0.073, 0.096, 0, -0.002], [0.24, 0.077, 0.1, 0, 0.004], [0.275, 0.073, 0.094, 0, 0.007], [0.303, 0.055, 0.07, 0, 0.008], [0.318, 0.025, 0.032, 0, 0.008]], 16, { square: 2.25 })
    for (const s of [-1, 1]) h.loft([[0, 0.008, 0.012], [0.02, 0.01, 0.018], [0.045, 0.011, 0.022, 0, 0.003], [0.062, 0.007, 0.014, 0, 0.005]], 8, { at: [s * 0.079, 0.172, 0.006], rot: [0.15, s * -0.35, s * -0.1] })
  }
  if (sort === 0) { // a bucket, cut and hinged
    h.paint(STEEL, metal).lathe([[0.121, 0.03], [0.127, 0.035], [0.127, 0.052], [0.121, 0.057], [0.109, 0.31], [0.116, 0.315], [0.116, 0.332], [0.1, 0.345], [0.001, 0.352]], 16, { rot: [0.05, 0, 0.03] })
    h.paint(crew.trim, metal).box(0.162, 0.082, 0.03, { at: [0, 0.215, -0.112], cut: 0.01, rot: [0.05, 0, 0.03] })
    h.paint(0x120d10).box(0.13, 0.042, 0.02, { at: [0, 0.217, -0.124], cut: 0.005, rot: [0.05, 0, 0.03] })
    lids.paint(0xffa52e, { glow: 1 }).box(0.108, 0.013, 0.012, { at: [0, 0.218 - E[1], -0.131 - E[2]], cut: 0.002, rot: [0.05, 0, 0.03] })
    h.paint(GUNDARK, metal).repeat(6, (i) => h.box(0.011, 0.032, 0.01, { at: [-0.045 + i * 0.018, 0.105, -0.122], rot: [0.05, 0, 0.2], cut: 0.002 }))
    for (const s of [-1, 1]) h.paint(STEEL, metal).cyl(0.027, 0.027, 0.024, 10, { at: [s * 0.119, 0.235, 0], rot: [0, 0, 1.57] }).paint(GUNDARK, metal).tube([[s * 0.126, 0.225, 0.0], [s * 0.128, 0.13, -0.04], [s * 0.1, 0.07, -0.085]], 0.007, 6)
    h.tube([[-0.118, 0.3, 0], [-0.1, 0.38, 0.02], [0, 0.415, 0.03], [0.1, 0.38, 0.02], [0.118, 0.3, 0]], 0.0065, 6) // the handle is still on
    h.paint(crew.coat, leather).loft([[-0.02, 0.105, 0.115, 0, 0.01], [0.015, 0.115, 0.12, 0, 0.004], [0.045, 0.1, 0.105]], 12)
  } else if (sort === 1) { // rubber mask, goggles, and a short crest
    h.paint(0x4a4446, { rough: 0.5 }).loft([[0.082, 0.045, 0.05, 0, -0.062], [0.11, 0.06, 0.064, 0, -0.048], [0.15, 0.064, 0.066, 0, -0.044], [0.186, 0.054, 0.05, 0, -0.056]], 14, { square: 2.3 }).cyl(0.026, 0.03, 0.03, 10, { at: [0, 0.122, -0.118], rot: [-1.45, 0, 0] })
    for (const s of [-1, 1]) {
      h.paint(STEEL, metal).cyl(0.036, 0.036, 0.034, 12, { at: [s * 0.062, 0.112, -0.103], rot: [-1.5, 0, s * -0.65] }).paint(GUNDARK, metal).cyl(0.027, 0.027, 0.01, 10, { at: [s * 0.0745, 0.1125, -0.119], rot: [-1.5, 0, s * -0.65] })
      h.paint(STEEL, metal).cyl(0.034, 0.031, 0.03, 12, { at: [s * 0.036, 0.217, -0.092], rot: [-1.5, 0, s * -0.2] }).paint(0x5fc8b8, { glow: 0.55, rough: 0.2 }).cyl(0.0265, 0.0265, 0.008, 12, { at: [s * 0.0395, 0.2175, -0.1065], rot: [-1.5, 0, s * -0.2] })
    }
    h.paint(crew.dark, leather).loft([[0.203, 0.078, 0.102, 0, 0.004], [0.207, 0.082, 0.106, 0, 0.004], [0.229, 0.083, 0.107, 0, 0.005], [0.233, 0.079, 0.103, 0, 0.005]], 16, { square: 2.25 })
    h.paint(look.coats[0], { skin: 'bark', rough: 0.9 }).repeat(9, (i) => { const a = -0.75 + i * 0.29, l = 0.052 + Math.sin(i * 0.4 + 0.3) * 0.03; h.plate([[-0.019, -0.01], [0.019, -0.01], [0.014, l * 0.8], [0.004, l], [-0.01, l * 0.85]], 0.016, { at: [0, 0.215 + Math.cos(a) * 0.1, 0.006 + Math.sin(a) * 0.1], rot: [a, 1.57, 0] }) })
  } else { // eyeshade, broken nose, beard, pencil
    h.paint(skin, flesh).loft([[0.158, 0.0165, 0.02, 0, -0.092], [0.17, 0.018, 0.027, 0.002, -0.094], [0.19, 0.011, 0.02, 0.003, -0.093], [0.218, 0.008, 0.012, 0, -0.088]], 10)
    h.box(0.108, 0.016, 0.026, { at: [0, 0.226, -0.083], cut: 0.006, rot: [0.2, 0, 0] })
    for (const s of [-1, 1]) {
      h.paint(0x5d3524, flesh).ball(0.019, 0.0115, 0.01, { at: [s * 0.033, 0.208, -0.087], detail: 1 })
      h.paint(0xf4ead8).ball(0.0125, 0.0068, 0.008, { at: [s * 0.033, 0.207, -0.0925], detail: 1 }).paint(0x15100f).ball(0.0052, 0.0056, 0.004, { at: [s * 0.032, 0.2075, -0.099], detail: 1 })
      lids.paint(skin, flesh).ball(0.0145, 0.0082, 0.0095, { at: [s * 0.033, 0, -0.001], detail: 1 })
      h.paint(skin, flesh).ball(0.022, 0.014, 0.018, { at: [s * 0.044, 0.177, -0.071], detail: 1 })
      brows[s < 0 ? 0 : 1].paint(0x4c2c1c, { skin: 'bark', rough: 0.9 }).box(0.04, 0.01, 0.013, { rot: [0, s * -0.25, s * -0.22], cut: 0.003 })
    }
    const hair = { skin: 'bark', rough: 0.9 } as const
    h.paint(0x3a1512).loft([[0.115, 0.05, 0.05, 0, -0.045], [0.15, 0.058, 0.062, 0, -0.04]], 12) // the inside of the mouth
    jaw.group({ at: [-J[0], -J[1], -J[2]] }, () => jaw.paint(0x4c2c1c, hair).loft([[0.03, 0.022, 0.02, 0.004, -0.095], [0.055, 0.042, 0.04, 0.002, -0.082], [0.09, 0.056, 0.056, 0, -0.062], [0.125, 0.066, 0.076, 0, -0.034], [0.136, 0.067, 0.078, 0, -0.03]], 14, { square: 2.3 }))
    h.paint(0x4c2c1c, hair); for (const s of [-1, 1]) h.box(0.045, 0.017, 0.02, { at: [s * 0.022, 0.149, -0.103], rot: [0, s * -0.3, s * 0.28], cut: 0.006 }).box(0.012, 0.075, 0.045, { at: [s * 0.0725, 0.183, -0.018], cut: 0.004 })
    jaw.paint(0x8a4034).box(0.034, 0.006, 0.01, { at: [0, 0.134 - J[1], -0.1085 - J[2]], cut: 0.001 })
    h.paint(crew.dark, leather).loft([[0.248, 0.078, 0.102, 0, 0.004], [0.252, 0.082, 0.106, 0, 0.004], [0.274, 0.08, 0.102, 0, 0.005], [0.278, 0.075, 0.097, 0, 0.005]], 16, { square: 2.25 })
    h.paint(0x3f9f56, { rough: 0.2, glow: 0.08 }).plate([[-0.08, 0], [0.08, 0], [0.088, 0.035], [0.062, 0.085], [-0.062, 0.085], [-0.088, 0.035]], 0.006, { at: [0, 0.258, -0.072], rot: [-1.3, 0, 0] })
    h.paint(0xe0a83a).cyl(0.004, 0.004, 0.13, 6, { at: [0.087, 0.215, -0.015], rot: [1.35, 0, 0.06] })
    h.paint(0x4c2c1c, hair).loft([[0.27, 0.07, 0.092, 0, 0.012], [0.3, 0.06, 0.08, 0, 0.012], [0.326, 0.036, 0.05, 0.004, 0.01], [0.336, 0.012, 0.02, 0.006, 0.01]], 12, { bend: (q) => { q.y += Math.sin(q.x * 160) * Math.cos(q.z * 130) * 0.007 } })
  }

  // Torso with both arms round the gun. Its joint is the waist.
  const t = k('torso')
  t.paint(crew.coat, leather).loft([[-0.12, 0.166, 0.118, 0, 0.004], [-0.05, 0.166, 0.12, 0, 0.004], [0.03, 0.146, 0.106], [0.1, 0.143, 0.102, 0, -0.002], [0.2, 0.163, 0.116, 0, -0.004], [0.3, 0.19, 0.128, 0, -0.002], [0.38, 0.194, 0.12, 0, 0.006], [0.44, 0.178, 0.102, 0, 0.012], [0.48, 0.115, 0.078, 0, 0.014], [0.505, 0.075, 0.07, 0, 0.012]], 16, { square: 2.5 })
  // Collar, open over a scarf
  t.paint(crew.cloth, leather).loft([[0.47, 0.095, 0.088, 0, 0.0], [0.5, 0.1, 0.095, 0, -0.004], [0.522, 0.084, 0.084, 0, 0.0], [0.532, 0.07, 0.072, 0, 0.002]], 12)
  t.paint(crew.coat, leather); for (const s of [-1, 1]) t.plate([[0, 0], [0.062, 0.035], [0.06, 0.12], [0.0, 0.17], [-0.018, 0.06]].map(([a, b]) => [a * s, b] as [number, number]), 0.012, { at: [s * 0.02, 0.325, -0.124], rot: [0.16, s * -0.22, s * 0.12] })
  // Coat tails, cut ragged
  for (const [a, l] of [[0.42, 0.25], [1.0, 0.22], [1.57, 0.26], [2.15, 0.3], [2.75, 0.33], [3.55, 0.31], [4.13, 0.27], [4.71, 0.23], [5.28, 0.27], [5.86, 0.24]]) t.plate([[-0.052, 0], [0.052, 0], [0.066, -l * 0.8], [0.03, -l], [-0.012, -l * 0.86], [-0.06, -l * 0.95]], 0.014, { at: [-Math.sin(a) * 0.158, -0.055, 0.004 - Math.cos(a) * 0.112], rot: [0, a, 0], bend: (q) => { q.z -= (q.y / l) ** 2 * 0.03 } })
  t.paint(crew.dark, leather).loft([[-0.075, 0.17, 0.124, 0, 0.004], [-0.07, 0.176, 0.13, 0, 0.004], [-0.034, 0.173, 0.127, 0, 0.004], [-0.029, 0.166, 0.12, 0, 0.004]], 16, { square: 2.5 })
  t.paint(crew.trim, metal).box(0.05, 0.044, 0.014, { at: [0.008, -0.052, -0.13], cut: 0.006 })
  t.paint(crew.cloth, leather).box(0.07, 0.085, 0.04, { at: [-0.095, -0.075, -0.125], rot: [0, 0.35, 0], cut: 0.01 }).box(0.04, 0.1, 0.07, { at: [0.185, -0.085, -0.02], cut: 0.01 }).box(0.045, 0.08, 0.085, { at: [-0.185, -0.07, 0.03], cut: 0.01 }).box(0.055, 0.075, 0.035, { at: [0.1, -0.075, -0.122], rot: [0, -0.35, 0], cut: 0.01 })
  // Straps, and the form that says they are dead
  t.paint(crew.dark, leather).tube([[-0.13, -0.03, -0.108], [-0.05, 0.13, -0.119], [0.06, 0.31, -0.13], [0.115, 0.44, -0.085], [0.12, 0.475, 0.015], [0.06, 0.36, 0.13], [-0.12, 0.0, 0.115]], 0.0135, 6)
  t.paint(PAPER, { rough: 0.95 }).plate([[-0.04, -0.055], [0.036, -0.052], [0.042, 0.046], [0.014, 0.056], [-0.038, 0.054]], 0.005, { at: [-0.085, 0.24, -0.125], rot: [0.05, 0.3, 0.1] })
  t.paint(0x2a2226).repeat(4, (i) => t.box(0.05 - (i % 2) * 0.016, 0.0045, 0.004, { at: [-0.088, 0.268 - i * 0.014, -0.128], rot: [0.05, 0.3, 0.1], cut: 0.0005 })).paint(0xc22820).box(0.034, 0.014, 0.004, { at: [-0.072, 0.207, -0.1305], rot: [0.05, 0.3, 0.4], cut: 0.0005 })
  // On the back
  if (sort === 1) { t.paint(STEEL, metal); for (const s of [-1, 1]) t.cyl(0.05, 0.05, 0.36, 12, { at: [s * 0.057, 0.25, 0.17], cut: 0.022 }).cyl(0.015, 0.015, 0.05, 8, { at: [s * 0.057, 0.45, 0.17] }); t.paint(crew.trim, metal).box(0.22, 0.026, 0.11, { at: [0, 0.33, 0.165], cut: 0.006 }).box(0.22, 0.026, 0.11, { at: [0, 0.17, 0.165], cut: 0.006 }); t.paint(crew.dark).tube([[0.057, 0.47, 0.17], [0.13, 0.53, 0.09], [0.12, 0.57, -0.05], [0.06, 0.62, -0.115]], 0.012, 6) } else {
    t.paint(crew.dark, leather).box(0.27, 0.32, 0.12, { at: [0, 0.24, 0.175], cut: 0.03, top: [0.9, 0.8] }).box(0.19, 0.13, 0.05, { at: [0, 0.17, 0.25], cut: 0.015 })
    t.paint(crew.cloth, leather).cyl(0.052, 0.052, 0.36, 12, { at: [0, 0.445, 0.17], rot: [0, 0, 1.57] }); t.paint(crew.dark, leather); for (const x of [-0.09, 0.09]) t.lathe([[0.053, -0.01], [0.057, -0.008], [0.057, 0.008], [0.053, 0.01]], 12, { at: [x, 0.445, 0.17], rot: [0, 0, 1.57] })
    t.paint(PAPER, { rough: 0.95 }).repeat(3, (i) => t.cyl(0.014, 0.014, 0.24, 8, { at: [0.1 + i * 0.02, 0.42, 0.2 + (i % 2) * 0.03], rot: [0.12 * i, 0, -0.12 - i * 0.06] }))
  }
  // Arms: shoulder, elbow, wrist. The stock sits in the right shoulder's crook.
  const bare = sort === 0, sleeve = () => t.paint(bare ? skin : crew.coat, bare ? flesh : leather)
  sleeve().tube([[0.165, 0.445, 0.012], [0.222, 0.415, 0.014], [0.236, 0.34, 0.022], [0.25, 0.25, 0.034], [0.257, 0.185, 0.036]], [0.054, 0.067, 0.061, 0.05, 0.043], 10)
  sleeve().tube([[-0.165, 0.445, 0.008], [-0.222, 0.415, -0.004], [-0.232, 0.34, -0.03], [-0.236, 0.26, -0.066], [-0.23, 0.195, -0.095]], [0.054, 0.067, 0.061, 0.05, 0.043], 10)
  sleeve().tube([[0.257, 0.19, 0.045], [0.235, 0.185, -0.02], [0.17, 0.195, -0.1], [0.11, 0.21, -0.165]], [0.04, 0.046, 0.04, 0.029], 10).tube([[-0.233, 0.19, -0.086], [-0.185, 0.19, -0.165], [-0.1, 0.205, -0.265], [-0.02, 0.22, -0.34]], [0.04, 0.046, 0.04, 0.029], 10)
  t.paint(crew.cloth, leather).tube([[0.19, 0.19, -0.078], [0.125, 0.206, -0.15]], [0.048, 0.04], 10).tube([[-0.13, 0.2, -0.232], [-0.045, 0.215, -0.317]], [0.048, 0.04], 10) // wraps
  t.paint(crew.dark, leather); for (const [x, y, z] of [[0.258, 0.19, 0.055], [-0.245, 0.185, -0.085]]) t.ball(0.042, 0.05, 0.03, { at: [x, y, z], detail: 1 }) // elbow pads
  // Hands: a palm and four fingers each
  t.box(0.034, 0.078, 0.078, { at: [0.1, 0.205, -0.19], rot: [-0.2, 0.35, 0.1], cut: 0.014 }).repeat(3, (i) => t.tube([[0.102, 0.226 - i * 0.021, -0.222], [0.076, 0.224 - i * 0.021, -0.243], [0.05, 0.222 - i * 0.021, -0.224]], 0.0105, 6)).tube([[0.1, 0.244, -0.205], [0.092, 0.25, -0.262]], 0.0095, 6)
  t.box(0.075, 0.03, 0.085, { at: [0.034, 0.224, -0.375], rot: [0, -0.5, 0.05], cut: 0.013 }).repeat(4, (i) => t.tube([[0.07, 0.222, -0.356 - i * 0.021], [0.102, 0.24, -0.362 - i * 0.021], [0.1, 0.266, -0.363 - i * 0.021]], 0.0105, 6)).tube([[0.028, 0.232, -0.352], [0.036, 0.268, -0.378]], 0.011, 6)
  // Shoulder armour
  if (sort === 1) { t.paint(0x3a3638, { rough: 0.85 }).lathe([[0.04, -0.03], [0.075, -0.034], [0.09, -0.016], [0.09, 0.016], [0.075, 0.034], [0.04, 0.03]], 14, { at: [0.222, 0.425, 0.012], rot: [0.1, 0, -1.0] }) } else {
    t.paint(sort ? crew.trim : STEEL, metal).group({ at: [0.21, 0.448, 0.012], rot: [0, 0, -0.62] }, () => { t.loft([[-0.03, 0.082, 0.09], [0.0, 0.08, 0.087], [0.026, 0.06, 0.068], [0.038, 0.03, 0.036]], 12, { square: 2.8 }).loft([[-0.03, 0.074, 0.082, 0.03], [-0.052, 0.076, 0.084, 0.034], [-0.03, 0.08, 0.088, 0.03]], 12, { square: 2.8 }); t.paint(GUNDARK, metal); for (const [x, z] of [[-0.045, 0.05], [-0.045, -0.05], [0.045, 0.05], [0.045, -0.05]]) t.ball(0.008, 0.006, 0.008, { at: [x, 0.018, z], detail: 0 }) }) }
  // Legs: hip to knee, knee to sole
  const a = k('thigh')
  a.paint(crew.cloth, leather).tube([[0, 0.06, 0.0], [0.002, -0.06, 0.0], [0.004, -0.2, -0.006], [0.002, -0.34, -0.004], [0, -0.45, 0]], [0.088, 0.09, 0.08, 0.066, 0.06], 12)
  a.paint(crew.dark, leather).loft([[-0.215, 0.084, 0.086, 0.004, -0.006], [-0.21, 0.088, 0.09, 0.004, -0.006], [-0.178, 0.09, 0.092, 0.004, -0.006], [-0.173, 0.086, 0.088, 0.004, -0.006]], 12)
  a.paint(crew.cloth, leather).box(0.035, 0.12, 0.09, { at: [0.09, -0.2, 0], cut: 0.01 })
  const s = k('shin')
  s.paint(crew.cloth, leather).tube([[0, 0.03, 0], [0, -0.06, 0.006], [0, -0.15, 0.014], [0, -0.27, 0.006], [0, -0.34, 0.002]], [0.06, 0.063, 0.064, 0.052, 0.05], 12)
  s.paint(sort === 0 ? STEEL : crew.trim, metal).loft([[-0.07, 0.036, 0.016, 0, -0.056], [-0.05, 0.048, 0.026, 0, -0.052], [0.0, 0.052, 0.03, 0, -0.05], [0.045, 0.044, 0.024, 0, -0.05], [0.062, 0.028, 0.014, 0, -0.05]], 10)
  s.paint(crew.dark, leather).loft([[-0.215, 0.064, 0.066, 0, 0.006], [-0.225, 0.067, 0.07, 0, 0.006], [-0.3, 0.056, 0.06, 0, 0.006], [-0.38, 0.05, 0.062, 0, 0.004], [-0.42, 0.049, 0.07, 0, -0.002]].reverse() as [number, number, number, number, number][], 12)
  s.paint(crew.trim, metal); for (const y of [-0.27, -0.35]) s.loft([[y - 0.009, 0.058, 0.064, 0, 0.004], [y, 0.062, 0.067, 0, 0.004], [y + 0.009, 0.0605, 0.065, 0, 0.004]], 12)
  const f = k('foot')
  f.group({ at: [0, JOINTS.ankle, 0] }, () => { f.paint(crew.dark, leather).loft([[-0.468, 0.05, 0.138, 0, -0.058], [-0.44, 0.052, 0.138, 0, -0.058], [-0.415, 0.047, 0.115, 0, -0.044], [-0.385, 0.041, 0.07, 0, -0.018]], 14, { square: 2.6 })
    f.paint(0x1f1b1e, { rough: 0.9 }).loft([[-0.49, 0.053, 0.143, 0, -0.058], [-0.485, 0.056, 0.146, 0, -0.058], [-0.468, 0.055, 0.145, 0, -0.058], [-0.463, 0.051, 0.139, 0, -0.058]], 14, { square: 2.6 }) })
  const some = (q: Kit) => (q.size ? q.done() : undefined)
  return { head: h.done(), torso: t.done(), thigh: a.done(), shin: s.done(), foot: f.done(), face: { jaw: some(jaw), lids: some(lids), left: some(brows[0]), right: some(brows[1]) } }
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
