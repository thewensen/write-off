import type * as THREE from 'three'
import { FACE, type FaceParts } from './grunt'
import { Kit } from './kit'

const STEEL = 0x7f8a90, DARK = 0x3a3d42, YELLOW = 0xeaa92a, RED = 0xb63c28, TEAL = 0x3b8a88, WOOD = 0xa06c3e, PALE = 0xe6d9b8, PAPER = 0xf5ecd2, BLUE = 0x2f6fb0
const metal = { metal: 0.25, rough: 0.5 } as const, wood = { skin: 'wood', rough: 0.8 } as const, cloth = { skin: 'cloth', rough: 0.85 } as const
type P3 = [number, number, number]

/** Things you can use. Each stands on y = 0 and faces -z. `on` is false once it has been used. */
const MAKE: Record<string, (k: Kit, on: boolean) => void> = {
  locker(k, on) {
    k.paint(TEAL, metal).box(1.0, 2.0, 0.06, { at: [0, 1, 0.3], cut: 0.02 }); for (const x of [-1, 1]) k.box(0.06, 2.0, 0.6, { at: [x * 0.48, 1, 0.02], cut: 0.02 }); for (const y of [0.04, 1.97]) k.box(1.0, 0.07, 0.62, { at: [0, y, 0.02], cut: 0.02 })
    k.paint(0x2a2c30, metal).box(0.9, 0.04, 0.5, { at: [0, 1.35, 0.04] }).paint(PAPER).box(0.3, 0.4, 0.02, { at: [-0.18, 1.02, 0.26] }).paint(RED, cloth).box(0.34, 0.75, 0.14, { at: [0.2, 0.55, 0.12], cut: 0.05 })
    const leaf = () => { k.paint(TEAL, metal).box(0.94, 1.86, 0.05, { at: [0.47, 0, 0], cut: 0.015 }).paint(YELLOW, metal).box(0.94, 0.2, 0.06, { at: [0.47, 0.35, -0.004], cut: 0.01 }).paint(DARK, metal).box(0.05, 0.22, 0.08, { at: [0.84, -0.05, -0.05], cut: 0.012 }).repeat(4, (i) => k.box(0.5, 0.025, 0.06, { at: [0.47, 0.72 - i * 0.06, -0.006], cut: 0.004 })) }
    k.group({ at: [-0.47, 1, -0.3], rot: [0, on ? 0 : -1.9, 0] }, leaf)
    if (on) k.paint(0x7dffd0, { glow: 1.4 }).ball(0.06, 0.06, 0.05, { at: [0.36, 1.2, -0.35], detail: 1 })
  },
  panel(k, on) { // the control panel, on fire
    k.paint(PALE, metal).box(1.7, 0.85, 0.7, { at: [0, 0.45, 0.1], cut: 0.08, top: [0.94, 0.7] }).box(1.6, 0.7, 0.2, { at: [0, 1.1, 0.3], rot: [-0.25, 0, 0], cut: 0.06 })
    k.paint(DARK, metal).box(0.7, 0.44, 0.06, { at: [-0.3, 1.1, 0.18], rot: [-0.25, 0, 0], cut: 0.03 }).paint(on ? 0x3fe0c0 : 0x17302c, on ? { glow: 1 } : {}).box(0.58, 0.32, 0.03, { at: [-0.3, 1.1, 0.145], rot: [-0.25, 0, 0], cut: 0.02 })
    k.paint(DARK, metal).box(0.34, 0.34, 0.08, { at: [0.42, 1.1, 0.18], rot: [-0.25, 0, 0], cut: 0.02 }); if (on) k.paint(YELLOW, metal).box(0.26, 0.26, 0.16, { at: [0.42, 1.1, 0.12], rot: [-0.25, 0, 0], cut: 0.03 }).paint(0x3fe0c0, { glow: 1.6 }).ball(0.06, 0.06, 0.04, { at: [0.42, 1.12, 0.03], detail: 1 })
    k.paint(RED, metal).repeat(5, (i) => k.cyl(0.035, 0.035, 0.05, 7, { at: [-0.6 + i * 0.16, 0.89, -0.05] })).paint(DARK, metal).tube([[0.7, 0.8, 0], [0.95, 0.6, -0.3], [0.9, 0.05, -0.5], [1.3, 0.03, -0.9]], 0.035, 5).tube([[-0.7, 0.3, -0.2], [-0.9, 0.1, -0.5], [-1.2, 0.03, -0.7]], 0.03, 5)
  },
  tape(k, on) {
    k.paint(WOOD, wood).box(0.7, 0.55, 0.5, { at: [0, 0.27, 0], cut: 0.04 }).paint(PALE, { rough: 0.5 }).box(0.5, 0.14, 0.34, { at: [0, 0.62, 0], cut: 0.03 }).paint(DARK, metal).box(0.34, 0.03, 0.18, { at: [0, 0.7, -0.02], cut: 0.01 }); for (const x of [-0.08, 0.08]) k.paint(PAPER).cyl(0.05, 0.05, 0.03, 10, { at: [x, 0.715, -0.02] })
    k.paint(DARK, metal).tube([[-0.22, 0.68, 0.12], [-0.2, 0.86, 0.12], [0.2, 0.86, 0.12], [0.22, 0.68, 0.12]], 0.015, 5).paint(on ? 0xff4a30 : 0x40201a, on ? { glow: 1.6 } : {}).ball(0.025, 0.025, 0.025, { at: [0.2, 0.7, -0.12], detail: 1 })
  },
  chest(k, on) { // a strongbox for claims, with a lid
    k.paint(YELLOW, metal).box(1.5, 0.62, 0.85, { at: [0, 0.36, 0], cut: 0.07 }).paint(DARK, metal); for (const x of [-0.6, 0, 0.6]) k.box(0.13, 0.68, 0.92, { at: [x, 0.36, 0], cut: 0.03 }); k.box(1.62, 0.1, 0.96, { at: [0, 0.07, 0], cut: 0.03 })
    k.group({ at: [0, 0.68, 0.42], rot: [on ? 0 : -1.75, 0, 0] }, () => k.paint(YELLOW, metal).box(1.54, 0.26, 0.88, { at: [0, 0.12, -0.42], cut: 0.09, top: [0.94, 0.8] }).paint(DARK, metal).box(0.3, 0.2, 0.1, { at: [0, 0.03, -0.88], cut: 0.02 }))
    if (on) k.paint(0x7dffd0, { glow: 1.6 }).ball(0.05, 0.05, 0.04, { at: [0, 0.7, -0.5], detail: 1 }); else k.paint(PAPER).box(0.5, 0.04, 0.3, { at: [0.2, 0.62, 0], rot: [0, 0.3, 0] })
  },
  /** Odalys's bench: a vice, a lamp and everything she might need. */
  bench(k) {
    k.paint(WOOD, wood).box(2.2, 0.12, 0.9, { at: [0, 0.92, 0], cut: 0.03 }).paint(DARK, metal); for (const x of [-0.95, 0.95]) for (const z of [-0.35, 0.35]) k.box(0.1, 0.9, 0.1, { at: [x, 0.45, z], cut: 0.02 }); k.paint(0x7c5334, wood).box(2.0, 0.08, 0.7, { at: [0, 0.3, 0], cut: 0.02 })
    k.paint(RED, metal).box(0.7, 0.4, 0.4, { at: [-0.6, 0.54, 0], cut: 0.05 }).paint(STEEL, metal).box(0.22, 0.2, 0.3, { at: [0.75, 1.07, -0.25], cut: 0.03 }).box(0.26, 0.12, 0.08, { at: [0.75, 1.2, -0.38], cut: 0.02 }).tube([[0.62, 1.05, -0.5], [0.88, 1.05, -0.5]], 0.014, 5)
    k.paint(WOOD, wood).box(2.2, 1.0, 0.06, { at: [0, 1.5, 0.42], cut: 0.02 }).paint(STEEL, metal).repeat(6, (i) => k.box(0.05, 0.3 + (i % 3) * 0.1, 0.03, { at: [-0.9 + i * 0.22, 1.55, 0.37], rot: [0, 0, (i % 2) * 0.1], cut: 0.01 })).paint(YELLOW, metal).lathe([[0.16, 0], [0.2, 0.03], [0.05, 0.16], [0.001, 0.17]], 10, { at: [0.7, 1.75, 0.0] }).paint(DARK, metal).tube([[0.7, 1.9, 0], [0.7, 2.05, 0.2], [0.8, 2.0, 0.42]], 0.02, 5).paint(0xffe0a0, { glow: 1.8 }).ball(0.07, 0.07, 0.07, { at: [0.7, 1.74, 0], detail: 1 })
    k.paint(PAPER).box(0.3, 0.012, 0.4, { at: [0.1, 0.99, -0.1], rot: [0, 0.2, 0], cut: 0.002 }).paint(BLUE).cyl(0.045, 0.045, 0.1, 10, { at: [-0.2, 1.03, -0.3] }) // a blue mug
  },
  /** The contracts board. */
  board(k) {
    k.paint(DARK, metal); for (const x of [-0.7, 0.7]) k.box(0.1, 2.2, 0.1, { at: [x, 1.1, 0], cut: 0.02 }).box(0.3, 0.08, 0.7, { at: [x, 0.04, 0], cut: 0.02 }); k.paint(WOOD, wood).box(1.7, 1.2, 0.08, { at: [0, 1.5, 0], cut: 0.02 }).paint(YELLOW, metal).box(1.8, 0.16, 0.14, { at: [0, 2.14, 0], cut: 0.03 })
    k.repeat(7, (i) => k.paint(i % 3 === 1 ? 0xf0d890 : PAPER).box(0.36, 0.46, 0.014, { at: [-0.55 + (i % 4) * 0.37, 1.72 - Math.floor(i / 4) * 0.5, -0.05 - i * 0.002], rot: [0, 0, Math.sin(i * 7) * 0.09], cut: 0.002 }).paint(i % 2 ? RED : 0x2a2226).box(0.24, 0.05, 0.004, { at: [-0.55 + (i % 4) * 0.37, 1.84 - Math.floor(i / 4) * 0.5, -0.062 - i * 0.002], cut: 0.001 }))
  },
  /** Set for six. */
  table(k) {
    k.paint(WOOD, wood).box(2.6, 0.09, 1.15, { at: [0, 0.76, 0], cut: 0.03 }).paint(0x7c5334, wood); for (const x of [-1.1, 1.1]) for (const z of [-0.42, 0.42]) k.box(0.1, 0.74, 0.1, { at: [x, 0.37, z], cut: 0.02 })
    for (let i = 0; i < 6; i++) {
      const x = i < 4 ? (i % 2 ? 0.6 : -0.6) : i === 4 ? -1.7 : 1.7, z = i < 2 ? -0.95 : i < 4 ? 0.95 : 0, a = i < 2 ? 0 : i < 4 ? 3.1416 : i === 4 ? 1.5708 : -1.5708, c = [BLUE, PALE, WOOD, TEAL, YELLOW, BLUE][i]
      k.group({ at: [x, 0, z], rot: [0, a, 0] }, () => k.paint(c, wood).box(0.44, 0.05, 0.42, { at: [0, 0.46, 0], cut: 0.015 }).box(0.44, 0.5, 0.05, { at: [0, 0.76, -0.2], cut: 0.015 }).paint(0x7c5334, wood).repeat(4, (j) => k.box(0.05, 0.46, 0.05, { at: [(j % 2 ? 1 : -1) * 0.18, 0.23, (j < 2 ? 1 : -1) * 0.17], cut: 0.01 })))
      k.paint(PAPER, { rough: 0.3 }).lathe([[0.001, 0], [0.1, 0], [0.13, 0.02], [0.12, 0.022], [0.09, 0.008]], 12, { at: [x * (i < 4 ? 1 : 0.6), 0.805, z * 0.4] }).paint([BLUE, RED, TEAL, YELLOW, BLUE, RED][i]).cyl(0.035, 0.04, 0.09, 9, { at: [x * (i < 4 ? 1 : 0.6) + 0.18, 0.85, z * 0.4] })
    }
    k.paint(DARK, metal).cyl(0.17, 0.2, 0.2, 12, { at: [0, 0.91, 0] }).paint(0xc9793a).cyl(0.15, 0.15, 0.02, 12, { at: [0, 1.0, 0] })
  },
  /** The part Dez steals. */
  core(k) { k.paint(DARK, metal).box(0.6, 0.12, 0.6, { at: [0, 0.06, 0], cut: 0.04 }).box(0.6, 0.12, 0.6, { at: [0, 0.94, 0], cut: 0.04 }); for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.07, 0.9, 0.07, { at: [x * 0.24, 0.5, z * 0.24], cut: 0.015 }); k.paint(0x54d8ff, { glow: 1.5 }).lathe([[0.05, 0.12], [0.16, 0.3], [0.2, 0.5], [0.16, 0.7], [0.05, 0.88]], 10).paint(YELLOW, metal).tube([[-0.2, 1, 0], [-0.18, 1.14, 0], [0.18, 1.14, 0], [0.2, 1, 0]], 0.03, 6) },
  /** Something heavy with two handles. */
  safe(k) { k.paint(TEAL, metal).box(0.95, 0.95, 0.8, { at: [0, 0.52, 0], cut: 0.08 }).paint(DARK, metal).box(0.72, 0.72, 0.08, { at: [0, 0.52, -0.4], cut: 0.04 }).paint(YELLOW, metal).lathe([[0.16, 0], [0.18, 0.03], [0.12, 0.06], [0.001, 0.07]], 10, { at: [0, 0.55, -0.44], rot: [-1.57, 0, 0] }).tube([[-0.5, 0.7, -0.2], [-0.62, 0.7, -0.15], [-0.62, 0.7, 0.15], [-0.5, 0.7, 0.2]], 0.03, 6).tube([[0.5, 0.7, -0.2], [0.62, 0.7, -0.15], [0.62, 0.7, 0.15], [0.5, 0.7, 0.2]], 0.03, 6).paint(RED).box(0.6, 0.12, 0.02, { at: [0, 0.86, -0.41], cut: 0.005 }) },
  drill(k) {
    k.paint(DARK, metal).repeat(4, (i) => { const a = i * 1.5708 + 0.785; k.tube([[Math.cos(a) * 0.5, 2.0, Math.sin(a) * 0.5], [Math.cos(a) * 1.9, 0.05, Math.sin(a) * 1.9]], 0.11, 6).box(0.6, 0.14, 0.6, { at: [Math.cos(a) * 1.9, 0.07, Math.sin(a) * 1.9], cut: 0.04 }) })
    k.paint(YELLOW, metal).box(1.4, 1.3, 1.4, { at: [0, 2.5, 0], cut: 0.12 }).paint(RED, metal).box(1.46, 0.22, 1.46, { at: [0, 2.2, 0], cut: 0.04 }).paint(STEEL, metal).cyl(0.26, 0.05, 2.1, 9, { at: [0, 0.9, 0], rot: [3.14, 0, 0] }).lathe([[0.3, 0], [0.42, 0.1], [0.3, 0.2]], 9, { at: [0, 0.9, 0] }).lathe([[0.24, 0], [0.34, 0.1], [0.24, 0.2]], 9, { at: [0, 0.4, 0] }).paint(DARK, metal).cyl(0.14, 0.14, 1.1, 8, { at: [0.45, 3.6, 0.45] }).paint(0x7dffd0, { glow: 1.6 }).box(0.5, 0.3, 0.05, { at: [0, 2.7, -0.72], cut: 0.02 })
  },
  /** A pylon that pulls bullets, a grounding rod, a bait drum: the tools the rules give you. */
  pylon(k) { k.paint(DARK, metal).box(1.2, 0.3, 1.2, { at: [0, 0.1, 0], cut: 0.06 }).paint(RED, metal).box(0.5, 4.4, 0.5, { at: [0, 2.3, 0], cut: 0.06, top: [0.6, 0.6] }).paint(STEEL, metal); for (const s of [-1, 1]) k.box(0.32, 1.2, 0.4, { at: [s * 0.55, 5.0, 0], cut: 0.05 }).paint(PALE).box(0.34, 0.3, 0.42, { at: [s * 0.55, 5.6, 0], cut: 0.04 }).paint(RED, metal); k.box(1.42, 0.36, 0.42, { at: [0, 4.4, 0], cut: 0.08 }); k.paint(0xb58aff, { glow: 1.5 }).ball(0.2, 0.2, 0.2, { at: [0, 5.3, 0], detail: 1 }) },
  bait(k) { k.paint(RED, metal).cyl(0.42, 0.42, 1.0, 12, { at: [0, 0.5, 0] }).paint(DARK, metal).lathe([[0.43, 0], [0.46, 0.03], [0.43, 0.06]], 12, { at: [0, 0.25, 0] }).lathe([[0.43, 0], [0.46, 0.03], [0.43, 0.06]], 12, { at: [0, 0.7, 0] }).lathe([[0.12, 0], [0.3, 0.24], [0.33, 0.24], [0.14, -0.02]], 10, { at: [0, 1.05, 0] }).paint(YELLOW, { glow: 0.5 }).ball(0.09, 0.09, 0.09, { at: [0, 1.1, 0], detail: 1 }) },
  /** A lamp on a post. The post itself stands in the world, so this is only the head and its hood. */
  lamp(k) { k.paint(DARK, metal).tube([[0, 3.9, 0.9], [0, 4.5, 0.7], [0, 4.55, 0], [0, 4.2, -0.35]], 0.06, 7).paint(YELLOW, metal).lathe([[0.1, 0.3], [0.2, 0.26], [0.5, -0.12], [0.44, -0.12], [0.001, 0.16]], 12, { at: [0, 4.1, -0.4] }).box(0.36, 0.6, 0.26, { at: [0, 1.2, 0.62], cut: 0.04 }).paint(RED, metal).box(0.08, 0.26, 0.1, { at: [0, 1.25, 0.46], rot: [0.6, 0, 0], cut: 0.02 }).paint(PALE).ball(0.2, 0.2, 0.2, { at: [0, 4.0, -0.4], detail: 1 }) },
  floater(k) { k.paint(WOOD, wood).box(1, 1, 1, { at: [0, 0, 0], cut: 0.04 }).paint(DARK, metal); for (const x of [-0.36, 0.36]) k.box(0.1, 1.05, 1.05, { at: [x, 0, 0], cut: 0.02 }); k.paint(PAPER).box(0.4, 0.3, 0.02, { at: [0, 0.1, -0.51], cut: 0.003 }) },
  /** Where something can be put down. */
  spot(k) { k.paint(YELLOW, { rough: 0.6 }); for (let i = 0; i < 4; i++) { const a = i * 1.5708; k.group({ rot: [0, a, 0] }, () => k.box(0.7, 0.05, 0.12, { at: [0.55, 0.04, 0.9], cut: 0.01 }).box(0.12, 0.05, 0.7, { at: [0.9, 0.04, 0.55], cut: 0.01 })) } k.paint(DARK, metal).cyl(0.04, 0.04, 1.1, 6, { at: [0, 0.55, 0] }).paint(RED).plate([[0, 0], [0.45, 0.13], [0, 0.26]], 0.02, { at: [0.03, 0.82, 0] }) },
  barrier(k) { k.paint(YELLOW, metal).box(3.6, 0.5, 0.3, { at: [0, 0.95, 0], cut: 0.06 }).box(3.6, 0.55, 0.5, { at: [0, 0.35, 0], cut: 0.1, top: [1, 0.6] }).paint(DARK, metal); for (const x of [-1.3, -0.45, 0.45, 1.3]) k.box(0.34, 0.52, 0.32, { at: [x, 0.95, 0], rot: [0, 0, 0.35], cut: 0.03 }); for (const x of [-1.6, 1.6]) k.box(0.16, 1.35, 0.4, { at: [x, 0.66, 0], cut: 0.03 }) },
  mine(k) { k.paint(DARK, metal).lathe([[0.001, 0], [0.5, 0], [0.55, 0.06], [0.42, 0.18], [0.001, 0.2]], 12, { at: [0, 0, 0] }).paint(RED, metal).cyl(0.2, 0.24, 0.1, 10, { at: [0, 0.22, 0] }).paint(0xff4a30, { glow: 1.8 }).ball(0.06, 0.05, 0.06, { at: [0, 0.29, 0], detail: 1 }) },
  turret(k) { k.paint(DARK, metal).repeat(3, (i) => { const a = i * 2.094 + 0.5; k.tube([[0, 0.8, 0], [Math.cos(a) * 0.65, 0.03, Math.sin(a) * 0.65]], 0.05, 6) }).paint(TEAL, metal).box(0.5, 0.46, 0.7, { at: [0, 1.15, 0.05], cut: 0.08 }).box(0.2, 0.3, 0.4, { at: [0.36, 1.1, 0.05], cut: 0.04 }).paint(STEEL, metal); for (const x of [-0.1, 0.1]) k.cyl(0.045, 0.045, 0.75, 8, { at: [x, 1.2, -0.6], rot: [1.57, 0, 0] }); k.paint(0x7dffd0, { glow: 1.6 }).ball(0.06, 0.06, 0.05, { at: [0, 1.32, -0.32], detail: 1 }).paint(PAPER).box(0.24, 0.16, 0.01, { at: [0, 1.0, 0.41], cut: 0.002 }) },
  /** Something somebody left behind. */
  clue(k, on) { k.paint(RED, cloth).box(0.7, 0.14, 0.5, { at: [0, 0.09, 0], rot: [0, 0.3, 0.04], cut: 0.05 }).box(0.24, 0.12, 0.5, { at: [-0.42, 0.08, 0.1], rot: [0, 0.8, 0], cut: 0.04 }).paint(PALE).cyl(0.06, 0.05, 0.12, 9, { at: [0.35, 0.22, -0.1] }).paint(DARK, metal).cyl(0.03, 0.03, 1.3, 6, { at: [0.5, 0.65, 0.3] }).paint(on ? 0x7dffd0 : 0x35564c, on ? { glow: 1.6 } : {}).box(0.24, 0.24, 0.04, { at: [0.5, 1.35, 0.3], rot: [0, 0, 0.78], cut: 0.02 }) },
  /** The souvenir shelf, and what goes on it is drawn beside it. */
  shelf(k) { k.paint(WOOD, wood).box(1.5, 1.4, 0.05, { at: [0, 1.0, 0.18], cut: 0.01 }).repeat(3, (i) => k.box(1.5, 0.05, 0.36, { at: [0, 0.45 + i * 0.45, 0], cut: 0.01 })).paint(DARK, metal); for (const x of [-1, 1]) k.box(0.06, 1.75, 0.36, { at: [x * 0.75, 0.87, 0], cut: 0.015 }); k.paint(PAPER).box(0.7, 0.16, 0.02, { at: [0, 1.62, -0.02], rot: [0, 0, 0.03], cut: 0.003 }) },
  souvenir(k) { k.paint(0xf0e0b0, { rough: 0.4 }).ball(0.13, 0.13, 0.13, { at: [0, 0.2, 0], detail: 2 }).paint(BLUE).box(0.2, 0.06, 0.2, { at: [0, 0.05, 0], cut: 0.015 }).paint(RED).plate([[0, 0], [0.14, 0.05], [0, 0.1]], 0.01, { at: [0.02, 0.34, 0] }).paint(DARK, metal).tube([[0.02, 0.3, 0], [0.02, 0.46, 0]], 0.007, 5) },
  phone(k) { k.paint(DARK, metal).box(0.12, 1.1, 0.12, { at: [0, 0.55, 0], cut: 0.02 }).box(0.5, 0.06, 0.4, { at: [0, 1.1, 0], cut: 0.015 }).paint(PALE, { rough: 0.4 }).box(0.3, 0.14, 0.26, { at: [0, 1.2, 0], cut: 0.04, top: [0.7, 0.7] }).tube([[-0.17, 1.33, 0], [-0.1, 1.31, 0], [0.1, 1.31, 0], [0.17, 1.33, 0]], 0.035, 7) },
  jacket(k) { k.paint(DARK, metal).tube([[0, 0, 0], [0, 1.7, 0]], 0.03, 6).tube([[-0.25, 1.45, 0], [0, 1.6, 0], [0.25, 1.45, 0]], 0.02, 5).box(0.5, 0.05, 0.5, { at: [0, 0.03, 0], cut: 0.02 }).paint(BLUE, cloth).loft([[0.85, 0.24, 0.1], [1.1, 0.22, 0.1], [1.4, 0.27, 0.11], [1.5, 0.12, 0.08]], 12, { square: 2.6 }); for (const s of [-1, 1]) k.tube([[s * 0.24, 1.42, 0], [s * 0.32, 1.1, 0.02], [s * 0.3, 0.82, 0]], [0.08, 0.075, 0.065], 9); k.paint(YELLOW, cloth).box(0.12, 0.08, 0.02, { at: [-0.12, 1.3, -0.11], cut: 0.004 }).paint(PAPER, cloth).tube([[-0.1, 1.5, -0.03], [0, 1.44, -0.1], [0.1, 1.5, -0.03]], 0.03, 6) },
}
export const THINGS = Object.keys(MAKE)
export function buildThing(look: string, on: boolean): THREE.BufferGeometry { const k = new Kit('thing-' + look); (MAKE[look] ?? MAKE.chest)(k, on); return k.done() }

/** The people you travel with. Head apart, so it can look at you. Feet at 0, facing -z. */
export const NECK: Record<string, number> = { od: 1.4, dez: 1.42 }
export function buildPerson(who: string): { body: THREE.BufferGeometry; head: THREE.BufferGeometry; thigh: THREE.BufferGeometry; shin: THREE.BufferGeometry; foot: THREE.BufferGeometry; face: FaceParts } {
  const old = who === 'od', k = new Kit(who), h = new Kit(who + '-head'), jaw = new Kit(who + '-jaw'), lids = new Kit(who + '-lids'), brows = [new Kit(who + '-left'), new Kit(who + '-right')], J = FACE.jaw, skin = old ? 0x9a6242 : 0xd6a078, flesh = { skin: 'flesh', rough: 0.6, glow: -0.35 } as const, coat = old ? 0x54708a : 0xd0562c, trousers = old ? 0x6b5a48 : 0x3f4a5a, trim = old ? 0xc7a262 : 0xf0e2c0
  // Legs and boots, one of each, with their joints at the origin
  const a = new Kit(who + '-thigh'), b = new Kit(who + '-shin'), f = new Kit(who + '-foot'), leather = old ? 0x4a372c : 0xe8e0d0, w = old ? 1.14 : 1
  a.paint(trousers, cloth).tube([[0, 0.05, 0], [0, -0.2, -0.004], [0, -0.45, 0]], [0.096 * w, 0.08 * w, 0.064 * w], 11)
  b.paint(trousers, cloth).tube([[0, 0.03, 0], [0, -0.13, 0.01], [0, -0.33, 0.004]], [0.064 * w, 0.064 * w, 0.056 * w], 11).paint(leather, cloth).loft([[-0.41, 0.046, 0.06, 0, 0.0], [-0.3, 0.062, 0.068, 0, 0.004], [-0.26, 0.066, 0.072, 0, 0.004]], 12, { square: 2.4 })
  f.paint(leather, cloth).group({ at: [0, -0.08, 0] }, () => f.loft([[0.02, 0.052, 0.14, 0, -0.05], [0.055, 0.053, 0.137, 0, -0.05], [0.09, 0.048, 0.09, 0, -0.02], [0.13, 0.044, 0.056, 0, 0.004]], 12, { square: 2.6 }).paint(DARK).loft([[0, 0.054, 0.143, 0, -0.05], [0.02, 0.056, 0.145, 0, -0.05]], 12, { square: 2.6 }))
  const wide = old ? 1.12 : 0.94
  k.paint(coat, cloth).loft([[0.82, 0.17 * wide, 0.13, 0, 0], [0.95, 0.165 * wide, 0.135, 0, -0.005], [1.12, 0.16 * wide, 0.125, 0, -0.01], [1.3, 0.19 * wide, 0.125, 0, 0], [1.39, 0.17 * wide, 0.1, 0, 0.01], [1.44, 0.08, 0.075, 0, 0.012]], 16, { square: 2.5 })
  if (old) { // apron with too many pockets, sleeves rolled, wrench in the belt
    k.paint(0x8a5a36, cloth).plate([[-0.15, 0.55], [0.15, 0.55], [0.17, 0.95], [0.12, 1.32], [-0.12, 1.32], [-0.17, 0.95]], 0.02, { at: [0, 0, -0.172], bend: (q) => { q.z += q.x * q.x * 1.6 } }).paint(0x6e452a, cloth).box(0.12, 0.12, 0.03, { at: [-0.08, 0.86, -0.19], cut: 0.01 }).box(0.12, 0.12, 0.03, { at: [0.08, 0.86, -0.19], cut: 0.01 }).paint(STEEL, metal).box(0.03, 0.2, 0.02, { at: [0.08, 0.95, -0.2], rot: [0, 0, 0.15], cut: 0.005 }).box(0.07, 0.05, 0.025, { at: [0.065, 1.05, -0.2], rot: [0, 0, 0.15], cut: 0.008 }).paint(trim, cloth).loft([[0.94, 0.19, 0.15], [0.99, 0.19, 0.15]], 14, { square: 2.5 })
    for (const s of [-1, 1]) { k.paint(coat, cloth).tube([[s * 0.2, 1.36, 0.01], [s * 0.27, 1.25, 0.01], [s * 0.29, 1.1, 0.0]], [0.075, 0.075, 0.062], 10).paint(skin, flesh).tube([[s * 0.29, 1.12, 0], [s * 0.27, 0.98, -0.09], [s * 0.17, 0.98, -0.2]], [0.048, 0.044, 0.035], 10).paint(0x7a4a30, cloth).ball(0.045, 0.04, 0.055, { at: [s * 0.14, 0.99, -0.225], detail: 1 }) }
  } else { // a pilot's jacket two sizes too large, scarf, one hand on the hip
    k.paint(trim, cloth).loft([[1.38, 0.13, 0.12, 0, 0], [1.42, 0.14, 0.13], [1.47, 0.12, 0.115], [1.5, 0.09, 0.09]], 12).loft([[0.8, 0.185, 0.145], [0.86, 0.19, 0.15]], 14, { square: 2.5 }).paint(0x2f3a4a, cloth).box(0.02, 0.5, 0.02, { at: [0, 1.1, -0.135], cut: 0.004 }).paint(YELLOW).box(0.08, 0.06, 0.012, { at: [-0.09, 1.26, -0.13], cut: 0.004 }).paint(TEAL).box(0.06, 0.06, 0.012, { at: [0.09, 1.25, -0.13], rot: [0, 0, 0.2], cut: 0.004 })
    const arm = (p: P3[]) => k.paint(coat, cloth).tube(p, [0.085, 0.085, 0.075, 0.066], 10).paint(trim, cloth).ball(0.07, 0.05, 0.07, { at: p[3], detail: 1 })
    arm([[0.17, 1.35, 0.01], [0.26, 1.24, 0.02], [0.34, 1.08, 0.04], [0.22, 0.95, -0.04]]); k.paint(skin, flesh).ball(0.04, 0.035, 0.05, { at: [0.18, 0.93, -0.06], detail: 1 })
    arm([[-0.17, 1.35, 0.01], [-0.26, 1.24, 0.0], [-0.3, 1.06, -0.02], [-0.28, 0.88, -0.1]]); k.paint(skin, flesh).ball(0.038, 0.05, 0.035, { at: [-0.275, 0.82, -0.115], detail: 1 })
  }
  // Head: joint at the neck
  h.paint(skin, flesh).tube([[0, -0.03, 0.012], [0, 0.1, 0.004]], [0.055, 0.052], 10).loft([[0.082, 0.026, 0.022, 0, -0.066], [0.098, 0.044, 0.048, 0, -0.046], [0.125, 0.059, 0.073, 0, -0.026], [0.16, 0.068, 0.086, 0, -0.012], [0.2, 0.073, 0.095, 0, -0.002], [0.24, 0.076, 0.098, 0, 0.004], [0.275, 0.072, 0.092, 0, 0.007], [0.303, 0.054, 0.068, 0, 0.008]], 16, { square: 2.2 }).loft([[0.155, 0.015, 0.018, 0, -0.09], [0.168, 0.017, 0.026, 0, -0.092], [0.19, 0.01, 0.018, 0, -0.09], [0.215, 0.007, 0.01, 0, -0.085]], 10)
  for (const s of [-1, 1]) {
    h.paint(skin, flesh).loft([[0, 0.008, 0.012], [0.02, 0.01, 0.018], [0.045, 0.011, 0.022, 0, 0.003], [0.062, 0.007, 0.014, 0, 0.005]], 8, { at: [s * 0.078, 0.168, 0.006], rot: [0.15, s * -0.35, 0] })
    h.paint(0xf4ead8).ball(old ? 0.0125 : 0.015, old ? 0.008 : 0.0115, 0.008, { at: [s * 0.032, 0.203, -0.0895], detail: 1 }).paint(old ? 0x3a2a1c : 0x2f6a5a).ball(0.006, 0.0068, 0.004, { at: [s * 0.031, 0.203, -0.0965], detail: 1 })
    lids.paint(skin, flesh).ball(old ? 0.0145 : 0.0168, old ? 0.0095 : 0.0128, 0.0095, { at: [s * 0.032, -0.004, 0.002], detail: 1 })
    brows[s < 0 ? 0 : 1].paint(old ? 0xb8b4b0 : 0x2a1a16).box(0.036, old ? 0.008 : 0.01, 0.012, { at: [0, -0.001, 0.004], rot: [0, s * -0.25, s * (old ? -0.1 : 0.12)], cut: 0.002 })
  }
  h.paint(0x3a1512).box(0.036, 0.012, 0.012, { at: [0, 0.126, -0.09], cut: 0.003 }).paint(old ? 0x7a3a30 : 0xa8564a).box(0.04, 0.005, 0.01, { at: [0, 0.1325, -0.0935], cut: 0.002 })
  jaw.group({ at: [-J[0], -J[1], -J[2]] }, () => jaw.paint(skin, flesh).loft([[0.079, 0.028, 0.024, 0, -0.066], [0.095, 0.0465, 0.0505, 0, -0.046], [0.112, 0.055, 0.0655, 0, -0.034], [0.123, 0.058, 0.0695, 0, -0.029]], 16, { square: 2.2 }).paint(old ? 0x7a3a30 : 0xa8564a).box(0.036, 0.0065, 0.01, { at: [0, 0.1235, -0.0955], cut: 0.002 }))
  const hair = { skin: 'bark', rough: 0.9 } as const
  if (old) { // grey bun with a pencil through it, goggles pushed up
    h.paint(0xc4c0ba, hair).loft([[0.17, 0.08, 0.07, 0, 0.045], [0.225, 0.084, 0.098, 0, 0.018], [0.265, 0.084, 0.106, 0, 0.004], [0.305, 0.068, 0.085, 0, 0.008], [0.332, 0.034, 0.042, 0, 0.012]], 14, { square: 2.2 }).ball(0.062, 0.058, 0.058, { at: [0, 0.33, 0.075], detail: 1, rough: 0.08 }).paint(YELLOW).cyl(0.006, 0.006, 0.19, 6, { at: [0, 0.345, 0.075], rot: [0, 0, 1.2] })
    h.paint(0x5a3a26, cloth).loft([[0.26, 0.088, 0.112, 0, 0.004], [0.285, 0.085, 0.108, 0, 0.005]], 14, { square: 2.2 }); for (const s of [-1, 1]) h.paint(0xc89a40, metal).cyl(0.032, 0.029, 0.03, 12, { at: [s * 0.036, 0.283, -0.096], rot: [-1.25, 0, s * -0.2] }).paint(0x8fe0e8, { rough: 0.15, glow: 0.2 }).cyl(0.024, 0.024, 0.006, 12, { at: [s * 0.0385, 0.288, -0.112], rot: [-1.25, 0, s * -0.2] })
    h.paint(0x7a4a30, flesh); for (const s of [-1, 1]) h.box(0.018, 0.002, 0.004, { at: [s * 0.06, 0.196, -0.078], rot: [0, s * -0.6, s * 0.3], cut: 0.0005 })
  } else { // hair that has never been told no, headphones
    h.paint(0x3a2320, hair).loft([[0.19, 0.082, 0.07, 0, 0.045], [0.25, 0.09, 0.105, 0, 0.014], [0.3, 0.086, 0.106, 0, 0.006], [0.335, 0.05, 0.06, 0, 0.01]], 14, { square: 2.2 }).repeat(16, (i) => { const a = i * 2.4, r = 0.03 + (i / 16) * 0.055; h.ball(0.034, 0.042, 0.034, { at: [Math.cos(a) * r, 0.345 - i * 0.0045, Math.sin(a) * r + 0.012], detail: 0, rough: 0.15 }) }).ball(0.03, 0.05, 0.03, { at: [0.035, 0.29, -0.092], rot: [0, 0, 0.5], detail: 0 }).ball(0.028, 0.045, 0.03, { at: [-0.015, 0.3, -0.095], rot: [0, 0, 0.3], detail: 0 })
    h.paint(TEAL, metal).tube([[-0.095, 0.2, 0.01], [-0.1, 0.33, 0.01], [0, 0.405, 0.012], [0.1, 0.33, 0.01], [0.095, 0.2, 0.01]], 0.011, 7); for (const s of [-1, 1]) h.cyl(0.04, 0.04, 0.03, 12, { at: [s * 0.095, 0.195, 0.008], rot: [0, 0, 1.57] }); h.paint(DARK, metal).tube([[-0.1, 0.18, 0], [-0.09, 0.13, -0.07], [-0.05, 0.115, -0.105]], 0.004, 5)
  }
  return { body: k.done(), head: h.done(), thigh: a.done(), shin: b.done(), foot: f.done(), face: { jaw: jaw.done(), lids: lids.done(), left: brows[0].done(), right: brows[1].done() } }
}
