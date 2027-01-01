import * as THREE from 'three'
import { v3, type V3 } from '../core/math'
import { makeRng, type Rng } from '../core/rng'
import type { Clay, Skinned } from './clay'
import { carved, type Carved } from './carve'
import { LEAF, type Leaf } from './leaves'
import { METRES, SKIN, type Skin } from './skins'

/** How a part is finished. `glow` over 0 lights up by itself; under 0 lets sunlight through, like a leaf. */
export interface Finish { skin?: Skin; metal?: number; rough?: number; glow?: number }
export interface Place { at?: [number, number, number]; rot?: [number, number, number]; scale?: [number, number, number]; bend?: (p: V3) => void }
type P2 = [number, number]
/** One small part that is drawn from a shared shape (see trim.ts), and where it goes. */
export interface Mark { kind: string; m: THREE.Matrix4 }
/** Changes a colour from place to place. */
export type Tint = (at: V3, n: V3, c: THREE.Color) => void
/** A point on a surface at u and v, `h` metres above it. */
export type Surf = (u: number, v: number, h: number) => V3
/** Four-sided faces as triangles, cut along the short way. */
export function whole({ pos, nor, light, quads: q }: Skinned): Carved {
  const tris = new Uint32Array((q.length / 4) * 6), d = (a: number, b: number) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2
  for (let f = 0, o = 0; f < q.length; f += 4, o += 6) { const [a, b, c, e] = [q[f], q[f + 1], q[f + 2], q[f + 3]]; tris.set(d(a, c) < d(b, e) ? [a, b, c, a, c, e] : [b, c, e, b, e, a], o) }
  return { pos, nor, light, tris }
}

/**
 * A little modelling workshop. Parts are added one after another, and `done` welds them into a single mesh with
 * colour, texture position and everything the ink shader needs. Edges are cut at a slant and painted lighter, the way a comic artist would.
 */
export class Kit {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private uv: number[] = []; private fin: number[] = []
  private c = new THREE.Color(); private f: Required<Finish> = { skin: 'paint', metal: 0, rough: 0.7, glow: 0 }
  private stack = [new THREE.Matrix4()]
  readonly r: Rng; private shapes = 0
  /** What is made while this is on is for far off: fewer sides, no slanted edges. */
  static far = false
  /** Only `npm run sculpt` and the model viewer set this: where clay comes from instead of the file. */
  static carver: ((key: string, c: Clay, tint?: Tint) => Carved) | null = null
  /** Small parts are written down here instead of being modelled again and again. Null: nobody wants them. */
  marks: Mark[] | null = null
  mark(kind: string, at: [number, number, number], rot: [number, number, number], size = 1) { this.marks?.push({ kind, m: this.top.clone().multiply(matrix({ at, rot, scale: [size, size, size] })) }); return this }
  /** Bolts round the edge of a metal sheet, or along a beam, on the sides that face out. */
  private bolts(size: number[], p: Place) {
    if (!this.marks || this.f.skin !== 'paint' || !this.f.metal || this.f.glow) return
    const order = [0, 1, 2].sort((a, b) => size[a] - size[b]), [t, s, l] = order, at = p.at ?? [0, 0, 0], sheet = size[t] <= 0.17 && size[s] >= 0.42, beam = !sheet && size[s] >= 0.09 && size[s] <= 0.36 && size[l] >= 0.9
    if (!sheet && !beam) return
    const m = this.top.clone().multiply(matrix(p)), turn = [[0, 1.5708, 0], [-1.5708, 0, 0], [0, 0, 0]] as const
    const row = (long: number, inset: number, gap: number) => { const n = Math.max(2, Math.round((long - inset * 2) / gap) + 1); return Array.from({ length: n }, (_, i) => -long / 2 + inset + (i * (long - inset * 2)) / (n - 1)) }
    for (const a of sheet ? [t] : [t, s]) {
      const b = a === t ? s : t, out = a === 1 ? [1] : Math.abs(at[a]) < 0.4 && (sheet || a === 2) ? [-1, 1] : Math.abs(at[a]) < 0.05 ? [] : [Math.sign(at[a])], big = sheet ? 1 : Math.min(1.1, size[b] * 4.5)
      for (const o of out) for (const u of row(size[l], 0.085, sheet ? 0.62 : 0.5)) for (const v of sheet ? [-size[s] / 2 + 0.075, size[s] / 2 - 0.075] : [0]) {
        const q = [0, 0, 0]; q[a] = (o * size[a]) / 2; q[l] = u; q[b] = v
        const r = turn[a], flip = o < 0 ? (a === 0 ? [0, -1.5708, 0] : [0, 3.1416, 0]) : r
        this.marks.push({ kind: 'bolt', m: m.clone().multiply(matrix({ at: q as [number, number, number], rot: flip as [number, number, number], scale: [big, big, big] })) })
      }
    }
  }
  constructor(private seed = 'kit') { this.r = makeRng(seed) }

  paint(color: number, f: Finish = {}) { this.c.set(color); this.f = { skin: 'paint', metal: 0, rough: 0.7, glow: 0, ...f }; return this }
  /** Everything inside `make` is moved together. */
  group(p: Place, make: () => void) { this.stack.push(this.top.clone().multiply(matrix(p))); make(); this.stack.pop(); return this }
  /** The same, with a ready-made matrix. */
  frame(m: THREE.Matrix4, make: () => void) { this.stack.push(this.top.clone().multiply(m)); make(); this.stack.pop(); return this }
  private get top() { return this.stack[this.stack.length - 1] }

  /** Faces in the part's own space. `mid` is a point inside, so each face can be turned to look outwards. */
  private put(faces: V3[][], p: Place, mid: V3 | ((face: V3[]) => V3) | null, smoothN?: ((v: V3) => V3) | 'weld', light?: (i: number) => number) {
    const m = this.top.clone().multiply(matrix(p)), nm = new THREE.Matrix3().getNormalMatrix(m), turned = m.determinant() < 0
    const ou = this.r() * 5, ov = this.r() * 5, size = METRES[this.f.skin], tint = 0.93 + this.r() * 0.14
    const s = v3(p.scale?.[0] ?? 1, p.scale?.[1] ?? 1, p.scale?.[2] ?? 1)
    const round = smoothN === 'weld' ? weld(faces) : null
    faces.forEach((face, fi) => {
      const flat = v3().subVectors(face[1], face[0]).cross(v3().subVectors(face[2], face[0])).normalize()
      const e = v3().subVectors(face[1], face[0]), g = v3().subVectors(face[2], face[0]), n = e.cross(g)
      if (n.lengthSq() < 1e-14 && face[3]) n.subVectors(face[2], face[0]).cross(v3().subVectors(face[3], face[0]))
      if (n.lengthSq() < 1e-14) return
      n.normalize()
      const c = v3(); for (const q of face) c.add(q); c.divideScalar(face.length)
      const inside = typeof mid === 'function' ? mid(face) : mid
      if (inside && n.dot(c.sub(inside)) < 0) { face = [...face].reverse(); n.negate() }
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z), l = (light?.(fi) ?? 1) * tint
      const order = face.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]
      if (turned) order.reverse()
      for (const i of order) {
        const q = v3().copy(face[i]), N = round ? round(face[i], flat).multiplyScalar(Math.sign(flat.dot(n)) || 1) : typeof smoothN === 'function' ? smoothN(face[i]) : v3().copy(n)
        const t = v3().copy(q).multiply(s)
        const [u, v] = ax >= ay && ax >= az ? [t.z, t.y] : ay >= az ? [t.x, t.z] : [t.x, t.y]
        this.uv.push(u / size + ou, v / size + ov)
        q.applyMatrix4(m); N.applyMatrix3(nm).normalize()
        this.pos.push(q.x, q.y, q.z); this.nor.push(N.x, N.y, N.z)
        this.col.push(Math.min(1, this.c.r * l), Math.min(1, this.c.g * l), Math.min(1, this.c.b * l)); this.fin.push(SKIN[this.f.skin], this.f.metal, this.f.rough, this.f.glow)
      }
    })
    return this
  }

  /** A box with slanted edges. `top` narrows the upper end (x, z), `slip` pushes it sideways (x, z). */
  box(w: number, h: number, d: number, p: Place & { cut?: number; top?: P2; slip?: P2 } = {}) {
    if (this.marks && !p.top && !p.slip && !p.bend) this.bolts([w, h, d], p)
    const cut = Kit.far ? 0 : Math.min(p.cut ?? Math.min(w, h, d) * 0.12, Math.min(w, h, d) * 0.45), H = [w / 2, h / 2, d / 2], faces: V3[][] = [], lights: number[] = []
    const shape = (q: V3) => { const k = q.y / h + 0.5; q.x = q.x * (1 + ((p.top?.[0] ?? 1) - 1) * k) + (p.slip?.[0] ?? 0) * k; q.z = q.z * (1 + ((p.top?.[1] ?? 1) - 1) * k) + (p.slip?.[1] ?? 0) * k; p.bend?.(q); return q }
    // Corner (sx, sy, sz) as it appears on the face along axis a.
    const at = (s: number[], a: number) => shape(v3().fromArray(H.map((e, i) => s[i] * (i === a ? e : e - cut))))
    for (let a = 0; a < 3; a++) for (const k of [-1, 1]) {
      const b = (a + 1) % 3, c = (a + 2) % 3, q = ([x, y]: number[]) => { const s = [0, 0, 0]; s[a] = k; s[b] = x; s[c] = y; return at(s, a) }
      faces.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(q)); lights.push(1)
    }
    for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3; for (const y of [-1, 1]) for (const z of [-1, 1]) { const s = (x: number) => { const o = [0, 0, 0]; o[a] = x; o[b] = y; o[c] = z; return o }; faces.push([at(s(-1), b), at(s(1), b), at(s(1), c), at(s(-1), c)]); lights.push(1.45) } }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const s = [x, y, z]; faces.push([at(s, 0), at(s, 1), at(s, 2)]); lights.push(1.45) }
    return this.put(faces, p, shape(v3()), undefined, (i) => lights[i])
  }

  /** A shape turned on a lathe round y: pairs of radius and height, from the bottom up the outside, and back down the inside if it is hollow. */
  lathe(rings: P2[], seg = 10, p: Place & { arc?: number; /** No lids on the ends. */ open?: boolean } = {}) {
    seg = sides(seg)
    const pt = (r: number, y: number, i: number) => { const a = (i / seg) * (p.arc ?? 1) * Math.PI * 2, q = v3(Math.cos(a) * r, y, Math.sin(a) * r); p.bend?.(q); return q }
    const faces: V3[][] = []
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < seg; i++) {
      const [r0, y0] = rings[k], [r1, y1] = rings[k + 1]
      faces.push([pt(r1, y1, i), pt(r1, y1, i + 1), pt(r0, y0, i + 1), pt(r0, y0, i)].filter((q, j, all) => j === 0 || q.distanceToSquared(all[j - 1]) > 1e-10))
    }
    const end = (r: number, y: number, up: boolean) => { if (r > 0.001) for (let i = 1; i < seg - 1; i++) faces.push(up ? [pt(r, y, 0), pt(r, y, i + 1), pt(r, y, i)] : [pt(r, y, 0), pt(r, y, i), pt(r, y, i + 1)]) }
    if (!p.open) end(...rings[0], false); if (!p.open) end(...rings[rings.length - 1], true)
    return this.put(faces.filter((f) => f.length > 2), p, null)
  }
  cyl(r0: number, r1: number, h: number, seg = 10, p: Place & { cut?: number } = {}) {
    if (Kit.far) return this.lathe([[r0, -h / 2], [r1, h / 2]], seg, p)
    const c = Math.min(p.cut ?? Math.min(r0, r1, h) * 0.14, h * 0.4)
    return this.lathe([[r0 - c, -h / 2], [r0, -h / 2 + c], [r1, h / 2 - c], [r1 - c, h / 2]], seg, p)
  }
  /** A lumpy ball. `rough` moves each corner in and out. */
  ball(x: number, y: number, z: number, p: Place & { detail?: number; rough?: number; soft?: boolean } = {}) {
    const geo = new THREE.IcosahedronGeometry(1, Math.max(0, (p.detail ?? 1) - (Kit.far ? 1 : 0))), a = geo.getAttribute('position'), faces: V3[][] = [], push = new Map<string, number>()
    const move = (q: V3) => { const k = `${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)}`; if (!push.has(k)) push.set(k, 1 + (this.r() - 0.5) * 2 * (p.rough ?? 0)); q.multiplyScalar(push.get(k)!); q.set(q.x * x, q.y * y, q.z * z); p.bend?.(q); return q }
    for (let i = 0; i < a.count; i += 3) faces.push([0, 1, 2].map((j) => move(v3().fromBufferAttribute(a, i + j))))
    geo.dispose()
    return this.put(faces, p, v3(), p.soft === false || p.bend ? undefined : (q) => v3(q.x / (x * x), q.y / (y * y), q.z / (z * z)).normalize())
  }
  /**
   * A rounded body through a pile of ovals: height, half width, half depth, and how far each is pushed sideways and back.
   * `square` above 2 gives it corners. `shape` can push single points about.
   */
  loft(rings: [number, number, number, number?, number?][], seg = 12, p: Place & { square?: number } = {}) {
    seg = sides(seg)
    const R = rings.map(([y, rx, rz, cx = 0, cz = 0]) => Array.from({ length: seg }, (_, i) => {
      const a = ((i + 0.5) / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 2 / (p.square ?? 2), q = v3(cx + Math.sign(c) * Math.abs(c) ** k * rx, y, cz + Math.sign(s) * Math.abs(s) ** k * rz)
      p.bend?.(q); return q
    })), faces: V3[][] = []
    for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < seg; i++) faces.push([R[k + 1][i], R[k + 1][(i + 1) % seg], R[k][(i + 1) % seg], R[k][i]])
    const last = R[R.length - 1]
    for (let i = 1; i < seg - 1; i++) faces.push([R[0][0], R[0][i], R[0][i + 1]], [last[0], last[i + 1], last[i]])
    return this.put(faces, p, null, 'weld')
  }
  /** A pipe, cable or limb along points, with a radius at each. */
  tube(pts: [number, number, number][], rad: number | number[], seg = 7, p: Place = {}) {
    seg = Kit.far ? 4 : seg
    const c = pts.map((q) => v3(...q)), faces: V3[][] = [], rings: V3[][] = []
    let side = v3()
    c.forEach((q, i) => {
      const d = v3().subVectors(c[Math.min(i + 1, c.length - 1)], c[Math.max(i - 1, 0)]).normalize()
      if (i === 0) side = Math.abs(d.y) < 0.9 ? v3(0, 1, 0).cross(d) : v3(1, 0, 0).cross(d)
      side.addScaledVector(d, -side.dot(d)).normalize()
      const up = v3().crossVectors(d, side), r = typeof rad === 'number' ? rad : rad[i]
      rings.push(Array.from({ length: seg }, (_, k) => { const a = (k / seg) * Math.PI * 2; return v3().copy(q).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r) }))
    })
    const mids: V3[] = []
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) { faces.push([rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]]); mids.push(c[i].clone().lerp(c[i + 1], 0.5)) }
    for (const e of [0, rings.length - 1]) for (let k = 1; k < seg - 1; k++) { faces.push([rings[e][0], rings[e][k], rings[e][k + 1]]); mids.push(c[e ? e - 1 : 1]) }
    const inside = new Map(faces.map((f, i) => [f, mids[i]]))
    return this.put(faces, p, (f) => inside.get(f)!, seg > 7 ? 'weld' : undefined)
  }
  /** A blade of grass or a thin leaf: three sides, bent over by `lean` metres at the tip. */
  blade(w: number, h: number, lean: number, p: Place = {}) {
    const ring = (y: number, k: number) => { const z = (y / h) ** 2 * lean; return [v3(-w * k, y, z), v3(w * k, y, z), v3(0, y, z + w * k * 0.7)] }, a = ring(0, 0.7), b = ring(h * 0.45, 1), t = v3(0, h * (1 - Math.min(0.3, lean / h * 0.25)), lean), faces: V3[][] = []
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (Kit.far) faces.push([a[i], a[j], t]); else faces.push([a[i], a[j], b[j], b[i]], [b[i], b[j], t]) }
    // Lit like the ground it grows from: a blade lit on its own side would be black half the time.
    return this.put(faces, p, v3(0, h * 0.4, lean * 0.2), (q) => v3(q.x * 2, 1, q.z * 0.5).normalize(), (i) => (Kit.far ? 1 : i % 2 ? 1.2 : 0.8))
  }
  /**
   * A metal sheet bent over a surface. `on` gives the point at u, v and a height above the surface; `cells` is how finely it is bent.
   * `gap` metres are left free all round, so the sheets of a hull show their seams. Worn edges are cut at a slant and lighter.
   */
  sheet(on: Surf, [u0, u1]: P2, [v0, v1]: P2, cells: P2, p: { thick?: number; gap?: number; cut?: number } = {}) {
    const thick = p.thick ?? 0.025, gap = p.gap ?? 0.012, cut = p.cut ?? 0.014, [nu, nv] = Kit.far ? cells.map((c) => Math.max(1, Math.ceil(c / 2))) : cells, um = (u0 + u1) / 2, vm = (v0 + v1) / 2
    const lu = on(u0, vm, 0).distanceTo(on(um, vm, 0)) + on(um, vm, 0).distanceTo(on(u1, vm, 0)) || 1, lv = on(um, v0, 0).distanceTo(on(um, vm, 0)) + on(um, vm, 0).distanceTo(on(um, v1, 0)) || 1
    const grid = (m: number, h: number) => { const a = Math.min(0.4, m / lu), b = Math.min(0.4, m / lv); return Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => on(u0 + (u1 - u0) * (a + (1 - 2 * a) * (i / nu)), v0 + (v1 - v0) * (b + (1 - 2 * b) * (j / nv)), h))) }
    const T = grid(Kit.far ? 0 : gap + cut, thick), faces: V3[][] = [], mids: V3[] = [], light: number[] = []
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { faces.push([T[i][j], T[i][j + 1], T[i + 1][j + 1], T[i + 1][j]]); mids.push(on(u0 + (u1 - u0) * ((i + 0.5) / nu), v0 + (v1 - v0) * ((j + 0.5) / nv), thick - 0.2)); light.push(1) }
    if (!Kit.far) {
      const B = grid(gap, -0.01), I = grid(gap + cut + 0.05, -0.01), edge = (a: P2, b: P2) => { faces.push([T[a[0]][a[1]], T[b[0]][b[1]], B[b[0]][b[1]], B[a[0]][a[1]]]); mids.push(I[a[0]][a[1]].clone().lerp(I[b[0]][b[1]], 0.5)); light.push(1.45) }
      for (let i = 0; i < nu; i++) for (const j of [0, nv]) edge([i, j], [i + 1, j])
      for (let j = 0; j < nv; j++) for (const i of [0, nu]) edge([i, j], [i, j + 1])
    }
    const inside = new Map(faces.map((f, i) => [f, mids[i]]))
    return this.put(faces, {}, (f) => inside.get(f)!, 'weld', (i) => light[i])
  }
  /** Dirt, soot and fading over everything that `make` adds: `tint` changes the colour from place to place, in the model's own metres. */
  weather(make: () => void, tint: Tint) {
    const from = this.pos.length, at = v3(), n = v3(), c = new THREE.Color(); make()
    for (let i = from; i < this.pos.length; i += 3) { if (this.fin[(i / 3) * 4 + 3] > 0) continue; c.setRGB(this.col[i], this.col[i + 1], this.col[i + 2]); tint(at.fromArray(this.pos, i), n.fromArray(this.nor, i), c); this.col[i] = Math.min(1, c.r); this.col[i + 1] = Math.min(1, c.g); this.col[i + 2] = Math.min(1, c.b) }
    return this
  }
  /** A strip that lies on the ground: rows of points, left to right. `shade` is how light each lane is. */
  strip(rows: V3[][], under: V3, shade: number[]) {
    const faces: V3[][] = [], light: number[] = []
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < shade.length; j++) { faces.push([rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]]); light.push(shade[j]) }
    return this.put(faces, {}, under, 'weld', (i) => light[i])
  }
  /** A flat shape cut out of a sheet: outline in x and y (convex), thickness in z. `bend` may curve it, but must not mirror it. */
  plate(outline: P2[], thick: number, p: Place & { cut?: number } = {}) {
    const c = p.cut ?? Math.min(thick * 0.25, 0.03), n = outline.length, mx = outline.reduce((s, q) => s + q[0], 0) / n, my = outline.reduce((s, q) => s + q[1], 0) / n
    const ring = (z: number, k: number) => outline.map(([x, y]) => { const l = Math.hypot(x - mx, y - my) || 1; return v3(x - ((x - mx) / l) * k, y - ((y - my) / l) * k, z) })
    const R = [ring(-thick / 2, c), ring(-thick / 2 + c, 0), ring(thick / 2 - c, 0), ring(thick / 2, c)], faces: V3[][] = [], lights: number[] = []
    for (const e of [R[0], R[3]]) for (let i = 1; i < n - 1; i++) { faces.push([e[0], e[i], e[i + 1]]); lights.push(1) }
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { faces.push([R[k][i], R[k][(i + 1) % n], R[k + 1][(i + 1) % n], R[k + 1][i]]); lights.push(k === 1 ? 1 : 1.45) }
    // Turn every face outwards while the shape is still flat; once bent, its middle is no longer inside it.
    const mid = v3(mx, my, 0)
    for (const f of faces) { const nn = v3().subVectors(f[1], f[0]).cross(v3().subVectors(f[2], f[0])), to = f.reduce((s, q) => s.add(q), v3()).divideScalar(f.length).sub(mid); if (nn.dot(to) < 0) f.reverse() }
    if (p.bend) for (const r of R) r.forEach(p.bend)
    return this.put(faces, p, null, undefined, (i) => lights[i])
  }
  /** A soft shape (see clay.ts) in the paint that is on the brush. `tint` can change the colour from place to place: it gets the corner and its direction. */
  clay(c: Clay, p: Place & { tint?: Tint; /** Flat faces, for stone. */ flat?: boolean } = {}) {
    const key = `${this.seed}#${this.shapes++}`, { pos, nor, light, tris } = Kit.carver?.(key, c, p.tint) ?? carved(key, Kit.far) ?? whole(c.skin())
    const m = this.top.clone().multiply(matrix(p)), nm = new THREE.Matrix3().getNormalMatrix(m), n = light.length, size = METRES[this.f.skin], ou = this.r() * 5, ov = this.r() * 5
    const P: V3[] = [], N: V3[] = [], C: THREE.Color[] = [], e = v3(), a = v3()
    for (let i = 0; i < n; i++) { const q = v3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), d = v3(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]), t = this.c.clone().multiplyScalar(light[i]); p.tint?.(q, d, t); P.push(q); N.push(d); C.push(t) }
    const W = P.map((q) => q.clone().applyMatrix4(m)), V = N.map((q) => q.clone().applyMatrix3(nm).normalize())
    for (let f = 0; f < tris.length; f += 3) {
      const q = [tris[f], tris[f + 1], tris[f + 2]]; e.subVectors(P[q[1]], P[q[0]]).cross(a.subVectors(P[q[2]], P[q[0]])); const ax = Math.abs(e.x), ay = Math.abs(e.y), az = Math.abs(e.z), flat = p.flat ? e.clone().applyMatrix3(nm).normalize() : null
      for (const i of q) {
        const t = P[i], [u, v] = ax >= ay && ax >= az ? [t.z, t.y] : ay >= az ? [t.x, t.z] : [t.x, t.y], d = flat ?? V[i]
        this.uv.push(u / size + ou, v / size + ov); this.pos.push(W[i].x, W[i].y, W[i].z); this.nor.push(d.x, d.y, d.z); this.col.push(Math.min(1, C[i].r), Math.min(1, C[i].g), Math.min(1, C[i].b)); this.fin.push(SKIN[this.f.skin], this.f.metal, this.f.rough, this.f.glow)
      }
    }
    return this
  }
  /** What the wind does to each corner of a leaf, kept where other corners have their outline. */
  private blown = new Map<number, [number, number, number]>()
  /** How many corners come before the first leaf. Wood goes first, so that it alone can be given an outline. */
  private wood = -1; private living = false
  /**
   * A living branch through points: round, with bark that runs along it. `big` is how many metres one unit will be.
   * `flare` spreads the foot of a trunk into roots, in units.
   */
  limb(pts: V3[], rad: number[], seg: number, big = 1, flare = 0) {
    this.living = true; const m = this.top, rings: { p: V3; n: V3 }[][] = [], along: number[] = []; let side = v3(), far = 0
    pts.forEach((q, i) => {
      const d = v3().subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(); if (i) far += q.distanceTo(pts[i - 1])
      if (!i) side = Math.abs(d.y) < 0.9 ? v3(0, 1, 0).cross(d) : v3(1, 0, 0).cross(d)
      side.addScaledVector(d, -side.dot(d)).normalize(); const up = v3().crossVectors(d, side), root = flare ? Math.exp(-Math.max(0, q.y) / flare) : 0; along.push(far * big / METRES.bark)
      rings.push(Array.from({ length: seg + 1 }, (_, k) => { const a = (k % seg / seg) * 6.2832, n = v3().addScaledVector(side, Math.cos(a)).addScaledVector(up, Math.sin(a)), r = rad[i] * (1 + root * (0.75 + 0.7 * Math.sin(a * 3 + 1) + 0.3 * Math.sin(a * 5))); return { p: q.clone().addScaledVector(n, r), n } }))
    })
    const round = Math.max(1, Math.round((6.2832 * rad[0] * big) / METRES.bark)), ou = this.r(), ov = this.r(), put = (i: number, k: number) => { const { p, n } = rings[i][k], q = p.clone().applyMatrix4(m), d = n.clone().transformDirection(m), l = 0.82 + 0.18 * Math.min(1, i); this.pos.push(q.x, q.y, q.z); this.nor.push(d.x, d.y, d.z); this.col.push(this.c.r * l, this.c.g * l, this.c.b * l); this.uv.push((k / seg) * round + ou, along[i] + ov); this.fin.push(SKIN.bark, 0, this.f.rough, 0) }
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) put(i + a, k + b)
    return this
  }
  /**
   * A leaf, or a card with a sprig on it: a strip along points, `wide` at each, facing `face`. `light` is its shading direction, which for a card in a crown is
   * the way out of the crown, so the whole crown is lit as one round thing. `deep` is how dark it is at the foot and the tip, `give` how much the wind moves those.
   */
  card(kind: Leaf, pts: V3[], wide: number[], face: V3, o: { light?: (p: V3) => V3; deep?: [number, number]; give?: [number, number]; tone?: [number, number]; through?: number } = {}) {
    if (this.wood < 0) this.wood = this.pos.length / 3
    const m = this.top, n = pts.length - 1, { deep = [0.5, 1], give = [0.2, 1], tone = [1, 1] } = o, when = this.r() * 2 - 1, whole = [0, 1, 3, 0, 3, 2], mix = (a: [number, number], t: number) => a[0] + (a[1] - a[0]) * t
    const row = pts.map((q, i) => { const d = v3().subVectors(pts[Math.min(i + 1, n)], pts[Math.max(i - 1, 0)]).normalize(), s = v3().crossVectors(d, face).normalize(), out = v3().crossVectors(s, d); return [-1, 1].map((k) => ({ p: q.clone().addScaledVector(s, (k * wide[i]) / 2), d: o.light ? o.light(q).addScaledVector(out, 0.25) : out.clone().addScaledVector(s, k * 0.45), u: kind === 'blade' ? 0.5 + k * 0.5 : 0.5 + k * 0.49, v: 0.004 + (i / n) * 0.99, t: i / n })) })
    for (let i = 0; i < n; i++) { const c = [...row[i], ...row[i + 1]]; for (const j of wide[i + 1] === 0 ? [0, 1, 3] : whole) { const { p, d, u, v, t } = c[j], q = p.clone().applyMatrix4(m), N = d.clone().transformDirection(m), l = mix(tone, t); this.blown.set(this.pos.length / 3, [mix(give, t), when, mix(deep, t) * 2 - 1]); this.pos.push(q.x, q.y, q.z); this.nor.push(N.x, N.y, N.z); this.col.push(Math.min(1, this.c.r * l), Math.min(1, this.c.g * l), Math.min(1, this.c.b * l)); this.uv.push(u, v); this.fin.push(8 + LEAF[kind], 0, 0.85, -(o.through ?? 0.45)) } }
    return this
  }
  /** A row of the same thing. */
  repeat(n: number, make: (i: number) => void) { for (let i = 0; i < n; i++) make(i); return this }

  get size() { return this.pos.length / 9 }
  done(): THREE.BufferGeometry { const w = this.slowly(); for (;;) { const r = w.next(); if (r.done) return r.value } }
  /** The same, but it stops for breath now and then, so that big things can be made while you walk. */
  *slowly(): Generator<void, THREE.BufferGeometry> {
    // One shared outward direction per corner, so the ink outline does not tear open at sharp edges.
    const sum = new Map<string, V3>(), key = (i: number) => `${this.pos[i].toFixed(4)},${this.pos[i + 1].toFixed(4)},${this.pos[i + 2].toFixed(4)}`
    for (let i = 0; i < this.pos.length; i += 3) { const k = key(i), s = sum.get(k) ?? v3(); s.add(v3(this.nor[i], this.nor[i + 1], this.nor[i + 2])); sum.set(k, s); if (i % 3072 === 0) yield }
    for (const s of sum.values()) s.normalize()
    yield
    const g = yield* pack(this.pos.length / 3, this.pos, this.nor, this.col, this.uv, this.fin, (i) => { const b = this.blown.get(i); return b ? v3(...b) : sum.get(key(i * 3))! })
    if (this.living || this.wood >= 0) g.userData.wood = this.wood < 0 ? this.pos.length / 3 : this.wood // only what grows has this
    return g
  }
}
/**
 * Small on the graphics card: directions and colours in whole bytes, and corners that are the same in every way kept once.
 * 36 bytes a corner instead of 72, and about half the corners. Colours are stored as square roots, so dark paint keeps its shades (undone in render/surface.ts).
 */
function* pack(n: number, pos: number[], nor: number[], col: number[], uv: number[], fin: number[], out: (i: number) => V3): Generator<void, THREE.BufferGeometry> {
  const W = 9, words = new Uint32Array(n * W), f = new Float32Array(words.buffer), b = new Int8Array(words.buffer), u = new Uint8Array(words.buffer), index = new Uint32Array(n), unit = (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * 127), full = (x: number) => Math.round(Math.max(0, Math.min(255, x)))
  let size = 16; while (size < n * 2) size *= 2
  const table = new Int32Array(size).fill(-1); let used = 0
  for (let i = 0; i < n; i++) {
    if (i % 1024 === 1023) yield
    const w = used * W, at = w * 4, o = out(i)
    for (let k = 0; k < 3; k++) { f[w + k] = pos[i * 3 + k]; b[at + 12 + k] = unit(nor[i * 3 + k]); u[at + 16 + k] = full(Math.sqrt(col[i * 3 + k]) * 255); b[at + 32 + k] = unit([o.x, o.y, o.z][k]) }
    b[at + 15] = b[at + 35] = 0; u[at + 19] = 255; f[w + 5] = uv[i * 2]; f[w + 6] = uv[i * 2 + 1]
    u[at + 28] = fin[i * 4]; u[at + 29] = full(fin[i * 4 + 1] * 255); u[at + 30] = full(fin[i * 4 + 2] * 255); u[at + 31] = full((fin[i * 4 + 3] + 0.5) * 80)
    let h = 0; for (let k = 0; k < W; k++) h = Math.imul(h ^ words[w + k], 0x9e3779b1) ^ (h >>> 15)
    for (h = (h ^ (h >>> 13)) & (size - 1); ; h = (h + 1) & (size - 1)) {
      const t = table[h]
      if (t < 0) { table[h] = used; index[i] = used++; break }
      let same = true; for (let k = 0; k < W && same; k++) same = words[t * W + k] === words[w + k]
      if (same) { index[i] = t; break }
    }
  }
  const g = new THREE.BufferGeometry(), P = new Float32Array(used * 3), T = new Float32Array(used * 2), N = new Int8Array(used * 4), O = new Int8Array(used * 4), C = new Uint8Array(used * 4), F = new Uint8Array(used * 4)
  for (let i = 0; i < used; i++) { const w = i * W, at = w * 4; P.set(f.subarray(w, w + 3), i * 3); T.set(f.subarray(w + 5, w + 7), i * 2); N.set(b.subarray(at + 12, at + 16), i * 4); C.set(u.subarray(at + 16, at + 20), i * 4); F.set(u.subarray(at + 28, at + 32), i * 4); O.set(b.subarray(at + 32, at + 36), i * 4) }
  const set = (name: string, a: THREE.TypedArray, k: number, unit = false) => g.setAttribute(name, new THREE.BufferAttribute(a, k, unit))
  set('position', P, 3); set('normal', N, 4, true); set('color', C, 4, true); set('uv', T, 2); set('aFin', F, 4); set('aOut', O, 4, true)
  g.setIndex(new THREE.BufferAttribute(used > 65535 ? index : new Uint16Array(index), 1)); g.computeBoundingSphere()
  return g
}
/** Rounds off gentle corners between faces that share points, and keeps sharp ones. */
function weld(faces: V3[][]) {
  const at = new Map<V3, V3[]>()
  for (const f of faces) { const n = v3().subVectors(f[1], f[0]).cross(v3().subVectors(f[2], f[0])); if (n.lengthSq() < 1e-16) continue; n.normalize(); for (const q of f) { const l = at.get(q); if (l) l.push(n); else at.set(q, [n]) } }
  return (q: V3, n: V3) => { const s = v3(); for (const o of at.get(q) ?? [n]) if (o.dot(n) > 0.55) s.add(o); return s.lengthSq() ? s.normalize() : s.copy(n) }
}
const sides = (n: number) => (Kit.far ? Math.max(5, Math.ceil(n * 0.55)) : n)
function matrix(p: Place) {
  return new THREE.Matrix4().compose(v3(...(p.at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]))), v3(...(p.scale ?? [1, 1, 1])))
}
