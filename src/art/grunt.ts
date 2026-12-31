import type * as THREE from 'three'
import { Kit } from './kit'

/** Colours a crew wears. Every planet has its own. */
export interface Crew { coats: number[]; trim: number; dark: number; cloth: number }
export const CREWS: Crew[] = [
  { coats: [0xb8402a, 0x2f7f86, 0xc9822a], trim: 0xf0b030, dark: 0x3d3532, cloth: 0x7a6a4c },
  { coats: [0xe0a32c, 0x3f9c8a, 0xc8466a], trim: 0xf0d060, dark: 0x352c40, cloth: 0x6b5a78 },
]
const SKINTONES = [0xd99a6c, 0x9c6240, 0xe8b48c], STEEL = 0x8b949a, PAPER = 0xf5ecd2

/** Parts of one enemy. Each has its joint at the origin; the enemy looks along -z. Heights are when standing. */
export interface GruntParts { head: THREE.BufferGeometry; torso: THREE.BufferGeometry; thigh: THREE.BufferGeometry; shin: THREE.BufferGeometry }
export const JOINTS = { hip: 0.9, knee: 0.42, waist: 0.92, neck: 0.56, side: 0.17 }

/** Three sorts, told apart by their heads and shoulders alone: a welder under a bucket, a tyre-shouldered breather, and a clerk who never took the visor off. */
export function buildGrunt(sort: number, look: Crew): GruntParts {
  const crew = { ...look, coat: look.coats[sort % 3] }
  const skin = SKINTONES[sort % 3], k = (n: string) => new Kit(`grunt-${sort}-${n}`)
  const leather = { skin: 'cloth', rough: 0.75 } as const, metal = { metal: 0.25, rough: 0.45 } as const

  // Head. Its joint is the neck.
  const h = k('head')
  h.paint(skin, { skin: 'flesh', rough: 0.6, glow: -0.35 }).cyl(0.105, 0.1, 0.16, 8, { at: [0, 0.02, 0.01] })
  if (sort === 0) { // bucket with a slit cut in it
    h.paint(STEEL, metal).lathe([[0.215, -0.04], [0.225, 0.0], [0.225, 0.04], [0.21, 0.05], [0.2, 0.33], [0.215, 0.34], [0.215, 0.375], [0.17, 0.41], [0.001, 0.43]], 11, { at: [0, 0.02, -0.01], rot: [0.06, 0.2, 0.05] })
    h.paint(crew.trim).box(0.3, 0.15, 0.09, { at: [0, 0.25, -0.2], cut: 0.025, rot: [0.06, 0, 0.05], top: [0.94, 1] })
    h.paint(0x120d10).box(0.24, 0.07, 0.05, { at: [0, 0.255, -0.235], cut: 0.01, rot: [0.06, 0, 0.05] })
    h.paint(0xffb52e, { glow: 1.2 }).box(0.2, 0.026, 0.03, { at: [0, 0.255, -0.252], cut: 0.004, rot: [0.06, 0, 0.05] })
    h.paint(0x4a4f55, metal).repeat(5, (i) => h.box(0.03, 0.03, 0.03, { at: [-0.12 + i * 0.06, 0.09, -0.215], rot: [0, 0, 0.7] }))
    h.paint(crew.coat, leather).tube([[0.2, 0.12, 0.02], [0.17, -0.02, -0.1], [0, -0.075, -0.15], [-0.17, -0.02, -0.1], [-0.2, 0.12, 0.02]], 0.022, 5)
    h.paint(STEEL, metal).cyl(0.055, 0.055, 0.05, 8, { at: [0.215, 0.24, -0.01], rot: [0, 0, 1.57] }).cyl(0.055, 0.055, 0.05, 8, { at: [-0.215, 0.24, -0.01], rot: [0, 0, 1.57] })
    h.paint(crew.coat).plate([[-0.05, 0], [0.05, 0], [0.075, 0.2], [0, 0.29], [-0.09, 0.16]], 0.02, { at: [0.0, 0.41, 0.03], rot: [0, 1.57, 0.12] })
  } else {
    h.paint(skin, { skin: 'flesh', rough: 0.6, glow: -0.35 }).ball(0.175, 0.215, 0.195, { at: [0, 0.25, 0], detail: 2, rough: 0.012 })
    h.box(0.2, 0.13, 0.17, { at: [0, 0.11, -0.055], cut: 0.045, top: [1.25, 1.1] }) // jaw
    for (const s of [-1, 1]) h.ball(0.03, 0.055, 0.04, { at: [s * 0.18, 0.22, 0.01], detail: 1 })
    if (sort === 1) { // rubber mask, round goggles and a crest of cable ties
      h.paint(crew.dark, { rough: 0.5 }).box(0.25, 0.2, 0.14, { at: [0, 0.12, -0.13], cut: 0.05, top: [1.05, 0.8] })
      h.paint(STEEL, metal)
      for (const s of [-1, 1]) h.cyl(0.062, 0.062, 0.085, 9, { at: [s * 0.115, 0.085, -0.215], rot: [1.57, 0, s * 0.5] }).cyl(0.085, 0.075, 0.07, 10, { at: [s * 0.088, 0.275, -0.17], rot: [-1.45, 0, s * 0.18] })
      h.paint(0x7ff0d8, { glow: 0.9, rough: 0.2 }); for (const s of [-1, 1]) h.cyl(0.056, 0.056, 0.02, 9, { at: [s * 0.092, 0.28, -0.208], rot: [-1.45, 0, s * 0.18] })
      h.paint(crew.trim); for (const s of [-1, 1]) h.cyl(0.038, 0.038, 0.02, 8, { at: [s * 0.137, 0.086, -0.258], rot: [1.57, 0, s * 0.5] })
      h.paint(crew.dark, leather).lathe([[0.186, -0.03], [0.198, -0.02], [0.198, 0.03], [0.186, 0.04]], 12, { at: [0, 0.285, 0.0], scale: [0.97, 1, 1.03] })
      h.paint(look.coats[0], { rough: 0.8 }).repeat(7, (i) => { const a = -0.55 + i * 0.37, l = 0.17 + Math.sin(i * 0.7 + 0.4) * 0.09; h.plate([[-0.045, 0], [0.045, 0], [0.03 + (i % 2) * 0.02, l], [-0.02, l * 0.86]], 0.035, { at: [0, 0.25 + Math.cos(a) * 0.2, 0.0 + Math.sin(a) * 0.185], rot: [a, 1.57, 0, ] }) })
    } else { // eyeshade, broken nose, and a beard with a pencil in it
      h.paint(skin, { skin: 'flesh', rough: 0.6, glow: -0.35 }).box(0.055, 0.1, 0.09, { at: [0, 0.225, -0.2], cut: 0.018, top: [0.6, 0.5], rot: [-0.25, 0, 0.12] })
      h.paint(0xfff6e0); for (const s of [-1, 1]) h.ball(0.034, 0.026, 0.02, { at: [s * 0.072, 0.262, -0.176], detail: 1 })
      h.paint(0x100b0e); for (const s of [-1, 1]) h.ball(0.013, 0.015, 0.012, { at: [s * 0.068, 0.26, -0.194], detail: 0 })
      const hair = { skin: 'bark', rough: 0.9 } as const
      h.paint(0x5b3320, hair); for (const s of [-1, 1]) h.box(0.09, 0.03, 0.045, { at: [s * 0.075, 0.305, -0.185], rot: [0, 0, s * -0.3], cut: 0.008 })
      h.box(0.27, 0.2, 0.15, { at: [0, 0.055, -0.13], cut: 0.045, top: [1.1, 1.1], rot: [0.12, 0, 0] }).box(0.17, 0.17, 0.1, { at: [0, -0.07, -0.15], cut: 0.03, top: [1.4, 1.2], rot: [0.15, 0, 0.05] })
      for (const s of [-1, 1]) h.box(0.13, 0.05, 0.06, { at: [s * 0.06, 0.165, -0.205], rot: [0, 0, s * 0.35], cut: 0.018 }).box(0.03, 0.16, 0.13, { at: [s * 0.172, 0.2, 0], cut: 0.01 })
      h.paint(0x3d120e).box(0.09, 0.018, 0.02, { at: [0, 0.125, -0.21], cut: 0.003 })
      h.paint(crew.dark, leather).lathe([[0.19, -0.03], [0.2, -0.02], [0.2, 0.025], [0.19, 0.035]], 12, { at: [0, 0.35, 0.0], scale: [0.92, 1, 1.02] })
      h.paint(0x3fbf5a, { rough: 0.2, glow: 0.12 }).plate([[-0.19, 0], [0.19, 0], [0.2, 0.09], [0.13, 0.19], [-0.13, 0.19], [-0.2, 0.09]], 0.018, { at: [0, 0.35, -0.13], rot: [-1.25, 0, 0] })
      h.paint(0xf0b030).cyl(0.012, 0.012, 0.2, 6, { at: [0.185, 0.27, -0.06], rot: [1.35, 0, 0.1] })
      h.paint(0x5b3320, hair).repeat(5, (i) => h.plate([[-0.04, 0], [0.04, 0], [0.02, 0.1], [-0.01, 0.12]], 0.05, { at: [-0.09 + i * 0.045, 0.43 - Math.abs(i - 2) * 0.02, 0.02], rot: [0.5, 0, (2 - i) * 0.22] }))
    }
  }

  // Torso with both arms round the gun. Its joint is the waist.
  const t = k('torso')
  t.paint(crew.coat, leather).box(0.44, 0.24, 0.3, { at: [0, 0.1, 0], cut: 0.05, top: [1.12, 1.05] }).box(0.6, 0.34, 0.36, { at: [0, 0.36, 0.01], cut: 0.07, top: [1.1, 0.86], rot: [0.1, 0, 0] })
  t.paint(crew.cloth, leather).box(0.34, 0.1, 0.3, { at: [0, 0.555, 0.0], cut: 0.035, top: [0.7, 0.75] }) // scarf
  t.lathe([[0.13, -0.05], [0.19, -0.03], [0.18, 0.04], [0.12, 0.06]], 9, { at: [0, 0.57, 0.0], rot: [0.18, 0, 0] })
  // Coat tails, cut ragged
  t.paint(crew.coat, leather); for (const [a, l] of [[0.5, 0.33], [1.35, 0.27], [2.15, 0.36], [3.14, 0.42], [4.13, 0.34], [4.93, 0.3], [5.78, 0.26]]) t.plate([[-0.12, 0], [0.12, 0], [0.15, -l * 0.8], [0.05, -l], [-0.03, -l * 0.86], [-0.14, -l]], 0.035, { at: [-Math.sin(a) * 0.215, 0.0, -Math.cos(a) * 0.15], rot: [0.0, a, 0] })
  t.paint(crew.dark, leather).box(0.49, 0.075, 0.35, { at: [0, 0.01, 0], cut: 0.02 })
  t.paint(crew.trim, metal).box(0.11, 0.085, 0.03, { at: [0.02, 0.01, -0.185], cut: 0.012 })
  t.paint(crew.cloth, leather).box(0.13, 0.13, 0.08, { at: [-0.17, -0.03, -0.17], cut: 0.02 }).box(0.08, 0.15, 0.12, { at: [0.255, -0.05, -0.05], cut: 0.02 }).box(0.09, 0.12, 0.14, { at: [-0.25, -0.02, 0.06], cut: 0.02 })
  // Straps, and the form that says they are dead
  t.paint(crew.dark, leather).tube([[-0.24, 0.05, -0.18], [-0.05, 0.3, -0.215], [0.2, 0.53, -0.13], [0.23, 0.57, 0.05], [0.14, 0.42, 0.2], [-0.2, 0.05, 0.18]], 0.027, 5)
  t.paint(PAPER, { rough: 0.95 }).plate([[-0.085, -0.12], [0.075, -0.11], [0.09, 0.1], [0.03, 0.12], [-0.08, 0.115]], 0.012, { at: [-0.14, 0.38, -0.205], rot: [0.12, 0.05, 0.12] })
  t.paint(0x2a2226).repeat(4, (i) => t.box(0.1 - (i % 2) * 0.03, 0.009, 0.008, { at: [-0.15, 0.43 - i * 0.03, -0.215 + i * 0.003], rot: [0.12, 0.05, 0.12], cut: 0.001 }))
  t.paint(0xc22820).box(0.075, 0.03, 0.008, { at: [-0.115, 0.31, -0.206], rot: [0.12, 0.05, 0.45], cut: 0.001 })
  // Backpack: a rolled carpet of claims, or a tank
  if (sort === 1) { t.paint(STEEL, metal); for (const s of [-1, 1]) t.cyl(0.085, 0.085, 0.42, 9, { at: [s * 0.1, 0.33, 0.27], cut: 0.035 }); t.paint(crew.dark).tube([[0.1, 0.56, 0.27], [0.2, 0.66, 0.1], [0.17, 0.62, -0.18]], 0.024, 6) } else {
    t.paint(crew.dark, leather).box(0.4, 0.38, 0.18, { at: [0, 0.32, 0.26], cut: 0.04, top: [0.9, 0.8] })
    t.paint(crew.cloth, leather).cyl(0.085, 0.085, 0.54, 9, { at: [0, 0.56, 0.27], rot: [0, 0, 1.6] }); t.paint(PAPER, { rough: 0.95 }).repeat(3, (i) => t.cyl(0.03, 0.03, 0.3, 7, { at: [0.12 + i * 0.05, 0.55, 0.23 + (i % 2) * 0.06], rot: [0.15 * i, 0, -0.25 - i * 0.12] }))
  }
  // Shoulders
  if (sort === 1) { t.paint(0x2b2729, { rough: 0.85 }).lathe([[0.1, -0.06], [0.17, -0.065], [0.2, -0.03], [0.2, 0.03], [0.17, 0.065], [0.1, 0.06]], 11, { at: [0.36, 0.47, 0.01], rot: [0.1, 0, -1.1] }).repeat(8, (i) => t.box(0.04, 0.13, 0.03, { at: [0.36 + Math.cos(i * 0.785) * 0.19 * 0.45, 0.47 + Math.cos(i * 0.785) * 0.17, 0.01 + Math.sin(i * 0.785) * 0.2], rot: [0.1, 0, -1.1] })) } else {
    t.paint(sort ? crew.trim : STEEL, metal).group({ at: [0.37, 0.5, 0.01], rot: [0, 0, -0.5] }, () => { t.box(0.27, 0.07, 0.33, { cut: 0.03, top: [0.75, 0.8] }).box(0.29, 0.05, 0.36, { at: [0.03, -0.055, 0], cut: 0.02 }); t.paint(crew.dark, metal); for (const z of [-0.12, 0, 0.12]) t.lathe([[0.034, 0], [0.001, 0.13]], 6, { at: [0.02, 0.03, z] }) }) }
  t.paint(crew.trim, leather).box(0.2, 0.12, 0.25, { at: [-0.36, 0.45, 0.01], rot: [0, 0, 0.5], cut: 0.04, top: [0.7, 0.85] })
  // Arms: shoulder, elbow, wrist
  const bare = sort !== 2, sleeve = () => t.paint(bare ? skin : crew.coat, bare ? { skin: 'flesh', rough: 0.6, glow: -0.35 } : leather)
  sleeve().tube([[0.35, 0.45, 0.01], [0.43, 0.32, 0.03], [0.46, 0.2, 0.01]], [0.1, 0.105, 0.075], 8).tube([[-0.35, 0.45, 0.0], [-0.42, 0.32, -0.08], [-0.4, 0.21, -0.18]], [0.1, 0.105, 0.075], 8)
  sleeve().tube([[0.46, 0.22, 0.02], [0.35, 0.18, -0.14], [0.21, 0.17, -0.27]], [0.078, 0.082, 0.055], 8).tube([[-0.41, 0.22, -0.16], [-0.23, 0.2, -0.36], [-0.05, 0.22, -0.55]], [0.078, 0.082, 0.055], 8)
  t.paint(crew.cloth, leather).tube([[0.36, 0.18, -0.13], [0.24, 0.17, -0.245]], [0.092, 0.08], 8).tube([[-0.24, 0.2, -0.35], [-0.1, 0.215, -0.5]], [0.092, 0.08], 8)
  t.paint(crew.dark, leather) // gloves, larger than life
  t.box(0.12, 0.13, 0.15, { at: [0.17, 0.17, -0.31], cut: 0.035, rot: [0, 0.5, 0] }).repeat(3, (i) => t.box(0.13, 0.038, 0.05, { at: [0.13, 0.2 - i * 0.042, -0.37], cut: 0.012 }))
  t.box(0.14, 0.11, 0.14, { at: [0.03, 0.2, -0.61], cut: 0.035, rot: [0, -0.4, 0] }).repeat(4, (i) => t.box(0.04, 0.09, 0.034, { at: [0.155, 0.225, -0.655 + i * 0.038], cut: 0.01 }))
  // The gun: a rail, a kettle for a magazine, tape
  t.paint(0x565e66, metal).box(0.1, 0.14, 0.42, { at: [0.11, 0.27, -0.42], cut: 0.02 }).box(0.075, 0.09, 0.3, { at: [0.11, 0.285, -0.74], cut: 0.018 })
  t.paint(crew.trim).box(0.112, 0.06, 0.2, { at: [0.11, 0.33, -0.42], cut: 0.015 })
  t.paint(0x3a3f45, metal).cyl(0.034, 0.034, 0.2, 8, { at: [0.11, 0.29, -0.95], rot: [1.57, 0, 0] }).cyl(0.052, 0.046, 0.08, 8, { at: [0.11, 0.29, -1.04], rot: [1.57, 0, 0] }).box(0.02, 0.06, 0.03, { at: [0.11, 0.36, -0.86] })
  t.paint(0x8a5a34, { skin: 'wood', rough: 0.7 }).box(0.075, 0.15, 0.26, { at: [0.13, 0.22, -0.14], cut: 0.025, rot: [0.18, 0, 0] })
  t.paint(crew.coat, metal).cyl(0.095, 0.095, 0.09, 11, { at: [0.11, 0.13, -0.5], rot: [0, 0, 1.57], cut: 0.02 })
  t.paint(PAPER, { skin: 'cloth' }).box(0.09, 0.105, 0.06, { at: [0.11, 0.285, -0.78], cut: 0.008 })

  // Legs. The left one is the same mesh, mirrored by eye: nobody checks.
  const a = k('thigh')
  a.paint(crew.cloth, leather).tube([[0, 0.05, 0], [0.01, -0.2, -0.01], [0, -0.42, 0]], [0.135, 0.125, 0.095], 8)
  a.paint(crew.dark, leather).box(0.26, 0.05, 0.25, { at: [0.005, -0.2, -0.005], cut: 0.015, rot: [0, 0, 0.12] })
  const s = k('shin')
  s.paint(crew.cloth, leather).tube([[0, 0.02, 0], [0, -0.18, 0.01], [0, -0.34, 0]], [0.1, 0.1, 0.085], 8)
  s.paint(sort === 0 ? STEEL : crew.trim, metal).box(0.16, 0.19, 0.06, { at: [0, 0.01, -0.09], cut: 0.025, rot: [-0.1, 0, 0], top: [0.8, 1] })
  s.paint(crew.dark, leather).box(0.21, 0.2, 0.22, { at: [0, -0.31, 0.01], cut: 0.035, top: [1.08, 1.05] }).box(0.21, 0.13, 0.36, { at: [0, -0.4, -0.06], cut: 0.04, top: [0.85, 0.8] })
  s.paint(0x1d191c, { rough: 0.9 }).box(0.23, 0.05, 0.4, { at: [0, -0.455, -0.06], cut: 0.012 })
  s.paint(crew.trim, metal).box(0.225, 0.03, 0.05, { at: [0, -0.33, -0.09], cut: 0.008 }).box(0.225, 0.03, 0.05, { at: [0, -0.26, -0.085], cut: 0.008 })
  return { head: h.done(), torso: t.done(), thigh: a.done(), shin: s.done() }
}
