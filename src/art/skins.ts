import * as THREE from 'three'
import { makeRng, type Rng } from '../core/rng'
import { smooth } from '../core/math'
import { letGoOf } from '../render/memory'
import { fbm } from '../render/noise'

/**
 * Hand-inked surfaces, drawn stroke by stroke when the game starts. Every sheet repeats without a seam.
 * Red is height, low to high: hollows gather dust and stay dull, high spots are rubbed smooth, so it is also the roughness map. Alpha is black ink. Green and blue are slope: a normal map, worked out from the clean heights in `RELIEF`
 * and never from the pen strokes, so a bump is always something in the material and not a scratch.
 */
const N = 512
/** Sheet number and how many metres it covers. */
export const SKIN = { paint: 0, rock: 1, wood: 2, cloth: 3, sand: 4, leaf: 5, flesh: 6, bark: 7, brick: 8, board: 9, plaster: 10 } as const
export type Skin = keyof typeof SKIN
export const METRES: Record<Skin, number> = { paint: 3.2, rock: 4, wood: 1.8, cloth: 1.1, sand: 5, leaf: 2.2, flesh: 0.7, bark: 1.6, brick: 2.4, board: 2.2, plaster: 3.4 }

const NAMES = Object.keys(SKIN) as Skin[] // in sheet order

class Sheet {
  tone = new Float32Array(N * N).fill(0.55); high = new Float32Array(N * N); ink = new Float32Array(N * N)
  constructor(readonly r: Rng) {}
  each(f: (x: number, y: number, i: number) => void) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f(x / N, y / N, y * N + x) }
  /** A round dab of the pen, in pixels. */
  dab(cx: number, cy: number, rad: number, f: (i: number, a: number, dx: number, dy: number) => void) {
    const R = Math.ceil(rad + 1)
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const px = Math.floor(cx) + x, py = Math.floor(cy) + y, dx = px + 0.5 - cx, dy = py + 0.5 - cy, a = Math.min(1, Math.max(0, rad + 0.5 - Math.hypot(dx, dy)))
      if (a > 0) f(((py % N + N) % N) * N + ((px % N + N) % N), a, dx, dy)
    }
  }
  /** A pen stroke that starts thin, swells and tapers off, and never runs quite straight. */
  stroke(x: number, y: number, angle: number, len: number, wide: number, curl = 0.05, dark = 1, raise = 0) {
    const turn = (this.r() - 0.5) * curl
    for (let s = 0; s < len; s++) {
      const k = s / len, w = wide * Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.12)) * (0.85 + this.r() * 0.3)
      this.dab(x, y, w, (i, a) => { this.ink[i] = Math.max(this.ink[i], a * dark); this.high[i] = Math.min(this.high[i], this.high[i] - raise * a) })
      angle += turn + (this.r() - 0.5) * curl; x += Math.cos(angle); y += Math.sin(angle)
    }
  }
  /** A patch of parallel hatching. */
  hatch(x: number, y: number, angle: number, count: number, len: number, wide = 0.9, gap = 7) {
    for (let i = 0; i < count; i++) this.stroke(x - Math.sin(angle) * i * gap + (this.r() - 0.5) * 6, y + Math.cos(angle) * i * gap + (this.r() - 0.5) * 6, angle + (this.r() - 0.5) * 0.12, len * (0.6 + this.r() * 0.5) * (1 - Math.abs(i / count - 0.45)), wide, 0.015, 0.85)
  }
  pack(out: Uint8Array, layer: number, relief: Relief) {
    const h = new Float32Array(N * N), byte = (v: number) => Math.min(255, Math.max(0, v * 255))
    this.each((x, y, i) => { h[i] = relief.height ? relief.height(x, y) : this.high[i] })
    let mid = 0, wide = 0; for (const v of h) mid += v / h.length; for (const v of h) wide += (v - mid) ** 2 / h.length
    wide = Math.sqrt(wide) || 1
    let sum = 0; for (let i = 0; i < N * N; i++) { const e = h[(i & ~(N - 1)) | ((i + 1) & (N - 1))] - h[i], n = h[(i + N) % (N * N)] - h[i]; sum += e * e + n * n }
    const bump = relief.steep / (4 * Math.sqrt(sum / N / N)) // every material is scaled to its own average slope
    let o = layer * N * N * 4
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, l = y * N + ((x + N - 1) & (N - 1)), r = y * N + ((x + 1) & (N - 1)), d = ((y + N - 1) & (N - 1)) * N + x, u = ((y + 1) & (N - 1)) * N + x
      out[o++] = byte(0.5 + (h[i] - mid) / wide * 0.2); out[o++] = byte(0.5 + (h[r] - h[l]) * bump); out[o++] = byte(0.5 + (h[u] - h[d]) * bump); out[o++] = byte(this.ink[i])
    }
  }
}

/** How a material stands up. `steep` is its average slope; without a height, the sheet's own is used. */
interface Relief { height?: (x: number, y: number) => number; steep: number }
const ridge = (v: number) => 1 - Math.min(1, Math.abs(v - 0.5) * 5) // noise folded into creases
const RELIEF: Record<Skin, Relief> = {
  // Beaten sheet metal: shallow dents, a slight tooth, and pits where it has corroded.
  paint: (() => { const dent = fbm('n-dent', 5, 2), tooth = fbm('n-tooth', 48, 2), rot = fbm('n-rot', 6, 4), pit = fbm('n-pit', 30, 2); return { steep: 0.13, height: (x: number, y: number) => dent(x, y) * 1.6 + tooth(x, y) * 0.05 - smooth(0.55, 0.68, rot(x, y)) * (0.06 + pit(x, y) * 0.22) } })(),
  // Broken faces at different heights, split by cracks, with grit on top.
  rock: (() => {
    const warp = fbm('n-warp', 4, 4), crack = fbm('n-crack', 4, 4), grit = fbm('n-grit', 26, 3), r = makeRng('n-rock'), G = 6, pts = Array.from({ length: G * G }, () => [r(), r(), r(), r() - 0.5, r() - 0.5])
    return { steep: 0.62, height: (x: number, y: number) => {
      const wx = x * G + (warp(x, y) - 0.5) * 2, wy = y * G + (warp(y, x) - 0.5) * 2; let top = -9
      for (let gy = Math.floor(wy) - 1; gy <= Math.floor(wy) + 1; gy++) for (let gx = Math.floor(wx) - 1; gx <= Math.floor(wx) + 1; gx++) {
        const p = pts[((gy % G + G) % G) * G + ((gx % G + G) % G)], dx = gx + p[0] - wx, dy = gy + p[1] - wy
        top = Math.max(top, p[2] * 0.5 + dx * p[3] * 0.8 + dy * p[4] * 0.8 - (dx * dx + dy * dy) * 0.55) // the highest slab wins, so slabs meet in a crease
      }
      return top * 0.9 + warp(x, y) * 0.5 - ridge(crack(x, y)) ** 4 * 0.1 + grit(x, y) * 0.16
    } }
  })(),
  // Four boards side by side, rounded at the edges, with the grain standing up along them.
  wood: (() => { const grain = fbm('n-grain', 20, 3, 2), bow = fbm('n-bow', 4, 2, 1); return { steep: 0.3, height: (x: number, y: number) => { const e = (x * 4) % 1; return smooth(0, 0.07, Math.min(e, 1 - e)) * 0.16 + grain(x, y) * 0.3 + bow(x, y) * 0.3 } } })(),
  // Soft folds and a felted nap. No regular weave: on a sleeve that reads as rows of lines.
  cloth: (() => { const fold = fbm('n-fold', 4, 3), nap = fbm('n-nap', 36, 2); return { steep: 0.13, height: (x: number, y: number) => fold(x, y) * 0.9 + nap(x, y) * 0.05 } })(),
  // Wind ripples that come and go, loose grains, and a few buried stones.
  sand: (() => {
    const fade = fbm('n-fade', 4, 3), grain = fbm('n-sand', 60, 3), lump = fbm('n-lump', 7, 4), clod = fbm('n-clod', 22, 3), crack = fbm('n-dry', 9, 4), r = makeRng('n-stones'), stones = Array.from({ length: 150 }, () => [r(), r(), 0.003 + r() ** 4 * 0.02, 0.6 + r() * 0.5])
    return { steep: 0.3, height: (x: number, y: number) => {
      let up = 0; for (const [a, b, z, k] of stones) { let dx = Math.abs(x - a), dy = Math.abs(y - b) / k; if (dx > 0.5) dx = 1 - dx; if (dy > 0.5) dy = 1 - dy; if (dx < z && dy < z) up = Math.max(up, Math.sqrt(Math.max(0, 1 - (dx * dx + dy * dy) / z / z)) * z * 5) }
      const loose = smooth(0.42, 0.6, fade(x, y)) // trodden flat in one place, crumbly in the next
      return lump(x, y) * 0.16 + Math.max(0, clod(x, y) - 0.46) * 0.24 * loose + grain(x, y) * (0.03 + 0.03 * loose) - ridge(crack(x, y)) ** 12 * 0.035 * (1 - loose) + up
    } }
  })(),
  leaf: { steep: 0.34 },
  // Pores and faint creases. Kept low, or a face turns into a mask.
  flesh: (() => { const soft = fbm('n-soft', 5, 2), pore = fbm('n-pore', 44, 2); return { steep: 0.09, height: (x: number, y: number) => soft(x, y) * 0.5 + pore(x, y) * 0.06 } })(),
  // Long plates with deep furrows between them.
  bark: (() => { const plate = fbm('n-plate', 7, 3, 2), rough = fbm('n-rough', 24, 2, 10); return { steep: 0.7, height: (x: number, y: number) => -(ridge(plate(x, y)) ** 2) * 0.5 + rough(x, y) * 0.2 } })(),
  // Walls: the sheets below draw their own heights, so the joints you see are the joints you feel.
  brick: { steep: 0.5 }, board: { steep: 0.34 }, plaster: { steep: 0.24 },
}

/** Three flat shades instead of a smooth blend. */
const steps = (v: number, n = 3) => { const s = v * n, f = Math.floor(s); return (f + smooth(0.42, 0.58, s - f)) / n }

function paint(s: Sheet) {
  const fade = fbm('p-fade', 3, 3), chip = fbm('p-chip', 6, 5), { r } = s
  s.each((x, y, i) => {
    const c = chip(x, y), bare = smooth(0.695, 0.702, c)
    s.tone[i] = 0.42 + steps(fade(x, y)) * 0.3 - bare * 0.26 + smooth(0.685, 0.69, c) * (1 - bare) * 0.35
    s.ink[i] = smooth(0.012, 0.004, Math.abs(c - 0.702)) * (0.5 + fade(y, x) * 0.7); s.high[i] = -bare * 0.5
  })
  for (let i = 0; i < 7; i++) s.stroke(r() * N, r() * N, 0.7 + r() * 0.5, 10 + r() * 60, 0.7 + r() * 0.5, 0.03, 0.7, 0.1)

  for (let i = 0; i < 12; i++) s.stroke(r() * N, r() * N, 1.57, 30 + r() * 70, 1, 0.01, 0.5) // drips
}
function rock(s: Sheet) {
  const warp = fbm('r-warp', 4, 4), gate = fbm('r-gate', 7, 3), { r } = s, G = 5
  const pts = Array.from({ length: G * G }, () => [r(), r(), r()])
  s.each((x, y, i) => {
    const wx = x * G + (warp(x, y) - 0.5) * 1.6, wy = y * G * 1 + (warp(y, x) - 0.5) * 1.6
    let a = 9, b = 9, id = 0
    for (let gy = Math.floor(wy) - 1; gy <= Math.floor(wy) + 1; gy++) for (let gx = Math.floor(wx) - 1; gx <= Math.floor(wx) + 1; gx++) {
      const k = ((gy % G + G) % G) * G + ((gx % G + G) % G), p = pts[k], d = Math.hypot(gx + p[0] - wx, (gy + p[1] - wy))
      if (d < a) { b = a; a = d; id = p[2] } else if (d < b) b = d
    }
    const e = b - a, g = gate(x, y)
    s.tone[i] = 0.34 + steps(id, 4) * 0.34 + smooth(0.05, 0.1, e) * 0.02 + (e < 0.13 && e > 0.05 ? 0.16 : 0) + (g - 0.5) * 0.12
    s.ink[i] = smooth(0.055, 0.02, e) * smooth(0.36, 0.46, g); s.high[i] = Math.min(0.3, e) * 1.6 + id * 0.7
  })
  for (let i = 0; i < 3; i++) s.hatch(r() * N, r() * N, 0.9 + (r() - 0.5) * 0.5, 4 + r() * 7, 18 + r() * 34, 1)
  for (let i = 0; i < 14; i++) s.stroke(r() * N, r() * N, r() * 6.3, 10 + r() * 40, 1.1, 0.18)
}
function wood(s: Sheet) {
  const { r } = s, B = 4, w = N / B, tones = Array.from({ length: B }, () => r()), grain = fbm('w', 5, 3)
  s.each((x, y, i) => { const b = Math.floor(x * B), e = Math.min(x * B - b, 1 - (x * B - b)); s.tone[i] = 0.4 + tones[b] * 0.22 + steps(grain(x, (y * 0.25) % 1)) * 0.2 + (e > 0.035 && e < 0.075 ? 0.15 : 0); s.ink[i] = smooth(0.034, 0.016, e); s.high[i] = Math.min(e, 0.08) * 6 + tones[b] * 0.3 })
  for (let b = 0; b < B; b++) {
    for (let i = 0; i < 9; i++) s.stroke((b + 0.15 + r() * 0.7) * w, r() * N, 1.57, 50 + r() * 150, 0.9, 0.012, 0.75, 0.1)
    const ky = r() * N, kx = (b + 0.5) * w
    for (let k = 0; k < 3; k++) for (let a = 0; a < 6.3; a += 0.05) s.dab(kx + Math.cos(a) * (5 + k * 8), ky + Math.sin(a) * (9 + k * 13), 0.8, (i, v) => { s.ink[i] = Math.max(s.ink[i], v * 0.8) })
    for (const y of [22, N - 22]) for (const dx of [0.25, 0.75]) s.dab((b + dx) * w, y, 4, (i, v) => { s.ink[i] = Math.max(s.ink[i], v) })
    s.stroke(b * w, 256 + (r() - 0.5) * 300, 0, w, 1.8, 0.02)
  }
}
function cloth(s: Sheet) {
  const { r } = s, f = fbm('c', 4, 4)
  s.each((x, y, i) => { s.tone[i] = 0.42 + steps(f(x, y)) * 0.32; s.high[i] = f(x, y) * 1.4 + ((Math.floor(x * 128) + Math.floor(y * 128)) & 1) * 0.02 })
  for (let i = 0; i < 7; i++) s.stroke(r() * N, r() * N, 1.1 + r() * 0.9, 40 + r() * 90, 1.6, 0.035, 1, 0.2)
  for (const y of [120, 390]) for (let x = 0; x < N; x += 22) s.stroke(x, y, 0.1, 11, 1.4, 0.01)
}
function sand(s: Sheet) {
  const { r } = s, big = fbm('s-big', 3, 4), fine = fbm('s-fine', 9, 4)
  s.each((x, y, i) => { const b = big(x, y), w = Math.sin((b * 9 + fine(x, y) * 0.8) * 6.283); s.tone[i] = 0.4 + steps(b) * 0.2 + smooth(0.55, 0.75, w) * 0.1; s.high[i] = w * 0.12 + fine(x, y) * 0.7; const line = Math.abs(((b * 9 + fine(x, y) * 0.35) % 1) - 0.5); s.ink[i] = smooth(0.05, 0.02, line) * smooth(0.55, 0.66, fine((x + 0.3) % 1, y)) * 0.8 })
  for (let i = 0; i < 60; i++) { // pebbles, lit from above and drawn from below
    const x = r() * N, y = r() * N, z = 2.5 + r() ** 3 * 11
    s.dab(x + z * 0.35, y + z * 0.4, z * 1.12, (k, a) => { s.ink[k] = Math.max(s.ink[k], a) })
    s.dab(x, y, z, (k, a, dx, dy) => { s.ink[k] *= 1 - a; s.tone[k] += (0.6 - (dx + dy) / z * 0.28 - s.tone[k]) * a; s.high[k] = Math.max(s.high[k], a * 0.9) })
  }
  for (let i = 0; i < 2; i++) s.hatch(r() * N, r() * N, 0.6 + r() * 0.3, 3 + r() * 5, 16 + r() * 26, 1, 8)
  for (let i = 0; i < 18; i++) s.stroke(r() * N, r() * N, 0.1 + r() * 0.5, 8 + r() * 26, 1.1, 0.1)
}
function leaf(s: Sheet) {
  const { r } = s
  s.tone.fill(0.3)
  for (let n = 0; n < 420; n++) { // overlapping leaves, each new one inked over the last
    const cx = r() * N, cy = r() * N, a = 1.57 + (r() - 0.5) * 1.6, L = 20 + r() * 14, W = L * 0.42, t = 0.36 + Math.floor(r() * 3) * 0.14, ca = Math.cos(a), sa = Math.sin(a)
    for (let y = -L - 2; y <= L + 2; y++) for (let x = -L - 2; x <= L + 2; x++) {
      const u = (x * ca + y * sa) / L, v = (-x * sa + y * ca) / W, d = Math.abs(v) / Math.max(0.001, 1 - u * u)
      if (Math.abs(u) > 1 || d > 1) continue
      const i = (((Math.floor(cy) + Math.floor(y)) % N + N) % N) * N + (((Math.floor(cx) + Math.floor(x)) % N + N) % N)
      s.ink[i] = d > 0.8 || Math.abs(u) > 0.93 ? 0.95 : Math.abs(v) < 0.07 ? 0.45 : 0; s.tone[i] = t + (v < 0 ? 0.12 : 0); s.high[i] = n / 420 * 0.3 + (1 - d) * 0.5
    }
  }
}
function flesh(s: Sheet) {
  const { r } = s, f = fbm('f', 3, 3)
  s.each((x, y, i) => { s.tone[i] = 0.5 + steps(f(x, y), 2) * 0.18; s.high[i] = f(x, y) * 0.5 })
  for (let i = 0; i < 16; i++) s.dab(r() * N, r() * N, 1.1, (k, a) => { s.ink[k] = Math.max(s.ink[k], a * 0.3) })
}
function bark(s: Sheet) {
  const { r } = s, f = fbm('b', 5, 4)
  s.each((x, y, i) => { const v = f(x, (y * 0.3) % 1); s.tone[i] = 0.36 + steps(v, 4) * 0.36; s.high[i] = v * 1.6; s.ink[i] = smooth(0.012, 0.004, Math.abs(v - 0.44)) * 0.9 })
  for (let i = 0; i < 46; i++) s.stroke(r() * N, r() * N, 1.57 + (r() - 0.5) * 0.3, 40 + r() * 130, 1.7, 0.05, 1, 0.3)
  for (let i = 0; i < 6; i++) s.hatch(r() * N, r() * N, 0.1, 4 + r() * 6, 12 + r() * 16, 1)
}

/** Bricks in a running bond, no two fired alike, with mortar washed out between them and a few corners knocked off. */
function brick(s: Sheet) {
  const { r } = s, C = 6, R = 16, tone = Array.from({ length: C * R }, () => r()), warp = fbm('k-warp', 9, 3), grit = fbm('k-grit', 34, 3), rot = fbm('k-rot', 5, 4)
  s.each((x, y, i) => {
    const row = Math.floor(y * R), bx = (x * C + (row % 2) * 0.5 + (warp(x, y) - 0.5) * 0.1) % C, by = y * R - row, col = Math.floor(bx), ex = Math.min(bx - col, 1 - (bx - col)) * 0.4, ey = Math.min(by, 1 - by) * 0.15
    const e = Math.min(ex, ey) + (warp(y, x) - 0.5) * 0.018 - smooth(0.62, 0.72, rot(x, y)) * 0.02, face = smooth(0.006, 0.016, e), t = tone[row * C + col]
    s.high[i] = face * (0.75 + t * 0.55) + grit(x, y) * 0.22 - smooth(0.66, 0.74, rot(x, y)) * 0.3; s.ink[i] = (1 - face) * 0.42 + (t > 0.9 ? face * 0.25 : 0)
  })
}
/** Weatherboards: each overlaps the one below, paint peeling off along the grain. */
function board(s: Sheet) {
  const { r } = s, R = 10, tone = Array.from({ length: R }, () => r()), cut = Array.from({ length: R }, () => r()), peel = fbm('d-peel', 6, 5, 2), grain = fbm('d-grain', 4, 4)
  s.each((x, y, i) => {
    const row = Math.floor(y * R), v = y * R - row, seam = Math.abs(x - cut[row]), g = grain((x * 0.25) % 1, y), bare = smooth(0.6, 0.63, peel((x + tone[row]) % 1, y) + (v < 0.2 ? 0.05 : 0))
    s.high[i] = (1 - v) * 0.55 + tone[row] * 0.22 - bare * 0.28 + g * 0.18 - (seam < 0.004 ? 0.6 : 0); s.ink[i] = Math.max(smooth(0.075, 0.03, v) * 0.85, seam < 0.0035 ? 0.7 : 0, bare * 0.22)
  })
  for (let i = 0; i < 26; i++) s.stroke(r() * N, r() * N, 0, 20 + r() * 80, 0.7, 0.01, 0.4)
}
/** Old plaster: trowel sweeps, damp, hairline cracks, and holes where it has dropped off. */
function plaster(s: Sheet) {
  const { r } = s, sweep = fbm('l-sweep', 5, 3), damp = fbm('l-damp', 3, 4), tooth = fbm('l-tooth', 40, 2), fall = fbm('l-fall', 5, 5)
  s.each((x, y, i) => { const hole = smooth(0.7, 0.708, fall(x, y)); s.high[i] = sweep(x, y) * 0.7 + damp(x, y) * 0.5 + tooth(x, y) * 0.08 - hole * 0.55; s.ink[i] = smooth(0.01, 0.003, Math.abs(fall(x, y) - 0.704)) * 0.6 + hole * 0.12 })
  for (let i = 0; i < 7; i++) s.stroke(r() * N, r() * N, r() * 6.3, 50 + r() * 130, 0.8, 0.16, 0.6, 0.1)
}

export const skins = (() => {
  const all: ((s: Sheet) => void)[] = [paint, rock, wood, cloth, sand, leaf, flesh, bark, brick, board, plaster], data = new Uint8Array(N * N * 4 * all.length)
  all.forEach((draw, i) => { const s = new Sheet(makeRng('skin' + i)); draw(s); s.pack(data, i, RELIEF[NAMES[i]]) })
  const t = new THREE.DataArrayTexture(data, N, N, all.length)
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true
  return letGoOf(t)
})()
