import type { Prop } from '../world/planet'
import { deco, gable, panel } from './panels'
import { BUILDERS } from './builders'
import { Kit } from './kit'
import type { Signs } from './signs'

const RUST = 0x6d3820, STEEL = 0x686a68, DARK = 0x2a2a2c, YELLOW = 0x9c7026, RED = 0x752a1e, TEAL = 0x41544f, WOOD = 0x664a32, PALE = 0xa09274, STONE = 0x8d8270, BONE = 0xbfae8e
const metal = { metal: 0.2, rough: 0.55 } as const, wood = { skin: 'wood', rough: 0.85 } as const, rock = { skin: 'rock', rough: 0.9 } as const, cloth = { skin: 'cloth', rough: 0.85 } as const
/** A sharp end, `l` long. */
const spike = (k: Kit, at: [number, number, number], l: number, r: number, rot: [number, number, number]) => k.lathe([[r, 0], [0.001, l]], 4, { at, rot })
/** A skull bigger than it should be, looking along +z. */
const skull = (k: Kit, at: [number, number, number], s: number, rot: [number, number, number] = [0, 0, 0]) => k.group({ at, rot, scale: [s, s, s] }, () => { k.paint(BONE, { rough: 0.85 }).ball(0.2, 0.19, 0.23, { detail: 1 }).box(0.24, 0.17, 0.2, { at: [0, -0.15, 0.1], cut: 0, top: [1.2, 1.1] }).paint(0x0f0b0b).ball(0.06, 0.065, 0.05, { at: [0.08, -0.02, 0.19], detail: 0 }).ball(0.06, 0.065, 0.05, { at: [-0.08, -0.02, 0.19], detail: 0 }).box(0.04, 0.06, 0.04, { at: [0, -0.1, 0.2] }).repeat(4, (i) => k.box(0.01, 0.07, 0.02, { at: [-0.06 + i * 0.04, -0.2, 0.2] })) })
/** Coils of barbed wire along x. */
const wire = (k: Kit, x: number, y: number, z: number) => { const n = Math.round(x * 21); k.paint(0x544a42, metal).tube(Array.from({ length: n }, (_, i): [number, number, number] => { const a = i * 0.88; return [-x + (i * x * 2) / (n - 1), y + 0.2 + Math.sin(a) * 0.17, z + Math.cos(a) * 0.17] }), 0.009, 3) }
export type Build = (k: Kit, x: number, y: number, z: number, s: Signs, tint: number, art?: string) => void

/** Everything built by people. x, y and z are the half sizes of the solid box each one has to fill, so what you see is what stops a bullet. */
const BUILD: Partial<Record<Prop['kind'], Build>> = {
  panel, gable, deco,
  hull(k, x, y, z, s, t) { // a slice of a bus that used to fly
    k.paint(PALE).box(x * 1.94, y * 1.9, z * 1.9, { cut: 0.2 }).paint(t < 0.5 ? TEAL : RUST, metal).box(x * 2.0, y * 0.5, z * 1.94, { at: [0, -y * 0.35, 0], cut: 0.06 })
    k.paint(DARK, metal); const n = Math.round(z * 1.3); k.repeat(n, (i) => k.box(x * 2.06, y * 2, 0.14, { at: [0, 0, -z + (i + 0.5) * ((z * 2) / n)], cut: 0.03 }))
    for (const a of [-1, 1]) k.repeat(n - 1, (i) => k.paint(0x15131a).box(0.06, y * 0.55, ((z * 2) / n) * 0.62, { at: [a * x * 0.985, y * 0.38, -z + (i + 1) * ((z * 2) / n)], cut: 0.02 }))
    // Torn at both ends
    for (const b of [-1, 1]) k.repeat(6, (i) => k.paint(i % 2 ? STEEL : PALE, metal).plate([[-0.2, 0], [0.22, 0.05], [0.16, 0.5 + k.r() * 0.5], [-0.05, 0.75 + k.r() * 0.5]], 0.04, { at: [-x + (i + 0.5) * (x / 3), -y + 0.5 + k.r() * y * 1.2, b * z * 0.96], rot: [b * (0.5 + k.r() * 0.7), 0, (k.r() - 0.5) * 2], cut: 0.01 }))
    k.paint(0xeaa92a, metal).tube([[x * 0.5, y * 0.6, z], [x * 0.4, y * 0.2, z + 0.7], [x * 0.6, -y, z + 0.9]], 0.05, 5).paint(RED, metal).tube([[-x * 0.4, y * 0.5, -z], [-x * 0.6, 0, -z - 0.6], [-x * 0.2, -y, -z - 1]], 0.05, 5)
    s.put('total', [x + 0.05, y * -0.1, 0], Math.min(3, z * 1.2), [0, 1.5708, 0.1]).put('total', [-x - 0.05, y * -0.1, 0], Math.min(3, z * 1.2), [0, -1.5708, -0.06])
  },
  slab(k, x, y, z, s, t) { // a loading dock: concrete, a steel lip, stripes you can see from below
    k.paint(0x9a9080, rock).box(x * 1.94, y * 1.9, z * 1.94, { at: [0, -y * 0.05, 0], cut: 0.08 })
    k.paint(t < 0.5 ? TEAL : RUST, metal).box(x * 2, 0.1, z * 2, { at: [0, y - 0.05, 0], cut: 0.03 })
    for (let side = 0; side < 4; side++) k.group({ rot: [0, side * 1.5708, 0] }, () => {
      const [w, d] = side % 2 ? [z, x] : [x, z], n = Math.round(w * 2.4)
      k.repeat(n, (i) => k.paint(i % 2 ? YELLOW : 0x1d1a1e, metal).box((w * 2) / n, 0.26, 0.1, { at: [-w + (i + 0.5) * ((w * 2) / n), y - 0.16, d - 0.03], cut: 0.02 }))
      k.paint(DARK, metal); for (const a of [-1, 1]) k.box(0.22, y * 2, 0.22, { at: [a * (w - 0.1), 0, d - 0.1], cut: 0.04 })
      k.paint(0x231f22, { rough: 0.9 }).repeat(2, (i) => k.box(0.5, Math.min(0.6, y), 0.16, { at: [(i - 0.5) * w, y - 0.75, d + 0.0], cut: 0.05 }))
    })
    s.put('keep', [0, -y * 0.25, z + 0.02], Math.min(1.3, y * 1.2)).put('denied', [0, -y * 0.2, -z - 0.02], Math.min(2.2, y * 1.9), [0, 3.1416, 0.03])
  },
  crate(k, x, y, z, s, t) {
    if (t < 0.55) { // planks in a frame
      k.paint(t < 0.3 ? 0x6e4e34 : 0x57432f, wood).box(x * 1.9, y * 1.94, z * 1.9, { cut: 0.04 })
      k.paint(t < 0.3 ? 0x4a3424 : 0x3c2c20, wood); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.2, y * 2, 0.2, { at: [a * (x - 0.09), 0, b * (z - 0.09)], cut: 0.035 }).box(x * 2, 0.2, 0.2, { at: [0, a * (y - 0.1), b * (z - 0.09)], cut: 0.035 }).box(0.2, 0.2, z * 2, { at: [a * (x - 0.09), b * (y - 0.1), 0], cut: 0.035 })
      const l = Math.hypot(x, y) * 1.72, a = Math.atan2(y, x); for (const b of [-1, 1]) k.box(l, 0.16, 0.08, { at: [0, 0, b * (z - 0.03)], rot: [0, 0, a * b], cut: 0.02 }).box(0.08, 0.16, l, { at: [b * (x - 0.03), 0, 0], rot: [a * b, 0, 0], cut: 0.02 })
      s.put('fragile', [0, y * 0.05, z + 0.02], x * 1.1, [0, 0, 0.08]).put('total', [0, 0, -z - 0.02], x * 1.5, [0, 3.14, -0.1])
      k.paint(t < 0.15 ? 0x3c443a : 0x7d6c4e, cloth).box(x * 1.5, 0.12, z * 1.2, { at: [0.05, y + 0.02, 0], rot: [0, 0.3, 0], cut: 0.05 }) // a tarp thrown over the top
    } else { // a steel container, dented
      const c = t < 0.8 ? TEAL : RED
      k.paint(c, metal).box(x * 1.92, y * 1.92, z * 1.92, { cut: 0.08 })
      for (let i = 0; i < 5; i++) for (const b of [-1, 1]) k.box(0.15, y * 1.55, 0.08, { at: [(i - 2) * x * 0.36, 0, b * (z - 0.02)], cut: 0.03 }).box(0.08, y * 1.55, 0.15, { at: [b * (x - 0.02), 0, (i - 2) * z * 0.36], cut: 0.03 })
      k.paint(DARK, metal); for (const a of [-1, 1]) for (const b of [-1, 1]) for (const e of [-1, 1]) k.box(0.32, 0.26, 0.32, { at: [a * (x - 0.13), e * (y - 0.12), b * (z - 0.13)], cut: 0.05 })
      k.paint(YELLOW, metal).box(x * 2.0, 0.2, 0.05, { at: [0, y * 0.35, z + 0.03], cut: 0.015 }).tube([[-0.3, y, 0], [-0.3, y + 0.16, 0], [0.3, y + 0.16, 0], [0.3, y, 0]], 0.04, 5)
      s.put('skull', [0, -0.12, z + 0.045], x * 1.2, [0, 0, 0.1]).put('denied', [0, 0.1, -z - 0.05], x * 1.6, [0, 3.14, 0.06])
    }
  },
  wall(k, x, y, z, s, t) {
    if (y > 2) { // standing stones round the memorial
      k.paint(STONE, rock).box(x * 1.9, y * 2, z * 1.8, { cut: 0.2, top: [0.78, 0.8], slip: [0.12, 0] }).box(x * 2.1, 0.6, z * 2.2, { at: [0, -y + 0.25, 0], cut: 0.12 })
      k.paint(0xb8842e, metal).lathe([[0.5, 0], [0.56, 0.05], [0.5, 0.1], [0.001, 0.12]], 10, { at: [0.06, 0.9, z * 0.78], rot: [1.57, 0, 0] }); return
    }
    // Barricade: whatever was lying around, bolted together
    k.paint(DARK, metal); for (const a of [-1, 1]) k.box(0.18, y * 2 + 0.25, 0.2, { at: [a * (x - 0.2), 0.06, 0], cut: 0.04 }).tube([[a * (x - 0.2), y * 0.6, -z * 0.4], [a * (x - 0.3), -y, -z * 1.4]], 0.06, 5)
    const n = Math.round(x * 1.5), w = (x * 2) / n, paints = [RUST, STEEL, TEAL, YELLOW, RED, PALE]
    for (let i = 0; i < n; i++) {
      const c = paints[Math.floor(k.r() * paints.length)], h = y * (1.8 + k.r() * 0.35), X = -x + (i + 0.5) * w, Z = (k.r() - 0.5) * 0.16
      if (k.r() < 0.4) { k.paint(WOOD, wood).repeat(3, (j) => k.box(w / 3 - 0.02, h * (0.88 + k.r() * 0.16), 0.13, { at: [X + (j - 1) * (w / 3), -y + h * 0.46, Z + 0.1], rot: [0, 0, (k.r() - 0.5) * 0.09], cut: 0.025 })) } else { k.paint(c, metal).box(w * 1.04, h, 0.12, { at: [X, -y + h / 2, Z + 0.08], rot: [0.03, 0, (k.r() - 0.5) * 0.1], cut: 0.03 }).repeat(4, (j) => k.box(0.09, h * 0.94, 0.09, { at: [X + (j - 1.5) * w * 0.25, -y + h / 2, Z + 0.15], rot: [0.03, 0, 0], cut: 0.03 })) }
    }
    k.paint(DARK, metal).box(x * 2.02, 0.13, 0.12, { at: [0, y * 0.5, 0.26], rot: [0, 0, 0.03], cut: 0.03 }).box(x * 2.02, 0.13, 0.12, { at: [0, -y * 0.35, -0.12], rot: [0, 0, -0.02], cut: 0.03 })
    k.paint(0x75654a, cloth).repeat(Math.round(x * 2.2), (i) => k.ball(0.34, 0.15, 0.24, { at: [-x + 0.4 + i * 0.75 + k.r() * 0.1, -y + 0.42, 0.42], rot: [0, k.r() * 0.6, 0], detail: 1, rough: 0.05 })) // sandbags
    if (t > 0.35) { k.paint(0x231f22, { rough: 0.9 }).lathe([[0.2, -0.1], [0.36, -0.12], [0.42, -0.06], [0.42, 0.06], [0.36, 0.12], [0.2, 0.1]], 11, { at: [x * 0.45, -y * 0.1, -0.26], rot: [1.45, 0, 0] }) }
    // Stakes that lean out at whoever is coming, wire along the top, and what happened to the last ones
    k.paint(0x5a4330, wood); const m = Math.round(x * 1.3); for (let i = 0; i < m; i++) { const X = -x + 0.4 + (i * (x * 2 - 0.8)) / Math.max(1, m - 1); k.tube([[X, -y, 0.15], [X + (k.r() - 0.5) * 0.2, y * 0.3, 0.55]], 0.06, 5); spike(k, [X + (k.r() - 0.5) * 0.1, y * 0.26, 0.54], 0.55 + k.r() * 0.3, 0.062, [0.55 + k.r() * 0.2, 0, (k.r() - 0.5) * 0.3]) }
    wire(k, x * 0.95, y + 0.02, 0.05); if (t > 0.25) { const X = x * (t > 0.6 ? 0.5 : -0.62); k.paint(0x5a4330, wood).tube([[X, y * 0.4, 0.1], [X + 0.05, y + 0.75, 0.12]], 0.045, 5); skull(k, [X + 0.05, y + 0.85, 0.14], 1.05, [0.1, 0.3, 0.12]) }
    s.put(t > 0.6 ? 'keep' : 'denied', [-x * 0.25, y * 0.28, 0.34], t > 0.6 ? 0.9 : 1.5, [0, 0, 0.07])
  },
  hut(k, x, y, z, s, t) {
    const main = t < 0.5 ? PALE : 0x6a7268, roof = t < 0.5 ? RED : RUST, front = z // the door is on +z
    k.paint(0x6a6258, rock).box(x * 2.08, 0.6, z * 2.08, { at: [0, -y + 0.15, 0], cut: 0.08 })
    k.paint(main).box(x * 1.92, y * 1.95, z * 1.92, { cut: 0.12 })
    // Panels round the walls so no side is bare
    for (const [w, d, turn] of [[x, z, 0], [z, x, 1.5708], [x, z, 3.1416], [z, x, -1.5708]] as const) k.group({ rot: [0, turn, 0] }, () => {
      const n = Math.round(w * 0.9)
      for (let i = 0; i < n; i++) { const X = -w + (i + 0.5) * ((w * 2) / n), W = (w * 2) / n - 0.05, q = k.r(); k.paint(q < 0.45 ? main : q < 0.65 ? STEEL : q < 0.8 ? TEAL : WOOD, q >= 0.8 ? wood : metal).box(W, y * (0.95 + k.r() * 0.3), 0.08, { at: [X, -y * 0.42 + k.r() * 0.1, d * 0.97], rot: [0, 0, (k.r() - 0.5) * 0.025], cut: 0.025 }) }
      k.paint(DARK, metal).box(w * 1.98, 0.14, 0.13, { at: [0, y * 0.3, d * 0.985], cut: 0.03 })
    })
    k.paint(DARK, metal); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.32, y * 2, 0.32, { at: [a * (x - 0.13), 0, b * (z - 0.13)], cut: 0.06 })
    // Roof in overlapping sheets, sagging at one end, hanging over the front
    k.paint(DARK, wood).box(x * 2.12, 0.22, z * 2.12, { at: [0, y + 0.02, 0], cut: 0.05 })
    const n = Math.round(x * 1.7), w = (x * 2.25) / n
    for (let i = 0; i < n; i++) { k.paint(k.r() < 0.25 ? STEEL : k.r() < 0.2 ? YELLOW : roof, metal); const X = (i - (n - 1) / 2) * w, L = z * 2.25 + 0.5 + k.r() * 0.3; k.box(w * 1.06, 0.1, L, { at: [X, y + 0.28 + (i % 2) * 0.04, 0.32], rot: [0.055, 0, (k.r() - 0.5) * 0.04], cut: 0.03 }).box(0.12, 0.09, L, { at: [X + w * 0.45, y + 0.35, 0.32], rot: [0.055, 0, 0], cut: 0.03 }) }
    // Door with a step and a lamp
    k.paint(DARK, metal).box(1.42, 2.4, 0.16, { at: [-x * 0.35, -y + 1.45, front * 1.0], cut: 0.05 }).paint(t < 0.5 ? TEAL : YELLOW).box(1.12, 2.12, 0.12, { at: [-x * 0.35, -y + 1.4, front + 0.08], cut: 0.05 }).paint(DARK, metal).box(0.9, 0.1, 0.06, { at: [-x * 0.35, -y + 1.1, front + 0.15], cut: 0.02 }).ball(0.07, 0.07, 0.07, { at: [-x * 0.35 + 0.42, -y + 1.35, front + 0.18], detail: 1 })
    k.paint(0x15131a).box(0.6, 0.36, 0.06, { at: [-x * 0.35, -y + 1.95, front + 0.14], cut: 0.03 }).paint(0xffb84a, { glow: 1 }).box(0.5, 0.26, 0.04, { at: [-x * 0.35, -y + 1.95, front + 0.165], cut: 0.02 })
    k.paint(WOOD, wood).box(1.9, 0.18, 0.8, { at: [-x * 0.35, -y + 0.42, front + 0.4], cut: 0.04 }).paint(DARK, metal).tube([[-x * 0.35, y * 0.62, front], [-x * 0.35, y * 0.72, front + 0.4], [-x * 0.35, y * 0.58, front + 0.5]], 0.035, 5).paint(0xffd070, { glow: 1.6 }).lathe([[0.17, 0], [0.12, 0.13], [0.04, 0.17]], 8, { at: [-x * 0.35, y * 0.48, front + 0.5] })
    // Windows, lit, barred, one on every side but the back
    const pane = (X: number, Y: number, Z: number, turn: number) => k.group({ at: [X, Y, Z], rot: [0, turn, 0] }, () => { k.paint(DARK, metal).box(1.5, 1.05, 0.14, { cut: 0.05 }).paint(0xff7a22, { glow: 0.7 }).box(1.24, 0.78, 0.08, { at: [0, 0, 0.05], cut: 0.02 }).paint(DARK, metal).repeat(3, (i) => k.box(0.07, 0.9, 0.07, { at: [(i - 1) * 0.36, 0, 0.11], rot: [0, 0, (k.r() - 0.5) * 0.12], cut: 0.015 })).paint(roof, metal).box(1.7, 0.07, 0.5, { at: [0, 0.66, 0.24], rot: [0.35, 0, 0], cut: 0.02 }) })
    pane(x * 0.45, y * 0.02, front, 0); pane(x, y * 0.02, -z * 0.2, 1.5708); pane(-x, y * 0.02, z * 0.1, -1.5708)
    // Chimney, tank, pipes, dish
    const cx = x * 0.5
    k.paint(DARK, metal).cyl(0.17, 0.17, 1.4, 8, { at: [cx, y + 0.75, 0] }).lathe([[0.3, 0], [0.34, 0.06], [0.001, 0.3]], 8, { at: [cx, y + 1.5, 0] }).paint(RUST, metal).lathe([[0.18, 0], [0.22, 0.02], [0.22, 0.12], [0.18, 0.14]], 8, { at: [cx, y + 0.95, 0] })
    k.paint(YELLOW, metal).cyl(0.62, 0.62, 1.7, 12, { at: [-x * 0.5, y + 1.05, -z * 0.35], rot: [0, 0, 1.57], cut: 0.12 }).paint(DARK, metal); for (const a of [-0.5, 0.5]) k.box(0.13, 0.75, 1.35, { at: [-x * 0.5 + a, y + 0.6, -z * 0.35], cut: 0.03 })
    k.paint(STEEL, metal).tube([[-x * 0.5, y + 1.0, -z * 0.8], [-x * 0.5, y + 0.9, -z - 0.2], [-x * 0.5, y * 0.1, -z - 0.2], [x * 0.2, y * 0.1, -z - 0.2], [x * 0.2, -y, -z - 0.2]], 0.085, 6)
    k.paint(DARK, metal).tube([[x * 0.8, y + 0.2, -z * 0.7], [x * 0.8, y + 2.6, -z * 0.7]], 0.045, 5).box(0.9, 0.05, 0.05, { at: [x * 0.8, y + 2.2, -z * 0.7] }).box(0.6, 0.05, 0.05, { at: [x * 0.8, y + 1.85, -z * 0.7] }).paint(0xff4a30, { glow: 1.6 }).ball(0.08, 0.08, 0.08, { at: [x * 0.8, y + 2.66, -z * 0.7], detail: 0 })
    k.paint(STEEL, metal).box(1.0, 0.75, 0.55, { at: [x * 0.45, -y * 0.45, -z - 0.22], cut: 0.06 }).paint(DARK, metal).repeat(4, (i) => k.box(0.8, 0.06, 0.05, { at: [x * 0.45, -y * 0.45 + 0.22 - i * 0.14, -z - 0.51], cut: 0.01 }))
    // Horns over the door, points along the roof, chains
    skull(k, [-x * 0.35, y * 0.86, front + 0.22], 1.7, [0.15, 0, 0]); for (const a of [-1, 1]) k.paint(0x4a3a2c, { rough: 0.8 }).tube([[-x * 0.35 + a * 0.25, y * 0.9, front + 0.2], [-x * 0.35 + a * 0.75, y * 0.98, front + 0.25], [-x * 0.35 + a * 0.95, y * 0.98 + 0.5, front + 0.45]], [0.1, 0.075, 0.004], 6)
    k.paint(STEEL, metal).repeat(Math.round(x * 2), (i) => spike(k, [-x + 0.3 + i * 0.98, y + 0.42, front + 0.55], 0.5 + k.r() * 0.35, 0.05, [0.5, 0, (k.r() - 0.5) * 0.5])); wire(k, x * 0.9, y + 0.42, -z * 0.95)
    // The sign over the door
    k.paint(WOOD, wood).box(x * 1.3, 0.62, 0.1, { at: [0, y + 0.92, front + 0.7], rot: [-0.08, 0, 0.025], cut: 0.03 }).paint(DARK, metal); for (const a of [-1, 1]) k.box(0.1, 0.9, 0.1, { at: [a * x * 0.5, y + 0.7, front + 0.6], cut: 0.02 })
    s.put('claims', [0, y + 0.92, front + 0.79], x * 1.2, [-0.08, 0, 0.025]).put('wanted', [x * 0.05, -y * 0.05, front + 0.1], 0.62, [0, 0, 0.06]).put('dog', [x + 0.1, -0.05, z * 0.55], 0.75, [0, 1.5708, -0.05]).put('total', [-x * 0.1, -y * 0.1, -z - 0.09], 2.6, [0, 3.1416, 0.12]).put('denied', [-x - 0.1, 0, -z * 0.55], 1.7, [0, -1.5708, -0.06])
  },
  tower(k, x, y, z, s) {
    // The core is solid right up, so it is clad: legs outside, sheets between.
    k.paint(0x6a6258, rock).box(x * 2.3, 0.7, z * 2.3, { at: [0, -y + 0.2, 0], cut: 0.1 })
    k.paint(RUST, metal).box(x * 1.7, y * 1.9, z * 1.7, { cut: 0.1 })
    const col = [RED, PALE, STEEL, RED, TEAL, PALE]
    for (let side = 0; side < 4; side++) k.group({ rot: [0, side * 1.5708, 0] }, () => {
      for (let i = 0; i < 5; i++) k.paint(col[Math.floor(k.r() * 6)], metal).box(x * 1.72, y * 0.36, 0.1, { at: [(k.r() - 0.5) * 0.1, -y + 1.3 + i * y * 0.36, z * 0.9], rot: [0.02, 0, (k.r() - 0.5) * 0.05], cut: 0.03 })
      k.paint(DARK, metal).box(0.3, y * 2, 0.3, { at: [x * 0.92, 0, z * 0.92], cut: 0.06 })
      const l = Math.hypot(x * 1.8, y * 0.62); for (let i = 0; i < 3; i++) k.box(l, 0.13, 0.1, { at: [0, -y + 1.7 + i * y * 0.6, z * 0.99], rot: [0, 0, (i % 2 ? 1 : -1) * Math.atan2(y * 0.6, x * 1.8)], cut: 0.03 })
    })
    // Lookout
    k.paint(WOOD, wood).box(x * 3, 0.24, z * 3, { at: [0, y + 0.05, 0], cut: 0.05 })
    k.paint(DARK, metal); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.18, 2.7, 0.18, { at: [a * x * 1.36, y + 1.4, b * z * 1.36], cut: 0.03 }).tube([[a * x * 0.9, y - 1.3, b * z * 0.9], [a * x * 1.38, y - 0.05, b * z * 1.38]], 0.08, 5)
    for (let side = 0; side < 4; side++) k.group({ rot: [0, side * 1.5708, 0] }, () => k.repeat(4, (i) => k.paint([RED, STEEL, YELLOW, WOOD][Math.floor(k.r() * 4)], metal).box(x * 0.7, 0.85 + k.r() * 0.3, 0.09, { at: [(i - 1.5) * x * 0.7, y + 0.6, z * 1.42], rot: [0, 0, (k.r() - 0.5) * 0.08], cut: 0.025 })))
    k.paint(RED, metal).lathe([[x * 2.3, 0], [x * 2.34, 0.08], [x * 0.3, 1.15], [0.12, 1.2]], 4, { at: [0, y + 2.65, 0], rot: [0, 0.785, 0] }).paint(DARK, metal).tube([[0, y + 3.8, 0], [0, y + 5.6, 0]], 0.05, 5)
    for (let side = 0; side < 4; side++) k.group({ rot: [0, side * 1.5708, 0] }, () => k.paint(STEEL, metal).repeat(4, (i) => spike(k, [(i - 1.5) * x * 0.7, y + 0.5, z * 1.5], 0.95, 0.06, [1.1, 0, (k.r() - 0.5) * 0.4]))); skull(k, [0, y - 0.5, z * 1.05], 2.2, [0.1, 0, 0.06])
    k.paint(0x3e1612, cloth).plate([[0, 0], [1.1, 0.06], [0.8, 0.2], [1.5, 0.3], [0.95, 0.45], [1.3, 0.62], [0.7, 0.7], [1.55, 0.85], [0, 0.9]], 0.05, { at: [0.05, y + 4.6, 0], rot: [0, 0.5, 0] })
    k.paint(DARK, metal).tube([[0, y + 1.1, z * 1.45], [0, y + 1.5, z * 1.6]], 0.07, 5).cyl(0.34, 0.24, 0.5, 9, { at: [0, y + 1.6, z * 1.75], rot: [1.75, 0, 0] }).paint(0xfff0b0, { glow: 1.8 }).cyl(0.29, 0.29, 0.06, 9, { at: [0, y + 1.55, z * 1.75 - 0.27], rot: [1.75, 0, 0] })
    k.paint(YELLOW, metal); for (const a of [-0.3, 0.3]) k.box(0.07, y * 2, 0.07, { at: [a, 0, z + 0.2], cut: 0.015 }); k.repeat(16, (i) => k.box(0.6, 0.06, 0.06, { at: [0, -y + 0.5 + i * 0.66, z + 0.2], cut: 0.015 }))
    s.put('keep', [x + 0.08, -y * 0.45, 0], 1.7, [0, 1.5708, 0.05]).put('skull', [-x - 0.08, -y * 0.2, 0], 2.2, [0, -1.5708, -0.08]).put('denied', [0, y * 0.1, -z - 0.09], 2.6, [0, 3.1416, 0.1])
  },
  pad(k, x, y, z, s) {
    k.paint(0x5a5954, { rough: 0.8 }); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) k.paint((i + j) % 2 ? 0x55554f : 0x605e56, { rough: 0.8 }).box(x * 0.5 - 0.04, y * 1.9, z * 0.5 - 0.04, { at: [(i - 1.5) * x * 0.5, k.r() * 0.02, (j - 1.5) * z * 0.5], cut: 0.05 })
    for (let side = 0; side < 4; side++) k.group({ rot: [0, side * 1.5708, 0] }, () => {
      k.paint(DARK, metal).box(x * 2.1, y * 1.8, 0.35, { at: [0, 0.03, z], cut: 0.07 })
      k.repeat(12, (i) => k.paint(i % 2 ? YELLOW : 0x1d1a1e, metal).box(x * 0.166, 0.07, 0.42, { at: [(i - 5.5) * x * 0.166, y * 0.94 + 0.02, z], cut: 0.015, slip: [0.04, 0] }))
      k.paint(DARK, metal).cyl(0.2, 0.15, 0.4, 8, { at: [x, y + 0.2, z] }).paint(side % 2 ? 0x7dffd0 : 0xffa030, { glow: 1.6 }).ball(0.15, 0.17, 0.15, { at: [x, y + 0.5, z], detail: 1 })
    })
    // A fuel pump with a tip jar, and a windsock
    k.paint(RED).box(0.9, 1.7, 0.7, { at: [-x - 0.9, 0.9, -z * 0.6], cut: 0.1 }).paint(PALE).box(0.7, 0.5, 0.06, { at: [-x - 0.9, 1.3, -z * 0.6 + 0.37], cut: 0.03 }).paint(DARK, metal).tube([[-x - 0.4, 1.2, -z * 0.6], [-x + 0.1, 0.8, -z * 0.6 + 0.2], [-x - 0.1, 0.1, -z * 0.6 + 0.7], [-x - 0.5, 0.05, -z * 0.6 + 1.2]], 0.06, 6)
    k.paint(DARK, metal).tube([[x + 0.8, -0.3, -z - 0.6], [x + 0.8, 4.6, -z - 0.6]], 0.07, 6); for (let i = 0; i < 4; i++) k.paint(i % 2 ? PALE : 0x7a3018, cloth).lathe([[0.36 - i * 0.055, 0], [0.31 - i * 0.055, 0.46]], 8, { at: [x + 0.95 + i * 0.44, 4.4 - i * 0.06, -z - 0.6], rot: [0, 0, -1.7] })
    s.put('pad', [0, y + 0.03, 0], 6.4, [-1.5708, 0, 0]).put('arrow', [-x - 0.9, 0.6, -z * 0.6 + 0.37], 0.6)
  },
  plinth(k, x, y, z, s) { // a very large monument to a medium-sized dog
    k.paint(STONE, rock).box(x * 2.5, 0.9, z * 2.5, { at: [0, -y + 0.45, 0], cut: 0.14 }).box(x * 2.2, 0.7, z * 2.2, { at: [0, -y + 1.1, 0], cut: 0.12 }).box(x * 1.94, y * 1.85, z * 1.94, { at: [0, 0, 0], cut: 0.25, top: [0.92, 0.92] }).box(x * 2.05, 0.7, z * 2.05, { at: [0, y - 0.25, 0], cut: 0.18 })
    const bronze = () => k.paint(0x6e5228, { metal: 0.35, rough: 0.4 })
    k.group({ at: [0, y + 0.05, 0.3], scale: [1.5, 1.5, 1.5] }, () => {
      bronze().tube([[0, 0.85, -0.95], [0, 1.6, -0.35], [0, 2.75, 0.45], [0, 3.35, 0.6]], [1.0, 1.0, 0.72, 0.5], 10) // back to neck
      for (const a of [-1, 1]) k.ball(0.55, 0.85, 0.9, { at: [a * 0.72, 0.8, -0.75], detail: 2 }).ball(0.32, 0.22, 0.6, { at: [a * 0.8, 0.2, -0.05], detail: 1 }).tube([[a * 0.42, 2.2, 0.6], [a * 0.46, 1.1, 0.85], [a * 0.44, 0.25, 0.8]], [0.36, 0.26, 0.2], 8).ball(0.27, 0.19, 0.4, { at: [a * 0.44, 0.17, 0.95], detail: 1 })
      k.ball(0.62, 0.6, 0.66, { at: [0, 3.75, 0.7], detail: 2 }).box(0.62, 0.46, 0.85, { at: [0, 3.55, 1.35], cut: 0.14, top: [0.8, 0.9] }).paint(0x3a2416).ball(0.17, 0.13, 0.13, { at: [0, 3.76, 1.78], detail: 1 })
      bronze(); for (const a of [-1, 1]) k.box(0.2, 0.95, 0.5, { at: [a * 0.66, 3.62, 0.55], rot: [0.12, 0, a * 0.22], cut: 0.08 })
      k.paint(0x20141a); for (const a of [-1, 1]) k.ball(0.09, 0.1, 0.07, { at: [a * 0.25, 3.92, 1.26], detail: 1 })
      k.paint(0xe06a7a, { rough: 0.5 }).box(0.24, 0.5, 0.09, { at: [0.12, 3.2, 1.62], rot: [0.12, 0, 0.1], cut: 0.04 }).paint(RED, cloth).lathe([[0.56, -0.1], [0.62, -0.06], [0.62, 0.06], [0.56, 0.1]], 12, { at: [0, 3.05, 0.55], rot: [0.3, 0, 0] }).paint(YELLOW, { metal: 0.4, rough: 0.3 }).cyl(0.17, 0.17, 0.05, 9, { at: [0, 2.72, 1.12], rot: [1.3, 0, 0] })
      bronze().tube([[0, 0.45, -1.6], [0.4, 0.3, -2.1], [0.95, 0.5, -2.1]], [0.2, 0.17, 0.08], 7)
    })
    for (let i = 0; i < 4; i++) k.group({ rot: [0, i * 1.5708, 0] }, () => { k.paint(0xb8842e, metal).box(4.6, 1.15, 0.1, { at: [0, -y * 0.05, z * 0.955], rot: [-0.032, 0, 0], cut: 0.03 }) })
    for (let i = 0; i < 4; i++) { const a = i * 1.5708; s.put('memorial', [Math.sin(a) * z * 0.975, -y * 0.05, Math.cos(a) * z * 0.975], 4.4, [-0.032, a, 0]) }
    // Offerings: sticks and a few tennis balls
    k.paint(WOOD, { skin: 'bark' }).repeat(9, (i) => { const a = i * 0.7 + k.r(), d = x * 1.0 + k.r() * 0.3; k.tube([[Math.cos(a) * d - 0.4, -y + 1.55, z * 1.02 + k.r() * 0.1], [Math.cos(a) * d + 0.5, -y + 1.6 + k.r() * 0.2, z * 1.06]], 0.06, 5) }).paint(0xc8e040, cloth).repeat(5, (i) => k.ball(0.14, 0.14, 0.14, { at: [-2 + i * 0.9 + k.r() * 0.3, -y + 1.58, z * 1.05], detail: 1 }))
  },
}
export const built = (kind: Prop['kind']) => kind in BUILD
/** Adds one building to a kit that already stands in the right place. */
/** Is this built the way of its own planet? Then the trimmings of the first planets would hang in the air beside it. */
export const styled = (p: Prop) => !!BUILDERS[p.style ?? '']?.[p.kind]
export function build(k: Kit, p: Prop, s: Signs) { (BUILDERS[p.style ?? '']?.[p.kind] ?? BUILD[p.kind]!)(k, p.half.x, p.half.y, p.half.z, s, p.tint, p.art) }

/**
 * What people leave against the things they use: barrels, sacks, tyres, tools. It stands so close to the solid box that nobody can walk where it is.
 * It comes after the buildings and has its own dice, so their paint stays as it was.
 */
export function dress(k: Kit, p: Prop) {
  const { x, y, z } = p.half, t = (n: number) => { const s = Math.sin(p.tint * 91.7 + x * 13 + n * 47.3) * 9631.7; return s - Math.floor(s) }, side = t(0) < 0.5 ? -1 : 1, G = -y + 0.33
  const drum = (X: number, Z: number, c: number, lean = 0) => k.group({ at: [X, G, Z], rot: [lean, 0, lean * 0.6] }, () => k.paint(c, metal).lathe([[0.28, 0], [0.3, 0.02], [0.285, 0.05], [0.285, 0.28], [0.3, 0.3], [0.285, 0.32], [0.285, 0.56], [0.3, 0.58], [0.285, 0.6], [0.285, 0.84], [0.3, 0.87], [0.27, 0.88]], 11).paint(DARK, metal).cyl(0.05, 0.05, 0.03, 6, { at: [0.14, 0.89, 0] }))
  const sack = (X: number, Y: number, Z: number, turn: number) => k.paint(0x75654a, cloth).ball(0.32, 0.17, 0.22, { at: [X, G + Y, Z], rot: [0, turn, 0], detail: 1, rough: 0.06 })
  const box = (X: number, Y: number, Z: number, s: number, c: number, turn: number) => k.group({ at: [X, G + Y + s / 2, Z], rot: [0, turn, 0] }, () => { k.paint(c, c === WOOD ? wood : metal).box(s, s, s * 0.8, { cut: 0.03 }).paint(DARK, metal).box(s * 1.04, s * 0.12, s * 0.84, { at: [0, s * 0.25, 0], cut: 0.01 }) })
  const gas = (X: number, Z: number, c: number) => k.paint(c, metal).lathe([[0.1, 0], [0.13, 0.03], [0.13, 0.85], [0.09, 0.98], [0.04, 1.02], [0.04, 1.12]], 9, { at: [X, G, Z] }).paint(STEEL, metal).box(0.14, 0.05, 0.05, { at: [X, G + 1.13, Z] })
  const tyre = (X: number, Y: number, Z: number, rot: [number, number, number]) => k.paint(0x2c282b, { rough: 0.9 }).lathe([[0.2, -0.1], [0.36, -0.12], [0.42, -0.06], [0.42, 0.06], [0.36, 0.12], [0.2, 0.1], [0.2, -0.1]], 11, { at: [X, G + Y, Z], rot })
  if (p.kind === 'hut') {
    const s = side * (x + 0.34); drum(s, z * 0.55, RED); drum(s, z * 0.55 - 0.64, TEAL); drum(s + side * 0.1, z * 0.55 - 1.3, YELLOW, 0.05)
    gas(-side * (x + 0.2), -z * 0.1, 0x8a8268); gas(-side * (x + 0.2), -z * 0.1 + 0.3, RED); box(-side * (x + 0.36), 0, z * 0.5, 0.62, WOOD, 0.2); box(-side * (x + 0.36), 0.62, z * 0.5, 0.44, TEAL, -0.3); sack(-side * (x + 0.32), 0.12, z * 0.5 - 0.72, 1.4); sack(-side * (x + 0.34), 0.38, z * 0.5 - 0.7, 1.8)
    // A shade over the front, on two poles, patched
    const w = x * 0.95, X = x * 0.45
    for (const a of [-1, 1]) k.paint(0x4a3626, wood).tube([[X + a * w * 0.52, -y, z + 2.1], [X + a * w * 0.5, y * 0.58, z + 2.0]], 0.05, 5)
    const cols = [0x4a2018, 0x6a5c46]; for (let i = 0; i < 6; i++) k.paint(cols[i % 2], cloth).plate([[-w / 11.4, -1.12], [w / 11.4, -1.12], [w / 11.4, 1.12], [-w / 11.4, 1.12]], 0.03, { at: [X - w * 0.46 + (i * w * 0.92) / 5, y * 0.7, z + 1.02], rot: [1.45, 0, 0], bend: (q) => { q.z += Math.sin((q.y + 1.12) * 1.4) * 0.12 } })
    k.paint(WOOD, wood).box(0.95, 0.07, 0.6, { at: [X, G + 0.72, z + 0.75], cut: 0.015 }); for (const a of [-1, 1]) k.box(0.06, 0.72, 0.5, { at: [X + a * 0.4, G + 0.36, z + 0.75], cut: 0.01 }); k.paint(PALE).cyl(0.05, 0.045, 0.11, 8, { at: [X - 0.2, G + 0.81, z + 0.7] }).paint(0x3f9f56, { rough: 0.2 }).lathe([[0.04, 0], [0.045, 0.16], [0.015, 0.22], [0.015, 0.29]], 7, { at: [X + 0.2, G + 0.76, z + 0.8] }).paint(DARK, metal).box(0.3, 0.2, 0.14, { at: [X + 0.02, G + 0.86, z + 0.6], rot: [0, 0.3, 0], cut: 0.02 }).paint(0xff8a3a, { glow: 0.8 }).box(0.12, 0.05, 0.02, { at: [X - 0.01, G + 0.9, z + 0.68], rot: [0, 0.3, 0], cut: 0.005 })
    // Washing
    const L = z * 1.5, lx = side * (x + 0.28), ly = y * 0.55; k.paint(0x1d1a1e).tube([[lx, ly, -L / 2], [lx, ly - 0.12, 0], [lx, ly, L / 2]], 0.014, 3); [0x3a3530, 0x6a5a44, 0x4a1a14, 0x46402e].forEach((c, i) => k.paint(c, cloth).plate([[-0.26, 0], [0.26, 0], [0.3, -0.62 - t(i) * 0.3], [-0.22, -0.7]], 0.025, { at: [lx, ly - 0.1, -L * 0.34 + i * L * 0.22], rot: [0, 1.57, 0.04 * (i - 1)] }))
  } else if (p.kind === 'tower') {
    for (let i = 0; i < 5; i++) { sack(x + 0.42, 0.1, -z + i * 0.56, 1.57); if (i < 4) sack(x + 0.42, 0.36, -z + 0.28 + i * 0.56, 1.57) }
    drum(-x - 0.45, -z * 0.4, TEAL); drum(-x - 0.45, -z * 0.4 + 0.66, RED); box(-x - 0.45, 0, z * 0.75, 0.55, WOOD, 0.15); tyre(-x * 0.3, 0.4, -z - 0.42, [1.35, 0, 0]); tyre(x * 0.4, 0.1, -z - 0.5, [0, 0, 0]); tyre(x * 0.44, 0.34, -z - 0.48, [0.05, 0, 0.05])
  } else if (p.kind === 'crate') {
    const q = t(1); if (q < 0.34) { box(side * (x + 0.3), 0, z * 0.3, 0.52, WOOD, 0.25); box(side * (x + 0.28), 0.52, z * 0.34, 0.36, YELLOW, -0.2); gas(side * (x + 0.2), -z * 0.5, TEAL) } else if (q < 0.67) { drum(side * (x + 0.33), 0, q < 0.5 ? YELLOW : RED); sack(side * (x + 0.3), 0.1, z * 0.68, 1.3) } else { tyre(side * (x + 0.28), 0.38, 0.1, [0, 0, 1.3 * side]); sack(0, 0.1, z + 0.26, 0.2); sack(0.5, 0.1, z + 0.27, -0.1); sack(0.25, 0.35, z + 0.25, 0.1) }
    // Forgotten on top
    if (t(2) < 0.6) k.paint(0x8a5a34, cloth).box(0.5, 0.12, 0.32, { at: [-x * 0.3, y + 0.1, z * 0.3], rot: [0, 0.5, 0], cut: 0.03 }).paint(PALE).cyl(0.05, 0.045, 0.11, 8, { at: [x * 0.4, y + 0.1, -z * 0.2] })
  } else if (p.kind === 'wall' && y < 2) {
    const q = t(3); if (q < 0.5) { box(side * x * 0.5, 0, -z - 0.24, 0.46, q < 0.25 ? 0x5a6a48 : WOOD, 0.1); k.paint(0x5a6a48, metal).box(0.3, 0.2, 0.16, { at: [side * x * 0.5 - 0.5, G + 0.1, -z - 0.2], rot: [0, 0.3, 0], cut: 0.02 }) } else drum(side * x * 0.55, -z - 0.32, q < 0.75 ? TEAL : RUST)
    k.paint(0x4a3626, wood).tube([[-side * x * 0.4, G, -z - 0.42], [-side * x * 0.36, G + 1.35, -z - 0.05]], 0.025, 5).paint(STEEL, metal).plate([[-0.13, 0], [0.13, 0], [0.12, 0.26], [0, 0.34], [-0.12, 0.26]], 0.025, { at: [-side * x * 0.4, G + 0.3, -z - 0.36], rot: [0.27, 0, 3.14] })
  }
}
/** A fire with stones round it, a pot over it and logs to sit on. y = 0 is the ground. */
export function hearth(k: Kit) {
  k.paint(0x6a6258, rock).repeat(9, (i) => { const a = i * 0.698; k.ball(0.16, 0.12, 0.14, { at: [Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55], rot: [0, a, 0], detail: 1, rough: 0.12, soft: false }) }).paint(0x241c1e, { rough: 1 }).cyl(0.5, 0.5, 0.06, 12, { at: [0, 0.02, 0] })
  k.paint(0x3a2620, { skin: 'bark', rough: 0.95 }).repeat(5, (i) => { const a = i * 1.257; k.tube([[Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4], [0, 0.3, 0]], 0.05, 5) }).paint(0xff8a2a, { glow: 1.5 }).ball(0.2, 0.09, 0.2, { at: [0, 0.09, 0], detail: 1, rough: 0.2 })
  k.paint(DARK, metal).repeat(3, (i) => { const a = i * 2.094 + 0.3; k.tube([[Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72], [0, 1.25, 0]], 0.022, 4) }).tube([[0, 1.25, 0], [0, 0.85, 0]], 0.01, 4).lathe([[0.001, 0], [0.13, 0.02], [0.18, 0.12], [0.17, 0.22], [0.19, 0.23]], 11, { at: [0, 0.6, 0] })
  for (const [a, l] of [[0.6, 1.5], [2.7, 1.2], [4.6, 1.3]]) k.group({ rot: [0, a, 0] }, () => k.paint(0x4c382a, { skin: 'bark', rough: 0.9 }).cyl(0.2, 0.18, l, 9, { at: [0, 0.16, 1.55], rot: [0, 0, 1.57] }).paint(0xd8ac70, wood).cyl(0.165, 0.165, 0.02, 9, { at: [l / 2 + 0.01, 0.16, 1.55], rot: [0, 0, 1.57] }))
  k.paint(0x4a2018, cloth).box(0.5, 0.05, 0.42, { at: [0.95, 0.38, 1.25], rot: [0.05, 0.6, 0], cut: 0.02 }).paint(PALE).cyl(0.05, 0.045, 0.11, 8, { at: [-0.9, 0.06, 0.9] }).paint(STEEL, metal).cyl(0.045, 0.045, 0.13, 8, { at: [0.3, 0.06, -1.1], rot: [1.5, 0.4, 0] })
}
