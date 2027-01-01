import * as THREE from 'three'
import { smooth } from '../core/math'
import { letGoOf } from './memory'
import { makeRng } from '../core/rng'

/** Seamless noise textures, made once at start-up. No image files. */
const SIZE = 256
type Field = (x: number, y: number) => number // x and y in 0..1, result about 0..1

/** Gradient noise that repeats every `cells`. */
function tile(seed: string) {
  const r = makeRng(seed), gx = new Float32Array(4096), gy = new Float32Array(4096), perm = new Uint16Array(4096)
  for (let i = 0; i < 4096; i++) { const a = r() * 6.283; gx[i] = Math.cos(a); gy[i] = Math.sin(a); perm[i] = Math.floor(r() * 4096) }
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  return (x: number, y: number, cells: number, tall = cells) => {
    x *= cells; y *= tall
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y
    const dot = (i: number, j: number) => { const h = perm[(perm[((X + i) % cells) + cells] + ((Y + j) % tall)) & 4095]; return gx[h] * (fx - i) + gy[h] * (fy - j) }
    const u = fade(fx), v = fade(fy), a = dot(0, 0), b = dot(1, 0), c = dot(0, 1), d = dot(1, 1)
    return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v
  }
}
/** `tall` is how often it repeats from bottom to top: fewer than across makes long streaks, still without a seam. */
export function fbm(seed: string, cells: number, octaves: number, tall = cells): Field {
  const n = tile(seed)
  return (x, y) => { let h = 0, amp = 0.75; for (let o = 0; o < octaves; o++) { h += amp * n(x, y, cells << o, tall << o); amp *= 0.52 } return h * 0.6 + 0.5 }
}

function bake(height: Field, rough: Field): THREE.DataTexture {
  const h = new Float32Array(SIZE * SIZE), data = new Uint8Array(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) h[y * SIZE + x] = height(x / SIZE, y / SIZE)
  // Red is the height. Green and blue are its slope in x and y: the normal map, worked out from the same height. Alpha is roughness.
  const at = (x: number, y: number) => h[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]
  const byte = (v: number) => Math.min(1, Math.max(0, v)) * 255
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4
    data[i] = byte(at(x, y)); data[i + 1] = byte(0.5 + (at(x + 1, y) - at(x - 1, y)) * 2.5); data[i + 2] = byte(0.5 + (at(x, y + 1) - at(x, y - 1)) * 2.5); data[i + 3] = byte(rough(x / SIZE, y / SIZE))
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE) // plain data, so no colour space
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  return letGoOf(t)
}

/** Sand, rock, leaves, clouds: rolling lumps with grain on top. */
export const earth = bake((() => {
  const big = fbm('earth', 4, 6), warp = fbm('warp', 3, 2)
  return (x: number, y: number) => { const w = (warp(x, y) - 0.5) * 0.25; const n = big((x + w + 1) % 1, (y + w + 1) % 1); return n * 0.8 + 0.1 + (1 - Math.abs(n - 0.5) * 6 > 0 ? (1 - Math.abs(n - 0.5) * 6) * 0.12 : 0) }
})(), fbm('damp', 5, 4))

/** Painted things: broad fading, chipped patches and hand-drawn scratches. */
const chip = fbm('chip', 7, 5), smear = fbm('smear', 4, 4)
export const paint = bake((() => {
  const fade = fbm('fade', 3, 3), r = makeRng('scratch'), ink = new Float32Array(SIZE * SIZE)
  for (let i = 0; i < 70; i++) {
    let x = r() * SIZE, y = r() * SIZE, a = (r() < 0.75 ? 0.9 : 2.3) + (r() - 0.5) * 0.7
    const len = 8 + r() ** 2 * 70, dark = 0.3 + r() * 0.5
    for (let s = 0; s < len; s++) { x += Math.cos(a); y += Math.sin(a); a += (r() - 0.5) * 0.06; const k = (Math.floor(y + SIZE * 4) % SIZE) * SIZE + (Math.floor(x + SIZE * 4) % SIZE); ink[k] = Math.max(ink[k], dark * Math.sin((s / len) * 3.14)) }
  }
  return (x: number, y: number) => 0.62 + (fade(x, y) - 0.5) * 0.35 - smooth(0.68, 0.72, chip(x, y)) * 0.4 - ink[Math.floor(y * SIZE) * SIZE + Math.floor(x * SIZE)] * 0.45
})(), (x, y) => 0.5 + (smear(x, y) - 0.5) * 1.1 - smooth(0.66, 0.72, chip(x, y)) * 0.3) // bare patches are smoother

/**
 * A block of noise, 64 steps each way, that repeats in all three directions. Things are coloured by where a point sits in space,
 * so there are no seams between faces and nothing to line up. Red is soft lumps, 8 to a block; green is lumps half that size.
 */
export const grain = (() => {
  const S = 64, data = new Uint8Array(S ** 3 * 2), fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
  for (const [c, cells] of [8, 16].entries()) {
    const r = makeRng('grain' + cells), step = S / cells, g = Float32Array.from({ length: cells ** 3 * 3 }, () => r() * 2 - 1), f = Array.from({ length: step }, (_, i) => i / step)
    for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const X = Math.floor(x / step), Y = Math.floor(y / step), Z = Math.floor(z / step), fx = f[x % step], fy = f[y % step], fz = f[z % step], u = fade(fx), v = fade(fy), w = fade(fz)
      const dot = (i: number, j: number, k: number) => { const at = ((((Z + k) % cells) * cells + ((Y + j) % cells)) * cells + ((X + i) % cells)) * 3; return g[at] * (fx - i) + g[at + 1] * (fy - j) + g[at + 2] * (fz - k) }
      const mix = (a: number, b: number, t: number) => a + (b - a) * t
      const n = mix(mix(mix(dot(0, 0, 0), dot(1, 0, 0), u), mix(dot(0, 1, 0), dot(1, 1, 0), u), v), mix(mix(dot(0, 0, 1), dot(1, 0, 1), u), mix(dot(0, 1, 1), dot(1, 1, 1), u), v), w)
      data[((z * S + y) * S + x) * 2 + c] = Math.min(1, Math.max(0, 0.5 + n * 0.85)) * 255
    }
  }
  const t = new THREE.Data3DTexture(data, S, S, S); t.format = THREE.RGFormat
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.unpackAlignment = 1
  t.generateMipmaps = true; t.needsUpdate = true // far away it averages out to plain colour, so it never glitters
  return letGoOf(t)
})()
