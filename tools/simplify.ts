import type { Carved } from '../src/art/carve'

/**
 * Takes corners away where nobody will miss them: flat places get big triangles, creases and edges keep small ones.
 * `reach` is how far the surface may move, metres. `ink` is how the corners are painted (three numbers each): a stripe or a lip counts as shape.
 */
export function simplify(c: Carved, reach: number, ink: Float32Array): Carved {
  const n = c.light.length, P = c.pos, T = c.tris, count = T.length / 3, Q = new Float64Array(n * 11), at: Set<number>[] = Array.from({ length: n }, () => new Set()), dead = new Uint8Array(count), age = new Uint32Array(n), limit = reach * reach, to = new Int32Array(n).fill(-1)
  const cross = (a: number, b: number, d: number) => { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[d * 3] - P[a * 3], vy = P[d * 3 + 1] - P[a * 3 + 1], vz = P[d * 3 + 2] - P[a * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] }
  const tri = Uint32Array.from(T)
  for (let t = 0; t < count; t++) {
    const [a, b, d] = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]], m = cross(a, b, d), l = Math.hypot(...m); for (const v of [a, b, d]) at[v].add(t); if (l < 1e-14) continue
    const [x, y, z] = m.map((v) => v / l), w = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]), q = [x * x, x * y, x * z, x * w, y * y, y * z, y * w, z * z, z * w, w * w, 1]
    for (const v of [a, b, d]) for (let k = 0; k < 11; k++) Q[v * 11 + k] += q[k] * l
  }
  const miss = (v: number, a: number, b: number) => { const q = (k: number) => Q[a * 11 + k] + Q[b * 11 + k], x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; return Math.max(0, x * x * q(0) + 2 * x * y * q(1) + 2 * x * z * q(2) + 2 * x * q(3) + y * y * q(4) + 2 * y * z * q(5) + 2 * y * q(6) + z * z * q(7) + 2 * z * q(8) + q(9)) / (q(10) || 1) }
  const cost = (from: number, v: number) => {
    const d = Math.hypot(P[from * 3] - P[v * 3], P[from * 3 + 1] - P[v * 3 + 1], P[from * 3 + 2] - P[v * 3 + 2]), dot = c.nor[from * 3] * c.nor[v * 3] + c.nor[from * 3 + 1] * c.nor[v * 3 + 1] + c.nor[from * 3 + 2] * c.nor[v * 3 + 2]
    const paint = Math.hypot(ink[from * 3] - ink[v * 3], ink[from * 3 + 1] - ink[v * 3 + 1], ink[from * 3 + 2] - ink[v * 3 + 2])
    return miss(v, from, v) + (paint * reach * 5) ** 2 + (d * Math.max(0, 1 - dot) * 0.35) ** 2 + (d * 0.012) ** 2
  }
  // A heap of moves, cheapest on top. Old ones are thrown away when they come up.
  const heap: [number, number, number, number][] = [], less = (i: number, j: number) => heap[i][0] < heap[j][0], swap = (i: number, j: number) => { const t = heap[i]; heap[i] = heap[j]; heap[j] = t }
  const push = (a: number, b: number) => { const ab = cost(a, b), ba = cost(b, a), e = Math.min(ab, ba); if (e > limit) return; heap.push(ab <= ba ? [e, a, b, age[a] + age[b]] : [e, b, a, age[a] + age[b]]); let i = heap.length - 1; while (i && less(i, (i - 1) >> 1)) { swap(i, (i - 1) >> 1); i = (i - 1) >> 1 } }
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; for (const k of [i * 2 + 1, i * 2 + 2]) if (k < heap.length && less(k, m)) m = k; if (m === i) break; swap(i, m); i = m } } return top }
  const near = (v: number) => { const s = new Set<number>(); for (const t of at[v]) for (let k = 0; k < 3; k++) s.add(tri[t * 3 + k]); s.delete(v); return s }
  for (let v = 0; v < n; v++) for (const u of near(v)) if (u > v) push(v, u)
  while (heap.length) {
    const [, a, b, when] = pop(); if (to[a] >= 0 || to[b] >= 0 || when !== age[a] + age[b]) continue
    const A = near(a), B = near(b); let both = 0; for (const u of A) if (B.has(u)) both++; if (both !== 2 || A.size + B.size > 22) continue
    let ok = true
    for (const t of at[a]) { const v = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]]; if (v.includes(b)) continue
      const o = cross(v[0], v[1], v[2]), w = v.map((x) => (x === a ? b : x)), m = cross(w[0], w[1], w[2]), lo = Math.hypot(...o), lm = Math.hypot(...m); if (lm < 1e-12 || o[0] * m[0] + o[1] * m[1] + o[2] * m[2] < 0.35 * lo * lm) { ok = false; break }
      const e = Math.max(...[0, 1, 2].map((k) => Math.hypot(...[0, 1, 2].map((x) => P[w[k] * 3 + x] - P[w[(k + 1) % 3] * 3 + x])))); if (lm / (e * e) < 0.06) { ok = false; break } } // no needles
    if (!ok) continue
    for (const t of at[a]) { const o = t * 3; if (tri[o] === b || tri[o + 1] === b || tri[o + 2] === b) { dead[t] = 1; for (let k = 0; k < 3; k++) if (tri[o + k] !== a) at[tri[o + k]].delete(t) } else { for (let k = 0; k < 3; k++) if (tri[o + k] === a) tri[o + k] = b; at[b].add(t) } }
    at[a].clear(); to[a] = b; age[b]++; for (let k = 0; k < 11; k++) Q[b * 11 + k] += Q[a * 11 + k]
    for (const u of near(b)) push(b, u)
  }
  const id = new Int32Array(n).fill(-1), keep: number[] = [], out: number[] = []
  for (let t = 0; t < count; t++) if (!dead[t]) for (let k = 0; k < 3; k++) { const v = tri[t * 3 + k]; if (id[v] < 0) { id[v] = keep.length; keep.push(v) } out.push(id[v]) }
  const pick = (a: Float32Array, k: number) => Float32Array.from(keep.flatMap((v) => Array.from(a.subarray(v * k, v * k + k))))
  return { pos: pick(P, 3), nor: pick(c.nor, 3), light: pick(c.light, 1), tris: Uint32Array.from(out) }
}
