import { PANELS } from '../world/layouts'
import type { Build } from './camp'
import { Kit } from './kit'
import type { Sign, Signs } from './signs'

/**
 * What a plain solid box in `world/places.ts` really is. The box stays what stops a bullet; this decides what is built inside it.
 * `art` is a name and its options, split by colons ('wall:in+:win2'). Without one, the shape and the colour of the box decide.
 */
const DARK = 0x2a2a2c, STEEL = 0x686a68, RUST = 0x6d3820, WOOD = 0x664a32, PALE = 0xa09274, STONE = 0x7d7466, CREAM = 0xb3a684, BRASS = 0x9c7026, RED = 0x752a1e, GLASS = 0x1b2528
const metal = { metal: 0.2, rough: 0.55 } as const, wood = { skin: 'wood', rough: 0.85 } as const, rock = { skin: 'rock', rough: 0.9 } as const, cloth = { skin: 'cloth', rough: 0.85 } as const, plaster = { skin: 'plaster', rough: 0.9 } as const, china = { rough: 0.3 } as const
type V = [number, number, number]
const shade = (c: number, k: number) => [16, 8, 0].reduce((o, s) => o | (Math.min(255, Math.round(((c >> s) & 255) * k)) << s), 0)
/** How a wall of this colour was made. */
const skinOf = (t: number) => (t === 11 ? 'brick' : t === 2 ? 'wood' : t === 1 || t === 8 ? 'plaster' : t === 4 || t === 7 ? 'paint' : 'board') as 'brick' | 'wood' | 'plaster' | 'paint' | 'board'

/** A window in a wall that faces +z, or the inside of one: a frame, old glass, a sill. */
function pane(k: Kit, at: V, w: number, h: number, trim: number, inside: boolean, turn = 0) {
  k.group({ at, rot: [0, turn, 0] }, () => {
    k.paint(inside ? 0x9fb4bc : GLASS, inside ? { glow: 0.35, rough: 0.3 } : { rough: 0.15 }).box(w, h, 0.03, { at: [0, 0, 0.01], cut: 0 }).paint(trim, wood)
    for (const s of [-1, 1]) k.box(0.1, h + 0.22, 0.09, { at: [s * (w / 2 + 0.04), 0, 0.045], cut: 0.015 }).box(w + 0.2, 0.1, 0.09, { at: [0, s * (h / 2 + 0.04), 0.045], cut: 0.015 })
    if (Kit.far) return
    k.box(0.045, h, 0.05, { at: [0, 0, 0.035], cut: 0.01 }).box(w, 0.045, 0.05, { at: [0, h * 0.1, 0.035], cut: 0.01 }).box(w + 0.42, 0.06, 0.2, { at: [0, -h / 2 - 0.1, 0.1], cut: 0.015 })
    if (inside) { for (const s of [-1, 1]) k.paint(0x8f3f30, cloth).plate([[-0.2, -h * 0.62], [0.2, -h * 0.56], [0.14, h * 0.5], [-0.2, h * 0.5]], 0.05, { at: [s * (w / 2 - 0.08), 0, 0.12], rot: [0, 0, s * 0.02], bend: (q) => { q.z += Math.sin(q.x * 26) * 0.025 } }); k.paint(BRASS, metal).tube([[-w / 2 - 0.25, h / 2 + 0.02, 0.13], [w / 2 + 0.25, h / 2 + 0.02, 0.13]], 0.018, 5); return }
    k.paint(0xb06a30, { glow: 0.25 }).box(w * 0.42, h * 0.36, 0.006, { at: [w * 0.25, -h * 0.24, 0.028], cut: 0 }) // somebody left a light on
    for (const s of [-1, 1]) { const hang = k.r() < 0.3 ? s * 0.13 : 0; k.group({ at: [s * (w / 2 + 0.36), -Math.abs(hang) * 0.4, 0.04], rot: [0, 0, hang] }, () => { k.paint(shade(trim, 0.72), wood).box(0.46, h + 0.14, 0.05, { cut: 0.012 }).paint(shade(trim, 0.58), wood).repeat(7, (i) => k.box(0.36, 0.05, 0.03, { at: [0, -h / 2 + 0.12 + (i * (h - 0.2)) / 6, 0.035], rot: [0.5, 0, 0], cut: 0 })) }) }
  })
}
/** Steel sheets in waves, each a little out of line. */
function sheets(k: Kit, w: number, h: number, c: number, at: V, rot: V) {
  const n = Math.max(1, Math.round(w / 0.85)), W = w / n
  k.group({ at, rot }, () => k.repeat(n, (i) => { const X = -w / 2 + (i + 0.5) * W, q = k.r(); k.paint(q < 0.2 ? RUST : q < 0.32 ? STEEL : shade(c, 0.85 + q * 0.3), metal).box(W * 1.05, h * (0.97 + k.r() * 0.05), 0.04, { at: [X, 0, (i % 2) * 0.018], rot: [0, 0, (k.r() - 0.5) * 0.015], cut: 0.01 }); if (!Kit.far) k.repeat(3, (j) => k.box(0.07, h * 0.98, 0.05, { at: [X + (j - 1) * W * 0.3, 0, 0.03], cut: 0.018 })) }))
}

type Part = (k: Kit, x: number, y: number, z: number, s: Signs, c: number, o: string[], t: number) => void
const has = (o: string[], n: string) => o.includes(n), num = (o: string[], n: string, or = 0) => +(o.find((v) => v.startsWith(n))?.slice(n.length) ?? or)
/** A box whose long side runs along x, whichever way it lies. */
const along = (k: Kit, x: number, z: number, make: (l: number, d: number, turned: boolean) => void) => { if (z > x) k.group({ rot: [0, 1.5708, 0] }, () => make(z, x, true)); else make(x, z, false) }

const PARTS: Record<string, Part> = {
  none() { /* part of something bigger beside it */ },
  /** in+ or in-: which side is the room. win: how many windows. */
  wall(k, x, y, z, _s, c, o, t) {
    along(k, x, z, (l, d) => {
      const skin = skinOf(t), room = has(o, 'in+') ? 1 : has(o, 'in-') ? -1 : 0, trim = t === 8 || t === 1 ? 0x5c6a5e : 0xaaa088, n = num(o, 'win'), up = has(o, 'up'), front = d + 0.005
      k.paint(c, skin === 'paint' ? metal : { skin, rough: 0.88 }).box(l * 2, y * 2, d * 2 - 0.02, { cut: 0.01 })
      const wide = Math.min(1.25, (l * 2) / (n + 0.6) - 1), high = Math.min(1.15, y * 0.75)
      for (const f of room ? [-room, room] : [-1, 1]) k.group({ rot: [0, f > 0 ? 0 : 3.1416, 0] }, () => {
        if (f === room) { // plaster above, boards below, a rail between, a skirting along the floor
          k.paint(has(o, 'blue') ? 0xa9b0a4 : shade(CREAM, 1.1), plaster).box(l * 2 - 0.04, y * 2 - 0.02, 0.03, { at: [0, 0, d], cut: 0 })
          if (!Kit.far && up) k.paint(0xa8a08a, wood).box(l * 2, 0.1, 0.07, { at: [0, y - 0.07, d + 0.03], cut: 0.02 })
          else if (!Kit.far) { const m = Math.round(l * 2 / 0.9); k.paint(has(o, 'blue') ? 0x6f8c94 : 0x857e66, wood).repeat(m, (i) => k.box((l * 2) / m - 0.012, 1.0, 0.035, { at: [-l + (i + 0.5) * ((l * 2) / m), -y + 0.56, d + 0.025], cut: 0.008 })).paint(0xa8a08a, wood).box(l * 2, 0.08, 0.08, { at: [0, -y + 1.08, d + 0.035], cut: 0.02 }).box(l * 2, 0.16, 0.06, { at: [0, -y + 0.16, d + 0.04], cut: 0.015 }).box(l * 2, 0.1, 0.07, { at: [0, y - 0.07, d + 0.03], cut: 0.02 }) }
        } else {
          if (skin === 'paint') sheets(k, l * 2, y * 2 - 0.1, c, [0, 0, d], [0, 0, 0])
          if (!up) k.paint(STONE, rock).box(l * 2 + 0.06, 0.42, 0.1, { at: [0, -y + 0.2, d + 0.02], cut: 0.03 })
          if (!Kit.far) { k.paint(trim, wood); for (const a of [-1, 1]) k.box(0.17, y * 2, 0.07, { at: [a * (l - 0.07), 0, d + 0.02], cut: 0.015 }); k.box(l * 2, 0.16, 0.07, { at: [0, y - 0.08, d + 0.02], cut: 0.015 }); if (k.r() < 0.6) k.paint(shade(c, 0.7), wood).box(0.7 + k.r() * 0.5, 0.2, 0.04, { at: [(k.r() - 0.5) * l, -y * 0.5, d + 0.03], rot: [0, 0, (k.r() - 0.5) * 0.2], cut: 0.01 }) }
        }
        for (let i = 0; i < n; i++) pane(k, [(-l + ((i + 0.5) * l * 2) / n) * (f > 0 ? 1 : -1), 0.1, front + (f === room ? 0.01 : 0)], wide, high, trim, f === room)
      })
    })
  },
  /** A wall up to the chest, with a top that has been leaned on. */
  low(k, x, y, z, _s, c, _o, t) {
    along(k, x, z, (l, d) => {
      k.paint(c, { skin: t === 11 ? 'brick' : t === 2 ? 'wood' : 'plaster', rough: 0.9 }).box(l * 2 - 0.02, y * 2 - 0.1, d * 1.8, { at: [0, -0.05, 0], cut: 0.015 }).paint(shade(STONE, 1.15), rock); const n = Math.max(1, Math.round(l * 1.5))
      k.repeat(n, (i) => k.box((l * 2) / n - 0.02, 0.12, d * 2 + 0.1, { at: [-l + ((i + 0.5) * l * 2) / n, y - 0.05 - k.r() * 0.02, 0], rot: [0, 0, (k.r() - 0.5) * 0.02], cut: 0.03 })).box(l * 2, 0.24, d * 2 + 0.08, { at: [0, -y + 0.14, 0], cut: 0.04 })
      for (const a of [-1, 1]) k.box(0.34, y * 2 + 0.1, d * 2 + 0.12, { at: [a * (l - 0.15), 0.02, 0], cut: 0.04 })
    })
  },
  /** White pickets, most of them still there, and the hedge behind. */
  fence(k, x, y, z) {
    along(k, x, z, (l, d, turned) => {
      k.paint(0xa49d8a, wood).box(l * 2, 0.08, 0.05, { at: [0, y * 0.45, 0], cut: 0.01 }).box(l * 2, 0.08, 0.05, { at: [0, -y * 0.45, 0], cut: 0.01 }); for (const a of [-1, 0, 1]) k.box(0.13, y * 2 + 0.16, 0.13, { at: [a * (l - 0.07), 0.05, 0], cut: 0.03 })
      const n = Math.round(l * 2 / (Kit.far ? 0.5 : 0.24)); k.repeat(n, (i) => { const q = k.r(); if (q < 0.07) return; const h = y * 2 * (0.9 + q * 0.08); k.plate([[-0.055, -h / 2], [0.055, -h / 2], [0.055, h / 2 - 0.08], [0, h / 2], [-0.055, h / 2 - 0.08]], 0.028, { at: [-l + 0.12 + (i * (l * 2 - 0.24)) / (n - 1), 0, 0.045], rot: [0, 0, q > 0.93 ? 0.22 : (q - 0.5) * 0.04] }) })
      const m = Math.round(l * (Kit.far ? 3 : 7)), s = turned ? 1 : -1; k.repeat(m, (i) => { const q = k.r(), e = k.r(); if (q < 0.1) return; const g = Kit.far ? 0.34 : 0.2 + q * 0.14; k.paint([0x333f24, 0x3e4b29, 0x4c5530, 0x5a5632][Math.floor(e * 4)], { skin: 'leaf', rough: 0.95 }).ball(g * 1.3, g, g, { at: [-l + 0.2 + (i * (l * 2 - 0.4)) / Math.max(1, m - 1), -y * 0.75 + e * y * 1.35, (-0.3 - q * 0.16) * s], detail: 1, rough: 0.34, rot: [q * 6, e * 6, 0], soft: false }); if (!Kit.far) for (let j = 0; j < 7; j++) { const a = j * 0.9 + q * 6; k.blade(0.045, g * (0.9 + k.r() * 0.5), 0.1, { at: [-l + 0.2 + (i * (l * 2 - 0.4)) / Math.max(1, m - 1) + Math.sin(a) * g * 0.6, -y * 0.75 + e * y * 1.35 + g * 0.3, (-0.3 - q * 0.16) * s + Math.cos(a) * g * 0.6], rot: [Math.cos(a) * 0.9, a, -Math.sin(a) * 0.9] }) } })
    })
  },
  /** Boards on joists. */
  floor(k, x, y, z, _s, c, o) {
    k.paint(shade(STONE, 0.9), rock).box(x * 2 + 0.12, y * 2, z * 2 + 0.12, { at: [0, -0.02, 0], cut: 0.03 }); if (Kit.far) { k.paint(c, wood).box(x * 2, 0.03, z * 2, { at: [0, y, 0] }); return }
    if (has(o, 'tiles')) { const n = Math.round(x * 2 / 0.8), m = Math.round(z * 2 / 0.8), a = (x * 2) / n, b = (z * 2) / m; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) k.paint((i + j) % 2 ? 0x8d8670 : 0x3c4a50, { rough: 0.4 }).box(a - 0.012, 0.03, b - 0.012, { at: [-x + (i + 0.5) * a, y + k.r() * 0.004, -z + (j + 0.5) * b], cut: 0 }); return }
    const n = Math.round(z * 2 / 0.3), b = (z * 2) / n; k.repeat(n, (i) => { const cut = (k.r() - 0.5) * x; for (const [u, v] of [[-x, cut], [cut, x]]) k.paint(shade(0x8f6b48, 0.85 + k.r() * 0.35), wood).box(v - u - 0.012, 0.03, b - 0.014, { at: [(u + v) / 2, y + k.r() * 0.006, -z + (i + 0.5) * b], cut: 0 }) })
  },
  /** Flat, patched with sheets on top and boarded below. */
  roof(k, x, y, z, _s, c, o) {
    k.paint(shade(WOOD, 1.25), wood).box(x * 2, y * 2, z * 2, { cut: 0.02 }); if (!has(o, 'bare')) sheets(k, x * 2, z * 2 + 0.2, c, [0, y + 0.03, 0], [-1.5708, 0, 0])
    if (Kit.far) return
    k.paint(0x6a5038, wood).repeat(Math.round(x * 1.1), (i) => k.box(0.14, 0.16, z * 2 - 0.5, { at: [-x + 0.5 + i * ((x * 2 - 1) / Math.max(1, Math.round(x * 1.1) - 1)), -y - 0.07, 0], cut: 0.02 })); for (const a of [-1, 1]) k.paint(shade(c, 0.8), wood).box(x * 2 + 0.1, 0.24, 0.07, { at: [0, -0.02, a * (z + 0.03)], cut: 0.015 }).box(0.07, 0.24, z * 2, { at: [a * (x + 0.03), -0.02, 0], cut: 0.015 })
    k.paint(STEEL, metal).tube([[-x - 0.05, -0.05, -z - 0.13], [x + 0.05, -0.1, -z - 0.13]], 0.065, 6).tube([[x - 0.2, -0.1, -z - 0.13], [x - 0.2, -0.5, -z - 0.02], [x - 0.2, -2.9, -z + 0.1]], 0.045, 6)
  },
  /** One length of an old street. */
  road(k, x, y, z, _s, _c, o) {
    k.paint(0x4c4a47, { skin: 'plaster', rough: 0.95 }).box(x * 2, y * 2, z * 2 + 0.05, { cut: 0 }); if (Kit.far) return
    k.paint(0x9a917a, { rough: 0.9 }); if (!has(o, 'odd')) k.box(0.13, 0.012, z * 1.1, { at: [0, y + 0.004, 0], cut: 0 })
    for (const a of [-1, 1]) k.paint(shade(STONE, 1.1), rock).repeat(3, (i) => k.box(0.22, y * 2 + 0.16, (z * 2) / 3 - 0.03, { at: [a * (x + 0.06), 0.03 - k.r() * 0.02, -z + ((i + 0.5) * z * 2) / 3], rot: [0, (k.r() - 0.5) * 0.03, 0], cut: 0.035 }))
    k.paint(0x35332f, rock).plate([[-0.5, -0.3], [0.2, -0.45], [0.6, 0], [0.3, 0.4], [-0.4, 0.3]], 0.014, { at: [(k.r() - 0.5) * x * 1.2, y + 0.004, (k.r() - 0.5) * z], rot: [-1.5708, 0, k.r() * 6], cut: 0 })
  },
  /** A street lamp. The post is the solid part. */
  lamp(k, _x, y) {
    k.paint(DARK, metal).lathe([[0.2, -y], [0.22, -y + 0.1], [0.13, -y + 0.5], [0.09, -y + 0.6], [0.07, y * 0.6], [0.06, y]], 9).tube([[0, y - 0.1, 0], [0, y + 0.22, -0.1], [0, y + 0.25, -0.5], [0, y + 0.08, -0.75]], 0.04, 6).paint(0x4d5a52, metal).lathe([[0.1, 0.2], [0.13, 0.14], [0.34, -0.06], [0.3, -0.06], [0.001, 0.08]], 10, { at: [0, y - 0.02, -0.8] }).paint(0xffd58a, { glow: 1.2 }).ball(0.13, 0.12, 0.13, { at: [0, y - 0.06, -0.8], detail: 1 })
    k.paint(PALE).box(0.34, 0.44, 0.02, { at: [0, 0.1, -0.1], rot: [0, 0, 0.04], cut: 0.004 })
  },
  /** A family car that went nowhere. */
  car(k, x, y, z, _s, c) {
    k.paint(c, metal).loft([[-y + 0.3, x * 0.86, z * 0.96], [-y + 0.42, x * 0.98, z], [-y + 0.72, x, z * 0.99], [-y + 0.9, x * 0.94, z * 0.95]], 20, { square: 5 }).loft([[-y + 0.88, x * 0.88, z * 0.56, 0, 0.14], [-y + 1.12, x * 0.84, z * 0.5, 0, 0.16], [-y + 1.42, x * 0.72, z * 0.38, 0, 0.18], [-y + 1.47, x * 0.6, z * 0.3, 0, 0.18]], 18, { square: 5 })
    k.paint(GLASS, { rough: 0.12 }); for (const a of [-1, 1]) k.box(0.02, 0.34, z * 0.34, { at: [a * x * 0.835, -y + 1.17, 0.14 - z * 0.2], rot: [0, 0, a * 0.3], cut: 0 }).box(0.02, 0.34, z * 0.34, { at: [a * x * 0.835, -y + 1.17, 0.14 + z * 0.2], rot: [0, 0, a * 0.3], cut: 0 }).box(x * 1.3, 0.38, 0.02, { at: [0, -y + 1.19, 0.16 + a * z * 0.49], rot: [-a * 0.55, 0, 0], cut: 0 })
    k.paint(0x8c8a80, metal); for (const a of [-1, 1]) k.box(x * 2.0, 0.13, 0.12, { at: [0, -y + 0.4, a * z * 1.0], cut: 0.04 }); k.box(x * 1.1, 0.18, 0.05, { at: [0, -y + 0.64, -z * 0.985], cut: 0.01 })
    for (const a of [-1, 1]) { k.paint(0xb9ad8c, { rough: 0.25 }).cyl(0.11, 0.11, 0.06, 10, { at: [a * x * 0.74, -y + 0.66, -z * 0.98], rot: [1.571, 0, 0] }).paint(0x7a1f16).box(0.2, 0.12, 0.05, { at: [a * x * 0.74, -y + 0.66, z * 0.98], cut: 0.01 }); for (const b of [-0.6, 0.6]) k.paint(0x1d1b1c, { rough: 0.95 }).cyl(0.34, 0.34, 0.22, 14, { at: [a * x * 0.88, -y + 0.3, b * z], rot: [0, 0, 1.571] }).paint(0x85827a, metal).cyl(0.17, 0.15, 0.03, 10, { at: [a * (x * 0.88 + 0.12), -y + 0.3, b * z], rot: [0, 0, a * 1.571] }).paint(0x141214).cyl(0.4, 0.4, 0.1, 14, { at: [a * x * 0.9, -y + 0.36, b * z], rot: [0, 0, 1.571] }) }
  },
  letters(k, x, y, z) { k.paint(RED, metal).box(x * 1.9, y * 1.7, z * 1.9, { at: [0, 0, 0], cut: 0.05 }).lathe([[x * 1.05, 0], [x * 1.1, 0.06], [0.05, 0.2]], 12, { at: [0, y * 0.84, 0] }).paint(DARK, metal).box(x * 2.1, 0.12, z * 2.1, { at: [0, -y + 0.06, 0], cut: 0.03 }).box(x * 1.2, 0.05, 0.03, { at: [0, y * 0.5, -z * 0.97], cut: 0 }).paint(PALE).box(x * 0.9, 0.3, 0.02, { at: [0, y * 0.05, -z * 0.97], cut: 0.004 }) },
  /** Doors, drawers and a worn top. */
  counter(k, x, y, z, _s, c, o) {
    k.paint(DARK).box(x * 2 - 0.1, 0.14, z * 2 - 0.16, { at: [0, -y + 0.07, 0.03], cut: 0 }).paint(shade(c, 0.95), wood).box(x * 2, y * 2 - 0.14, z * 2 - 0.06, { at: [0, 0.05, 0.03], cut: 0.01 }); const n = Math.max(2, Math.round(x * 2 / 0.62)), w = (x * 2) / n
    k.repeat(n, (i) => { const X = -x + (i + 0.5) * w; k.paint(shade(c, 1.08 - k.r() * 0.16)).box(w - 0.04, y * 1.05, 0.035, { at: [X, -y * 0.22, -z + 0.03], rot: [0, k.r() < 0.12 ? 0.18 : 0, 0], cut: 0.01 }).box(w - 0.04, y * 0.42, 0.035, { at: [X, y * 0.62, -z + 0.03], cut: 0.01 }).paint(shade(c, 0.8)).box(w - 0.18, y * 0.8, 0.012, { at: [X, -y * 0.22, -z + 0.01], cut: 0 }).paint(BRASS, metal).ball(0.022, 0.022, 0.022, { at: [X + w * 0.34, y * 0.1, -z - 0.01], detail: 1 }).box(0.14, 0.02, 0.03, { at: [X, y * 0.62, -z], cut: 0.006 }) })
    if (has(o, 'sink')) { // under the window
      k.paint(0x9aa09c, { metal: 0.5, rough: 0.25 }).box(1.0, 0.03, 0.62, { at: [0.3, y + 0.095, -0.02], cut: 0.01 }).paint(0x3a3f40, metal).box(0.72, 0.02, 0.42, { at: [0.3, y + 0.11, -0.04], cut: 0 }).paint(0x9aa09c, { metal: 0.6, rough: 0.2 }).tube([[0.3, y + 0.1, 0.3], [0.3, y + 0.42, 0.3], [0.3, y + 0.46, 0.16], [0.3, y + 0.36, 0.06]], 0.022, 7)
      k.paint(0xb8b2a2, china).repeat(4, (i) => k.lathe([[0.001, 0], [0.13, 0.02], [0.14, 0.03]], 12, { at: [-0.75 + i * 0.07, y + 0.24, 0.08], rot: [0, 0, 1.35] })).paint(0x3d5f84, china).cyl(0.045, 0.045, 0.1, 9, { at: [1.35, y + 0.15, -0.1] }).cyl(0.045, 0.045, 0.1, 9, { at: [1.5, y + 0.15, 0.02] }).paint(0x7c5334, wood).box(0.5, 0.03, 0.32, { at: [2.2, y + 0.11, -0.05], rot: [0, 0.2, 0], cut: 0.008 }).paint(0xa8743c, cloth).ball(0.17, 0.09, 0.1, { at: [2.2, y + 0.19, -0.05], rot: [0, 0.3, 0], detail: 2 })
      k.paint(STEEL, metal).box(0.34, 0.22, 0.2, { at: [-2.2, y + 0.2, 0.05], cut: 0.05 }).paint(DARK).box(0.26, 0.012, 0.03, { at: [-2.2, y + 0.315, 0.02], cut: 0 }).box(0.26, 0.012, 0.03, { at: [-2.2, y + 0.315, 0.09], cut: 0 }).paint(0x3a2414, cloth).box(0.2, 0.08, 0.02, { at: [-2.2, y + 0.34, 0.02], cut: 0 }).paint(0x7a6a30, china).lathe([[0.1, 0], [0.11, 0.2], [0.07, 0.26], [0.08, 0.28]], 10, { at: [-2.9, y + 0.1, 0.1] }).paint(WOOD, wood).repeat(4, (i) => k.tube([[-2.9, y + 0.2, 0.1], [-2.98 + i * 0.05, y + 0.56, 0.06 + (i % 2) * 0.08]], 0.012, 4))
    }
  },
  top(k, x, y, z, _s, c) { k.paint(c, wood).box(x * 2 + 0.04, y * 2, z * 2 + 0.06, { cut: 0.015 }) },
  cupboard(k, x, y, z, _s, c) { k.paint(shade(c, 0.85), wood).box(x * 2, y * 2, z * 2 - 0.04, { at: [0, 0, 0.02], cut: 0.01 }); const n = Math.max(1, Math.round(x * 2 / 0.55)), w = (x * 2) / n; k.repeat(n, (i) => { const X = -x + (i + 0.5) * w; k.paint(shade(c, 1.05 - k.r() * 0.12)).box(w - 0.03, y * 2 - 0.05, 0.03, { at: [X, 0, -z + 0.01], cut: 0.01 }).paint(shade(c, 0.78)).box(w - 0.16, y * 2 - 0.2, 0.01, { at: [X, 0, -z - 0.008], cut: 0 }).paint(BRASS, metal).ball(0.02, 0.02, 0.02, { at: [X + w * (i % 2 ? -0.36 : 0.36), -y * 0.6, -z - 0.02], detail: 1 }) }) },
  stove(k, x, y, z) {
    k.paint(0xa8a292, china).box(x * 2, y * 2 - 0.08, z * 2 - 0.06, { at: [0, -0.02, 0.02], cut: 0.03 }).paint(DARK, metal).box(x * 2 - 0.02, 0.04, z * 2 - 0.02, { at: [0, y - 0.05, 0], cut: 0.01 }).box(x * 1.5, 0.5, 0.03, { at: [0, -y * 0.3, -z + 0.03], cut: 0.01 }).paint(0x1a1614, { rough: 0.15 }).box(x * 1.1, 0.28, 0.01, { at: [0, -y * 0.28, -z + 0.01], cut: 0 }).paint(0x9a9a92, { metal: 0.6, rough: 0.3 }).tube([[-x * 0.7, y * 0.3, -z + 0.03], [-x * 0.7, y * 0.3, -z - 0.04], [x * 0.7, y * 0.3, -z - 0.04], [x * 0.7, y * 0.3, -z + 0.03]], 0.016, 6)
    k.paint(DARK, metal).repeat(5, (i) => k.cyl(0.04, 0.035, 0.05, 9, { at: [(i - 2) * x * 0.36, y * 0.68, -z + 0.01], rot: [1.571, 0, 0] })).box(x * 2, 0.5, 0.06, { at: [0, y + 0.2, z - 0.04], cut: 0.015 }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.lathe([[0.1, 0], [0.13, 0.02], [0.1, 0.035]], 10, { at: [a * x * 0.5, y - 0.03, b * z * 0.42] })
    k.paint(0x4a6a70, china).lathe([[0.001, 0], [0.15, 0.01], [0.17, 0.08], [0.1, 0.2], [0.03, 0.22], [0.03, 0.25], [0.001, 0.26]], 12, { at: [-x * 0.5, y + 0.01, -z * 0.42] }).tube([[-x * 0.5 + 0.13, y + 0.09, -z * 0.42], [-x * 0.5 + 0.26, y + 0.2, -z * 0.42]], [0.03, 0.015], 6).paint(DARK, metal).tube([[-x * 0.5 - 0.1, y + 0.2, -z * 0.42], [-x * 0.5 - 0.06, y + 0.33, -z * 0.42], [-x * 0.5 + 0.06, y + 0.33, -z * 0.42], [-x * 0.5 + 0.1, y + 0.2, -z * 0.42]], 0.012, 5)
  },
  fridge(k, x, y, z) { // its door is towards +x
    k.paint(0xaaa48f, china).box(x * 2 - 0.08, y * 2 - 0.1, z * 2, { at: [-0.03, 0.04, 0], cut: 0.1 }).box(0.09, y * 1.28, z * 2 - 0.02, { at: [x - 0.03, -y * 0.24, 0], cut: 0.035 }).box(0.09, y * 0.56, z * 2 - 0.02, { at: [x - 0.03, y * 0.72, 0], cut: 0.035 }).paint(0x8c8a80, { metal: 0.6, rough: 0.3 }).tube([[x + 0.02, 0, -z * 0.7], [x + 0.07, 0.02, -z * 0.7], [x + 0.07, 0.34, -z * 0.7], [x + 0.02, 0.36, -z * 0.7]], 0.017, 6)
    k.paint(0xb3a684).box(0.01, 0.3, 0.22, { at: [x + 0.022, 0.05, z * 0.2], rot: [0.06, 0, 0], cut: 0 }).paint(0xa5823a).box(0.012, 0.16, 0.2, { at: [x + 0.022, -0.3, z * 0.35], rot: [-0.1, 0, 0], cut: 0 }).paint(RED).ball(0.02, 0.02, 0.02, { at: [x + 0.03, 0.17, z * 0.2], detail: 0 }).paint(DARK).box(x * 1.7, 0.08, z * 1.9, { at: [0, -y + 0.04, 0], cut: 0 })
  },
  /** Boards on brackets, and everything that ended up there. */
  shelf(k, x, y, z, _s, _c, o) {
    k.paint(WOOD, wood); for (const a of [-1, 1]) k.box(0.08, y * 2, z * 2, { at: [a * (x - 0.04), 0, 0], cut: 0.015 }); const n = Math.max(2, Math.round(y * 2 / 0.6)); k.box(x * 2, y * 2, 0.04, { at: [0, 0, z > 1 ? 0 : z - 0.02], cut: 0 })
    along(k, x, z, (l, d) => k.repeat(n, (i) => {
      const Y = -y + 0.12 + (i * (y * 2 - 0.2)) / n; k.paint(shade(WOOD, 0.9), wood).box(l * 2 - 0.06, 0.05, d * 2, { at: [0, Y, 0], cut: 0.01 }); if (Kit.far) { k.paint([0x6a3a2a, 0x8a7a4a, 0x3c5560][i % 3]).box(l * 1.7, 0.28, d * 1.4, { at: [0, Y + 0.17, 0] }); return }
      for (const f of d > 0.4 ? [-1, 1] : [0]) for (let X = -l + 0.2; X < l - 0.15;) { const q = k.r(), w = 0.1 + k.r() * 0.16, h = 0.14 + k.r() * 0.2, c = has(o, 'tools') ? [STEEL, RUST, DARK, 0x6a5a2a, 0x3f5248][Math.floor(k.r() * 5)] : [0x7c2f22, 0x8f7434, 0x38566a, 0x9a8e70, 0x4b5f3c, 0x84503c][Math.floor(k.r() * 6)], Z = f * (d - 0.16) + (k.r() - 0.5) * 0.05; if (q < 0.4) k.paint(c, has(o, 'tools') ? metal : {}).box(w, h, w, { at: [X + w / 2, Y + 0.03 + h / 2, Z], rot: [0, k.r() * 0.5, 0], cut: 0.01 }); else if (q < 0.82) k.paint(c, metal).cyl(w * 0.42, w * 0.42, h, 8, { at: [X + w / 2, Y + 0.03 + h / 2, Z] }); X += w + 0.03 + (q > 0.82 ? 0.12 : 0) }
    }))
  },
  /** Four legs and a top with things on it. */
  bench(k, x, y, z, _s, _c, o) { k.paint(WOOD, wood).box(x * 2, 0.1, z * 2, { at: [0, y - 0.05, 0], cut: 0.02 }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.1, y * 2 - 0.1, 0.1, { at: [a * (x - 0.1), -0.05, b * (z - 0.1)], cut: 0.015 }); k.paint(shade(WOOD, 0.7), wood).box(x * 2 - 0.2, 0.05, z * 2 - 0.2, { at: [0, -y * 0.5, 0], cut: 0.01 }); if (!has(o, 'bare')) k.paint(STEEL, metal).box(0.3, 0.22, 0.22, { at: [-x * 0.6, y + 0.11, 0], cut: 0.04 }).paint(RED, metal).box(0.5, 0.26, 0.26, { at: [x * 0.3, -y * 0.5 + 0.16, 0], cut: 0.03 }).paint(BRASS, metal).cyl(0.08, 0.08, 0.2, 9, { at: [-x * 0.2, -y * 0.5 + 0.13, 0.05] }) },
  /** A lattice girder along the longest side, painted once. */
  girder(k, x, y, z, _s, c) {
    const a = [x, y, z], long = a.indexOf(Math.max(...a)), L = a[long], [u, v] = [0, 1, 2].filter((i) => i !== long).map((i) => a[i]), rot: V = long === 1 ? [0, 0, 0] : long === 0 ? [0, 0, 1.5708] : [1.5708, 0, 0], U = long === 0 ? y : u, W = long === 2 ? y : v
    k.group({ rot }, () => {
      const g = Math.min(0.14, U * 0.5); k.paint(c, metal); for (const p of [-1, 1]) for (const q of [-1, 1]) k.box(g, L * 2, g, { at: [p * (U - g / 2), 0, q * (W - g / 2)], cut: 0.02 }); const n = Math.max(1, Math.round(L / Math.max(U, 0.3) / (Kit.far ? 2 : 1))), h = (L * 2) / n
      for (let i = 0; i < n; i++) for (const q of [-1, 1]) { const Y = -L + (i + 0.5) * h, s = i % 2 ? 1 : -1; k.box(Math.hypot(U * 2, h) - 0.05, 0.05, 0.04, { at: [0, Y, q * (W - 0.05)], rot: [0, 0, s * Math.atan2(h, U * 2)], cut: 0 }).box(0.04, 0.05, Math.hypot(W * 2, h) - 0.05, { at: [q * (U - 0.05), Y, 0], rot: [s * Math.atan2(h, W * 2), 0, 0], cut: 0 }) }
      for (const e of [-1, 1]) k.paint(DARK, metal).box(U * 2 + 0.08, 0.1, W * 2 + 0.08, { at: [0, e * (L - 0.05), 0], cut: 0.02 })
    })
  },
  pipe(k, x, y, z, _s, c) { const a = [x, y, z], L = Math.max(...a), i = a.indexOf(L), r = Math.min(...a.filter((_, j) => j !== i)), p = (s: number): V => [0, 1, 2].map((j) => (j === i ? s * L : 0)) as V; k.paint(c, metal).tube([p(-1), p(1)], r, 8) },
  post(k, x, y, z, _s, c) { k.paint(c, wood).box(x * 2, y * 2, z * 2, { cut: 0.02 }).paint(DARK, metal).box(x * 2 + 0.03, 0.1, z * 2 + 0.03, { at: [0, y * 0.8, 0], cut: 0.01 }) },
  /** An engine on a chain. */
  engine(k, x, y, z) { k.paint(0x54534e, metal).box(x * 1.3, y * 1.1, z * 1.7, { cut: 0.08 }).paint(RED, metal).box(x * 1.0, y * 0.35, z * 1.75, { at: [0, y * 0.68, 0], cut: 0.05 }).paint(DARK, metal); for (const a of [-1, 1]) k.repeat(4, (i) => k.cyl(0.11, 0.09, 0.34, 8, { at: [a * x * 0.68, y * 0.42, (i - 1.5) * z * 0.42], rot: [0, 0, a * 0.9] })).tube([[a * x * 0.8, y * 0.1, -z * 0.7], [a * x, -y * 0.3, -z * 0.4], [a * x * 0.95, -y * 0.6, z * 0.7]], 0.07, 7); k.paint(0x8a6a34, metal).lathe([[0.3, 0], [0.34, 0.04], [0.34, 0.12], [0.3, 0.16]], 14, { at: [0, -y * 0.1, -z * 0.86], rot: [-1.571, 0, 0] }).tube([[-x * 0.3, y * 0.9, -z * 0.5], [-x * 0.6, y * 1.1, 0], [-x * 0.2, y * 0.8, z * 0.6]], 0.04, 6).paint(STEEL, metal).cyl(0.16, 0.16, z * 1.4, 10, { at: [0, -y * 0.75, 0], rot: [1.571, 0, 0] }) },
  /** A steel cabinet with drawers. */
  cabinet(k, x, y, z, _s, c) { k.paint(c, metal).box(x * 1.94, y * 1.94, z * 1.94, { cut: 0.05 }); const n = Math.max(3, Math.round(y * 2 / 0.3)); k.repeat(n, (i) => k.paint(shade(c, 1.15 - k.r() * 0.3), metal).box(x * 1.75, (y * 1.8) / n - 0.03, 0.05, { at: [0, -y * 0.88 + ((i + 0.5) * y * 1.78) / n, -z * 0.98], cut: 0.012 }).paint(0x8c8a80, metal).box(x * 0.9, 0.03, 0.05, { at: [0, -y * 0.88 + ((i + 0.62) * y * 1.78) / n, -z - 0.02], cut: 0.008 })); k.paint(DARK, metal).box(x * 2, 0.07, z * 2, { at: [0, y - 0.03, 0], cut: 0.015 }).paint(0x6a5a2a, cloth).box(x, 0.1, z * 0.8, { at: [0.1, y + 0.04, 0], rot: [0, 0.4, 0], cut: 0.03 }) },
  /** Strips of cloth over a frame, sagging, torn at the edge. */
  awning(k, x, y, z, _s, c, o) { const n = Math.max(1, num(o, 'n', Math.round(x * 2 / 0.6))), w = (x * 2) / n; k.repeat(n, (i) => k.paint(i % 2 ? shade(CREAM, 0.9) : c, cloth).plate([[-w / 2, -z], [w / 2, -z], [w / 2, z + 0.05], [-w / 2, z + 0.05]], 0.03, { at: [-x + (i + 0.5) * w, 0, 0], rot: [1.5708, 0, 0], bend: (q) => { q.z += Math.cos((q.y / z) * 1.57) * 0.14 } }).plate([[-w / 2, 0.02], [w / 2, 0.02], [w * 0.46, -0.2 - k.r() * 0.14], [0, -0.3 + k.r() * 0.1], [-w * 0.46, -0.2]], 0.02, { at: [-x + (i + 0.5) * w, 0, -z], rot: [0.1, 0, 0] })); k.paint(0x4a3626, wood).tube([[-x, 0.03, -z], [x, 0.03, -z]], 0.04, 5).tube([[-x, 0.03, z], [x, 0.03, z]], 0.04, 5); void y },
  /** What is for sale. */
  goods(k, x, y, z, _s, c) { k.paint(WOOD, wood).box(x * 2, y * 1.0, z * 2, { at: [0, -y * 0.5, 0], cut: 0.015 }); if (Kit.far) { k.paint(c).box(x * 1.7, y, z * 1.7, { at: [0, y * 0.2, 0] }); return } for (let i = 0; i < 9; i++) k.paint(shade(c, 0.75 + k.r() * 0.45), { rough: 0.6 }).ball(0.095, 0.085, 0.095, { at: [((i % 3) - 1) * x * 0.58, y * 0.2 + k.r() * 0.05, (Math.floor(i / 3) - 1) * z * 0.58], detail: 1 }) },
  vending(k, x, y, z, s, c) { k.paint(c, metal).box(x * 1.95, y * 1.95, z * 1.95, { cut: 0.06 }).paint(DARK, metal).box(x * 1.2, y * 1.1, 0.05, { at: [-x * 0.25, y * 0.25, -z], cut: 0.01 }).paint(0x8fb0a0, { glow: 0.5 }).box(x * 1.05, y * 0.98, 0.03, { at: [-x * 0.25, y * 0.25, -z - 0.02], cut: 0 }); for (let i = 0; i < 9; i++) k.paint([RED, BRASS, 0x38566a][i % 3]).cyl(0.045, 0.045, 0.14, 7, { at: [-x * 0.25 + ((i % 3) - 1) * 0.16, y * 0.5 - Math.floor(i / 3) * 0.26, -z - 0.05] }); k.paint(PALE).box(x * 0.3, 0.3, 0.03, { at: [x * 0.66, y * 0.2, -z - 0.01], cut: 0.006 }).paint(DARK).box(x * 1.1, 0.2, 0.03, { at: [-x * 0.25, -y * 0.6, -z - 0.01], cut: 0 }); s.put('denied', [x + 0.02, 0.1, 0], z * 1.5, [0, 1.5708, 0.1]) },
  /** One side of a railway carriage: a dented skin, a row of windows, a stripe that used to be gold. */
  wagon(k, x, y, z, _s, c) { along(k, x, z, (l, d) => { k.paint(c, metal).box(l * 2, y * 2, d * 2, { cut: 0.02 }); const n = Math.max(1, Math.round(l * 1.1)), w = (l * 2) / n; for (const f of [-1, 1]) k.group({ rot: [0, f > 0 ? 0 : 3.1416, 0] }, () => { k.repeat(n, (i) => { const X = -l + (i + 0.5) * w; k.paint(shade(c, 0.6), metal).box(w * 0.72, y * 0.78, 0.05, { at: [X, y * 0.36, d + 0.01], cut: 0.02 }).paint(k.r() < 0.25 ? 0xb06a30 : GLASS, k.r() < 0.3 ? { glow: 0.3 } : { rough: 0.15 }).box(w * 0.58, y * 0.62, 0.03, { at: [X, y * 0.36, d + 0.035], cut: 0 }); if (!Kit.far) k.paint(shade(c, 0.85), metal).box(0.08, y * 2, 0.06, { at: [X - w / 2, 0, d + 0.02], cut: 0.015 }) }); k.paint(0x8f7434, metal).box(l * 2, 0.07, 0.04, { at: [0, -y * 0.16, d + 0.02], cut: 0.01 }).paint(shade(c, 0.7), metal).box(l * 2, 0.16, 0.06, { at: [0, -y + 0.1, d + 0.02], cut: 0.015 }) }) }) },
  /** A curved carriage roof. */
  hood(k, x, y, z, _s, c) { k.paint(c, metal).box(x * 2, y * 1.2, z * 2, { at: [0, -y * 0.4, 0], cut: 0.05 }).box(x * 1.4, y * 1.6, z * 1.96, { at: [0, y * 0.5, 0], cut: 0.08 }).paint(DARK, metal).repeat(3, (i) => k.lathe([[0.2, 0], [0.24, 0.05], [0.16, 0.16], [0.26, 0.2], [0.05, 0.3]], 9, { at: [0, y * 1.2, (i - 1) * z * 0.6] })) },
  wheel(k, x, y, z) { k.paint(0x4a4640, metal).cyl(y, y, x * 1.4, 16, { rot: [0, 0, 1.571] }).paint(RUST, metal).cyl(y * 0.5, y * 0.5, x * 2, 10, { rot: [0, 0, 1.571] }); void z },
  /** Concrete on edge stones. */
  slab(k, x, y, z, _s, c) { k.paint(shade(c, 0.85), plaster).box(x * 2 - 0.1, y * 2, z * 2 - 0.1, { at: [0, -0.02, 0], cut: 0.02 }).paint(STONE, rock); for (const a of [-1, 1]) { const n = Math.max(1, Math.round(z * 1.2)), m = Math.max(1, Math.round(x * 1.2)); k.repeat(n, (i) => k.box(0.4, 0.16, (z * 2) / n - 0.03, { at: [a * (x - 0.19), y - 0.05, -z + ((i + 0.5) * z * 2) / n], cut: 0.03 })).repeat(m, (i) => k.box((x * 2) / m - 0.03, 0.16, 0.4, { at: [-x + ((i + 0.5) * x * 2) / m, y - 0.055, a * (z - 0.19)], cut: 0.03 })) } },
  /** Wire mesh in a frame. */
  mesh(k, x, y, z) { k.paint(0x5b5f5e, metal); for (const a of [-1, 1]) k.box(x * 2, 0.07, 0.07, { at: [0, a * (y - 0.04), 0], cut: 0.01 }).box(0.07, y * 2, 0.07, { at: [a * (x - 0.04), 0, 0], cut: 0.01 }); const g = Kit.far ? 0.9 : 0.3; for (let X = -x - y * 2; X < x; X += g) for (const s of [-1, 1]) { const a = Math.max(-x, X), b = Math.min(x, X + y * 2); if (b - a < 0.1) continue; k.tube([[s * a, -y + (a - X), 0], [s * b, -y + (b - X), 0]], 0.009, 3) } k.paint(0x544a42, metal).tube(Array.from({ length: 22 }, (_, i): V => [-x + (i * x * 2) / 21, y + 0.12 + Math.sin(i * 1.7) * 0.11, Math.cos(i * 1.7) * 0.11]), 0.012, 3); void z },
  /** Stripes: the company's idea of safety. */
  barrier(k, x, y, z) { along(k, x, z, (l, d) => { k.paint(0x6c675c, plaster).box(l * 2, y * 2, d * 2.4, { cut: 0.06, top: [1, 0.5] }); const n = Math.round(l * 1.6); for (const f of [-1, 1]) k.repeat(n, (i) => k.paint(i % 2 ? DARK : 0x94702c, metal).plate([[-0.3, -0.16], [0.14, -0.16], [0.3, 0.16], [-0.14, 0.16]], 0.03, { at: [-l + ((i + 0.5) * l * 2) / n, y * 0.35, f * (d * 0.95)], rot: [-f * 0.2, 0, 0] })) }) },
  booth(k, x, y, z, s, c, o, t) { PARTS.wall(k, x, y, 0.12, s, c, [], t); k.paint(c, { skin: skinOf(t), rough: 0.9 }).box(x * 2, y * 2, z * 2, { cut: 0.02 }); for (const a of [0, 1, 2, 3]) k.group({ rot: [0, a * 1.5708, 0] }, () => { const [l, d] = a % 2 ? [z, x] : [x, z]; if (a !== 2) pane(k, [0, y * 0.18, d + 0.02], l * 1.1, y * 0.62, 0x6a4a34, false); k.paint(STONE, rock).box(l * 2 + 0.08, 0.5, 0.1, { at: [0, -y + 0.25, d + 0.02], cut: 0.03 }).paint(0x5b4434, wood); for (const e of [-1, 1]) k.box(0.18, y * 2, 0.1, { at: [e * (l - 0.07), 0, d + 0.02], cut: 0.015 }) }); k.group({ rot: [0, 3.1416, 0] }, () => k.paint(0x40524c).box(1, 2.1, 0.1, { at: [0, -y + 1.1, z + 0.03], cut: 0.03 }).paint(BRASS, metal).ball(0.05, 0.05, 0.05, { at: [0.38, -y + 1.05, z + 0.1], detail: 1 })); s.put('keep', [x * 0.62, y * -0.3, z + 0.1], 0.7, [0, 0, 0.05]); void o },
  /** A pole that goes up if you have the right form. */
  boom(k, x, y, z, _s, c) { k.paint(c, metal).box(x * 2, y * 1.2, z * 0.8, { cut: 0.03 }) },
  board(k, x, y, z, s, _c, o) { k.paint(WOOD, wood).box(x * 2, y * 2, z * 2, { cut: 0.02 }).paint(DARK, metal); for (const a of [-1, 1]) k.box(0.12, y * 2 + 0.1, z * 2 + 0.06, { at: [a * x * 0.7, 0, 0], cut: 0.02 }); const n = o.find((v) => v.startsWith('say'))?.slice(3) as Sign | undefined; if (n) for (const a of [0, 1]) s.put(n, [0, 0, (a ? 1 : -1) * (z + 0.04)], Math.min(x * 1.9, y * 6), [0, a ? 0 : 3.1416, 0]) },
  chair(k, x, y, z, _s, c) { k.paint(c, wood).box(x * 2, 0.06, z * 2, { at: [0, y - 0.03, 0], cut: 0.015 }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.05, y * 2 - 0.05, 0.05, { at: [a * (x - 0.04), -0.03, b * (z - 0.04)], cut: 0.01 }); k.box(x * 1.8, 0.035, 0.03, { at: [0, -y * 0.3, z - 0.04], cut: 0 }).box(x * 1.8, 0.035, 0.03, { at: [0, -y * 0.3, -z + 0.04], cut: 0 }) },
  back(k, x, y, z, _s, c) { k.paint(c, wood); for (const a of [-1, 1]) k.box(x * 1.6, y * 2, 0.05, { at: [0, 0, a * (z - 0.03)], cut: 0.01 }); k.box(x * 1.4, 0.12, z * 2, { at: [0, y - 0.07, 0], cut: 0.015 }).box(x * 1.2, 0.07, z * 2, { at: [0, y * 0.45, 0], cut: 0.01 }).box(x * 1.2, 0.07, z * 2, { at: [0, y * 0.12, 0], cut: 0.01 }) },
  crate(k, x, y, z, _s, c) { k.paint(shade(c, 0.7), wood).box(x * 1.9, y * 1.94, z * 1.9, { cut: 0 }).paint(c, wood); const n = Math.max(2, Math.round(y * 2 / 0.26)); for (const a of [-1, 1]) { k.repeat(n, (i) => { const Y = -y + ((i + 0.5) * y * 2) / n; k.box(x * 2, (y * 2) / n - 0.03, 0.05, { at: [0, Y, a * (z - 0.03)], rot: [0, 0, (k.r() - 0.5) * 0.02], cut: 0.01 }).box(0.05, (y * 2) / n - 0.03, z * 2, { at: [a * (x - 0.03), Y, 0], cut: 0.01 }) }); for (const b of [-1, 1]) k.box(0.12, y * 2, 0.12, { at: [a * (x - 0.02), 0, b * (z - 0.02)], cut: 0.02 }) } },
  deck(k, x, y, z, _s, c) { const n = Math.round(x * 2 / 0.3); k.repeat(n, (i) => k.paint(shade(c, 0.8 + k.r() * 0.4), wood).box((x * 2) / n - 0.025, y * 1.4, z * 2 + k.r() * 0.16, { at: [-x + ((i + 0.5) * x * 2) / n, y * 0.3, 0], rot: [0, (k.r() - 0.5) * 0.03, 0], cut: 0.015 })); k.paint(shade(c, 0.65), wood); for (const a of [-1, 1]) k.box(x * 2, 0.16, 0.14, { at: [0, -y * 0.5, a * z * 0.7], cut: 0.02 }) },
  /** A rowing boat, upside up. */
  dinghy(k, x, y, z, _s, c) { k.paint(c, { skin: 'board', rough: 0.8 }).loft([[-y, x * 0.35, z * 0.6], [-y * 0.3, x * 0.8, z * 0.86], [y, x, z]], 14, { square: 2.6 }).paint(0x2e241e, wood).loft([[y * 0.98, x * 0.88, z * 0.9], [y + 0.012, x * 0.86, z * 0.88]], 14, { square: 2.6 }).paint(WOOD, wood).tube(Array.from({ length: 15 }, (_, i): V => [Math.cos(i * 0.4488) * x * 0.97, y + 0.02, Math.sin(i * 0.4488) * z * 0.97]), 0.04, 5) },
  apple(k, x, y, _z, _s, c) { k.paint(c, { rough: 0.4 }).ball(x, y * 0.92, x, { detail: 2 }).paint(WOOD).cyl(0.015, 0.02, 0.14, 4, { at: [0, y, 0] }) },
  chalk(k, x, y, z) { k.paint(WOOD, wood).box(x * 2, y * 2, z * 2, { cut: 0.03 }).paint(0x26362e, plaster).box(x * 2 - 0.36, y * 2 - 0.36, 0.04, { at: [0, 0, z + 0.01], cut: 0 }); if (Kit.far) return; k.paint(0xa8aca0); for (let j = 0; j < 4; j++) for (let X = -x + 0.6; X < x - 0.8;) { const w = 0.14 + k.r() * 0.5; k.box(w, 0.035, 0.008, { at: [X + w / 2, y * 0.6 - j * 0.45, z + 0.035], rot: [0, 0, (k.r() - 0.5) * 0.05], cut: 0 }); X += w + 0.12 } },
  /** Leaves in clumps. */
  bush(k, x, y, z, _s, _c, o) { const n = Kit.far ? 4 : 9; k.repeat(n, (i) => { const a = i * 2.4, r = i ? 0.45 : 0; k.paint([0x3c4a28, 0x4a5a30, 0x56603a][i % 3], { skin: 'leaf', rough: 0.9 }).ball(x * 0.62, y * 0.6, z * 0.62, { at: [Math.cos(a) * x * r, (k.r() - 0.5) * y * 0.9, Math.sin(a) * z * r], detail: 2, rough: 0.2, rot: [0, a, 0], soft: false }) }); if (has(o, 'pink')) k.paint(0xa6606a, { rough: 0.7 }).repeat(7, (i) => k.ball(0.09, 0.07, 0.09, { at: [Math.cos(i * 2.4) * x * 0.8, y * (0.2 + k.r() * 0.7), Math.sin(i * 2.4) * z * 0.8], detail: 1 })) },
  /** A wooden water tank: staves, hoops and a pointed lid. */
  tun(k, x, y, _z, s, c) { const n = Kit.far ? 12 : 26; k.paint(shade(c, 0.5), wood).cyl(x * 0.95, x * 0.95, y * 2, 16); k.repeat(n, (i) => { const a = (i / n) * Math.PI * 2; k.paint(shade(c, 0.85 + k.r() * 0.45), wood).box((Math.PI * 2 * x) / n - 0.02, y * 2, 0.1, { at: [Math.sin(a) * x * 0.97, 0, Math.cos(a) * x * 0.97], rot: [0, a, 0], cut: 0.015 }) }); k.paint(RUST, metal).repeat(4, (i) => k.lathe([[x * 0.99, -0.06], [x * 1.02, -0.05], [x * 1.02, 0.05], [x * 0.99, 0.06]], 22, { at: [0, -y * 0.8 + i * y * 0.52, 0] })); k.paint(0x54534e, metal).lathe([[x * 1.1, -0.05], [x * 1.08, 0.05], [0.25, 1.5], [0.2, 1.7], [0.01, 1.75]], 16, { at: [0, y, 0] }); s.put('fragile', [0, 0, -x - 0.08], 2.6, [0, 3.1416, 0.04]) },
  /** Rungs, seats and other flat wood. */
  plank(k, x, y, z, _s, c) { k.paint(c, wood).box(x * 2, y * 2, z * 2, { cut: 0.02 }) },
  /** Turns when pushed. */
  round(k, x, y, _z, _s, c) { k.paint(c, metal).cyl(x, x, y * 1.6, 22).paint(DARK, metal).cyl(0.14, 0.12, 1.1, 9, { at: [0, 0.6, 0] }).cyl(x * 1.02, x * 1.02, y * 0.6, 22, { at: [0, -y * 0.7, 0] }).paint(RED, metal).repeat(6, (i) => { const a = i * 1.047, c1 = Math.cos(a), s1 = Math.sin(a); k.tube([[c1 * x * 0.9, y * 0.8, s1 * x * 0.9], [c1 * x * 0.88, 0.95, s1 * x * 0.88], [c1 * 0.1, 1.05, s1 * 0.1]], 0.035, 6) }) },
  /** Anything tall and solid: courses of brick, steel bands, a cap. */
  stack(k, x, y, z, _s, c, _o, t) { k.paint(c, { skin: t === 11 ? 'brick' : 'plaster', rough: 0.9 }).box(x * 1.94, y * 2, z * 1.94, { cut: 0.03 }).paint(STONE, rock).box(x * 2.1, 0.5, z * 2.1, { at: [0, -y + 0.25, 0], cut: 0.05 }).box(x * 2.06, 0.3, z * 2.06, { at: [0, y - 0.15, 0], cut: 0.05 }).paint(RUST, metal).repeat(Math.max(1, Math.round(y)), (i) => k.box(x * 2, 0.1, z * 2, { at: [0, -y + 1.4 + i * 1.9, 0], cut: 0.01 })); if (y > 2 && !Kit.far) k.paint(STEEL, metal).repeat(Math.round(y * 2 / 0.45) - 2, (i) => k.tube([[-0.25, -y + 0.7 + i * 0.45, -z * 0.98], [-0.25, -y + 0.7 + i * 0.45, -z - 0.14], [0.25, -y + 0.7 + i * 0.45, -z - 0.14], [0.25, -y + 0.7 + i * 0.45, -z * 0.98]], 0.022, 4)) },
}
/** For a box nobody named: what would be this long, this thin and this colour? */
function guess(x: number, y: number, z: number, t: number): string {
  const thin = Math.min(x, z), wide = Math.max(x, z)
  const long = Math.max(x, y, z), rest = [x, y, z].filter((v) => v < 0.32).length
  if (t === 9) return y > 0.3 ? 'bush' : 'plain'
  if (thin <= 0.16 && y >= 1 && wide >= 0.8) return t === 8 || t === 10 ? 'plain' : 'wall'
  if (y >= 2 && thin > 0.7 && t !== 4) return 'stack'
  if (thin < 0.3 && wide < 0.3 && y > 0.8) return t === 2 ? 'post' : 'pipe'
  if (rest >= 2 && long > 1) return t === 2 || t === 8 || t === 1 ? 'plank' : Math.min(x, y, z) > 0.1 ? 'girder' : 'pipe'
  if (y <= 0.2 && thin >= 1.2) return t === 2 ? 'deck' : 'slab'
  if (t === 2 && y > 0.3 && thin > 0.3 && wide < 1.4) return 'crate'
  if (t === 4 && y > 0.4 && thin > 0.3 && wide < 1) return 'cabinet'
  return 'plain'
}
export const panel: Build = (k, x, y, z, s, t, art) => {
  const n = Math.round(t), c = PANELS[n] ?? 0xa09888, [name, ...o] = (art ?? guess(x, y, z, n)).split(':'), part = PARTS[name]
  if (part) part(k, x, y, z, s, c, o, n)
  else { const skin = skinOf(n); k.paint(c, n === 9 ? { skin: 'leaf', rough: 0.9 } : skin === 'board' || skin === 'paint' ? { ...metal, rough: 0.7 } : { skin, rough: 0.85 }).box(x * 2, y * 2, z * 2, { cut: Math.min(0.05, x * 0.3, z * 0.3, y * 0.3) }) }
}

/** A roof with a ridge along x. Solid, in this shape. */
export const gable: Build = (k, x, y, z, _s, t) => {
  const c = PANELS[Math.round(t)], l = Math.hypot(y * 2, z), a = Math.atan2(y * 2, z), over = 0.35
  for (const s of [-1, 1]) k.paint(shade(CREAM, 0.8), { skin: 'board', rough: 0.9 }).plate([[-z, -y], [z, -y], [0, y]], 0.1, { at: [s * (x - 0.3), 0, 0], rot: [0, 1.5708, 0], cut: 0 })
  for (const s of [-1, 1]) k.group({ rot: [0, s > 0 ? 0 : 3.1416, 0] }, () => k.group({ at: [0, y, 0], rot: [a, 0, 0] }, () => { // down this side, from the ridge
    k.paint(0x3a2c22, wood).box(x * 2 + 0.3, 0.1, l + over, { at: [0, 0, (l + over) / 2], cut: 0.02 }); const rows = Kit.far ? 2 : Math.round(l / 0.42), n = Kit.far ? 1 : Math.round(x * 2 / 0.5), w = (x * 2 + 0.3) / n, d = (l + over) / rows
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const q = k.r(); if (q < 0.03) continue; k.paint(q < 0.12 ? shade(c, 0.6) : shade(c, 0.8 + q * 0.3), { skin: 'plaster', rough: 0.9 }).box(w * 0.97, 0.035, d * 1.15, { at: [-x - 0.15 + (i + 0.5) * w, 0.075 + (q - 0.5) * 0.015, (j + 0.5) * d], rot: [-0.06, (q - 0.5) * 0.04, 0], cut: 0 }) }
    k.paint(shade(CREAM, 0.9), wood); for (const e of [-1, 1]) k.box(0.07, 0.2, l + over, { at: [e * (x + 0.15), 0, (l + over) / 2], cut: 0.015 }); k.paint(STEEL, metal).tube([[-x - 0.15, -0.02, l + over + 0.06], [x + 0.15, -0.05, l + over + 0.06]], 0.06, 6)
  }))
  k.paint(shade(c, 0.7), metal).box(x * 2 + 0.34, 0.1, 0.3, { at: [0, y + 0.07, 0], cut: 0.04 }).paint(0x84503c, { skin: 'brick', rough: 0.9 }).box(0.7, y * 1.3 + 0.7, 0.6, { at: [x * 0.55, y * 0.7, z * 0.35], cut: 0.02 }).paint(STONE, rock).box(0.84, 0.12, 0.74, { at: [x * 0.55, y * 1.35 + 0.4, z * 0.35], cut: 0.03 }).paint(0x6e4030, { rough: 0.9 }).cyl(0.13, 0.15, 0.34, 9, { at: [x * 0.55, y * 1.35 + 0.6, z * 0.35] })
}

/** Loose details that stop nobody. x, y and z are half the room they stand in. */
const ROOMS: Record<string, (k: Kit, x: number, y: number, z: number, s: Signs, o: string[]) => void> = {
  /** A front with a porch: posts, a lintel, a door that is never shut, a mat, a number. */
  porch(k, x, y, z) {
    const f = -z; k.paint(0x9a917c, wood).box(x * 2, 0.3, 0.12, { at: [0, y - 0.15, f], cut: 0.02 }); for (const X of [-x + 0.1, x * 0.2, x - 0.1]) k.box(0.17, y * 2, 0.17, { at: [X, 0, f], cut: 0.025 }).box(0.5, 0.1, 0.12, { at: [X + (X > 0 ? -0.25 : 0.25), y - 0.42, f], rot: [0, 0, X > 0 ? -0.7 : 0.7], cut: 0.015 })
    k.group({ at: [x * 0.2 + 0.1, -0.05, f], rot: [0, 1.2, 0] }, () => k.paint(0x4a5c54).box(0.95, y * 1.55, 0.06, { at: [0.5, -y * 0.16, 0], cut: 0.012 }).paint(shade(0x4a5c54, 0.75)).box(0.66, 0.7, 0.07, { at: [0.5, -y * 0.5, 0], cut: 0.01 }).box(0.66, 0.6, 0.07, { at: [0.5, y * 0.2, 0], cut: 0.01 }).paint(BRASS, metal).ball(0.045, 0.045, 0.09, { at: [0.88, -y * 0.2, 0], detail: 1 }))
    k.paint(0x5e4a34, cloth).box(1.1, 0.03, 0.6, { at: [x * 0.55, -y + 0.12, f + 0.6], cut: 0 }).paint(0xffcf80, { glow: 1.1 }).ball(0.09, 0.11, 0.09, { at: [x * 0.2, y - 0.5, f - 0.18], detail: 1 }).paint(DARK, metal).lathe([[0.14, 0], [0.05, 0.1]], 8, { at: [x * 0.2, y - 0.44, f - 0.18] })
    if (Kit.far) return
    // A room somebody still expects to come back to
    k.paint(0x6a3a30, cloth).box(1.9, 0.42, 0.8, { at: [-x * 0.35, -y + 0.36, z * 0.72], cut: 0.1 }).box(1.9, 0.5, 0.22, { at: [-x * 0.35, -y + 0.72, z * 0.72 + 0.34], cut: 0.08 }); for (const e of [-1, 1]) k.box(0.22, 0.36, 0.8, { at: [-x * 0.35 + e * 0.92, -y + 0.66, z * 0.72], cut: 0.08 }); k.paint(WOOD, wood).box(0.5, 0.5, 0.45, { at: [x * 0.2, -y + 0.4, z * 0.75], cut: 0.02 }).paint(PALE, cloth).lathe([[0.2, 0], [0.11, 0.24]], 10, { at: [x * 0.2, -y + 0.9, z * 0.75] }).paint(BRASS, metal).cyl(0.03, 0.06, 0.26, 7, { at: [x * 0.2, -y + 0.78, z * 0.75] }).paint(0x5a2f2a, cloth).box(2.6, 0.012, 1.7, { at: [-x * 0.2, -y + 0.11, 0], cut: 0 }).paint(0x8a7448, cloth).box(2.2, 0.014, 1.3, { at: [-x * 0.2, -y + 0.113, 0], cut: 0 })
  },
  /** Everything in the kitchen that is not solid. The origin is the middle of the floor, 1.6 m up. */
  kitchen(k, x, y, z) {
    const F = -y + 0.14, back = z - 0.15
    // The window over the sink, with the morning in it
    k.group({ at: [-1.5, F + 1.62, back], rot: [0, 3.1416, 0] }, () => { k.paint(0xb0a890, wood); for (const s of [-1, 1]) k.box(0.1, 1.3, 0.3, { at: [s * 1.25, 0, -0.03], cut: 0.015 }).box(2.6, 0.1, 0.3, { at: [0, s * 0.6, -0.03], cut: 0.015 }); k.box(0.06, 1.2, 0.08, { cut: 0.01 }).box(2.5, 0.05, 0.08, { at: [0, 0.14, 0], cut: 0.01 }).box(2.8, 0.06, 0.34, { at: [0, -0.64, 0.08], cut: 0.015 }).paint(BRASS, metal).tube([[-1.5, 0.66, 0.2], [1.5, 0.66, 0.2]], 0.02, 6)
      for (const s of [-1, 1]) k.paint(0xa08a52, cloth).plate([[-0.3, -0.6], [0.24, -0.5], [0.3, 0.56], [-0.3, 0.56]], 0.05, { at: [s * 1.16, 0.08, 0.2], bend: (q) => { q.z += Math.sin(q.x * 24) * 0.03 } }); k.paint(0xa08a52, cloth).repeat(9, (i) => k.plate([[-0.15, 0], [0.15, 0], [0.13, -0.22 - (i % 2) * 0.04], [-0.13, -0.22]], 0.03, { at: [-1.2 + i * 0.3, 0.66, 0.22 + (i % 2) * 0.02] }))
      k.paint(0x84503c).lathe([[0.08, 0], [0.11, 0.16], [0.12, 0.17]], 9, { at: [0.8, -0.6, 0.1] }).paint(0x4c6a34, { skin: 'leaf', rough: 0.8 }).repeat(7, (i) => k.blade(0.03, 0.28 + (i % 3) * 0.06, 0.12, { at: [0.8, -0.44, 0.1], rot: [0, i * 0.9, 0] })) })
    // A side window towards the swings
    k.group({ at: [x - 0.04, F + 1.62, -1.8], rot: [0, -1.5708, 0] }, () => { k.paint(0xb0a890, wood); for (const s of [-1, 1]) k.box(0.12, 1.5, 0.3, { at: [s * 1.45, 0, 0], cut: 0.015 }).box(3.0, 0.1, 0.3, { at: [0, s * 0.72, 0], cut: 0.015 }); k.box(0.06, 1.4, 0.08, { at: [-0.48, 0, 0], cut: 0.01 }).box(0.06, 1.4, 0.08, { at: [0.48, 0, 0], cut: 0.01 }); for (const s of [-1, 1]) k.paint(0xa08a52, cloth).plate([[-0.3, -0.72], [0.22, -0.66], [0.3, 0.7], [-0.3, 0.7]], 0.05, { at: [s * 1.42, 0, 0.18], bend: (q) => { q.z += Math.sin(q.x * 24) * 0.03 } }) })
    // The way in: a frame, a lintel, half a stable door folded back
    k.group({ at: [0.4, 0, -z + 0.2] }, () => { k.paint(0xb0a890, wood).box(4.5, 0.62, 0.2, { at: [0, y - 0.31, 0], cut: 0.02 }); for (const s of [-1, 1]) k.box(0.2, y * 2, 0.3, { at: [s * 2.12, 0, 0], cut: 0.025 }); k.group({ at: [-2.0, 0, 0.1], rot: [0, -1.35, 0] }, () => k.paint(0x3f6078).box(1.0, 1.1, 0.06, { at: [0.5, F + 0.56, 0], cut: 0.015 }).paint(0x35526a).box(0.74, 0.7, 0.07, { at: [0.5, F + 0.56, 0], cut: 0.01 }).paint(0x3f6078).box(1.0, 1.1, 0.06, { at: [0.5, F + 1.7, 0], cut: 0.015 }).paint(GLASS, { rough: 0.15 }).box(0.7, 0.66, 0.07, { at: [0.5, F + 1.76, 0], cut: 0 }).paint(BRASS, metal).ball(0.04, 0.04, 0.07, { at: [0.9, F + 0.98, 0], detail: 1 })) })
    // A lamp low over the table
    k.paint(DARK, metal).tube([[0.4, y - 0.1, -0.4], [0.4, y - 0.86, -0.4]], 0.012, 4).paint(0x8f3f30, metal).lathe([[0.06, 0.26], [0.12, 0.2], [0.36, 0], [0.33, 0], [0.001, 0.17]], 14, { at: [0.4, y - 1.1, -0.4] }).paint(0xffd58a, { glow: 1.6 }).ball(0.1, 0.11, 0.1, { at: [0.4, y - 1.06, -0.4], detail: 1 })
    if (Kit.far) return
    // Six people lived here: pictures, a clock, hooks with cups, a rug, coats
    const frame = (X: number, Y: number, w: number, h: number, who: number) => { k.paint(WOOD, wood).box(0.04, h, w, { at: [-x + 0.18, F + Y, X], cut: 0.01 }).paint(0x9a8c68).box(0.02, h - 0.08, w - 0.08, { at: [-x + 0.205, F + Y, X], cut: 0 }); for (let i = 0; i < who; i++) { const Z = X + (i - (who - 1) / 2) * 0.1; k.paint(0x3a3230).box(0.01, h * 0.36, 0.075, { at: [-x + 0.218, F + Y - h * 0.2, Z], cut: 0 }).paint(0x7a5844).ball(0.008, 0.035, 0.03, { at: [-x + 0.22, F + Y + h * 0.06, Z], detail: 1 }) } }
    frame(-1.9, 1.75, 0.8, 0.5, 6); frame(-2.75, 1.6, 0.34, 0.44, 1); frame(-2.75, 2.15, 0.3, 0.36, 2); frame(-1.9, 2.3, 0.4, 0.34, 2)
    k.paint(DARK, metal).cyl(0.23, 0.23, 0.05, 18, { at: [-x + 0.18, F + 2.25, 2.1], rot: [0, 0, 1.571] }).paint(0xc0b698).cyl(0.2, 0.2, 0.02, 18, { at: [-x + 0.215, F + 2.25, 2.1], rot: [0, 0, 1.571] }).paint(DARK).box(0.01, 0.14, 0.018, { at: [-x + 0.23, F + 2.31, 2.1], cut: 0 }).box(0.01, 0.018, 0.1, { at: [-x + 0.23, F + 2.25, 2.14], cut: 0 })
    k.paint(WOOD, wood).box(1.7, 0.04, 0.24, { at: [1.5, F + 1.72, back - 0.12], cut: 0.01 }).paint(BRASS, metal).repeat(6, (i) => k.tube([[0.8 + i * 0.27, F + 1.7, back - 0.16], [0.8 + i * 0.27, F + 1.62, back - 0.16]], 0.008, 3)); [0x3d5f84, 0x8f3f30, 0x426a66, 0xa87a2c, 0x3d5f84, 0xb3a684].forEach((c, i) => k.paint(c, china).lathe([[0.001, 0], [0.045, 0], [0.05, 0.09], [0.042, 0.09]], 9, { at: [0.8 + i * 0.27, F + 1.52, back - 0.16], rot: [0.12, 0, 0.1] })); k.paint(0xa09274, china).repeat(5, (i) => k.lathe([[0.001, 0], [0.11, 0.015], [0.12, 0.025]], 12, { at: [0.85 + i * 0.3, F + 1.86, back - 0.06], rot: [1.3, 0, 0] }))
    k.paint(0x6a3a30, cloth).box(3.4, 0.014, 2.6, { at: [0.4, F + 0.04, -0.4], cut: 0 }).paint(0x8f7c50, cloth).box(3.0, 0.016, 2.2, { at: [0.4, F + 0.042, -0.4], cut: 0 }).paint(0x4a3c34, cloth).box(2.5, 0.018, 1.7, { at: [0.4, F + 0.044, -0.4], cut: 0 })
    k.paint(WOOD, wood).box(1.5, 0.1, 0.04, { at: [4, F + 1.75, -z + 0.4], cut: 0.01 }); [0x4a4a3a, 0x3d4c5c, 0x6a3a30].forEach((c, i) => k.paint(BRASS, metal).ball(0.025, 0.025, 0.05, { at: [3.5 + i * 0.48, F + 1.75, -z + 0.44], detail: 0 }).paint(c, cloth).loft([[F + 0.75 + i * 0.08, 0.2, 0.08], [F + 1.3, 0.17, 0.07], [F + 1.66, 0.12, 0.06], [F + 1.74, 0.03, 0.03]], 9, { at: [3.5 + i * 0.48, 0, -z + 0.5] }))
    k.paint(0x5b4330).loft([[F + 0.03, 0.05, 0.12], [F + 0.1, 0.05, 0.11], [F + 0.18, 0.04, 0.05]], 8, { at: [3.7, 0, -z + 0.55] }).loft([[F + 0.03, 0.05, 0.12], [F + 0.1, 0.05, 0.11], [F + 0.18, 0.04, 0.05]], 8, { at: [3.86, 0, -z + 0.55], rot: [0, 0.2, 0] }).paint(0x8f3f30).loft([[F + 0.03, 0.035, 0.08], [F + 0.07, 0.035, 0.075], [F + 0.14, 0.03, 0.035]], 8, { at: [4.1, 0, -z + 0.56] })
  },
  /** Odalys’s half a shed: tools on the wall, lamps, cables, oil, a stove. */
  workshop(k, x, y, z, s) {
    k.paint(WOOD, wood).box(5.4, 1.5, 0.06, { at: [-x * 0.35, 0.25, z - 0.2], cut: 0.01 }); for (let i = 0; i < 13; i++) { const X = -x * 0.35 - 2.5 + i * 0.41, q = k.r(); k.paint([STEEL, 0x7f7c70, RUST][i % 3], metal); if (q < 0.4) k.box(0.05, 0.5 + q, 0.03, { at: [X, 0.3, z - 0.26], rot: [0, 0, (q - 0.2) * 0.4], cut: 0.01 }).box(0.16, 0.09, 0.05, { at: [X, 0.58 + q * 0.5, z - 0.26], rot: [0, 0, (q - 0.2) * 0.4], cut: 0.015 }); else if (q < 0.7) k.lathe([[0.1, -0.015], [0.15, -0.015], [0.15, 0.015], [0.1, 0.015], [0.1, -0.015]], 12, { at: [X, 0.35, z - 0.26], rot: [1.571, 0, 0] }); else k.tube([[X, 0.7, z - 0.25], [X + 0.03, 0.2, z - 0.25], [X - 0.02, -0.2, z - 0.25]], [0.02, 0.03, 0.045], 6) }
    for (const X of [-x * 0.5, x * 0.15]) k.paint(DARK, metal).tube([[X, y - 0.1, 0], [X, y - 0.75, 0]], 0.012, 4).lathe([[0.06, 0.2], [0.34, 0], [0.31, 0], [0.001, 0.13]], 12, { at: [X, y - 0.98, 0] }).paint(0xffc870, { glow: 1.7 }).ball(0.1, 0.1, 0.1, { at: [X, y - 0.96, 0], detail: 1 })
    k.paint(0x9a7a3c, metal).tube([[-x + 0.3, -y + 0.1, -z * 0.2], [-x * 0.4, -y + 0.1, -z * 0.5], [0, -y + 0.1, -z * 0.1], [x * 0.3, -y + 0.1, -z * 0.6]], 0.03, 5).paint(DARK, metal).cyl(0.3, 0.36, 1.1, 12, { at: [-x + 0.8, -y + 0.65, z - 0.9] }).tube([[-x + 0.8, -y + 1.2, z - 0.9], [-x + 0.8, y + 1.3, z - 0.9]], 0.12, 8).paint(0xff7a22, { glow: 1.1 }).box(0.3, 0.16, 0.05, { at: [-x + 0.8, -y + 0.6, z - 1.25], cut: 0.01 })
    k.paint(0x1a1718, { rough: 0.15 }).plate([[-0.8, -0.3], [0.2, -0.5], [0.9, 0.1], [0.3, 0.5], [-0.6, 0.4]], 0.01, { at: [-0.6, -y + 0.1, -z * 0.35], rot: [-1.571, 0, 0], cut: 0 }); k.paint(0x2c282b, { rough: 0.9 }); for (let i = 0; i < 4; i++) k.lathe([[0.22, -0.1], [0.38, -0.12], [0.44, -0.06], [0.44, 0.06], [0.38, 0.12], [0.22, 0.1], [0.22, -0.1]], 12, { at: [x + 0.7 + (i === 3 ? 0.6 : 0), -y + 0.14 + (i % 3) * 0.24, z * 0.55 - (i === 3 ? 0.4 : 0)], rot: i === 3 ? [0.2, 0, 1.2] : [0, i, 0.03] })
    k.paint(RED, metal).box(0.9, 0.8, 0.5, { at: [x * 0.1, -y + 0.5, z - 0.5], cut: 0.05 }).paint(STEEL, metal).repeat(3, (i) => k.box(0.76, 0.03, 0.03, { at: [x * 0.1, -y + 0.3 + i * 0.22, z - 0.77], cut: 0 })); k.paint(WOOD, wood).box(3.4, 0.8, 0.1, { at: [0, y + 0.72, -z - 0.3], rot: [-0.06, 0, -0.025], cut: 0.02 }).paint(DARK, metal); for (const a of [-1.3, 1.3]) k.box(0.09, 1.0, 0.09, { at: [a, y + 0.5, -z - 0.2], cut: 0.015 }); s.put('repairs', [0, y + 0.72, -z - 0.37], 2.5, [0.06, 3.1416, 0.025])
  },
  /** Pol’s shop: a front that wanted to be bigger than it was. */
  shop(k, x, y, z, s) {
    k.paint(0x6b2c20, { skin: 'board', rough: 0.9 }).box(x * 2 + 0.6, 1.5, 0.16, { at: [0, y + 0.9, -z - 0.25], cut: 0.02 }).paint(0x9a917c, wood).box(x * 2 + 0.9, 0.16, 0.34, { at: [0, y + 1.68, -z - 0.28], cut: 0.03 }).box(x * 2 + 0.8, 0.12, 0.26, { at: [0, y + 0.2, -z - 0.28], cut: 0.03 }); for (const a of [-1, 1]) k.box(0.2, y * 2 + 1.6, 0.2, { at: [a * (x + 0.12), 0.8, -z - 0.22], cut: 0.03 }).paint(0x4a3626, wood).tube([[a * x * 0.55, y + 0.3, -z], [a * x * 0.55, y + 1.5, -z + 1.3]], 0.05, 5).paint(0x9a917c, wood); s.put('pols', [0, y + 0.94, -z - 0.35], x * 1.25, [0, 3.1416, 0])
    for (const X of [-x * 0.5, x * 0.4]) k.paint(DARK, metal).tube([[X, y - 0.1, 0], [X, y - 0.6, 0]], 0.012, 4).lathe([[0.05, 0.16], [0.28, 0], [0.25, 0], [0.001, 0.1]], 12, { at: [X, y - 0.78, 0] }).paint(0xffd58a, { glow: 1.5 }).ball(0.08, 0.08, 0.08, { at: [X, y - 0.77, 0], detail: 1 })
    k.paint(WOOD, wood).box(1.3, 0.06, 0.4, { at: [-x + 1.6, -y + 0.5, -z - 0.9], cut: 0.01 }); for (const a of [-0.5, 0.5]) k.box(0.08, 0.5, 0.36, { at: [-x + 1.6 + a, -y + 0.22, -z - 0.9], cut: 0.01 }); k.paint(STEEL, metal).cyl(0.26, 0.22, 0.75, 12, { at: [x - 0.9, -y + 0.35, -z - 0.8] }).paint(DARK, metal).lathe([[0.28, 0], [0.24, 0.08], [0.05, 0.14]], 12, { at: [x - 0.9, -y + 0.72, -z - 0.8] })
    k.paint(0x3f4c48, metal).box(0.42, 0.34, 0.36, { at: [x * 0.65, -y + 1.35, -z * 0.6 - 0.1], cut: 0.05 }).paint(PALE).box(0.3, 0.14, 0.02, { at: [x * 0.65, -y + 1.44, -z * 0.6 - 0.29], rot: [0.3, 0, 0], cut: 0 }); s.put('wanted', [-x - 0.15, 0.1, 0], 0.7, [0, -1.5708, 0.05]).put('dog', [x + 0.15, 0.1, z * 0.5], 0.8, [0, 1.5708, -0.05])
  },
  sign(k, _x, y, _z, s) { k.paint(DARK, metal).tube([[0, -y, 0], [0, y, 0]], 0.05, 7).paint(0x3a4a46, metal).box(1.5, 0.48, 0.05, { at: [0, y - 0.3, 0], cut: 0.01 }); s.put('street', [0, y - 0.3, 0.035], 1.45).put('street', [0, y - 0.3, -0.035], 1.45, [0, 3.1416, 0]) },
  /** Washing between two poles: nobody has taken it in. */
  washing(k, x, y) { k.paint(0x5a5a54, metal); for (const a of [-1, 1]) k.tube([[a * x, -y, 0], [a * x, y, 0]], 0.045, 6).tube([[a * x, y - 0.1, -0.5], [a * x, y - 0.1, 0.5]], 0.03, 5); for (const q of [-0.4, 0.4]) k.paint(0x6a655a).tube([[-x, y - 0.1, q], [0, y - 0.28, q], [x, y - 0.1, q]], 0.01, 3); [0x8f8a78, 0x3d5f84, 0x8f3f30, 0x9a8c60, 0x6b7a70].forEach((c, i) => k.paint(c, cloth).plate([[-0.34, 0], [0.34, 0], [0.32, -0.9 - (i % 2) * 0.3], [-0.3, -0.86]], 0.02, { at: [-x * 0.72 + i * x * 0.36, y - 0.25, i % 2 ? 0.4 : -0.4], bend: (q) => { q.z += Math.sin(q.x * 7 + i) * 0.05 * -q.y } })) },
}
export const deco: Build = (k, x, y, z, s, _t, art) => { const [n, ...o] = art!.split(':'); ROOMS[n](k, x, y, z, s, o) }
