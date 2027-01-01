import * as THREE from 'three'
import { v3, type V3 } from '../core/math'
import { Kit, type Mark, type Surf } from './kit'

const PAINT = 0xb9822a, PALE = 0xb9ac8c, DARK = 0x26282a, IRON = 0x54575a, STEEL = 0x8d908e, RED = 0x93331f, TEAL = 0x3d6360, RUST = 0x6b3a22, PRIMER = 0x76695a, BURNT = 0x6a5648, BRASS = 0x8d6a30, RUBBER = 0x17171a, GLASS = 0x141d22
const metal = { metal: 0.25, rough: 0.5 } as const, bare = { metal: 0.5, rough: 0.38 } as const, cloth = { skin: 'cloth', rough: 0.85 } as const, wood = { skin: 'wood', rough: 0.85 } as const
type V = [number, number, number]
/** Where the fire comes out of each engine. */
export const ENGINES: V[] = [[-1.98, 0.5, 4.3], [1.98, 0.5, 4.3]]
/** The legs, each folding about a hinge: where it is, and how far it turns when it is up. */
export const LEGS: { at: V; fold: V; side: number }[] = [{ at: [0, -0.62, -3.15], fold: [-1.5, 0, 0], side: 0 }, { at: [-0.95, -0.6, 1.75], fold: [1.5, 0, 0], side: -1 }, { at: [0.95, -0.6, 1.75], fold: [1.5, 0, 0], side: 1 }]

/** Reads a table of stations smoothly: the first number of a row is where it is, the rest is what it is there. */
function along(rows: number[][]) {
  return (z: number) => {
    let i = 0; while (i < rows.length - 2 && z > rows[i + 1][0]) i++
    const a = rows[Math.max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[Math.min(rows.length - 1, i + 2)], t = Math.max(0, Math.min(1, (z - b[0]) / (c[0] - b[0])))
    return b.slice(1).map((_, k) => { const [A, B, C, D] = [a, b, c, d].map((r) => r[k + 1]), w = c[0] - b[0], m = i ? ((C - A) / (c[0] - a[0])) * w : C - B, n = i < rows.length - 2 ? ((D - B) / (d[0] - b[0])) * w : C - B; return B * (2 * t ** 3 - 3 * t * t + 1) + m * (t ** 3 - 2 * t * t + t) + C * (3 * t * t - 2 * t ** 3) + n * (t ** 3 - t * t) })
  }
}
/** Gives a surface a thickness: `core` is a point inside it at u. */
function raised(f: (u: number, v: number) => V3, core: (u: number) => V3): Surf {
  const e = 0.004
  return (u, v, h) => { const p = f(u, v); if (!h) return p; const n = f(u + e, v).sub(f(u - e, v)).cross(f(u, v + e).sub(f(u, v - e))).normalize(); if (n.dot(v3().subVectors(p, core(u))) < 0) n.negate(); return p.addScaledVector(n, h) }
}
const pow = (x: number, k: number) => Math.sign(x) * Math.abs(x) ** k
const TAU = Math.PI * 2, deg = Math.PI / 180

/** Body, nose to tail: half width, top, bottom, and how square it is. Angle 0 is the right side, 90 the roof. */
const body = along([[-5.35, 0.2, -0.16, -0.46, 2], [-5.15, 0.42, -0.02, -0.6, 2.1], [-4.6, 0.62, 0.16, -0.7, 2.3], [-3.6, 0.82, 0.38, -0.8, 2.6], [-2.4, 0.99, 0.6, -0.86, 2.9], [-1, 1.12, 0.86, -0.88, 3.2], [0.6, 1.16, 0.98, -0.88, 3.4], [2, 1.12, 0.98, -0.8, 3.4], [3, 0.98, 0.93, -0.44, 3.4], [3.5, 0.9, 0.88, -0.2, 3.4]])
const HULL = raised((z, a) => { const [w, t, b, q] = body(z), c = Math.cos(a * deg), s = Math.sin(a * deg); return v3(pow(c, 2 / q) * w, (t + b) / 2 + pow(s, 2 / q) * (t - b) / 2, z) }, (z) => { const [, t, b] = body(z); return v3(0, (t + b) / 2, z) })
/** Cockpit and the hump behind it: half width, foot, top. */
const hood = along([[-3.55, 0.4, 0.1, 0.34], [-2.75, 0.56, 0.2, 1.02], [-2.0, 0.66, 0.3, 1.42], [-1.1, 0.69, 0.4, 1.55], [-0.4, 0.68, 0.5, 1.5], [0.4, 0.62, 0.55, 1.36], [1.15, 0.52, 0.6, 1.12]])
const HOOD = raised((z, a) => { const [w, b, t] = hood(z); return v3(pow(Math.cos(a * deg), 2 / 2.7) * w, b + Math.abs(Math.sin(a * deg)) ** (2 / 2.7) * (t - b), z) }, (z) => v3(0, hood(z)[1], z))
/** A round thing that lies along z. */
const barrel = (x: number, y: number, r: (z: number) => number) => raised((z, a) => v3(x + Math.cos(a * deg) * r(z), y + Math.sin(a * deg) * r(z), z), (z) => v3(x, y, z))

/** The Act of God: the nose of a crop duster, the back of a delivery van, and two engines from something much bigger. Nose along -z, feet at y = -1.5, legs apart (see buildLeg). */
export function buildShip(marks: Mark[] = []) {
  const k = new Kit('act-of-god'); k.marks = Kit.far ? null : marks; const near = !Kit.far
  const r = () => k.r(), pick = (base: number, odd = 0.16) => { const q = r(); k.paint(q < odd ? [PRIMER, STEEL, RUST, PALE][Math.floor(r() * 4)] : base, metal) }
  /** Bolts along the edge of a sheet, standing on it. */
  const bolts = (on: Surf, [u0, u1]: number[], [v0, v1]: number[], h: number, size = 0.62) => {
    if (!near) return
    const put = (u: number, v: number) => { const p = on(u, v, h), n = on(u, v, h + 0.1).sub(p).normalize(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), n)); k.mark('bolt', [p.x, p.y, p.z], [e.x, e.y, e.z], size) }
    const lu = on(u0, v0, 0).distanceTo(on(u1, v0, 0)), lv = on(u0, v0, 0).distanceTo(on(u0, v1, 0)), a = (0.06 / lu) * (u1 - u0), b = (0.06 / lv) * (v1 - v0), nu = Math.max(1, Math.round(lu / 0.42)), nv = Math.max(1, Math.round(lv / 0.42))
    for (let i = 0; i <= nu; i++) for (const v of [v0 + b, v1 - b]) put(u0 + a + ((u1 - u0 - 2 * a) * i) / nu, v)
    for (let j = 1; j < nv; j++) for (const u of [u0 + a, u1 - a]) put(u, v0 + b + ((v1 - v0 - 2 * b) * j) / nv)
  }
  /** What is under the sheets. */
  const core = (on: Surf, u: [number, number], v: [number, number], n: [number, number]) => { k.paint(DARK, metal); k.sheet(on, u, v, n, { thick: -0.03, gap: 0, cut: 0 }) }
  const cable = (pts: V[], rad = 0.022, c = RUBBER) => { if (near) k.paint(c, { rough: 0.7 }).tube(pts, rad, 5) }
  const lamp = (at: V, rot: V, size: number, c: number, glow: number) => k.group({ at, rot, scale: [size, size, size] }, () => { k.paint(IRON, metal).lathe([[0.7, -0.5], [1, 0], [1.05, 0.5], [0.86, 0.5], [0.8, 0.25]], 10, { rot: [-1.571, 0, 0] }).paint(c, { glow, rough: 0.2 }).lathe([[0.82, 0.24], [0.5, 0.36], [0.001, 0.4]], 10, { rot: [-1.571, 0, 0] }); if (near) { k.paint(DARK, metal); for (const x of [-0.35, 0.35]) k.box(0.08, 1.9, 0.08, { at: [x, 0, -0.54], cut: 0 }) } })

  k.weather(() => {
    // ---- Body: sheets over a dark frame, no two rows cut at the same place
    core(HULL, [-5.3, 3.5], [0, 360], [22, 24])
    const rows = [-5.1, -4.45, -3.62, -2.75, -1.9, -0.95, 0.05, 1.05, 2.0, 2.85, 3.48]
    for (let i = 0; i < rows.length - 1; i++) {
      const cuts = i < 2 ? [-90, -30, 28, 90, 152, 210, 270] : [-90, -47 - (i % 2) * 6, -14 + (i % 3) * 5, 24 + (i % 2) * 8, 60, 90, 120, 156 - (i % 2) * 8, 194 - (i % 3) * 5, 227 + (i % 2) * 6, 270]
      for (let j = 0; j < cuts.length - 1; j++) {
        const a = cuts[j], b = cuts[j + 1], mid = (a + b) / 2, under = mid < -40 || mid > 220, side = i > 1 && ((mid > -14 && mid < 30) || (mid > 150 && mid < 196)), u: [number, number] = [rows[i], rows[i + 1]]
        if ((i === 5 && mid > -14 && mid < 24) || (i === 6 && mid > 150 && mid < 194)) { open(u, [a, b]); continue } // a sheet somebody never put back
        pick(under ? IRON : i < 1 ? PALE : i === 4 && !side ? RED : side && i > 6 ? PALE : PAINT, under ? 0.1 : 0.15)
        const h = 0.022 + r() * 0.014; k.sheet(HULL, u, [a, b], [2, Math.max(2, Math.round(Math.abs(b - a) / 15))], { thick: h }); bolts(HULL, u, [a, b], h)
      }
    }
    function open(u: [number, number], v: [number, number]) {
      k.paint(0x0e0e10).sheet(HULL, u, v, [2, 3], { thick: -0.02, gap: 0, cut: 0 })
      const P = (a: number, b: number, h: number): V => { const p = HULL(u[0] + (u[1] - u[0]) * a, v[0] + (v[1] - v[0]) * b, h); return [p.x, p.y, p.z] }
      for (const [b, c, w] of [[0.18, BRASS, 0.035], [0.36, STEEL, 0.045], [0.55, RUST, 0.03], [0.75, 0x35543f, 0.028]] as const) k.paint(c, bare).tube([P(0, b, 0.0), P(0.3, b, 0.02), P(0.45, b + 0.1, 0.03), P(1, b + 0.1, 0.0)], w, 6)
      k.paint(IRON, metal).sheet(HULL, [u[0] + 0.56, u[0] + 0.84], [v[0] + 7, v[1] - 7], [1, 2], { thick: 0.07 })
    }
    // Patches on top of the sheets, each with its own bolts
    for (const [u, v, c] of [[[-3.5, -2.9], [118, 144], STEEL], [[1.3, 1.95], [52, 72], RUST], [[-2.1, -1.55], [10, 32], PRIMER], [[0.3, 0.75], [-12, 8], STEEL], [[-4.3, -3.8], [40, 74], TEAL]] as [[number, number], [number, number], number][]) { k.paint(c, metal).sheet(HULL, u, v, [2, 2], { thick: 0.055 }); bolts(HULL, u, v, 0.055, 0.7) }
    // Nose: a cap with a sensor behind dirty glass, a probe, and two guns in the chin
    k.paint(IRON, metal).lathe([[0.34, 0], [0.33, 0.1], [0.25, 0.2], [0.17, 0.22]], 12, { at: [0, -0.31, -5.16], rot: [-1.571, 0, 0], scale: [1.05, 1, 0.78] }).paint(GLASS, { rough: 0.1, metal: 0.2 }).ball(0.16, 0.13, 0.1, { at: [0, -0.31, -5.38], detail: 1 })
    k.paint(STEEL, bare).tube([[0.3, -0.12, -4.95], [0.36, -0.1, -5.6], [0.36, -0.1, -6.1]], [0.03, 0.022, 0.01], 6)
    k.paint(IRON, metal).box(0.62, 0.3, 1.5, { at: [0, -0.84, -4.1], cut: 0.07, top: [1.2, 1.1] })
    for (const x of [-1, 1]) { k.paint(DARK, bare).cyl(0.075, 0.07, 1.1, 8, { at: [x * 0.17, -0.86, -5.1], rot: [-1.571, 0, 0] }).lathe([[0.07, 0], [0.1, 0.02], [0.1, 0.2], [0.06, 0.2], [0.05, 0.05]], 8, { at: [x * 0.17, -0.86, -5.62], rot: [-1.571, 0, 0] }); if (near) k.paint(STEEL, bare).repeat(4, (i) => k.lathe([[0.078, 0], [0.095, 0.015], [0.095, 0.045], [0.078, 0.06]], 8, { at: [x * 0.17, -0.86, -4.9 - i * 0.14], rot: [-1.571, 0, 0] })) }
    // ---- Cockpit: flat panes in a heavy frame, like a helicopter
    core(HOOD, [-0.55, 1.12], [0, 180], [6, 10])
    k.paint(DARK, metal).sheet(HOOD, [-3.5, -0.5], [0, 180], [9, 10], { thick: -0.05, gap: 0, cut: 0 })
    const ribs = [-3.45, -2.6, -1.85, -1.15, -0.52], arcs = [0, 34, 62, 118, 146, 180]
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) { const shut = (i === 3 && j !== 2) || (i === 2 && j === 4); if (shut) { pick(PAINT); k.sheet(HOOD, [ribs[i], ribs[i + 1]], [arcs[j], arcs[j + 1]], [2, 3], { thick: 0.01 }) } else k.paint(GLASS, { rough: 0.08, metal: 0.35 }).sheet(HOOD, [ribs[i], ribs[i + 1]], [arcs[j], arcs[j + 1]], [1, j === 2 ? 2 : 1], { thick: 0, gap: 0, cut: 0 }) }
    k.paint(IRON, metal)
    for (const z of ribs) k.sheet(HOOD, [z - 0.045, z + 0.045], [0, 180], [1, 14], { thick: 0.045, gap: 0, cut: 0.016 })
    for (const a of arcs.slice(1, 5)) k.sheet(HOOD, [-3.45, -0.52], [a - 2.6, a + 2.6], [10, 1], { thick: 0.038, gap: 0, cut: 0.014 })
    for (const a of [24, 156]) k.sheet(HOOD, [-3.45, -0.52], [a - 3, a + 3], [10, 1], { thick: 0.05, gap: 0, cut: 0.014 })
    for (const z of ribs) for (const a of [48, 76, 104, 132]) { if (near) { const p = HOOD(z, a, 0.045); k.mark('bolt', [p.x, p.y, p.z], [-1.571 + Math.max(0, -z - 2) * 0.4, 0, 0], 0.55) } }
    cable([[0.1, 0.62, -3.2], [0.3, 0.92, -2.85], [0.34, 1.12, -2.55]], 0.014) // wiper
    // The hump behind it
    const back = [-0.47, 0.35, 1.1]
    for (let i = 0; i < 2; i++) for (const [a, b] of [[0, 62], [62, 118], [118, 180]] as [number, number][]) { pick(i ? PAINT : PALE); k.sheet(HOOD, [back[i], back[i + 1]], [a, b], [3, 5]); bolts(HOOD, [back[i], back[i + 1]], [Math.max(a, 30), Math.min(b, 150)], 0.025) }
    // Side door with a step, a rail and a name for it
    k.paint(PALE, metal).sheet(HULL, [-1.75, -1.05], [160, 196], [2, 4], { thick: 0.07 }); bolts(HULL, [-1.75, -1.05], [160, 196], 0.07, 0.7)
    k.paint(STEEL, bare).tube([[-1.18, 0.2, -1.12], [-1.27, 0.2, -1.12], [-1.27, -0.05, -1.12], [-1.17, -0.05, -1.12]], 0.018, 5)
    for (const y of [-0.62, -0.92]) k.paint(STEEL, bare).tube([[-0.9, -0.5, -1.72], [-1.2, y, -1.72], [-1.2, y, -1.12], [-0.9, -0.5, -1.12]], 0.022, 5)

    for (const s of [-1, 1]) side(s)
    function side(s: number) {
      const ex = s * 1.98, ey = 0.5
      // ---- Engine: a real intake with a fan in it, a cowl of sheets, pipes where sheets are gone, and a nozzle of burnt petals
      const cowl = along([[-0.28, 0.6], [-0.1, 0.7], [0.4, 0.78], [1.3, 0.8], [2.2, 0.74], [3, 0.62], [3.35, 0.58]]), C = barrel(ex, ey, (z) => cowl(z)[0]), turn = s < 0 ? 180 : 0
      const at = (z: number, o: { r: number; y?: number }[], seg = 18, open = false) => k.lathe(o.map((q) => [q.r, q.y!] as [number, number]), seg, { at: [ex, ey, z], rot: [1.571, 0, 0], open })
      k.paint(DARK, metal).sheet(C, [0.1, 3.3], [0, 360], [6, 18], { thick: -0.06, gap: 0, cut: 0 })
      k.paint(STEEL, bare); at(0, [{ r: 0.5, y: 0.35 }, { r: 0.52, y: 0 }, { r: 0.56, y: -0.24 }, { r: 0.63, y: -0.34 }, { r: 0.7, y: -0.26 }, { r: 0.745, y: 0.02 }, { r: 0.765, y: 0.1 }], 22, true)
      k.paint(0x08080a); at(0.34, [{ r: 0.53, y: 0 }, { r: 0.53, y: 0.05 }])
      k.paint(0x8a8c88, { ...bare, glow: 0.12 }).repeat(near ? 13 : 6, (i) => k.group({ at: [ex, ey, 0.2], rot: [0, 0, (i / (near ? 13 : 6)) * TAU] }, () => k.box(0.15, 0.38, 0.02, { at: [0, 0.31, 0], rot: [0, 0.75, 0], cut: 0.004, top: [1.35, 1] })))
      k.paint(PALE, metal).lathe([[0.15, 0], [0.13, 0.12], [0.07, 0.24], [0.001, 0.3]], 12, { at: [ex, ey, 0.2], rot: [-1.571, 0, 0] })
      const cu = [0.1, 0.72, 1.45, 2.2, 2.9], n = 7
      for (let i = 0; i < 4; i++) for (let j = 0; j < n; j++) {
        const a = turn + (j / n) * 360 + i * 9, b = a + 360 / n, up = Math.sin(((a + b) / 2) * deg), out = Math.cos(((a + b) / 2) * deg) * s
        if ((i === 2 && up > 0.1 && out > 0.1) || (i === 3 && up > 0.75 && s > 0)) { guts(cu[i], cu[i + 1], a, b); continue }
        if (i === 0) k.paint(r() < 0.2 ? PRIMER : s < 0 ? RED : PALE, metal); else if (i === 3) k.paint(r() < 0.5 ? BURNT : STEEL, bare); else pick(s < 0 ? PAINT : STEEL, 0.25)
        const h = 0.02 + r() * 0.02; k.sheet(C, [cu[i], cu[i + 1]], [a, b], [2, 4], { thick: h }); bolts(C, [cu[i], cu[i + 1]], [a, b], h)
      }
      function guts(z0: number, z1: number, a: number, b: number) {
        const P = (z: number, v: number, h: number): V => { const p = C(z, v, h); return [p.x, p.y, p.z] }
        k.paint(BURNT, bare); for (let i = 0; i < 4; i++) k.sheet(C, [z0 + 0.06 + i * 0.18, z0 + 0.15 + i * 0.18], [a, b], [1, 4], { thick: -0.01, gap: 0 })
        for (const [t, c] of [[0.2, BRASS], [0.45, STEEL], [0.72, RUST]] as const) { const v = a + (b - a) * t; k.paint(c, bare).tube([P(z0 - 0.05, v, 0), P(z0 + 0.15, v, 0.05), P((z0 + z1) / 2, v + 5, 0.06), P(z1 - 0.1, v + 5, 0.03), P(z1 + 0.05, v + 5, 0)], 0.032, 6) }
      }
      k.paint(IRON, metal); for (const z of [0.72, 1.45, 2.2, 2.9]) k.sheet(C, [z - 0.035, z + 0.035], [0, 360], [1, 22], { thick: 0.05, gap: 0, cut: 0.015 })
      // Nozzle
      k.paint(BURNT, bare); at(0, [{ r: 0.56, y: 2.9 }, { r: 0.6, y: 3.05 }, { r: 0.57, y: 3.25 }, { r: 0.5, y: 3.3 }], 20)
      const petals = near ? 14 : 8, cone = along([[3.2, 0.57], [3.55, 0.66], [3.9, 0.66], [4.25, 0.56]]), N = barrel(ex, ey, (z) => cone(z)[0])
      k.paint(0x3a2c26, { rough: 0.8 }).lathe([[0.55, 3.25], [0.63, 3.6], [0.63, 3.9], [0.54, 4.2], [0.5, 4.2], [0.59, 3.9], [0.58, 3.6], [0.48, 3.3], [0.001, 3.28]].map(([a, b]) => [a, b] as [number, number]), 18, { at: [ex, ey, 0], rot: [1.571, 0, 0] })
      k.repeat(petals, (i) => { const a = (i / petals) * 360, b = a + 360 / petals, q = r(); k.paint(q < 0.25 ? IRON : q < 0.4 ? RUST : BURNT, bare).sheet(N, [3.22, 4.2 + q * 0.08], [a, b], [4, 1], { thick: 0.02 + (i % 2) * 0.022, gap: 0.006, cut: 0.012 }); if (near && i % 2) k.paint(STEEL, bare).tube([[ex + Math.cos((a + 13) * deg) * 0.62, ey + Math.sin((a + 13) * deg) * 0.62, 3.1], [ex + Math.cos((a + 13) * deg) * 0.72, ey + Math.sin((a + 13) * deg) * 0.72, 3.62]], 0.018, 5) })
      k.paint(0x2f9fe0, { glow: 0.9 }).lathe([[0.5, 0], [0.5, 0.03], [0.34, 0.03], [0.34, 0]], 18, { at: [ex, ey, 3.34], rot: [1.571, 0, 0] })
      k.paint(BURNT, bare).lathe([[0.3, 0], [0.2, 0.18], [0.001, 0.34]], 12, { at: [ex, ey, 3.3], rot: [1.571, 0, 0] })
      // What holds it on, and everything that had to be led across
      k.paint(IRON, metal).box(0.75, 0.34, 1.9, { at: [s * 1.25, 0.42, 1.35], cut: 0.06 }).box(0.6, 0.2, 0.5, { at: [s * 1.3, 0.68, 0.75], cut: 0.04 }).box(0.6, 0.2, 0.5, { at: [s * 1.3, 0.68, 2.0], cut: 0.04 })
      for (const z of [0.95, 1.2, 1.75, 2.4]) cable([[s * 0.95, 0.86, z], [s * 1.15, 1.0, z + 0.04], [s * 1.38, 0.98, z + 0.12], [s * 1.6, 1.0, z + 0.1]], 0.026 + (z % 0.3) * 0.04, z === 1.75 ? RED : RUBBER)
      k.paint(STEEL, bare).tube([[s * 1.02, -0.45, 0.6], [s * 1.7, -0.1, 1.0]], 0.05, 7).tube([[s * 1.02, -0.45, 2.1], [s * 1.7, -0.1, 1.9]], 0.05, 7)
      // ---- Wing: short, thick and low at the tip; the right one came off another ship
      const root = s * 2.5, span = s > 0 ? 1.75 : 1.9, tone = s > 0 ? TEAL : PAINT
      const W = raised((u, v) => {
        const t = (v % 1 + 1) % 1, top = t < 0.5, c = top ? 1 - t * 2 : t * 2 - 1, chord = 2.35 - u * 1.0, lead = 0.12 + u * 0.75, thick = (0.19 - u * 0.09) * (1.35 * Math.sqrt(c) * (1 - c) ** 0.8 * 1.9 + 0.1)
        return v3(root + s * u * span, 0.3 - u * 0.34 + (top ? 1 : -0.75) * thick, lead + c * chord)
      }, (u) => v3(root + s * u * span, 0.3 - u * 0.34, 0.12 + u * 0.75 + (2.35 - u) * 0.4))
      k.paint(DARK, metal).sheet(W, [-0.35, 1], [0.001, 0.999], [5, 20], { thick: -0.012, gap: 0, cut: 0 })
      const wu = [-0.3, 0.05, 0.36, 0.7, 0.99], wv = [0.135, 0.3, 0.44, 0.56, 0.7, 0.865]
      for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) { if (i === 2 && j === 1) { k.paint(RUST, metal); } else if (j === 2) k.paint(STEEL, bare); else if (i === 3) k.paint(s > 0 ? PALE : RED, metal); else pick(j > 2 ? IRON : tone, 0.18); const h = 0.014 + r() * 0.01; k.sheet(W, [wu[i], wu[i + 1]], [wv[j], wv[j + 1]], [2, j === 2 ? 5 : 3], { thick: h }); if (j < 2) bolts(W, [wu[i], wu[i + 1]], [wv[j], wv[j + 1]], h, 0.5) }
      // Flap, hanging a little, with its actuators
      k.group({ at: [root + s * 0.72, 0.15, 2.12], rot: [0.2, s * 0.14, -s * 0.19] }, () => { pick(tone, 0.4); k.box(1.3, 0.055, 0.42, { at: [0, -0.02, 0.12], cut: 0.015 }); if (near) for (const x of [-0.45, 0.35]) k.paint(IRON, metal).box(0.07, 0.11, 0.5, { at: [x, -0.05, -0.05], cut: 0.02 }) })
      // Under it: a tank on one side, a winch drum on the other
      if (s < 0) { k.paint(PALE, metal).loft([[-0.95, 0.03, 0.03], [-0.75, 0.16, 0.16], [-0.3, 0.24, 0.24], [0.35, 0.24, 0.24], [0.8, 0.13, 0.13], [0.98, 0.03, 0.03]], 12, { at: [-3.35, -0.28, 1.25], rot: [1.571, 0, 0] }).paint(RED, metal).lathe([[0.246, 0], [0.252, 0.01], [0.252, 0.13], [0.246, 0.14]], 12, { at: [-3.35, -0.28, 1.1], rot: [1.571, 0, 0] }).paint(IRON, metal).box(0.09, 0.3, 0.6, { at: [-3.35, 0.02, 1.25], cut: 0.02 }) }
      else { k.paint(IRON, metal).box(0.5, 0.16, 0.7, { at: [3.3, -0.06, 1.3], cut: 0.04 }).paint(BRASS, bare).cyl(0.15, 0.15, 0.5, 12, { at: [3.3, -0.26, 1.3], rot: [0, 0, 1.571] }).paint(IRON, metal); for (const x of [-1, 1]) k.cyl(0.21, 0.21, 0.05, 12, { at: [3.3 + x * 0.25, -0.26, 1.3], rot: [0, 0, 1.571] }) }
      // Wing tip: a small steering engine, and the light the law asks for
      const tx = root + s * (span + 0.06), ty = -0.04
      k.paint(IRON, metal).loft([[-0.85, 0.07, 0.07], [-0.6, 0.15, 0.15], [0.2, 0.17, 0.17], [0.7, 0.14, 0.14]], 10, { at: [tx, ty, 1.5], rot: [1.571, 0, 0], square: 2.6 }).paint(BURNT, bare)
      for (const q of [0, 1.571, 3.1416, -1.571]) k.lathe([[0.03, 0], [0.065, 0.1], [0.05, 0.1], [0.02, 0.03]], 8, { at: [tx + Math.sin(q) * 0.14, ty + Math.cos(q) * 0.14, 1.95], rot: [0, 0, -q] })
      lamp([tx, ty, 0.64], [0, 0, 0], 0.07, s < 0 ? 0xff3a20 : 0x40ff90, 1.5)
      // ---- Fins on the engines, leaning out; neither is the other's twin
      const high = s < 0 ? 1.55 : 1.15
      k.group({ at: [ex + s * 0.12, ey + 0.66, 2.3], rot: [0, 0, -s * 0.24] }, () => {
        const F = raised((u, v) => { const t = (v % 1 + 1) % 1, a = t < 0.5, c = a ? 1 - t * 2 : t * 2 - 1, chord = 1.35 - u * 0.62; return v3((a ? 1 : -1) * (0.085 - u * 0.045) * (Math.sqrt(c) * (1 - c) ** 0.7 * 2 + 0.12), u * high, u * 0.8 + c * chord - 0.1) }, (u) => v3(0, u * high, u * 0.8 + 0.4))
        k.paint(DARK, metal).sheet(F, [-0.05, 1], [0.001, 0.999], [3, 14], { thick: -0.008, gap: 0, cut: 0 })
        const fu = [0, 0.34, 0.7, 0.99]
        for (let i = 0; i < 3; i++) for (const [a, b] of [[0.17, 0.44], [0.44, 0.56], [0.56, 0.83]] as [number, number][]) { if (b - a < 0.2) k.paint(STEEL, bare); else if (i === 2) k.paint(s < 0 ? RED : RUST, metal); else pick(s < 0 ? PAINT : PALE, 0.15); k.sheet(F, [fu[i], fu[i + 1]], [a, b], [2, 3], { thick: 0.014 }); if (b - a > 0.2) bolts(F, [fu[i], fu[i + 1]], [a, b], 0.014, 0.5) }
        k.paint(s < 0 ? PALE : IRON, metal).plate([[0, 0], [0.24, 0], [0.24, high * 0.62], [0, high * 0.62]], 0.035, { at: [0, high * 0.2, 0.96], rot: [-0.0, -1.571 - s * 0.16, 0], cut: 0.01 })
        k.paint(IRON, metal).box(0.3, 0.12, 1.3, { at: [0, -0.02, 0.55], cut: 0.03 })
        k.paint(STEEL, bare).tube([[0, high, 1.25], [0, high + 0.05, 1.75]], [0.014, 0.006], 5)
      })
      // Legs go in here
      k.paint(0x101012).box(0.42, 0.03, 1.3, { at: [s * 0.92, -0.86, 1.1], cut: 0 }).paint(IRON, metal).box(0.03, 0.34, 1.3, { at: [s * 1.2, -0.94, 1.1], rot: [0, 0, s * 0.35], cut: 0.008 })
      // A pipe along the belly, rails to tie things to, a light that looks down
      k.paint(RUST, metal).tube([[s * 0.72, -0.84, -2.6], [s * 0.86, -0.9, -1.8], [s * 0.86, -0.93, 0.2], [s * 0.7, -0.88, 0.5]], 0.045, 7)
      if (near) { k.paint(STEEL, bare).tube([[s * 0.86, 0.94, 0.3], [s * 0.86, 1.08, 0.36], [s * 0.84, 1.09, 2.9], [s * 0.84, 0.92, 2.96]], 0.022, 6); for (const z of [1.0, 1.65, 2.3]) k.tube([[s * 0.86, 0.92, z], [s * 0.86, 1.08, z]], 0.018, 5) }
      lamp([s * 0.62, -0.52, -4.75], [-0.1, -s * 0.2, 0], 0.11, 0xffe2a8, s < 0 ? 1.1 : 0) // one of them is broken
    }
    // ---- Belly: keel, tank and a lift nozzle
    k.paint(DARK, metal).box(0.9, 0.16, 4.4, { at: [0, -0.9, -0.3], cut: 0.05 }).paint(STEEL, metal).cyl(0.2, 0.2, 1.9, 10, { at: [0.38, -0.98, -0.9], rot: [1.571, 0, 0] }).paint(BURNT, bare).lathe([[0.3, 0.12], [0.36, 0], [0.42, -0.14], [0.36, -0.14], [0.26, 0.05]], 14, { at: [0, -0.98, 0.9] })
    k.paint(0x101012).box(0.44, 0.03, 1.25, { at: [0, -0.84, -2.5], cut: 0 })
    // ---- Roof: what they own, tied down; aerials, a dish that has seen better days, a beacon
    k.paint(IRON, metal).box(1.5, 0.05, 1.5, { at: [0, 1.0, 2.05], cut: 0.012 })
    k.paint(0x5b4630, wood).box(0.62, 0.42, 0.62, { at: [-0.33, 1.24, 1.68], rot: [0, 0.07, 0], cut: 0.02 }); if (near) { k.paint(0x40301f, wood); for (const z of [-0.2, 0.2]) k.box(0.66, 0.46, 0.07, { at: [-0.33 + z * 0.07, 1.24, 1.68 + z], rot: [0, 0.07, 0], cut: 0.012 }) }
    k.paint(0x454c36, cloth).loft([[-0.62, 0.15, 0.13], [-0.5, 0.2, 0.17], [0, 0.21, 0.18], [0.5, 0.2, 0.17], [0.62, 0.15, 0.13]], 10, { at: [0.38, 1.2, 1.95], rot: [1.571, 0, 0.06] }).paint(0x6a5c40, cloth).loft([[-0.4, 0.12, 0.1], [0, 0.17, 0.15], [0.4, 0.12, 0.1]], 9, { at: [0.3, 1.5, 1.85], rot: [1.571, 0, -0.2] })
    for (const [x, c] of [[-0.52, 0x4a5138], [-0.24, RED]] as const) { k.paint(c, metal).box(0.22, 0.44, 0.34, { at: [x, 1.25, 2.3], rot: [0, 0.03, 0], cut: 0.035 }); if (near) k.paint(c, metal).tube([[x, 1.47, 2.2], [x, 1.54, 2.24], [x, 1.54, 2.38], [x, 1.47, 2.42]], 0.018, 5).cyl(0.035, 0.035, 0.05, 7, { at: [x, 1.49, 2.16] }) }
    for (const z of [1.5, 1.86, 2.3]) cable([[-0.84, 1.06, z], [-0.66, 1.49, z], [0.0, 1.5, z], [0.3, z < 2.2 ? 1.69 : 1.42, z], [0.62, 1.34, z], [0.84, 1.06, z]], 0.018, 0x2a2620)
    k.paint(IRON, metal).tube([[0.3, 1.3, 0.55], [0.3, 1.66, 0.6]], 0.03, 6).paint(PALE, metal).lathe([[0.03, 0], [0.2, 0.05], [0.35, 0.17], [0.335, 0.19], [0.18, 0.08], [0.001, 0.05]], 14, { at: [0.3, 1.68, 0.6], rot: [-0.8, 0, -0.45] }).paint(STEEL, bare).tube([[0.33, 1.7, 0.58], [0.45, 1.86, 0.38]], 0.012, 5)
    k.paint(STEEL, bare).tube([[-0.25, 1.35, 0.3], [-0.27, 1.9, 0.45], [-0.3, 2.35, 0.75]], [0.016, 0.011, 0.005], 5).tube([[-0.4, 1.25, 0.5], [-0.44, 1.75, 0.66]], [0.014, 0.006], 5)
    k.paint(IRON, metal).cyl(0.07, 0.07, 0.06, 8, { at: [0, 1.57, -0.75] }).paint(0xff8a20, { glow: 1.1, rough: 0.2 }).lathe([[0.05, 0], [0.05, 0.06], [0.03, 0.1]], 8, { at: [0, 1.6, -0.75] })
    // ---- Back: a loading ramp, which is what you look at most of the time
    k.paint(0x131315).box(1.72, 1.16, 0.1, { at: [0, 0.33, 3.46], cut: 0 })
    k.group({ at: [0, 0.32, 3.53], rot: [-0.0, 0, 0] }, () => {
      k.paint(IRON, metal); for (const s of [-1, 1]) k.box(0.14, 1.2, 0.18, { at: [s * 0.82, 0, 0], cut: 0.03 }).box(1.78, 0.13, 0.2, { at: [0, s * 0.57, 0], cut: 0.03 })
      for (let i = 0; i < 3; i++) { k.paint([PALE, PALE, PRIMER][i], metal).box(1.46, 0.325, 0.07, { at: [0, 0.335 - i * 0.335, 0.03], cut: 0.014 }); if (near) k.paint(DARK, metal).box(1.3, 0.03, 0.05, { at: [0, 0.17 - i * 0.335, 0.08], cut: 0.01 }) }
      if (near) for (let i = 0; i < 7; i++) k.paint(i % 2 ? 0x1a1a1c : 0xa87a1e, metal).plate([[-0.1, -0.05], [0.1, -0.05], [0.16, 0.05], [-0.04, 0.05]], 0.02, { at: [-0.63 + i * 0.205, -0.45, 0.085], cut: 0.003 })
      for (const s of [-1, 1]) { k.paint(DARK, metal).cyl(0.045, 0.045, 0.6, 8, { at: [s * 0.67, 0.15, 0.13] }).paint(STEEL, bare).cyl(0.024, 0.024, 0.5, 7, { at: [s * 0.67, -0.3, 0.13] }); lamp([s * 0.9, -0.42, 0.16], [0, 3.1416, 0], 0.085, 0xff4020, 1.1) }
      k.paint(STEEL, bare).tube([[-0.18, -0.24, 0.08], [-0.18, -0.24, 0.16], [0.18, -0.24, 0.16], [0.18, -0.24, 0.08]], 0.018, 6)
    })
    k.paint(IRON, metal).box(1.2, 0.1, 0.3, { at: [0, -0.34, 3.4], rot: [0.5, 0, 0], cut: 0.03 }).paint(STEEL, bare).tube([[0, -0.42, 3.4], [0, -0.45, 3.68], [0, -0.35, 3.74], [0, -0.3, 3.66]], 0.03, 6) // tow hook
  }, (p, n, c) => {
    // Dust from below, soot behind the fans, sun on top, and nothing quite the same colour twice
    const l = blot(p.x * 1.3 + 7, p.y * 1.3, p.z * 1.3), low = Math.max(0, Math.min(1, (-0.25 - p.y) / 0.8)), soot = Math.max(0, Math.min(1, (p.z - 2.1) / 1.6)) * (Math.abs(p.x) > 1.1 ? 0.45 : 0.12), g = 0.95 + l * 0.15
    c.multiplyScalar(g * (1 - soot * 0.6) * (1 + Math.max(0, n.y) * 0.1)); DUST.setRGB(0.19, 0.13, 0.075); c.lerp(DUST, low * 0.45 + Math.max(0, l) * 0.12)
  })
  return k.done()
}
const DUST = new THREE.Color()
/** Big soft blotches, about -1 to 1. */
const blot = (x: number, y: number, z: number) => (Math.sin(x * 2.1 + Math.sin(z * 1.7) * 1.3) + Math.sin(y * 2.9 + z * 1.3 + 2) + Math.sin(z * 3.1 - x * 1.9 + Math.sin(y * 2.3)) ) / 3

/** One leg, from its hinge down to the ground: a strut that gives, a brace, a hose and a foot with claws. */
export function buildLeg(i: number) {
  const k = new Kit('leg' + i), { at: [, y], side: s } = LEGS[i], foot = -1.5 - y, big = s ? 1 : 0.85, lean = s * 0.38
  k.paint(IRON, metal).cyl(0.11 * big, 0.11 * big, 0.5 * big, 10, { rot: [0, 0, 1.571] })
  k.paint(IRON, metal).tube([[0, 0, 0], [lean * 0.62, foot * 0.58, 0]], [0.095 * big, 0.08 * big], 9).paint(0x9a9c9a, bare).tube([[lean * 0.55, foot * 0.5, 0], [lean, foot + 0.12, 0]], 0.05 * big, 8)
  k.paint(STEEL, bare).lathe([[0.1 * big, 0], [0.12 * big, 0.02], [0.12 * big, 0.06], [0.1 * big, 0.08]], 10, { at: [lean * 0.58, foot * 0.56, 0], rot: [0, 0, lean * 1.1] })
  for (const x of [-1, 1]) k.paint(IRON, metal).tube([[x * 0.14 * big, -0.02, s ? -0.42 : 0.4], [lean * 0.6 + x * 0.05, foot * 0.55, 0]], 0.032, 6)
  if (!Kit.far) { k.paint(IRON, metal).tube([[lean * 0.66, foot * 0.62, 0.07], [lean * 0.8, foot * 0.72, 0.2], [lean * 0.98, foot + 0.17, 0.07]], 0.026, 5).paint(RUBBER, { rough: 0.7 }).tube([[0.05, 0, 0.1], [lean * 0.4 + 0.08, foot * 0.4, 0.13], [lean * 0.9 + 0.06, foot + 0.2, 0.06]], 0.016, 5) }
  k.group({ at: [lean, foot, 0], scale: [big, 1, big] }, () => {
    k.paint(DARK, metal).lathe([[0.25, 0], [0.27, 0.03], [0.23, 0.075], [0.1, 0.11], [0.07, 0.16]], 12).paint(RUST, metal)
    for (const a of [0.5, -0.5, 2.64, -2.64]) k.group({ rot: [0, a, 0] }, () => k.box(0.15, 0.06, 0.3, { at: [0, 0.035, -0.3], cut: 0.02, top: [0.8, 0.9] }))
  })
  return k.done()
}
