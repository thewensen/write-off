import * as THREE from 'three'
import { makeRng, type Rng } from '../core/rng'
import { letGoOf } from '../render/memory'

/**
 * Small pictures of real sprigs, drawn leaf by leaf when the game starts. A card with one of these on it is a twig full of leaves, with the sky showing between them.
 * Red is light and dark (veins, rims), green tells one leaf from the next, blue is wood instead of leaf, alpha is where there is anything at all. The stalk comes in at the bottom.
 */
const N = 256
/** `blade` is filled from edge to edge: it is for leaves that have a shape of their own. */
export const LEAF = { feather: 0, sprig: 1, tuft: 2, plume: 3, frond: 4, vine: 5, tall: 6, blade: 7 } as const
export type Leaf = keyof typeof LEAF

class Card {
  readonly px = new Float32Array(N * N * 4)
  constructor(readonly r: Rng) { for (let i = 0; i < N * N; i++) { this.px[i * 4] = 0.5; this.px[i * 4 + 1] = 0.5 } }
  private lay(x: number, y: number, a: number, tone: number, own: number, wood: number) {
    if (a <= 0 || x < 1 || y < 0 || x > N - 2 || y > N - 2) return
    const i = (y * N + x) * 4, p = this.px; p[i] += (tone - p[i]) * a; p[i + 1] += (own - p[i + 1]) * a; p[i + 2] += (wood - p[i + 2]) * a; p[i + 3] = Math.max(p[i + 3], a)
  }
  /** One leaf from its stalk at (x, y), pointing along `a`. `full` is where it is widest, 0 to 1. */
  leaf(x: number, y: number, a: number, long: number, wide: number, tone = 0.5, full = 0.4) {
    const ca = Math.cos(a), sa = Math.sin(a), own = this.r(), lit = tone + (this.r() - 0.5) * 0.24, R = long + 2, pow = Math.log(0.5) / Math.log(full), bend = (this.r() - 0.5) * 0.3
    for (let py = Math.floor(y - R); py <= y + R; py++) for (let px = Math.floor(x - R); px <= x + R; px++) {
      const dx = px + 0.5 - x, dy = py + 0.5 - y, u = (dx * ca + dy * sa) / long; if (u < 0 || u > 1) continue
      const v = -dx * sa + dy * ca - bend * long * u * u, w = wide * Math.sin(Math.PI * u ** pow), side = v / Math.max(w, 0.5)
      this.lay(px, py, Math.min(1, w - Math.abs(v) + 0.5), lit + (side > 0 ? 0.07 : -0.05) + (Math.abs(v) < wide * 0.13 ? 0.14 : 0) - Math.abs(side) ** 4 * 0.1, own, 0)
    }
  }
  /** A stem through points, getting thinner. Returns where it is and which way it goes at 0 to 1. */
  stem(pts: [number, number][], r0: number, r1: number, wood = 1, tone = 0.45) {
    const at = (t: number): [number, number, number] => { const [a, b, c] = pts, x = (1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0], y = (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1]; return [x, y, Math.atan2((1 - t) * (b[1] - a[1]) + t * (c[1] - b[1]), (1 - t) * (b[0] - a[0]) + t * (c[0] - b[0]))] }
    const own = this.r()
    for (let i = 0, n = 300; i <= n; i++) { const t = i / n, [x, y] = at(t), r = r0 + (r1 - r0) * t, R = Math.ceil(r + 1); for (let py = -R; py <= R; py++) for (let px = -R; px <= R; px++) { const X = Math.floor(x) + px, Y = Math.floor(y) + py, d = X + 0.5 - x; this.lay(X, Y, Math.min(1, r + 0.5 - Math.hypot(d, Y + 0.5 - y)), tone - (d / r) * 0.14, own, wood) } }
    return at
  }
}

const DRAW: Record<Leaf, (c: Card) => void> = {
  // Acacia: a twig with feathery leaves on it, each a stalk with tiny leaflets in pairs, and plenty of air between.
  feather: (c) => {
    const { r } = c, main = c.stem([[128, 0], [114 + r() * 28, 100], [128, 176]], 2.2, 1)
    for (let i = 0; i < 11; i++) {
      const t = 0.14 + i * 0.086, [x, y, a] = main(Math.min(1, t)), s = i % 2 ? 1 : -1, b = i === 10 ? a : a - s * (1.05 - t * 0.5 + (r() - 0.5) * 0.25), L = (i === 10 ? 74 : 108 - t * 34) * (0.85 + r() * 0.2), ex = x + Math.cos(b) * L, ey = y + Math.sin(b) * L
      const side = c.stem([[x, y], [(x + ex) / 2, (y + ey) / 2 + 9], [ex, ey - 3]], 0.9, 0.5, 0.5), n = Math.round(L / 5.6), tone = 0.38 + r() * 0.24
      for (let j = 2; j <= n; j++) { const q = j / n, [u, v, w] = side(q), l = 8.5 * Math.sin(Math.PI * (0.2 + q * 0.68)) + 3; for (const k of [1, -1]) if (r() < 0.92) c.leaf(u, v, w + k * 1.1, l, 1.75, tone - (k < 0 ? 0.05 : 0)) }
    }
  },
  // Small hard oval leaves on a forked twig.
  sprig: (c) => {
    const { r } = c, arm = (p: [number, number][], r0: number, n: number, size: number) => { const s = c.stem(p, r0, 0.8); for (let i = 0; i < n; i++) { const t = 0.16 + (i / n) * 0.84, [x, y, a] = s(t); c.leaf(x, y, a + (i % 2 ? 1 : -1) * (0.55 + r() * 0.6), size * (0.75 + r() * 0.5), size * 0.19, 0.38 + r() * 0.22, 0.55) } const [x, y, a] = s(1); c.leaf(x, y, a, size, size * 0.19, 0.55, 0.55) }
    arm([[128, 0], [122, 120], [134, 205]], 2.4, 15, 36); arm([[127, 50], [90, 90], [52, 150]], 1.7, 9, 31); arm([[127, 70], [170, 110], [206, 166]], 1.7, 9, 31)
  },
  tuft: (c) => blades(c, 46, 120, 235, 2.7),
  // The feathery head of tall grass.
  plume: (c) => {
    const { r } = c, s = c.stem([[128, 0], [126, 120], [140, 232]], 2.2, 0.8, 0.3)
    for (let i = 0; i < 150; i++) { const t = 0.2 + (i / 150) * 0.8, [x, y, a] = s(t), w = Math.sin(Math.PI * (t - 0.14) / 0.9) * 1.1; c.leaf(x, y, a + (r() - 0.5) * 1.7 * w, 15 + r() * 36 * w, 1.7, 0.45 + r() * 0.3) }
  },
  // A fern frond, which gets wider and then narrower again.
  frond: (c) => {
    const { r } = c, s = c.stem([[128, 0], [128, 120], [128, 246]], 3, 1, 0.55)
    for (let i = 0; i < 34; i++) { const t = 0.05 + (i / 34) * 0.94, [x, y, a] = s(t), l = 116 * Math.min(1, t * 3.2 + 0.25) * (1 - t ** 2.4) + 6; for (const k of [-1, 1]) if (r() < 0.96) c.leaf(x, y, a + k * (1.28 - t * 0.5 + (r() - 0.5) * 0.12), l * (0.88 + r() * 0.16), 3.1, 0.4 + r() * 0.16, 0.3) }
  },
  // Hanging strands with leaves in pairs.
  vine: (c) => {
    const { r } = c
    for (let j = 0; j < 6; j++) { const x0 = 30 + j * 39, L = 170 + r() * 76, s = c.stem([[x0 * 0.35 + 83, 0], [x0 + (r() - 0.5) * 30, L * 0.5], [x0 + (r() - 0.5) * 26, L]], 1.5, 0.7, 0.8), n = Math.round(L / 10); for (let i = 2; i <= n; i++) { const [x, y, a] = s(i / n), l = 21 * (1.1 - 0.45 * (i / n)); for (const k of [-1, 1]) if (r() < 0.9) c.leaf(x, y, a + k * (0.5 + r() * 0.5), l, 3.5, 0.36 + r() * 0.26, 0.38) } }
  },
  tall: (c) => { const { r } = c; blades(c, 30, 130, 225, 2.3); for (let i = 0; i < 8; i++) { const x = 84 + r() * 88, e = x + (x - 128) * 1.1 + (r() - 0.5) * 30, h = 195 + r() * 44, s = c.stem([[x, 0], [x, h * 0.6], [e, h]], 1, 0.7, 0.1, 0.6); for (let j = 0; j < 22; j++) { const [u, v, a] = s(0.74 + j * 0.012); c.leaf(u, v, a + (r() - 0.5) * 0.9, 10, 1.7, 0.62) } } },
  blade: (c) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, v = Math.abs(x / N - 0.5) * 2, f = Math.sin(x * 0.83) * 0.03 + Math.sin(x * 0.31 + 1) * 0.03; c.px[i] = 0.5 + f + (v < 0.12 ? 0.12 : 0) - v ** 3 * 0.12; c.px[i + 1] = 0.5; c.px[i + 3] = 1 } },
}
/** Grass, back to front: the blades behind are darker. */
function blades(c: Card, n: number, low: number, high: number, wide: number) {
  const { r } = c
  for (let i = 0; i < n; i++) { const t = (r() - 0.5) * 2, x = 128 + t * 62, h = (low + (high - low) * r()) * (1 - Math.abs(t) * 0.25), e = x + t * 62 + (r() - 0.5) * 60, droop = r() < 0.3 ? 0.84 : 1, tone = 0.3 + (i / n) * 0.34; c.stem([[x, 0], [x + t * 12, h * 0.62], [Math.max(6, Math.min(250, e)), h * droop]], wide * (0.7 + r() * 0.5), 0.4, 0, tone) }
}

/** Every picture as plain bytes, one after another. */
export function drawLeaves(): Uint8Array<ArrayBuffer> {
  const names = Object.keys(LEAF) as Leaf[], out = new Uint8Array(N * N * 4 * names.length)
  names.forEach((name, i) => { const c = new Card(makeRng('leaf-' + name)); DRAW[name](c); for (let j = 0; j < c.px.length; j++) out[i * N * N * 4 + j] = Math.round(Math.max(0, Math.min(1, c.px[j])) * 255) })
  return out
}
export const leaves = (() => {
  const t = new THREE.DataArrayTexture(drawLeaves(), N, N, Object.keys(LEAF).length)
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  return letGoOf(t)
})()
