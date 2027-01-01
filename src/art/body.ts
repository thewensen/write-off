import * as THREE from 'three'
import { smooth, v3, type V3 } from '../core/math'
import { bunch, Clay, drape } from './clay'
import { Kit } from './kit'

/** What everybody is built from, standing with their feet at 0 and looking along -z: faces, hands, trousers and boots. */
export type P3 = [number, number, number]
/** Bones, by number. */
export const B = { torso: 0, head: 1, jaw: 2, lids: 3, left: 4, right: 5, legs: [[6, 7, 8], [9, 10, 11]], gun: 12, plate: 13, hips: 14, arms: [[15, 16, 17], [18, 19, 20]], pack: 21, hang: 22, tail: 23 } as const
export const PARENTS = [-1, 0, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 0, 14, 14]
/** Which two bones a corner follows, and how much of it goes with the second. */
export type Weigh = (x: number, y: number, z: number) => [number, number, number]
export interface Body { parts: [THREE.BufferGeometry, number | Weigh][]; /** Height of the neck joint. */ neck: number; /** Shoulder, elbow, wrist and fingertips, left and right, as the body was built. */ arms: [P3[], P3[]] }

/** Knee and ankle are lengths: hip to knee, knee to ankle. */
export const JOINTS = { hip: 0.93, knee: 0.44, ankle: 0.41, waist: 1.0, neck: 0.468, side: 0.095 }
/** Where the moving parts of a face hang, measured from the neck joint, and how far an eyelid goes up. */
export const FACE = { jaw: [0, 0.16, -0.01], eye: [0, 0.207, -0.0885], brow: [0.033, 0.2285, -0.0985], lift: 0.0085 } as const
/** Where each bone sits when somebody just stands there. */
export const rest = (neck: number, arms: [P3[], P3[]]): V3[] => { const { hip, knee, ankle, side, waist } = JOINTS, h = (f: readonly [number, number, number]) => v3(f[0], neck + f[1], f[2]), leg = (s: number) => [v3(s * side, hip, 0), v3(s * side, hip - knee, 0), v3(s * side, hip - knee - ankle, 0)]
  return [v3(0, waist, 0), v3(0, neck, 0), h(FACE.jaw), h(FACE.eye), v3(-FACE.brow[0], neck + FACE.brow[1], FACE.brow[2]), h(FACE.brow), ...leg(-1), ...leg(1), v3(0, waist, 0), v3(0, waist, 0), v3(0, hip, 0), ...arms.flatMap((a) => a.slice(0, 3).map((q) => v3(...q))), v3(0, waist + 0.38, 0.1), v3(0, waist - 0.05, 0), v3(0, waist, 0.02)] }

/** Trousers bend at the hip and the knee, boots at the ankle. */
export const legWeigh: Weigh = (x, y) => {
  const [t, s, f] = B.legs[x < 0 ? 0 : 1], { hip, knee, ankle } = JOINTS
  if (y > hip - 0.2) return [t, B.hips, Math.max(smooth(hip - 0.1, hip + 0.05, y), 0.5 * smooth(0.03, 0, Math.abs(x)) * smooth(hip - 0.2, hip - 0.08, y))]
  if (y > hip - knee - 0.15) return [s, t, smooth(hip - knee - 0.055, hip - knee + 0.055, y)]
  return [f, s, smooth(hip - knee - ankle - 0.02, hip - knee - ankle + 0.06, y)]
}
/** A long coat swings with the legs in front; behind, it flies on its own. */
export const coatWeigh: Weigh = (x, y, z) => { const low = smooth(1.0, 0.72, y); return z > 0.03 ? [B.hips, B.tail, 0.95 * low * smooth(0.03, 0.09, z)] : [B.hips, B.legs[x < 0 ? 0 : 1][0], 0.62 * low * smooth(0.0, 0.07, Math.abs(x)) * smooth(0.03, -0.04, z)] }
/** The waist twists between chest and hips. */
export const trunkWeigh: Weigh = (_x, y) => [B.torso, B.hips, smooth(JOINTS.waist + 0.09, JOINTS.waist - 0.05, y)]
/** What dangles from a belt. */
export const hangWeigh: Weigh = (_x, y) => [B.hips, B.hang, smooth(JOINTS.waist - 0.06, JOINTS.waist - 0.15, y)]
const AB = v3(), AP = v3()
const along = (q: V3, a: V3, b: V3): [number, number] => { AB.subVectors(b, a); const l = AB.length(); AP.subVectors(q, a); const t = AP.dot(AB) / l; return [AP.addScaledVector(AB, -Math.max(0, Math.min(l, t)) / l).length(), t] }
/** Sleeves and gloves: whichever arm bone is nearest, shared at the shoulder, the elbow and the wrist. Sleeves are their own piece of clay: carved in one with the chest, a raised arm would drag a web of cloth along. `right` tells the two apart where the hands are close together. */
export const armWeigh = (arms: [P3[], P3[]], thick = 1, right = (x: number, _z: number) => x > 0): Weigh => {
  const J = arms.map((a) => a.map((q) => v3(...q)))
  return (x, y, z) => {
    const q = v3(x, y, z); let best = 1e9, side = 0, part = 0, t = 0
    const i = right(x, z) ? 1 : 0; for (const k of [0, 1, 2]) { const [d, u] = along(q, J[i][k], J[i][k + 1]); if (d < best - 1e-6) { best = d; side = i; part = k; t = u } }
    const b = B.arms[side], j = J[side], near = 1 - smooth(0.13 * thick, 0.2 * thick, best)
    if (part === 0) { const left = j[0].distanceTo(j[1]) - t; if (left < 0.06) return [b[0], b[1], 0.5 * smooth(0.06, 0, left)]; return [B.torso, b[0], Math.min(near, smooth(-0.045, 0.085, t))] }
    if (part === 1) { const left = j[1].distanceTo(j[2]) - t; return left < 0.03 ? [b[1], b[2], 0.5 * smooth(0.03, 0, left)] : [b[0], b[1], 0.5 + 0.5 * smooth(0, 0.06, t)] }
    return [b[1], b[2], 0.5 + 0.5 * smooth(-0.01, 0.03, t)]
  }
}
/** Where the lips meet. */
const lipLine = (x: number) => 0.1355 + x * x * 2
/** Sharp between the lips, soft over the cheeks. */
const faceWeigh: Weigh = (x, y, z) => { const r = 0.0025 + 0.0155 * smooth(0.02, 0.042, Math.abs(x)) * (1 - smooth(-0.07, -0.1, z) * 0.5), l = lipLine(Math.min(0.03, Math.abs(x))); return [B.head, B.jaw, smooth(l + r, l - r, y) * smooth(0.035, -0.035, z) * smooth(0.055, 0.085, y)] }
/**
 * Cuts a face open between the lips: everything under that line becomes a second piece that goes with the jaw. Without the cut the
 * skin only stretches when the jaw drops, and nobody ever opens their mouth.
 */
function cutLips(g: THREE.BufferGeometry, neck: number): Body['parts'] {
  const names = Object.entries(g.attributes) as [string, THREE.BufferAttribute][], data = names.map(([, a]) => Array.from(a.array as ArrayLike<number>)), pi = names.findIndex(([n]) => n === 'position'), ci = names.findIndex(([n]) => n === 'color'), size = names[ci][1].itemSize, P = data[pi]
  const idx = g.getIndex(), n = idx ? idx.count : P.length / 3, top: number[] = [], low: number[] = [], made = new Map<string, number>()
  const front = (i: number) => Math.abs(P[i * 3]) < 0.034 && P[i * 3 + 2] < -0.05, over = (i: number) => P[i * 3 + 1] - neck - lipLine(P[i * 3])
  /** The corner where an edge crosses the line, set exactly on it. */
  const mid = (i: number, j: number) => { const k = i < j ? `${i},${j}` : `${j},${i}`, old = made.get(k); if (old !== undefined) return old
    const t = over(i) / (over(i) - over(j)), id = P.length / 3; data.forEach((d, a) => { const w = names[a][1].itemSize; for (let c = 0; c < w; c++) { const v = d[i * w + c] + (d[j * w + c] - d[i * w + c]) * t; d.push(names[a][1].array instanceof Float32Array ? v : Math.round(v)) } })
    P[id * 3 + 1] = neck + lipLine(P[id * 3]); if (Math.abs(P[id * 3]) < 0.03) for (let c = 0; c < 3; c++) data[ci][id * size + c] *= 0.42 // the lips meet in a dark line
    made.set(k, id); return id }
  for (let t = 0; t < n; t += 3) {
    const v = [0, 1, 2].map((k) => (idx ? idx.getX(t + k) : t + k))
    if (!v.every(front)) { top.push(...v); continue }
    for (const [list, sign] of [[top, 1], [low, -1]] as const) { // keep the part of the triangle on this side of the line
      const poly: number[] = []
      for (let k = 0; k < 3; k++) { const i = v[k], j = v[(k + 1) % 3], a = over(i) * sign, b = over(j) * sign; if (a >= 0) poly.push(i); if (a * b < 0) poly.push(mid(i, j)) }
      for (let k = 2; k < poly.length; k++) list.push(poly[0], poly[k - 1], poly[k])
    }
  }
  const pick = (list: number[]) => { const id = new Map<number, number>(), index = list.map((i) => { if (!id.has(i)) id.set(i, id.size); return id.get(i)! }), out = new THREE.BufferGeometry(), old = [...id.keys()]
    names.forEach(([name, a], n) => { const k = a.itemSize, arr = new (a.array.constructor as Float32ArrayConstructor)(old.length * k); old.forEach((i, j) => { for (let c = 0; c < k; c++) arr[j * k + c] = data[n][i * k + c] }); out.setAttribute(name, new THREE.BufferAttribute(arr, k, a.normalized)) })
    out.setIndex(index); return out }
  const side = (to: number): Weigh => (x, y, z) => { const w = faceWeigh(x, y - neck, z); if (z < -0.05 && Math.abs(y - neck - lipLine(x)) < 1e-4) w[2] += (to - w[2]) * smooth(0.029, 0.023, Math.abs(x)); return w }
  return low.length ? [[pick(top), side(0)], [pick(low), side(1)]] : [[g, up(faceWeigh, neck)]]
}
/** The same, for a body whose neck joint is at `neck`. */
const up = (w: Weigh, neck: number): Weigh => (x, y, z) => w(x, y - neck, z)

export interface Looks {
  skin: number; lips: number; brow: number; eye: number
  /** About 1 each: width of the jaw, size of the nose, fullness of lips and cheeks, weight of the brow. Age draws lines. */
  jaw?: number; nose?: number; full?: number; ridge?: number; age?: number; crooked?: number
  /** Eyes: how wide open. */
  open?: number
  /** Leave out what a mask covers. */
  mask?: 'all' | 'half'
  /** A hard life, 0 to 1: sunken cheeks, dark sockets, brows pulled down. */
  hard?: number
  /** Old cuts: each a line across the face, in the head's own measure. */
  scars?: P3[][]
  /** Days since the last shave, 0 to 1. */
  stubble?: number
  /** War paint: a colour, and where it goes. */
  war?: [number, (x: number, y: number, z: number) => boolean]
}
const flesh = { skin: 'flesh', rough: 0.6, glow: -0.35 } as const, hairy = { skin: 'bark', rough: 0.9 } as const

/** A head with a real skull under it: brow, sockets, cheekbones, a nose with wings, lips that part. `dress` adds hair and hats, in the head's own measure. */
export function buildHead(name: string, neck: number, l: Looks, dress: (h: Kit) => void, fine = 1): Body['parts'] {
  const h = new Kit(name + '-head'), jaw = l.jaw ?? 1, nose = l.nose ?? 1, full = l.full ?? 1, ridge = l.ridge ?? 1, age = l.age ?? 0, off = l.crooked ?? 0, hard = l.hard ?? 0, out: Body['parts'] = [], put = (k: Kit, w: number | Weigh) => { if (k.size) out.push([k.done(), w]) }
  const at = { at: [0, neck, 0] as P3 }
  const c = new Clay(0.0078 * fine)
  c.ball([0, 0.236, 0.014], [0.0745, 0.084, 0.094]).ball([0, 0.172, -0.016], [0.0585, 0.078, 0.074], { k: 0.03 })
    .ball([0.033 * jaw, 0.121, -0.018], [0.029, 0.026, 0.05], { k: 0.022, both: true }).ball([0, 0.102, -0.071], [0.021 * jaw + 0.003, 0.0165, 0.017], { k: 0.022 })
    .ball([0.044, 0.178, -0.057], [0.0215, 0.019, 0.023], { k: 0.03, both: true }).ball([0.046, 0.15, -0.045], [0.014, 0.026, 0.024], { k: 0.026, both: true })
    .limb([[0.0, 0.2275, -0.0935], [0.03, 0.2315, -0.0915], [0.053, 0.223, -0.066]], [0.0085 * ridge, 0.0098 * ridge, 0.0055], { k: 0.014, both: true })
    .ball([0.0325, 0.2055, -0.1], [0.0195, 0.0125, 0.0165], { k: 0.012, cut: true, both: true })
    .limb([[0, -0.07, 0.016], [0, 0.03, 0.01], [0, 0.13, 0.012]], [0.066, 0.056, 0.05], { k: 0.022, deep: 1.05 })
    .limb([[0.046, 0.15, 0.016], [0.032, 0.05, -0.02], [0.014, -0.03, -0.042]], [0.01, 0.0115, 0.01], { k: 0.016, both: true })
  if (l.mask !== 'half') {
    c.limb([[0, 0.219, -0.0915], [off * 0.5, 0.196, -0.105 - 0.004 * nose], [off, 0.175, -0.112 - 0.007 * nose]], [0.0075, 0.0085 * nose, 0.0115 * nose], { k: 0.01 }).ball([off + 0.0115 * nose, 0.1695, -0.105], [0.0088 * nose, 0.0078 * nose, 0.011], { k: 0.006 }).ball([off - 0.0115 * nose, 0.1695, -0.105], [0.0088 * nose, 0.0078 * nose, 0.011], { k: 0.006 })
      .limb([[0, 0.1415, -0.0935], [0.015, 0.1408, -0.0895], [0.0305, 0.1368, -0.077]], [0.0052 * full, 0.0056 * full, 0.0032], { k: 0.008, both: true }).limb([[0, 0.1292, -0.0915], [0.0145, 0.13, -0.0875], [0.029, 0.1352, -0.0765]], [0.0072 * full, 0.0064 * full, 0.003], { k: 0.008, both: true })
      .ball([0, 0.1165, -0.0925], [0.016, 0.005, 0.008], { k: 0.01, cut: true })
    if (age) c.limb([[0.019, 0.17, -0.099], [0.032, 0.15, -0.088], [0.036, 0.133, -0.074]], 0.0032 + 0.001 * age, { k: 0.006, cut: true, both: true }).limb([[0.02, 0.1935, -0.0955], [0.036, 0.1895, -0.0885]], 0.003, { k: 0.005, cut: true, both: true }).ball([0.042, 0.142, -0.052], [0.016, 0.018, 0.02], { k: 0.014, both: true })
  }
  if (hard && l.mask !== 'half') c.ball([0.056, 0.141, -0.066], [0.016, 0.027 * hard + 0.004, 0.022], { k: 0.022, cut: true, both: true }).ball([0.05, 0.1835, -0.066], [0.017, 0.0095, 0.018], { k: 0.012, both: true }).ball([0.037 * jaw, 0.112, -0.028], [0.0165, 0.017, 0.036], { k: 0.016, both: true }).limb([[0.0, 0.2275, -0.1], [0.026, 0.226, -0.1005], [0.05, 0.2285, -0.078]], [0.0075 * hard, 0.0085 * hard, 0.004], { k: 0.008, both: true }).limb([[0.0045, 0.228, -0.108], [0.005, 0.245, -0.106]], 0.0022, { k: 0.004, cut: true, both: true })
  for (const s of l.scars ?? []) c.limb(s, 0.0026, { k: 0.004, cut: true })
  if (l.mask !== 'all') c.limb([[0.0735, 0.158, 0.0], [0.083, 0.178, 0.013], [0.084, 0.204, 0.016], [0.077, 0.208, 0.001]], [0.0055, 0.0068, 0.0075, 0.0055], { k: 0.007, both: true })
  const lip = v3(((l.lips >> 16) & 255) / 255, ((l.lips >> 8) & 255) / 255, (l.lips & 255) / 255)
  h.paint(l.skin, flesh).group(at, () => h.clay(c, { tint: (q, n, col) => {
    if (l.mask !== 'half' && q.z < -0.07 && Math.abs(q.x) < 0.033) { // lips, and the dark between them
      const d = Math.abs(q.y - 0.1355 - q.x * q.x * 2), w = 1 - Math.abs(q.x) / 0.0345, near = smooth(0.0135 * full, 0.0105 * full, d) * smooth(0, 0.25, w); col.lerp(col.clone().setRGB(lip.x ** 2.2, lip.y ** 2.2, lip.z ** 2.2), near * 0.8); if (l.mask) col.multiplyScalar(1 - 0.8 * smooth(0.0042, 0.0016, d) * smooth(0, 0.15, w)) }
    const rosy = smooth(0.03, 0.005, Math.hypot(q.x - Math.sign(q.x) * 0.047, q.y - 0.172, (q.z + 0.07) * 0.6)) + smooth(0.026, 0.006, Math.hypot(q.x - off, q.y - 0.171, q.z + 0.118)); col.r *= 1 + rosy * 0.14; col.g *= 1 - rosy * 0.1; col.b *= 1 - rosy * 0.08
    if (n.y < -0.35 && q.y < 0.12) col.multiplyScalar(0.8)
    if (hard && q.z < 0) { const e = Math.hypot(Math.abs(q.x) - 0.0325, (q.y - 0.203) * 1.25); col.multiplyScalar(1 - 0.5 * hard * smooth(0.031, 0.014, e)); const m = Math.sin(q.x * 83 + q.y * 41) + Math.sin(q.y * 97 - q.x * 29 + 2); col.multiplyScalar(1 - 0.26 * hard * smooth(0.5, 1.1, m)) }
    if (l.war && l.war[1](q.x, q.y, q.z)) col.lerp(col.clone().setHex(l.war[0]), 0.82)
    if (l.stubble && q.y < 0.158 && q.y > 0.085 && q.z < 0.015) { const k = l.stubble * smooth(0.158, 0.145, q.y) * smooth(0.085, 0.1, q.y) * 0.62; col.r *= 1 - k; col.g *= 1 - k * 0.92; col.b *= 1 - k * 0.8 }
    for (const s of l.scars ?? []) { let d = 1; for (let i = 0; i < s.length - 1; i++) { const a = v3(...s[i]), b = v3(...s[i + 1]), ab = b.clone().sub(a), t = Math.max(0, Math.min(1, v3(q.x, q.y, q.z).sub(a).dot(ab) / ab.lengthSq())); d = Math.min(d, a.addScaledVector(ab, t).distanceTo(v3(q.x, q.y, q.z))) } const k = smooth(0.0085, 0.003, d); col.r += (0.36 - col.r) * k * 0.75; col.g += (0.09 - col.g) * k * 0.75; col.b += (0.07 - col.b) * k * 0.75 }
  } }))
  if (!l.mask) { // a mouth behind the lips: dark, with two rows of teeth and a tongue. The lower half goes with the jaw.
    out.push(...cutLips(h.done(), neck)); const m = new Kit(name + '-mouth'), bite = new Kit(name + '-bite'), low: Weigh = (_x, y) => [B.head, B.jaw, y < neck + 0.1355 ? 1 : 0]
    m.group(at, () => m.paint(0x1c0808, { rough: 1, glow: -0.3 }).ball(0.0265, 0.0125, 0.021, { at: [0, 0.136, -0.0555], detail: 2 })); put(m, low)
    bite.group(at, () => { bite.paint(hard > 0.7 ? 0xb9a67c : 0xd8ccaa, { rough: 0.35 }); for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.0064, z = -0.0735 + x * x * 12; bite.box(0.0058, 0.0068, 0.004, { at: [x, 0.1412 + x * x * 2, z], cut: 0.001 }).box(0.0054, 0.0056, 0.004, { at: [x, 0.1298 + x * x * 2, z + 0.0015], cut: 0.001 }) } bite.paint(0x7a3430, { rough: 0.4 }).ball(0.0125, 0.0035, 0.014, { at: [0, 0.1295, -0.064], detail: 1 }) }); put(bite, low)
  } else if (l.mask !== 'all') put(h, up(faceWeigh, neck)); else put(h, B.head)
  if (hard && !l.mask && !Kit.far) { // pen lines that follow the skin: creases, hollows, and every scar with its stitches
    const ln = new Kit(name + '-lines'), on = (x: number, y: number, lift = 0.0004): P3 => { let z = -0.15; while (z < 0 && c.at(x, y, z) > lift) z += 0.0012; return [x, y, z] }
    const draw = (p: [number, number][], r: number) => { const q: P3[] = []; for (let i = 0; i < p.length - 1; i++) for (let j = 0; j < 4; j++) { const t = j / 4; q.push(on(p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t)) } q.push(on(...p[p.length - 1])); ln.tube(q, q.map((_, i) => 0.0003 + r * Math.sin(((i + 0.6) / q.length) * 3.1)), 4) }
    ln.group(at, () => {
      ln.paint(0x1a0e0b, { rough: 1 })
      if (hard > 0.5) for (const s of [-1, 1]) { draw([[s * 0.0205, 0.172], [s * 0.031, 0.152], [s * 0.034, 0.134]], 0.0013); draw([[s * 0.016, 0.1945], [s * 0.033, 0.1885], [s * 0.049, 0.194]], 0.001); draw([[s * 0.005, 0.226], [s * 0.0065, 0.243]], 0.0012); draw([[s * 0.0315, 0.1335], [s * 0.034, 0.121]], 0.001) }
      if (age > 0.5) for (let i = 0; i < 3; i++) draw([[-0.036 + i * 0.006, 0.252 + i * 0.0085], [0.002, 0.2495 + i * 0.0085], [0.034 - i * 0.004, 0.2525 + i * 0.0085]], 0.001)
      draw([[-0.012, 0.1185], [0.011, 0.118]], 0.0012)
      for (const sc of l.scars ?? []) { ln.paint(0x6e2018, { rough: 0.6 }); draw(sc.map((q) => [q[0], q[1]]), 0.0024); ln.paint(0x160b0a, { rough: 1 }); for (let i = 0; i < sc.length - 1; i++) for (const t of [0.2, 0.5, 0.8]) { const x = sc[i][0] + (sc[i + 1][0] - sc[i][0]) * t, y = sc[i][1] + (sc[i + 1][1] - sc[i][1]) * t, dx = sc[i + 1][0] - sc[i][0], dy = sc[i + 1][1] - sc[i][1], n = Math.hypot(dx, dy); if (Math.hypot(Math.abs(x) - 0.0325, y - 0.2055) > 0.016) draw([[x - (dy / n) * 0.006, y + (dx / n) * 0.006], [x + (dy / n) * 0.006, y - (dx / n) * 0.006]], 0.0009) } }
    }); put(ln, up(faceWeigh, neck))
  }
  const d = new Kit(name + '-dress'); d.group(at, () => dress(d)); put(d, B.head)
  if (!l.mask) {
    const e = new Kit(name + '-eyes'), lids = new Kit(name + '-lids'), open = l.open ?? 1
    e.group(at, () => { for (const s of [-1, 1]) e.paint(hard ? 0xd8c0a0 : 0xf4ead8, { rough: 0.25 }).ball(0.0142, 0.0098 * open, 0.0095 - 0.002 * hard, { at: [s * 0.0325, 0.2055, -0.0865], detail: 2 }).paint(l.eye, { rough: 0.2, glow: 0.05 }).ball(0.0066, 0.0066, 0.003, { at: [s * 0.0318, 0.206, -0.0947], detail: 1 }).paint(0x0c0808, { rough: 0.15 }).ball(0.0034, 0.0036, 0.002, { at: [s * 0.0318, 0.206, -0.0973], detail: 1 }).paint(0xffffff, { glow: 0.6 }).ball(0.0013, 0.0013, 0.001, { at: [s * 0.0318 - 0.0022, 0.2084, -0.0985], detail: 0 })
      e.paint(0x1c1012, { rough: 0.9 }); for (const s of [-1, 1]) e.tube([[s * 0.018, 0.2075, -0.0915], [s * 0.0265, 0.2145 + 0.002 * open, -0.0955], [s * 0.038, 0.2145 + 0.0015 * open, -0.0935], [s * 0.0475, 0.2065, -0.0835]], [0.0009, 0.0019, 0.0021, 0.001], 5) })
    lids.paint(l.skin, flesh); for (const s of [-1, 1]) lids.ball(0.0158, 0.0098 * open + 0.0012 * hard, 0.0112, { at: [s * 0.0325, neck + FACE.eye[1] + 0.001, -0.0865], detail: 2 })
    put(e, B.head); put(lids, B.lids)
  }
  if (!l.mask) for (const s of [-1, 1]) { const b = new Kit(name + '-brow' + s); b.paint(l.brow, hairy).tube([[s * 0.012, neck + 0.2265 - hard * 0.0055, -0.1035 - hard * 0.006], [s * 0.03, neck + 0.2345 - hard * 0.0075, -0.1035 - hard * 0.004], [s * 0.052, neck + 0.2285 + hard * 0.0055, -0.082 - hard * 0.003]], [0.0042 * ridge, 0.0052 * ridge, 0.0022], 6); put(b, s < 0 ? B.left : B.right) }
  return out
}
/** Hair in locks that run back from the forehead. */
export function locks(h: Kit, color: number, c: Clay, count = 26, deep = 0.004) {
  h.paint(color, hairy).clay(c.fold((x, y, z) => { const a = Math.atan2(x, 0.02 - z) + Math.sin(y * 34) * 0.1; return (Math.abs(Math.sin(a * count * 0.5 + Math.sin(y * 50 + a * 3) * 0.5)) - 0.5) * deep * 2 }), { tint: (q, _n, col) => col.multiplyScalar(0.82 + 0.3 * Math.abs(Math.sin(Math.atan2(q.x, 0.02 - q.z) * count * 0.5 + Math.sin(q.y * 50) * 0.5))) })
}

/** A glove or a bare hand closed round something: a palm and fingers, each a row of knuckles. */
export function hand(k: Kit, palm: { at: P3; half: P3; rot: P3 }, fingers: P3[][], thick: number, fine = 1) {
  const c = new Clay(0.0085 * fine).block(palm.at, palm.half, { rot: palm.rot, round: 0.014 })
  for (const f of fingers) { c.limb(f, f.map((_, i) => thick * (1 - i * 0.07)), { k: 0.006 }); c.ball(f[0], thick * 1.18, { k: 0.008 }) }
  return k.clay(c)
}

const dust = v3(0.2, 0.125, 0.068)
/** Dirt that has climbed up from the ground. */
export const grime = (from: number, to: number, much = 0.5) => (q: V3, _n: V3, c: THREE.Color) => { const k = smooth(to, from, q.y + Math.sin(q.x * 31 + q.z * 23) * 0.03) * much; c.r += (dust.x - c.r) * k; c.g += (dust.y - c.g) * k; c.b += (dust.z - c.b) * k }

/** Trousers as one piece of cloth from belt to boot, bunched at the knee and stacked on the boot. `w` is how heavy the legs are. */
export function trousers(k: Kit, w = 1, fine = 1, tucked = true) {
  const s = JOINTS.side, knee = JOINTS.hip - JOINTS.knee, both = true, end = tucked ? 0.22 : 0.07
  const c = new Clay(0.0185 * fine).ball([0, 0.955, 0.004], [0.158 * w, 0.1, 0.116 * w]).ball([0.07, 0.925, 0.052], [0.078 * w, 0.085, 0.072 * w], { k: 0.04, both })
    .limb([[s, 0.91, 0], [s + 0.006, 0.72, -0.006], [s, knee + 0.03, -0.004]], [0.093 * w, 0.084 * w, 0.067 * w], { k: 0.035, both })
    .limb([[s, knee + 0.02, -0.002], [s + 0.002, 0.35, 0.014], [s, end, 0.006]], [0.068 * w, 0.071 * w, (tucked ? 0.062 : 0.07) * w], { k: 0.03, both }).ball([s, knee + 0.008, -0.03], [0.05 * w, 0.055, 0.045], { k: 0.03, both })
    .block([s + 0.082 * w, 0.68, 0.0], [0.022, 0.068, 0.055], { k: 0.012, round: 0.012, both, rot: [0, 0, 0.03] }).block([s + 0.09 * w, 0.737, 0.0], [0.022, 0.018, 0.058], { k: 0.006, round: 0.008, both })
  for (const q of [-s, s]) c.fold(bunch(v3(q, knee - 0.01, 0.02), v3(0, 1, 0.1), 0.15, 0.052, 0.011)).fold(bunch(v3(q, end + 0.05, 0), v3(0.1, 1, 0), 0.12, 0.045, 0.011)).fold(bunch(v3(q * 0.7, 0.86, -0.05), v3(q * 6, 1, 0), 0.13, 0.05, 0.008))
  return k.clay(c, { tint: grime(0.06, 0.66, 0.62) })
}
/** Boots with a toe cap, a heel, a sole with tread and laces. */
export function boots(k: Kit, leather: number, sole: number, lace: number, high = 0.27, fine = 1) {
  const s = JOINTS.side, both = true, c = new Clay(0.0135 * fine).limb([[s, high, 0.004], [s, 0.17, 0.006], [s, 0.1, 0.008]], [0.064, 0.055, 0.053], { k: 0.02, both }).limb([[s, 0.062, 0.022], [s, 0.055, -0.075], [s, 0.044, -0.145]], [0.053, 0.047, 0.043], { k: 0.03, both }).ball([s, 0.052, -0.158], [0.05, 0.042, 0.042], { k: 0.01, both }).limb([[s, high - 0.01, 0.004], [s, high + 0.004, 0.004]], 0.071, { k: 0.008, both }).block([s, -0.03, -0.05], [0.12, 0.052, 0.3], { cut: true, k: 0.004, round: 0.002, both })
  for (const q of [-s, s]) c.fold(bunch(v3(q, 0.13, -0.03), v3(0, 1, -0.4), 0.09, 0.034, 0.006))
  k.paint(leather, { skin: 'cloth', rough: 0.55 }).clay(c, { tint: grime(0.0, 0.2, 0.5) })
  for (const q of [-s, s]) {
    k.paint(sole, { rough: 0.9 }).loft([[-0.0, 0.052, 0.13, q, -0.065], [0.006, 0.056, 0.138, q, -0.065], [0.024, 0.055, 0.137, q, -0.065], [0.03, 0.05, 0.13, q, -0.064]], 14, { square: 2.7 }).box(0.098, 0.03, 0.075, { at: [q, 0.01, 0.035], cut: 0.006 })
    k.paint(lace, { rough: 0.8 }).repeat(4, (i) => { const y = 0.118 + i * 0.03, z = -0.062 + i * 0.006 + (i === 0 ? -0.022 : 0); k.tube([[q - 0.026, y + 0.006, z + 0.008], [q, y, z - 0.006], [q + 0.026, y - 0.006, z + 0.008]], 0.0042, 5) })
  }
  return k
}
export { drape }
