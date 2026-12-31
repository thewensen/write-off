import { Kit } from './kit'

const STEEL = 0x6c757d, DARK = 0x33383e, YELLOW = 0xf0b030, RED = 0xc23a26, PAPER = 0xf5ecd2
const metal = { metal: 0.3, rough: 0.4 } as const, leather = { skin: 'cloth', rough: 0.75 } as const

/**
 * The Standard Issue: the pistol the company hands out, held together by its own warning labels.
 * Metres, seen from behind: it points along -z and the hand is at the origin.
 */
export function buildGun() {
  const f = new Kit('gun-frame')
  f.paint(YELLOW, { rough: 0.5 }).box(0.074, 0.055, 0.4, { at: [0, 0.005, -0.13], cut: 0.012 }).box(0.06, 0.045, 0.16, { at: [0, -0.035, -0.27], cut: 0.012, top: [1.15, 1] })
  f.paint(DARK, metal).box(0.066, 0.022, 0.12, { at: [0, -0.065, -0.27], cut: 0.006 }).repeat(4, (i) => f.box(0.07, 0.012, 0.012, { at: [0, -0.077, -0.225 - i * 0.027], cut: 0.003 }))
  // Trigger and guard
  f.tube([[0, -0.02, -0.165], [0, -0.085, -0.155], [0, -0.095, -0.1], [0, -0.07, -0.05]], 0.008, 5).box(0.014, 0.045, 0.016, { at: [0, -0.045, -0.095], rot: [0.35, 0, 0], cut: 0.004 })
  // Grip: a table leg, wrapped
  f.paint(0xa8622e, { skin: 'wood', rough: 0.7 }).box(0.066, 0.19, 0.092, { at: [0, -0.105, 0.012], rot: [-0.28, 0, 0], cut: 0.018, top: [1.05, 1.1] })
  f.paint(DARK, metal).box(0.07, 0.03, 0.05, { at: [0, 0.02, 0.085], cut: 0.01, rot: [0.3, 0, 0] })
  // Barrel, too wide for the bullets it fires
  f.paint(DARK, metal).cyl(0.028, 0.028, 0.14, 9, { at: [0, 0.055, -0.39], rot: [1.57, 0, 0] }).lathe([[0.03, 0], [0.042, 0.008], [0.042, 0.05], [0.036, 0.06], [0.022, 0.06], [0.02, 0.02]], 9, { at: [0, 0.055, -0.43], rot: [-1.57, 0, 0] })
  f.paint(0x0b090c).cyl(0.019, 0.019, 0.006, 8, { at: [0, 0.055, -0.488], rot: [1.57, 0, 0] })
  // Labels
  f.paint(PAPER, { rough: 0.95 }).box(0.003, 0.034, 0.08, { at: [-0.0385, 0.004, -0.2], cut: 0.001, rot: [0.06, 0, 0] }).paint(0x241c20).repeat(3, (i) => f.box(0.002, 0.004, 0.06 - i * 0.012, { at: [-0.0405, 0.012 - i * 0.009, -0.2], cut: 0.0005, rot: [0.06, 0, 0] }))
  f.paint(RED).box(0.003, 0.028, 0.045, { at: [0.0385, 0.004, -0.23], cut: 0.001, rot: [-0.1, 0, 0] })

  const s = new Kit('gun-slide')
  s.paint(STEEL, metal).box(0.082, 0.075, 0.42, { at: [0, 0, -0.02], cut: 0.016, top: [0.82, 1] })
  s.paint(DARK, metal).repeat(5, (i) => s.box(0.087, 0.05, 0.009, { at: [0, -0.002, 0.155 - i * 0.021], cut: 0.002, rot: [0.18, 0, 0] })).box(0.05, 0.008, 0.36, { at: [0, 0.038, -0.03], cut: 0.002 })
  s.paint(0x15110f).box(0.03, 0.03, 0.09, { at: [0.03, 0.018, -0.05], cut: 0.004 })
  s.paint(YELLOW).box(0.014, 0.03, 0.02, { at: [0, 0.053, -0.205], cut: 0.003, top: [0.6, 0.6] }).paint(DARK, metal); for (const x of [-1, 1]) s.box(0.017, 0.028, 0.022, { at: [x * 0.019, 0.052, 0.15], cut: 0.004 })
  s.paint(0x7ff0b0, { glow: 1 }).box(0.006, 0.006, 0.004, { at: [0, 0.06, -0.194], cut: 0.001 })
  // Tape, because of course
  s.paint(PAPER, { skin: 'cloth', rough: 0.95 }).box(0.085, 0.079, 0.05, { at: [0, 0, -0.15], cut: 0.014, top: [0.83, 1] })

  const m = new Kit('gun-mag')
  m.paint(DARK, metal).box(0.045, 0.16, 0.066, { cut: 0.008 }).box(0.06, 0.022, 0.09, { at: [0, -0.085, 0], cut: 0.006 }).paint(0xe0a840, metal).cyl(0.013, 0.01, 0.05, 6, { at: [0, 0.087, -0.004], rot: [1.57, 0, 0] })

  // Hands. Knuckles over the back edge, thumb along the side, and a sleeve that has seen things.
  const hand = (seed: string, left: boolean) => {
    const k = new Kit(seed), glove = () => k.paint(0x5d5248, leather), x = left ? -1 : 1
    glove().box(0.062, 0.1, 0.11, { at: [x * 0.052, -0.085, 0.015], rot: [-0.28, 0, x * -0.06], cut: 0.024 }) // palm
    k.box(0.09, 0.09, 0.06, { at: [x * 0.02, -0.09, 0.07], rot: [-0.28, 0, 0], cut: 0.024 })
    for (let i = 0; i < 3; i++) k.tube([[x * 0.066, -0.066 - i * 0.034, -0.03 + i * 0.01], [x * 0.052, -0.066 - i * 0.034, -0.072 + i * 0.01], [x * -0.03, -0.068 - i * 0.034, -0.07 + i * 0.01], [x * -0.05, -0.068 - i * 0.034, -0.035 + i * 0.01]], [0.021, 0.0215, 0.02, 0.016], 6)
    if (!left) k.tube([[0.06, -0.03, -0.0], [0.052, -0.026, -0.055], [0.02, -0.042, -0.092]], [0.02, 0.019, 0.015], 6) // trigger finger
    k.tube([[x * 0.045, -0.055, 0.062], [x * -0.02, -0.018, 0.055], [x * -0.047, -0.015, -0.005], [x * -0.046, -0.022, -0.045]], [0.026, 0.024, 0.021, 0.016], 6) // thumb
    k.paint(YELLOW, leather).box(0.055, 0.05, 0.03, { at: [x * 0.086, -0.06, 0.005], rot: [-0.28, x * 1.5, 0], cut: 0.01 })
    // Wrist and forearm go down and out of the picture
    glove().tube([[x * 0.03, -0.11, 0.07], [x * 0.05, -0.155, 0.16]], [0.05, 0.053], 8)
    k.paint(0x3a2a24, leather).tube([[x * 0.046, -0.145, 0.14], [x * 0.055, -0.165, 0.18]], 0.06, 8)
    k.paint(0x4d6a7a, leather).tube([[x * 0.055, -0.165, 0.175], [x * 0.085, -0.235, 0.33], [x * 0.14, -0.34, 0.56]], [0.066, 0.08, 0.1], 9)
    k.paint(YELLOW, leather).tube([[x * 0.066, -0.19, 0.23], [x * 0.071, -0.203, 0.26]], 0.079, 9)
    return k.done()
  }
  return { frame: f.done(), slide: s.done(), mag: m.done(), right: hand('hand-r', false), left: hand('hand-l', true) }
}
