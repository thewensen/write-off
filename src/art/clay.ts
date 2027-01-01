import { Euler, Matrix3, Matrix4 } from 'three'
import { v3, type V3 } from '../core/math'

type P3 = [number, number, number]
interface Lump { f: (x: number, y: number, z: number) => number; k: number; cut: boolean; x: number; y: number; z: number; r: number; both: boolean }
export interface Soft { /** How far it melts into what is already there, metres. */ k?: number; /** Take away instead of adding. */ cut?: boolean; /** Also on the other side: x is mirrored. */ both?: boolean; rot?: P3 }
export interface Skinned { pos: Float32Array; nor: Float32Array; light: Float32Array; quads: Uint32Array }

/**
 * Soft shapes that grow into each other, for what a lathe and a box cannot make: muscle, cloth, faces, worn rock.
 * Every lump is a distance. They are melted together, pushed about by `fold`, and a skin of four-sided faces is laid over the result.
 * Creases come out darker and edges lighter, the way a painter would do it.
 */
export class Clay {
  private lumps: Lump[] = []
  private folds: ((x: number, y: number, z: number, d: number) => number)[] = []
  constructor(readonly cell: number) {}

  ball(at: P3, r: P3 | number, s: Soft = {}) {
    const [a, b, c] = typeof r === 'number' ? [r, r, r] : r, turn = back(s.rot), least = Math.min(a, b, c)
    return this.add(s, at, Math.max(a, b, c), (x, y, z) => {
      if (turn) { const t = turn.elements, X = t[0] * x + t[3] * y + t[6] * z, Y = t[1] * x + t[4] * y + t[7] * z; z = t[2] * x + t[5] * y + t[8] * z; x = X; y = Y }
      const p = Math.hypot(x / a, y / b, z / c), q = Math.hypot(x / (a * a), y / (b * b), z / (c * c))
      return q < 1e-9 ? -least : (p * (p - 1)) / q
    })
  }
  /** A limb along points with a radius at each. `wide` stretches it sideways (x) and `deep` front to back (z). */
  limb(pts: P3[], rad: number | number[], s: Soft & { wide?: number; deep?: number } = {}) {
    const R = (i: number) => (typeof rad === 'number' ? rad : rad[i]), w = s.wide ?? 1, e = s.deep ?? 1, small = Math.min(w, e, 1)
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]], dx = (b[0] - a[0]) / w, dy = b[1] - a[1], dz = (b[2] - a[2]) / e, l = dx * dx + dy * dy + dz * dz || 1e-9, ra = R(i), rb = R(i + 1), mid: P3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], ox = (a[0] - mid[0]) / w, oy = a[1] - mid[1], oz = (a[2] - mid[2]) / e
      this.add({ k: 0.012, ...s }, mid, Math.hypot(b[0] - a[0], dy, b[2] - a[2]) / 2 + Math.max(ra, rb) * Math.max(w, e, 1), (x, y, z) => {
        const px = x / w - ox, py = y - oy, pz = z / e - oz, t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / l))
        return (Math.hypot(px - t * dx, py - t * dy, pz - t * dz) - ra - (rb - ra) * t) * small
      })
    }
    return this
  }
  block(at: P3, half: P3, s: Soft & { round?: number } = {}) {
    const o = Math.min(s.round ?? 0.01, ...half), [a, b, c] = half.map((h) => h - o), turn = back(s.rot)
    return this.add(s, at, Math.hypot(...half), (x, y, z) => {
      if (turn) { const t = turn.elements, X = t[0] * x + t[3] * y + t[6] * z, Y = t[1] * x + t[4] * y + t[7] * z; z = t[2] * x + t[5] * y + t[8] * z; x = X; y = Y }
      const X = Math.abs(x) - a, Y = Math.abs(y) - b, Z = Math.abs(z) - c
      return Math.hypot(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) + Math.min(Math.max(X, Y, Z), 0) - o
    })
  }
  /** Any other distance, inside a ball of radius r round `at`. It gets coordinates from there. */
  add(s: Soft, at: P3, r: number, f: Lump['f']) { this.lumps.push({ f, k: s.k ?? 0.02, cut: !!s.cut, x: at[0], y: at[1], z: at[2], r, both: !!s.both }); return this }
  /** Pushes the surface out by what `f` gives back, metres. */
  fold(f: (x: number, y: number, z: number, d: number) => number) { this.folds.push(f); return this }

  at(x0: number, y: number, z: number): number {
    let d = 1e3
    for (const l of this.lumps) {
      const x = l.both ? Math.abs(x0) : x0, X = x - l.x, Y = y - l.y, Z = z - l.z, far = Math.hypot(X, Y, Z) - l.r
      if (l.cut) { if (-far < d - l.k - 0.001 || far > l.k) continue } else if (far > d + l.k && far > 0) continue
      const e = l.cut ? -l.f(X, Y, Z) : l.f(X, Y, Z), h = Math.max(l.k - Math.abs(d - e), 0) / (l.k || 1)
      d = l.cut ? Math.max(d, e) + h * h * l.k * 0.25 : Math.min(d, e) - h * h * l.k * 0.25
    }
    if (d < 0.08 && d > -0.08) for (const f of this.folds) d -= f(x0, y, z, d)
    return d
  }

  /** A number that changes when the shape does, to tell whether what was carved beforehand is still right. */
  get mark() { let s = this.cell; for (const l of this.lumps) for (const [i, k] of [[0.3, 0.2], [0.5, -0.4], [-0.7, 0.6]]) s += this.at(l.x + l.r * i, l.y + l.r * k, l.z + l.r * i * 0.7) * (1 + i); return Math.round(s * 1e5) / 1e5 }

  skin(): Skinned {
    const s = this.cell, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
    for (const l of this.lumps) if (!l.cut) { const c = [l.x, l.y, l.z]; for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c[i] - l.r); hi[i] = Math.max(hi[i], c[i] + l.r) } if (l.both) { lo[0] = Math.min(lo[0], -l.x - l.r); hi[0] = Math.max(hi[0], -l.x + l.r) } }
    const B = 5, n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i] + s * 6) / s / B) * B + 1), o = lo.map((v) => v - s * 3 + s * 0.37), [nx, ny, nz] = n, val = new Float32Array(nx * ny * nz), id = (i: number, j: number, k: number) => i + nx * (j + ny * k)
    // First in big steps, to find the blocks the surface runs through. Only those are worked out in full.
    val.fill(1); const need = new Uint8Array(val.length), reach = s * B * 0.5 * Math.sqrt(3) * 1.35 + s * 2
    for (let k = 0; k < nz - 1; k += B) for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
      const d = this.at(o[0] + (i + B / 2) * s, o[1] + (j + B / 2) * s, o[2] + (k + B / 2) * s), full = Math.abs(d) < reach
      if (full || d < 0) for (let c = 0; c <= B; c++) for (let b = 0; b <= B; b++) for (let a = 0; a <= B; a++) { const q = id(i + a, j + b, k + c); if (full) need[q] = 1; else if (!need[q]) val[q] = -1 }
    }
    for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) if (need[q]) val[q] = this.at(o[0] + i * s, o[1] + j * s, o[2] + k * s)
    // One corner in every cell the surface crosses, at the middle of its crossings.
    const pos: number[] = [], quads: number[] = [], which = new Int32Array(val.length).fill(-1), step = [1, nx, nx * ny]
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const q = id(i, j, k); let mask = 0
      for (let c = 0; c < 8; c++) if (val[q + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * nx * ny] < 0) mask |= 1 << c
      if (!mask || mask === 255) continue
      let X = 0, Y = 0, Z = 0, m = 0
      for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) { if (c >> a & 1) continue; const e = c | 1 << a; if ((mask >> c & 1) === (mask >> e & 1)) continue
        const v0 = val[q + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * nx * ny], v1 = val[q + (e & 1) + (e >> 1 & 1) * nx + (e >> 2) * nx * ny], t = v0 / (v0 - v1); X += (c & 1) + (a === 0 ? t : 0); Y += (c >> 1 & 1) + (a === 1 ? t : 0); Z += (c >> 2) + (a === 2 ? t : 0); m++ }
      which[q] = pos.length / 3; pos.push(o[0] + (i + X / m) * s, o[1] + (j + Y / m) * s, o[2] + (k + Z / m) * s)
    }
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const q = id(i, j, k), inside = val[q] < 0
      for (let a = 0; a < 3; a++) {
        if (inside === val[q + step[a]] < 0) continue
        const u = step[(a + 1) % 3], v = step[(a + 2) % 3], f = [which[q], which[q - u], which[q - u - v], which[q - v]]; if (f.some((x) => x < 0)) continue
        if (inside) quads.push(f[0], f[1], f[2], f[3]); else quads.push(f[3], f[2], f[1], f[0])
      }
    }
    const count = pos.length / 3, P = Float32Array.from(pos), N = new Float32Array(count * 3), L = new Float32Array(count), g = v3(), e = s * 0.45, h = s * 2.2
    for (let i = 0; i < count; i++) {
      let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
      for (let pass = 0; pass < 2; pass++) { // settle on the true surface, which the grid only comes near
        g.set(this.at(x + e, y, z) - this.at(x - e, y, z), this.at(x, y + e, z) - this.at(x, y - e, z), this.at(x, y, z + e) - this.at(x, y, z - e)); const len = g.length() || 1, d = this.at(x, y, z); g.divideScalar(len)
        if (pass === 0) { const m = Math.max(-s * 0.5, Math.min(s * 0.5, d)); x -= g.x * m; y -= g.y * m; z -= g.z * m }
      }
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; N[i * 3] = g.x; N[i * 3 + 1] = g.y; N[i * 3 + 2] = g.z
      const open = this.at(x + g.x * h, y + g.y * h, z + g.z * h) / h, full = -this.at(x - g.x * h, y - g.y * h, z - g.z * h) / h
      L[i] = (0.5 + 0.5 * Math.max(0, Math.min(1, open * 1.25 - 0.2))) * (1 + 0.45 * Math.max(0, Math.min(1, (0.86 - full) * 1.4)))
    }
    return { pos: P, nor: N, light: L, quads: Uint32Array.from(quads) }
  }
}
function back(rot?: P3) { return rot ? new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...rot))).transpose() : null }

/** Cloth bunched up round a joint: rings that wander, strongest at the joint. `along` is the way the limb runs. */
export function bunch(at: V3, along: V3, size: number, gap: number, deep: number) {
  const a = along.clone().normalize()
  return (x: number, y: number, z: number) => {
    const X = x - at.x, Y = y - at.y, Z = z - at.z, l = X * X + Y * Y + Z * Z; if (l > size * size) return 0
    const t = X * a.x + Y * a.y + Z * a.z, w = (1 - l / (size * size)), side = Math.sin((X * 1.7 + Z * 2.3 + Y * 0.9) * (3.2 / size))
    const s = Math.sin((t / gap + side * 0.42) * 6.283); return (s > 0 ? s * 0.7 : s) * deep * w * w
  }
}
/** Long soft creases that hang down and drift to one side. */
export const drape = (gap: number, deep: number, from: number, to: number) => (x: number, y: number, z: number) => {
  const k = Math.max(0, Math.min(1, (y - from) / (to - from))), w = Math.sin(k * 3.1416); if (w <= 0) return 0
  const s = Math.sin((Math.atan2(x, -z) * 1.1 / gap) + y * 9 + Math.sin(y * 21 + x * 13) * 0.8); return (s > 0 ? s * 0.5 : s) * deep * w
}
