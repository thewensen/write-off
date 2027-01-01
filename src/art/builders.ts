import { v3 } from '../core/math'
import type { Prop } from '../world/planet'
import type { Build } from './camp'
import { Kit } from './kit'

/**
 * How people build on the planets you find yourself: one way for each planet, named by `style` in its definition. What is not here is built as on the first planets.
 * As everywhere, x, y and z are half the solid box, and the door is on +z. Walls fill that box, so what you see is what stops a bullet.
 */
const DARK = 0x2a2a2c, STEEL = 0x686a68, WOOD = 0x664a32, LOG = 0x5a412c, PALE = 0xa09274, STONE = 0x7d7466, BRICK = 0x84503c, LIME = 0xb5a78a, MUD = 0xa07a54, CANVAS = 0x8a7c5c
const metal = { metal: 0.2, rough: 0.55 } as const, wood = { skin: 'wood', rough: 0.85 } as const, rock = { skin: 'rock', rough: 0.9 } as const, cloth = { skin: 'cloth', rough: 0.85 } as const, plaster = { skin: 'plaster', rough: 0.9 } as const, brick = { skin: 'brick', rough: 0.9 } as const, bark = { skin: 'bark', rough: 0.9 } as const
type V = [number, number, number]
const shade = (c: number, k: number) => [16, 8, 0].reduce((o, s) => o | (Math.min(255, Math.round(((c >> s) & 255) * k)) << s), 0)
const sides = (k: Kit, x: number, z: number, make: (w: number, d: number, side: number) => void) => { for (let s = 0; s < 4; s++) k.group({ rot: [0, s * 1.5708, 0] }, () => make(s % 2 ? z : x, s % 2 ? x : z, s)) }
/** A door with a lamp over it, in a wall that faces +z. */
const door = (k: Kit, X: number, y: number, z: number, c: number, f: object = wood) => { k.paint(shade(c, 0.5), wood).box(1.5, 2.3, 0.2, { at: [X, -y + 1.3, z], cut: 0.03 }).paint(c, f).box(1.16, 2.05, 0.14, { at: [X, -y + 1.25, z + 0.08], cut: 0.03 }).paint(DARK, metal).box(1.0, 0.08, 0.05, { at: [X, -y + 0.75, z + 0.16], cut: 0.01 }).box(1.0, 0.08, 0.05, { at: [X, -y + 1.75, z + 0.16], cut: 0.01 }).ball(0.06, 0.06, 0.06, { at: [X + 0.42, -y + 1.2, z + 0.2], detail: 0 }).paint(0xffc870, { glow: 1.5 }).ball(0.1, 0.13, 0.1, { at: [X, -y + 2.65, z + 0.2], detail: 1 }) }
/** A window with somebody still up behind it. */
const pane = (k: Kit, X: number, Y: number, z: number, w: number, h: number, c: number) => { k.paint(c, wood).box(w + 0.24, h + 0.24, 0.16, { at: [X, Y, z], cut: 0.025 }).paint(0xff9a42, { glow: 0.55 }).box(w, h, 0.05, { at: [X, Y, z + 0.07], cut: 0 }).paint(c, wood).box(0.07, h, 0.06, { at: [X, Y, z + 0.1], cut: 0.01 }).box(w, 0.07, 0.06, { at: [X, Y, z + 0.1], cut: 0.01 }) }
/** Two slopes with a ridge along x, `high` over the walls. */
const pitch = (k: Kit, x: number, y: number, z: number, high: number, over: number, paint: (row: number) => void, rows = 5) => {
  const l = Math.hypot(high, z + over), a = Math.atan2(high, z + over)
  for (const s of [0, 3.1416]) k.group({ rot: [0, s, 0] }, () => k.group({ at: [0, y + high, 0], rot: [a, 0, 0] }, () => k.repeat(rows, (j) => { paint(j); k.box(x * 2 + over * 2, 0.11, (l / rows) * 1.14, { at: [0, 0.03 + (rows - j) * 0.008, (j + 0.5) * (l / rows)], rot: [-0.05, 0, (k.r() - 0.5) * 0.012], cut: 0.02 }) })))
}
const ends = (k: Kit, x: number, y: number, z: number, high: number) => { for (const s of [-1, 1]) k.plate([[-z, 0], [z, 0], [0, high]], 0.16, { at: [s * (x - 0.12), y, 0], rot: [0, 1.5708, 0], cut: 0 }) }
/** A tower's top: a floor with a rail, `r` half as wide. */
const deck = (k: Kit, r: number, y: number, c: number, f: object) => { k.paint(shade(c, 0.8), f).box(r * 2, 0.22, r * 2, { at: [0, y + 0.1, 0], cut: 0.04 }); sides(k, r, r, (w, d) => { k.paint(c, f).box(w * 2, 0.12, 0.12, { at: [0, y + 1.05, d - 0.08], cut: 0.02 }).box(w * 2, 0.34, 0.08, { at: [0, y + 0.52, d - 0.08], cut: 0.02 }).box(0.16, 1.1, 0.16, { at: [w - 0.1, y + 0.6, d - 0.1], cut: 0.02 }) }) }

type Set = Partial<Record<Prop['kind'], Build>>
export const BUILDERS: Record<string, Set> = {
  /** Foresters: whole logs, steep shingle roofs, sharpened stakes. */
  timber: {
    hut(k, x, y, z) {
      k.paint(STONE, rock).box(x * 2.06, 0.7, z * 2.06, { at: [0, -y + 0.2, 0], cut: 0.12 }).paint(shade(LOG, 0.6), wood).box(x * 1.9, y * 1.96, z * 1.9, { cut: 0.02 })
      const n = Math.round(y * 2 / 0.44), h = (y * 2 - 0.5) / n
      sides(k, x, z, (w, d, s) => k.repeat(n, (i) => k.paint(shade(LOG, 0.8 + k.r() * 0.45), bark).cyl(h * 0.52, h * 0.52, w * 2 + 0.5 + k.r() * 0.3, 8, { at: [0, -y + 0.5 + (i + (s % 2 ? 0.75 : 0.25)) * h, d - h * 0.42], rot: [0, 0, 1.5708], cut: 0.03 })))
      const H = z * 0.95; k.paint(shade(WOOD, 0.85), wood); ends(k, x, y, z, H); pitch(k, x, y, z, H, 0.55, () => k.paint(shade(0x4c4034, 0.8 + k.r() * 0.45), wood), 7)
      k.paint(STONE, rock).box(0.95, y * 2 + H + 0.9, 0.95, { at: [-x - 0.3, H * 0.5 + 0.3, -z * 0.35], cut: 0.1 }).paint(DARK, rock).box(0.6, 0.2, 0.6, { at: [-x - 0.3, y + H + 0.78, -z * 0.35], cut: 0.02 })
      door(k, -x * 0.35, y, z + 0.02, 0x6a2c1e); pane(k, x * 0.42, 0.05, z, 1.1, 0.8, 0x3a2c22)
      k.paint(0x4a3424, wood).box(x * 1.5, 0.16, 1.2, { at: [0, -y + 0.42, z + 0.6], cut: 0.03 }); for (const a of [-1, 1]) k.paint(PALE, { rough: 0.8 }).tube([[-x * 0.35 + a * 0.12, -y + 3.15, z + 0.2], [-x * 0.35 + a * 0.6, -y + 3.4, z + 0.3], [-x * 0.35 + a * 0.75, -y + 3.95, z + 0.4]], [0.07, 0.05, 0.01], 5)
      k.paint(LOG, bark).repeat(9, (i) => k.cyl(0.17, 0.17, 1.3, 8, { at: [x + 0.55, -y + 0.35 + Math.floor(i / 3) * 0.33, -z * 0.4 + (i % 3) * 0.36], rot: [0, 0, 1.5708] }))
    },
    tower(k, x, y, z) {
      k.paint(shade(LOG, 0.55), wood).box(x * 1.7, y * 2, z * 1.7, { cut: 0.02 }); const n = Math.round(y * 2 / 0.5), h = y * 2 / n
      sides(k, x, z, (w, d, s) => { k.repeat(n, (i) => k.paint(shade(LOG, 0.75 + k.r() * 0.4), bark).cyl(h * 0.52, h * 0.52, w * 2 + 0.4, 7, { at: [0, -y + (i + (s % 2 ? 0.9 : 0.4)) * h, d - 0.24], rot: [0, 0, 1.5708], cut: 0.03 })); if (s % 2) pane(k, 0, y * 0.35, d, 0.7, 0.9, 0x3a2c22) })
      deck(k, x * 1.5, y, WOOD, wood); for (const a of [-1, 1]) for (const b of [-1, 1]) k.paint(LOG, bark).cyl(0.13, 0.13, 2.7, 7, { at: [a * x * 1.35, y + 1.4, b * z * 1.35] })
      k.group({ at: [0, y + 2.7, 0] }, () => k.paint(0x4c4034, wood).lathe([[x * 2.5, 0], [x * 2.55, 0.1], [0.1, 3]], 4, { rot: [0, 0.7854, 0] })); k.paint(0x4a3424, wood); for (const a of [-0.35, 0.35]) k.box(0.1, y * 2, 0.1, { at: [a, 0, z + 0.14], cut: 0.01 }); k.repeat(Math.round(y * 2.6), (i) => k.box(0.72, 0.08, 0.08, { at: [0, -y + 0.5 + i * 0.72, z + 0.16], cut: 0.01 }))
    },
    wall(k, x, y, z) { // a palisade
      const n = Math.round(x * 2 / 0.34), w = x * 2 / n; k.repeat(n, (i) => { const h = y * 2 * (0.94 + k.r() * 0.2); k.paint(shade(LOG, 0.75 + k.r() * 0.5), bark).lathe([[w * 0.55, 0], [w * 0.5, h - 0.3], [0.02, h + 0.1]], 7, { at: [-x + (i + 0.5) * w, -y, (k.r() - 0.5) * 0.12] }) })
      k.paint(0x4a3424, wood).cyl(0.09, 0.09, x * 2, 7, { at: [0, y * 0.45, z * 0.7], rot: [0, 0, 1.5708] }).cyl(0.09, 0.09, x * 2, 7, { at: [0, -y * 0.45, z * 0.7], rot: [0, 0, 1.5708] }); for (const a of [-1, 1]) k.tube([[a * x * 0.6, y * 0.5, -z * 0.4], [a * x * 0.62, -y, -z - 0.7]], 0.08, 6)
    },
  },
  /** An old town: brick, slate and chimneys. */
  brick: {
    hut(k, x, y, z) {
      k.paint(STONE, rock).box(x * 2.06, 0.7, z * 2.06, { at: [0, -y + 0.2, 0], cut: 0.06 }).paint(BRICK, brick).box(x * 2, y * 2, z * 2, { cut: 0.02 }); const H = z * 0.62; ends(k, x, y, z, H)
      pitch(k, x, y, z, H, 0.3, () => k.paint(shade(0x3c4448, 0.8 + k.r() * 0.4), plaster), 7)
      sides(k, x, z, (w, d, s) => { k.paint(LIME, plaster).box(w * 2.04, 0.2, 0.12, { at: [0, y - 0.12, d + 0.02], cut: 0.02 }); for (const a of [-1, 1]) for (let i = 0; i < y * 2 / 0.62 - 0.5; i++) k.box(i % 2 ? 0.34 : 0.52, 0.3, 0.1, { at: [a * (w - (i % 2 ? 0.17 : 0.26)), -y + 0.7 + i * 0.62, d + 0.02], cut: 0.02 }); if (s === 1 || s === 3) pane(k, 0, 0.1, d + 0.03, 0.9, 1.2, LIME); if (s === 2) for (const a of [-0.5, 0.5]) { k.paint(shade(BRICK, 0.8), brick).box(1, 1.3, 0.05, { at: [a * w, 0.1, d + 0.02], cut: 0 }) } })
      door(k, -x * 0.35, y, z + 0.02, 0x2f4a40); k.paint(LIME, plaster).box(1.9, 0.24, 0.3, { at: [-x * 0.35, -y + 2.5, z + 0.08], cut: 0.03 }); pane(k, x * 0.42, 0.1, z + 0.03, 1, 1.2, LIME)
      for (const a of [-1, 1]) { k.paint(BRICK, brick).box(0.9, 1.9 + H, 0.7, { at: [a * x * 0.72, y + H * 0.5 + 0.45, -z * 0.25], cut: 0.02 }).paint(LIME, rock).box(1.06, 0.16, 0.86, { at: [a * x * 0.72, y + H + 1.38, -z * 0.25], cut: 0.03 }).paint(0x7a4632, { rough: 0.9 }); for (const b of [-0.22, 0.22]) k.cyl(0.14, 0.17, 0.5, 8, { at: [a * x * 0.72 + b, y + H + 1.7, -z * 0.25] }) }
      k.paint(DARK, metal).tube([[x + 0.08, y - 0.1, z - 0.3], [x + 0.08, -y + 0.3, z - 0.3], [x + 0.3, -y + 0.15, z - 0.3]], 0.07, 6)
    },
    tower(k, x, y, z) { // a clock that has stopped
      k.paint(STONE, rock).box(x * 2.2, 0.9, z * 2.2, { at: [0, -y + 0.3, 0], cut: 0.08 }).paint(BRICK, brick).box(x * 2, y * 2, z * 2, { cut: 0.02 })
      sides(k, x, z, (w, d) => { k.paint(LIME, plaster); for (const h of [-0.35, 0.25, 0.95]) k.box(w * 2.1, 0.22, 0.16, { at: [0, y * h, d + 0.02], cut: 0.03 }); for (const a of [-1, 1]) k.box(0.3, y * 1.9, 0.12, { at: [a * (w - 0.15), 0, d + 0.02], cut: 0.02 }); k.paint(LIME, plaster).cyl(0.95, 0.95, 0.14, 18, { at: [0, y * 0.62, d + 0.06], rot: [1.5708, 0, 0] }).paint(0xe0d2a4, { glow: 0.35 }).cyl(0.78, 0.78, 0.06, 18, { at: [0, y * 0.62, d + 0.13], rot: [1.5708, 0, 0] }).paint(DARK, metal).box(0.07, 0.6, 0.04, { at: [0, y * 0.62 + 0.26, d + 0.18], cut: 0 }).box(0.42, 0.07, 0.04, { at: [-0.18, y * 0.62 - 0.03, d + 0.18], cut: 0 }); pane(k, 0, -y * 0.05, d + 0.03, 0.6, 1.1, LIME) })
      k.paint(0x3c4448, plaster).lathe([[x * 1.62, 0], [x * 1.66, 0.15], [x * 0.9, 1.2], [0.05, 3.6]], 4, { at: [0, y, 0], rot: [0, 0.7854, 0] }).paint(0x9c7026, metal).tube([[0, y + 3.5, 0], [0, y + 4.7, 0]], 0.04, 5).box(0.9, 0.06, 0.06, { at: [0.1, y + 4.3, 0], cut: 0 })
    },
    wall(k, x, y, z, _s, t) { const n = 5; k.paint(STONE, rock).box(x * 2, 0.4, z * 2.1, { at: [0, -y + 0.15, 0], cut: 0.05 }); k.repeat(n, (i) => k.paint(shade(BRICK, 0.9 + (i % 2) * 0.12), brick).box(x * 2 / n + 0.01, y * 2 * (0.86 + ((t * 7 + i * 0.37) % 1) * 0.16), z * 1.5, { at: [-x + (i + 0.5) * x * 2 / n, -y * 0.06, 0], cut: 0.01 })); k.paint(LIME, rock); for (const a of [-1, 1]) k.box(0.5, y * 2, z * 2, { at: [a * (x - 0.25), 0, 0], cut: 0.03 }).box(0.64, 0.16, z * 2.3, { at: [a * (x - 0.25), y + 0.04, 0], cut: 0.04 }) },
  },
  /** Freight people: whatever came in a container now lives in one. */
  can: {
    hut(k, x, y, z, s, t) {
      const c = [0x8a3a22, 0x2f5560, 0x8a6a24, 0x4a5a3a][Math.floor(t * 4) % 4], d = [0x2f5560, 0x8a6a24, 0x6a6c68, 0x8a3a22][Math.floor(t * 4) % 4]
      const can = (X: number, Y: number, Z: number, col: number) => { k.paint(shade(col, 0.8), metal).box(X * 1.96, Y * 1.96, Z * 1.96, { cut: 0.03 }); sides(k, X, Z, (w, e) => { const n = Math.round(w * 2 / (Kit.far ? 0.9 : 0.42)); k.paint(col, metal).repeat(n, (i) => k.box((w * 2 / n) * 0.55, Y * 1.8, 0.09, { at: [-w + (i + 0.5) * (w * 2 / n), 0, e - 0.02], cut: 0.02 })); k.paint(shade(col, 0.6), metal); for (const a of [-1, 1]) k.box(w * 2, 0.2, 0.16, { at: [0, a * (Y - 0.1), e - 0.04], cut: 0.03 }).box(0.2, Y * 2, 0.2, { at: [a * (w - 0.1), 0, e - 0.1], cut: 0.03 }) }) }
      can(x, y, z, c); k.group({ at: [x * 0.12, y * 1.85, -z * 0.15], rot: [0, 0.16, 0] }, () => { can(x * 0.8, y * 0.82, z * 0.72, d); pane(k, -x * 0.3, 0.1, z * 0.73, 1.2, 0.8, DARK); k.paint(STEEL, metal).cyl(0.5, 0.5, 1.1, 12, { at: [x * 0.45, y * 0.82 + 0.55, 0] }) })
      door(k, -x * 0.35, y, z + 0.05, 0x8d8a7c, metal); pane(k, x * 0.42, 0.1, z + 0.05, 1.3, 0.7, DARK)
      k.paint(DARK, metal).box(x * 2, 0.08, 1.1, { at: [0, y + 0.08, z + 0.5], cut: 0.02 }).tube([[-x + 0.1, y + 1, z + 1], [x - 0.1, y + 1, z + 1]], 0.04, 5); for (let i = 0; i < 5; i++) k.tube([[-x + 0.1 + i * (x * 2 - 0.2) / 4, y + 0.1, z + 1], [-x + 0.1 + i * (x * 2 - 0.2) / 4, y + 1, z + 1]], 0.035, 5)
      for (let i = 0; i < 8; i++) k.box(0.3, 0.07, 0.8, { at: [x + 0.5, -y + 0.5 + i * (y * 2 - 0.3) / 8, -z + 0.5 + i * (z * 1.5) / 8], cut: 0.01 }); s.put('total', [-x - 0.12, 0, 0], 2.6, [0, -1.5708, 0.04])
    },
    tower(k, x, y, z) { // containers on end, and a crane on top
      const cols = [0x8a3a22, 0x2f5560, 0x8a6a24], n = 3, h = y * 2 / n
      k.repeat(n, (i) => k.group({ at: [0, -y + (i + 0.5) * h, 0], rot: [0, i * 0.05, 0] }, () => { k.paint(shade(cols[i], 0.8), metal).box(x * 1.94, h * 0.97, z * 1.94, { cut: 0.03 }); sides(k, x, z, (w, d) => { k.paint(cols[i], metal).repeat(6, (j) => k.box(w * 0.19, h * 0.86, 0.09, { at: [(j - 2.5) * w * 0.32, 0, d - 0.03], cut: 0.02 })); k.paint(shade(cols[i], 0.6), metal); for (const a of [-1, 1]) k.box(w * 2, 0.18, 0.14, { at: [0, a * (h / 2 - 0.1), d - 0.04], cut: 0.02 }) }) }))
      deck(k, x * 1.35, y, STEEL, metal); k.paint(0x9c7026, metal).box(0.5, 4.2, 0.5, { at: [0, y + 2.1, 0], cut: 0.04 }).box(0.4, 0.4, 7, { at: [0, y + 4.1, 1.6], cut: 0.04 }).paint(DARK, metal).tube([[0, y + 5.2, 0], [0, y + 4.3, 5]], 0.03, 4).tube([[0, y + 5.2, 0], [0, y + 4.3, -1.8]], 0.03, 4).tube([[0, y + 3.9, 4.8], [0, y + 1.6, 4.8]], 0.03, 4).box(0.5, 5.2 - 4, 0.5, { at: [0, y + 4.7, 0], cut: 0.04 }).box(0.5, 0.5, 0.5, { at: [0, y + 1.4, 4.8], cut: 0.05 }).paint(0xff4a30, { glow: 1.5 }).ball(0.1, 0.1, 0.1, { at: [0, y + 5.4, 0], detail: 0 })
    },
    wall(k, x, y, z, _s, t) { // concrete road blocks
      const n = Math.max(2, Math.round(x / 1.1)), w = x * 2 / n; k.repeat(n, (i) => { k.paint(shade(0x8c877a, 0.9 + ((t + i * 0.3) % 1) * 0.2), rock).box(w - 0.06, y * 0.8, z * 2.2, { at: [-x + (i + 0.5) * w, -y * 0.6, 0], cut: 0.05 }).box(w - 0.06, y * 1.25, z * 1.3, { at: [-x + (i + 0.5) * w, y * 0.38, 0], cut: 0.05, top: [1, 0.75] }); k.paint(i % 2 ? 0x9c7026 : 0x8a3a22, metal).box(w * 0.7, 0.24, 0.04, { at: [-x + (i + 0.5) * w, y * 0.45, z * 0.62], cut: 0 }); k.paint(DARK, metal).tube([[-x + (i + 0.35) * w, y, 0], [-x + (i + 0.35) * w, y + 0.18, 0], [-x + (i + 0.65) * w, y + 0.18, 0], [-x + (i + 0.65) * w, y, 0]], 0.03, 4) })
    },
  },
  /** People who never unpack: canvas over poles. */
  canvas: {
    hut(k, x, y, z, _s, t) {
      const c = [0x8a7c5c, 0x6a4a34, 0x5a6450, 0x7a3a2c][Math.floor(t * 4) % 4], e = shade(c, 0.62), flap = (i: number) => k.paint(i % 2 ? c : e, cloth)
      k.paint(shade(c, 0.7), cloth).box(x * 1.9, y * 1.96, z * 1.9, { cut: 0.05 })
      sides(k, x, z, (w, d) => { const n = Math.round(w * 2 / 0.8), W = w * 2 / n; k.repeat(n, (i) => { flap(i); k.plate([[-W * 0.54, -y], [W * 0.54, -y], [W * 0.5, y], [-W * 0.5, y]], 0.07, { at: [-w + (i + 0.5) * W, 0, d - 0.05], bend: (q) => { q.z += Math.sin(q.x * 7 + i) * 0.05 * (1 - q.y / y) } }) }) })
      const H = Math.min(x, z) * 1.05, rim = 0.5, n = 16, P = (i: number): V => { const a = (i / n) * 6.2832 + 0.19635, m = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return [Math.cos(a) * m * (x + rim), 0, Math.sin(a) * m * (z + rim)] }
      for (let i = 0; i < n; i++) { const a = P(i), b = P(i + 1); flap(i); k.strip([0, 0.3, 0.62, 1].map((q) => { const at = (p: V) => ({ x: p[0] * (1 - q), y: y - 0.12 + H * (q * 0.72 + q * q * 0.28), z: p[2] * (1 - q) }); return [at(a), at(b)].map((o) => v3(o.x, o.y, o.z)) }), v3(0, y - 3, 0), [1]); k.plate([[-0.38, 0], [0.38, 0], [0.24, -0.5], [0, -0.62], [-0.24, -0.5]], 0.04, { at: [(a[0] + b[0]) / 2, y - 0.1, (a[2] + b[2]) / 2], rot: [0, Math.atan2(a[0] + b[0], a[2] + b[2]), 0] }) }
      k.paint(LOG, bark).cyl(0.11, 0.13, H + 1.4, 7, { at: [0, y + H * 0.5 + 0.5, 0] }).paint(0x7a3a2c, cloth).plate([[0, 0], [1.3, 0.14], [0.9, 0.34], [1.4, 0.6], [0, 0.66]], 0.04, { at: [0.08, y + H + 0.5, 0], rot: [0, 0.5, 0] })
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.paint(PALE).tube([[a * (x + 0.4), y - 0.1, b * (z + 0.4)], [a * (x + 1.7), -y, b * (z + 1.5)]], 0.025, 4).paint(LOG, bark).cyl(0.05, 0.07, 0.6, 6, { at: [a * (x + 1.7), -y + 0.15, b * (z + 1.5)], rot: [b * 0.3, 0, -a * 0.3] })
      k.paint(0x15110f).plate([[-0.75, -y], [0.75, -y], [0.1, y * 0.55]], 0.03, { at: [-x * 0.35, 0, z + 0.06] }).paint(0xffb050, { glow: 1.2 }).ball(0.13, 0.17, 0.13, { at: [-x * 0.35, y * 0.75, z + 0.2], detail: 1 }).paint(0x6a3a30, cloth).box(1.6, 0.05, 2, { at: [-x * 0.35, -y + 0.36, z + 1], cut: 0 })
    },
    tower(k, x, y, z) { // lashed poles round a core of bundles
      k.repeat(6, (i) => k.paint([CANVAS, 0x6a4a34, 0x5a6450][i % 3], cloth).box(x * 1.8, y / 3 - 0.04, z * 1.8, { at: [0, -y + (i + 0.5) * y / 3, 0], rot: [0, (k.r() - 0.5) * 0.06, 0], cut: 0.2 }).paint(PALE).box(x * 1.84, 0.06, z * 1.84, { at: [0, -y + (i + 0.5) * y / 3, 0], cut: 0.02 }))
      k.paint(LOG, bark); for (const a of [-1, 1]) for (const b of [-1, 1]) k.tube([[a * (x + 0.2), -y, b * (z + 0.2)], [a * x * 0.95, y, b * z * 0.95], [a * x * 0.8, y + 3, b * z * 0.8]], 0.11, 6); sides(k, x, z, (w, d, s) => { for (let i = 0; i < 3; i++) k.tube([[-w, -y + 0.5 + i * y * 0.6, d + 0.1], [w, -y + 0.5 + (i + 1) * y * 0.6 - 0.3, d + 0.08]], 0.07, 5); if (!s) for (let i = 0; i < y * 2.7; i++) k.cyl(0.05, 0.05, 0.9, 5, { at: [0, -y + 0.4 + i * 0.7, d + 0.28], rot: [0, 0, 1.5708] }) })
      deck(k, x * 1.25, y, WOOD, wood); k.paint(0x7a3a2c, cloth).lathe([[x * 1.9, 0], [x * 1.2, 0.5], [0.06, 2]], 4, { at: [0, y + 2.3, 0], rot: [0, 0.7854, 0] })
    },
    wall(k, x, y, z) { // sandbags
      const rows = Math.round(y * 2 / 0.27), n = Math.round(x * 2 / 0.62); for (let j = 0; j < rows; j++) for (let i = 0; i < n + (j % 2 ? 0 : 1); i++) for (const b of Kit.far ? [0] : [-1, 1]) k.paint(shade(0x8a7650, 0.8 + k.r() * 0.35), cloth).ball(0.37, 0.17, Kit.far ? z : z * 0.62, { at: [Math.max(-x + 0.3, Math.min(x - 0.3, -x + (i + (j % 2 ? 0.5 : 0)) * (x * 2 / n))), -y + 0.14 + j * 0.265, b * z * 0.45], rot: [0, (k.r() - 0.5) * 0.3, 0], detail: 1, rough: 0.05 })
    },
  },
  /** Mud and lime, thick walls and round roofs. */
  adobe: {
    hut(k, x, y, z) {
      k.paint(MUD, plaster).box(x * 2.04, y * 2, z * 2.04, { cut: 0.28, top: [0.94, 0.94] }); k.paint(shade(MUD, 0.8), plaster).box(x * 2.08, 0.6, z * 2.08, { at: [0, -y + 0.2, 0], cut: 0.12 }).paint(LIME, plaster)
      sides(k, x, z, (w, d, s) => { k.paint(shade(MUD, 1.06), plaster).box(w * 1.94, 0.6, 0.35, { at: [0, y + 0.1, d * 0.94 - 0.14], cut: 0.12 }); k.paint(LOG, bark).repeat(Math.round(w * 1.3), (i) => k.cyl(0.1, 0.1, 0.9, 7, { at: [-w * 0.85 + i * (w * 1.7) / (Math.round(w * 1.3) - 1), y * 0.66, d + 0.12], rot: [1.5708, 0, 0] })); if (s) { k.paint(0x1c1412).box(0.55, 0.75, 0.08, { at: [0, 0.1, d * 0.99], cut: 0 }).paint(LIME, plaster).box(0.9, 0.16, 0.2, { at: [0, -0.36, d], cut: 0.03 }) } })
      const r = Math.min(x, z) * 0.82; k.paint(LIME, plaster).lathe([[r * 1.04, 0], [r * 1.04, 0.35], [r, 0.45], [r * 0.94, r * 0.4 + 0.3], [r * 0.74, r * 0.68 + 0.3], [r * 0.4, r * 0.88 + 0.3], [0.02, r * 0.95 + 0.3]], 18, { at: [0, y - 0.05, 0] }).paint(0x3a6a72, { rough: 0.4 }).ball(0.3, 0.36, 0.3, { at: [0, y + r * 0.95 + 0.5, 0], detail: 1 })
      k.paint(0x3a6a72, { rough: 0.6 }).box(1.9, 2.75, 0.14, { at: [-x * 0.35, -y + 1.4, z * 0.99], cut: 0.05 }); door(k, -x * 0.35, y, z + 0.06, 0x3a5a52); k.paint(0x1c1412).box(0.8, 0.9, 0.08, { at: [x * 0.45, 0.15, z * 0.99], cut: 0 }).paint(LOG, wood).repeat(4, (i) => k.box(0.06, 0.95, 0.08, { at: [x * 0.45 - 0.3 + i * 0.2, 0.15, z + 0.02], cut: 0.01 }))
      for (const [X, h] of [[x * 0.15, 0.5], [x * 0.3, 0.36], [x * 0.85, 0.62]]) k.paint(shade(BRICK, 1.05), { rough: 0.8 }).lathe([[h * 0.35, 0], [h * 0.62, h * 0.45], [h * 0.5, h * 1.05], [h * 0.28, h * 1.25], [h * 0.38, h * 1.4], [h * 0.3, h * 1.4]], 12, { at: [X, -y + 0.34, z + 0.55] })
    },
    tower(k, x, y, z) { // a dovecote, without doves
      k.paint(MUD, plaster).box(x * 2.06, y * 2, z * 2.06, { cut: 0.3, top: [0.88, 0.88] }).paint(shade(MUD, 0.8), plaster).box(x * 2.2, 0.8, z * 2.2, { at: [0, -y + 0.25, 0], cut: 0.15 })
      sides(k, x, z, (w, d, s) => { for (let j = 0; j < 5; j++) for (let i = -1; i <= 1; i++) if (!(s === 0 && j < 2)) k.paint(0x1c1412).box(0.34, 0.5, 0.08, { at: [i * w * 0.52, -y * 0.3 + j * y * 0.24, d * (1 - 0.06 * (0.35 + j * 0.12)) + 0.01], rot: [-0.02, 0, 0], cut: 0 }); k.paint(LOG, bark); for (const q of [-0.5, 0.62]) for (const i of [-0.7, 0, 0.7]) k.cyl(0.1, 0.1, 1.1, 7, { at: [i * w, y * q, d * 0.96 + 0.1], rot: [1.5708, 0, 0] }); k.paint(LIME, plaster).box(w * 1.9, 0.7, 0.3, { at: [0, y + 0.25, d * 0.9 - 0.1], cut: 0.1 }) })
      const r = x * 0.78; k.paint(LIME, plaster).lathe([[r, 0], [r, 0.9], [r * 0.9, 1.4], [r * 0.5, 1.9], [0.02, 2.1]], 16, { at: [0, y, 0] }).paint(0x3a6a72, { rough: 0.4 }).lathe([[0.2, 0], [0.26, 0.3], [0.02, 1.2]], 8, { at: [0, y + 2.05, 0] })
    },
    wall(k, x, y, z, _s, t) { const n = 4; k.repeat(n, (i) => k.paint(shade(MUD, 0.95 + ((t + i * 0.4) % 1) * 0.12), plaster).box(x * 2 / n + 0.08, y * 2 * (0.9 + ((t * 5 + i * 0.43) % 1) * 0.16), z * 2, { at: [-x + (i + 0.5) * x * 2 / n, -y * 0.03, 0], cut: 0.14, top: [0.98, 0.8] })); k.paint(LIME, plaster).box(x * 1.9, 0.26, z * 2.08, { at: [0, -y + 0.3, 0], cut: 0.06 }); k.paint(0x1c1412).repeat(Math.round(x), (i) => k.box(0.22, 0.34, z * 1.9, { at: [-x + 0.9 + i * 1.7, y * 0.3, 0], cut: 0 })) },
  },
}
