import type * as THREE from 'three'
import { Kit } from './kit'

const STEEL = 0x7f8a90, DARK = 0x3a3d42, YELLOW = 0xeaa92a, RED = 0xb63c28, TEAL = 0x3b8a88, WOOD = 0xa06c3e, PALE = 0xe6d9b8, PAPER = 0xf5ecd2, BLUE = 0x2f6fb0
const metal = { metal: 0.25, rough: 0.5 } as const, wood = { skin: 'wood', rough: 0.8 } as const, cloth = { skin: 'cloth', rough: 0.85 } as const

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
