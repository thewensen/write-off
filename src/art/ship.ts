import { Kit, type Mark } from './kit'

const HULL = 0xe8a824, PALE = 0xe9dfc6, DARK = 0x3b424a, RED = 0xb8402a, STEEL = 0x88929a, TEAL = 0x3f8f92
const metal = { metal: 0.25, rough: 0.45 } as const, cloth = { skin: 'cloth', rough: 0.8 } as const
export const ENGINES: [number, number, number][] = [[-1.6, 0.3, 3.75], [1.6, 0.3, 3.75]]

/** The Act of God: half a crop duster, half a delivery van, and two engines from something much bigger. Nose along -z, feet at y = -1.5. */
export function buildShip(marks: Mark[] = []) {
  const k = new Kit('act-of-god'); k.marks = marks
  // Body: stations from tail to nose, each a box that narrows into the next
  k.paint(HULL).box(2.3, 1.5, 3.4, { at: [0, 0.1, 1.2], cut: 0.24, top: [0.78, 0.94] })
  k.box(2.1, 2.6, 1.4, { at: [0, 0.02, -1.6], rot: [-1.57, 0, 0], cut: 0.2, top: [0.62, 0.62], slip: [0, 0.12] })
  k.paint(PALE).box(1.25, 1.7, 0.85, { at: [0, -0.1, -3.7], rot: [-1.57, 0, 0], cut: 0.16, top: [0.5, 0.5], slip: [0, 0.07] })
  k.paint(DARK, metal).cyl(0.26, 0.17, 0.4, 8, { at: [0, -0.17, -4.65], rot: [-1.57, 0, 0], scale: [0.8, 1, 0.8] }).tube([[0.08, -0.12, -4.6], [0.08, -0.12, -5.4]], [0.025, 0.01], 5)
  // Belly and keel
  k.paint(DARK, metal).box(1.6, 0.32, 4.6, { at: [0, -0.68, 0.2], cut: 0.1, top: [1.2, 1] }).repeat(4, (i) => k.box(1.75, 0.12, 0.16, { at: [0, -0.8, -1.4 + i * 1.05], cut: 0.03 }))
  // Stripes and patches, each with its rivets
  k.paint(RED).box(2.0, 0.3, 0.5, { at: [0, 0.78, 0.7], cut: 0.05 }).box(2.38, 0.22, 3.42, { at: [0, -0.18, 1.2], cut: 0.06, top: [0.97, 0.99] })
  const patch = (x: number, y: number, z: number, w: number, h: number, rot: number, color: number, side: number) => { k.paint(color, metal).box(0.05, h, w, { at: [x, y, z], rot: [rot, 0, side], cut: 0.015 }); k.paint(DARK, metal); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.08, 0.05, 0.05, { at: [x, y + a * h * 0.38 * Math.cos(rot) - b * w * 0.4 * Math.sin(rot), z + b * w * 0.4 * Math.cos(rot) + a * h * 0.38 * Math.sin(rot)], rot: [0, 0, side], cut: 0.015 }) }
  patch(1.1, 0.3, 0.2, 0.8, 0.55, 0.1, STEEL, 0.17); patch(-1.1, 0.35, 1.9, 0.9, 0.6, -0.14, TEAL, -0.17); patch(-1.07, 0.3, 0.3, 0.55, 0.5, 0.2, PALE, -0.17)
  // Cockpit: glass under a heavy frame
  k.group({ at: [0, 0.14, 0], scale: [0.94, 0.8, 1] }, () => {
  k.paint(0x4fb6c4, { rough: 0.12, metal: 0.1, glow: 0.1 }).box(1.16, 0.78, 1.9, { at: [0, 0.92, -1.25], cut: 0.12, top: [0.66, 0.52], slip: [0, 0.16] })
  k.paint(DARK, metal); for (const x of [-1, 1]) k.tube([[x * 0.58, 0.56, -2.2], [x * 0.4, 1.31, -1.55], [x * 0.4, 1.33, -0.6], [x * 0.58, 0.6, -0.28]], 0.055, 5)
  for (const [z, w, y] of [[-1.58, 0.42, 1.31], [-1.05, 0.42, 1.33], [-0.58, 0.42, 1.33]]) k.tube([[-w, y, z], [w, y, z]], 0.05, 5)
  k.tube([[-0.6, 0.58, -2.22], [0.6, 0.58, -2.22]], 0.06, 5); for (const x of [-1, 1]) k.tube([[x * 0.6, 0.58, -2.22], [x * 0.62, 0.6, -0.3]], 0.06, 5)
  k.tube([[0, 0.6, -2.22], [0, 1.32, -1.57]], 0.04, 5)
  })
  // Wings: patched planks of metal with upturned ends
  for (const x of [-1, 1]) {
    const wing = x < 0 ? HULL : TEAL // one of them is from another ship
    k.paint(wing).plate([[0.9, -1.0], [3.4, -0.1], [3.65, 1.3], [0.9, 1.75]].map(([a, b]) => [a * x, b] as [number, number]), 0.2, { at: [0, 0.02, 0.6], rot: [1.57, 0, 0], cut: 0.06 })
    k.paint(PALE).plate([[2.5, -0.5], [2.95, -0.33], [3.12, 1.46], [2.62, 1.52]].map(([a, b]) => [a * x, b] as [number, number]), 0.225, { at: [0, 0.02, 0.6], rot: [1.57, 0, 0], cut: 0.03 })
    k.paint(DARK, metal).box(1.5, 0.1, 0.34, { at: [x * 2.35, 0.0, 2.15], rot: [0.12, x * 0.13, 0], cut: 0.03 }).tube([[x * 1.05, -0.6, 0.4], [x * 2.6, -0.08, 0.8]], 0.06, 6)
    k.paint(RED).plate([[-0.3, 0], [1.1, 0], [1.45, 1.1], [0.75, 1.15]], 0.13, { at: [x * 3.5, 0.0, 0.75], rot: [0, -1.57, 0], cut: 0.04, scale: [1, 1, 1] })
    k.paint(PALE).plate([[0.62, 0.7], [1.32, 0.7], [1.42, 1.0], [0.7, 1.0]], 0.15, { at: [x * 3.5, 0.0, 0.75], rot: [0, -1.57, 0], cut: 0.02 })
    k.paint(DARK, metal).cyl(0.13, 0.11, 1.0, 8, { at: [x * 3.5, -0.08, 0.35], rot: [-1.57, 0, 0] }) // gun pod
    k.paint(x < 0 ? 0xff4a30 : 0x50ffa0, { glow: 1.6 }).ball(0.08, 0.08, 0.1, { at: [x * 3.68, 0.05, 1.0], detail: 0 })
    // Engines: the best part of the ship, and the worst welded
    k.group({ at: [x * 1.6, 0.3, 2.1], scale: [0.78, 0.78, 1.08] }, () => {
      k.paint(STEEL, metal).lathe([[0.36, -1.45], [0.58, -1.3], [0.66, -0.9], [0.66, 0.2], [0.56, 0.75], [0.52, 1.0]], 12, { rot: [1.57, 0, 0] })
      k.paint(HULL).lathe([[0.67, -0.75], [0.71, -0.72], [0.71, -0.15], [0.67, -0.12]], 12, { rot: [1.57, 0, 0] })
      k.paint(DARK, metal).lathe([[0.45, 0.85], [0.6, 0.9], [0.7, 1.55], [0.64, 1.6], [0.56, 1.55], [0.46, 1.2], [0.001, 1.15]], 12, { rot: [1.57, 0, 0] })
      k.lathe([[0.4, -1.52], [0.5, -1.56], [0.55, -1.42], [0.5, -1.3]], 12, { rot: [1.57, 0, 0] })
      k.paint(0x15110f).cyl(0.4, 0.4, 0.1, 12, { at: [0, 0, -1.44], rot: [1.57, 0, 0] }).paint(STEEL, metal).repeat(6, (i) => k.box(0.1, 0.38, 0.05, { at: [Math.sin(i * 1.047) * 0.2, Math.cos(i * 1.047) * 0.2, -1.5], rot: [0.5, 0, -i * 1.047], cut: 0.01 })).lathe([[0.12, 0], [0.001, 0.2]], 8, { at: [0, 0, -1.5], rot: [-1.57, 0, 0] })
      k.paint(0x3fc4ff, { glow: 0.9 }).lathe([[0.45, 0], [0.45, 0.05], [0.3, 0.05], [0.3, 0]], 12, { at: [0, 0, 1.2], rot: [1.57, 0, 0] })
      k.paint(DARK, metal).repeat(5, (i) => k.tube([[Math.cos(i * 0.9 - 0.4) * 0.62, Math.sin(i * 0.9 - 0.4) * 0.62, 0.1], [Math.cos(i * 0.9 - 0.3) * 0.74, Math.sin(i * 0.9 - 0.3) * 0.74, 0.5], [Math.cos(i * 0.9 - 0.2) * 0.58, Math.sin(i * 0.9 - 0.2) * 0.58, 1.0]], 0.045, 5))
      k.paint(DARK, metal).box(0.9, 0.34, 1.1, { at: [-x * 0.6, -0.05, -0.2], cut: 0.08 })
    })
    // Legs, front and back
    for (const z of [-1.5, 2.0]) {
      const w = z < 0 ? 0.7 : 1.3
      k.paint(DARK, metal).tube([[x * w * 0.8, -0.55, z], [x * (w + 0.25), -1.0, z + 0.1], [x * (w + 0.2), -1.36, z]], [0.11, 0.09, 0.08], 6).paint(STEEL, metal).tube([[x * w * 0.6, -0.7, z + 0.4], [x * (w + 0.23), -1.05, z + 0.06]], 0.045, 5)
      k.paint(DARK, metal).box(0.52, 0.13, 0.72, { at: [x * (w + 0.2), -1.43, z], cut: 0.04, top: [0.7, 0.75] })
    }
  }
  // Roof: luggage under a net, a dish, a tail fin with a hole in it
  k.paint(0x8a6a42, { skin: 'wood', rough: 0.8 }).box(0.8, 0.5, 0.75, { at: [-0.3, 1.1, 1.35], rot: [0, 0.08, 0], cut: 0.05 }).paint(0x5b6b4c, cloth).cyl(0.22, 0.22, 1.4, 8, { at: [0.35, 1.05, 1.3], rot: [1.57, 0, 0.05] }).paint(RED, cloth).box(0.62, 0.34, 0.5, { at: [-0.28, 1.02, 2.15], rot: [0, -0.15, 0], cut: 0.1 })
  k.paint(0x2a2226, cloth); for (const z of [1.1, 1.6]) k.tube([[-0.92, 0.8, z], [-0.74, 1.38, z], [0.12, 1.38, z], [0.6, 1.2, z], [0.9, 0.8, z]], 0.035, 5)
  k.paint(DARK, metal).tube([[0.55, 0.8, 0.1], [0.55, 1.35, 0.15]], 0.04, 5).paint(PALE).lathe([[0.03, 0], [0.24, 0.05], [0.42, 0.2], [0.4, 0.22], [0.2, 0.09], [0.001, 0.05]], 10, { at: [0.55, 1.35, 0.15], rot: [-0.9, 0, -0.4] }).paint(RED, { glow: 0.8 }).ball(0.06, 0.06, 0.06, { at: [0.67, 1.53, -0.09], detail: 0 })
  k.paint(HULL).plate([[1.6, 0.7], [3.0, 0.7], [3.5, 2.2], [2.75, 2.25]], 0.18, { at: [0, 0, 0], rot: [0, -1.57, 0], cut: 0.05 }).paint(RED).plate([[2.55, 1.65], [3.3, 1.65], [3.5, 2.2], [2.75, 2.25]], 0.2, { rot: [0, -1.57, 0], cut: 0.03 })
  // Back door, which is what you look at most of the time
  k.paint(DARK, metal).box(1.6, 1.05, 0.14, { at: [0, 0.1, 2.92], cut: 0.05, top: [0.86, 1] }).paint(PALE).box(1.3, 0.8, 0.12, { at: [0, 0.1, 3.0], cut: 0.05, top: [0.88, 1] }).paint(DARK, metal).box(0.5, 0.08, 0.1, { at: [0, -0.12, 3.09], cut: 0.02 })
  for (const x of [-1, 1]) k.paint(0xff5030, { glow: 1.1 }).box(0.2, 0.13, 0.08, { at: [x * 0.82, -0.32, 2.96], cut: 0.03 })
  // Rows of bolts where the big sheets meet
  for (const x of [-1, 1]) {
    for (let i = 0; i < 9; i++) for (const y of [-0.34, -0.02]) k.mark('bolt', [x * (1.19 - (y + 0.34) * 0.05), y, -0.35 + i * 0.39], [0, x * 1.5708, 0])
    for (let i = 0; i < 6; i++) { const t = i / 5; k.mark('bolt', [x * (1.3 + t * 1.9), 0.125, -0.19 + t * 0.66], [-1.5708, 0, 0], 1.1).mark('bolt', [x * (1.3 + t * 2.1), 0.125, 2.2 - t * 0.38], [-1.5708, 0, 0], 1.1) }
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; k.mark('bolt', [x * 1.6 + Math.cos(a) * 0.55, 0.3 + Math.sin(a) * 0.55, 2.57], [0, 1.5708, 0], 0.9) }
    for (const y of [-0.22, 0.1, 0.42]) k.mark('bolt', [x * 0.6, y, 3.06], [0, 0, 0], 0.9)
  }
  return k.done()
}
