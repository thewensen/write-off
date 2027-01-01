import file from '../assets/sculpt.bin?held'

/**
 * Clay shapes that were worked out beforehand by `npm run sculpt`, with every corner they can do without taken away.
 * Each is there twice: for close up, and for far off. Without the file the game makes them itself, slower and heavier.
 */
export interface Carved { pos: Float32Array; nor: Float32Array; light: Float32Array; tris: Uint32Array | Uint16Array }
/** Corners, triangles, lowest point, step size, and where its bytes start. */
type Entry = [number, number, number, number, number, number, number]
interface Head { shapes: Entry[]; /** Close, far, and a fingerprint of the recipe. */ keys: Record<string, [number, number, number]> }

let head: Head | null = null, bytes: ArrayBuffer
function open(): Head {
  if (head) return head
  const text = file(), s = atob(text.slice(text.indexOf(',') + 1)), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i)
  bytes = b.buffer; if (b.length < 8) return (head = { shapes: [], keys: {} })
  const n = new DataView(bytes).getUint32(0, true); return (head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Head)
}
export const fingerprint = (key: string) => open().keys[key]?.[2]
export function carved(key: string, far: boolean): Carved | null {
  const k = open().keys[key]; if (!k) return null
  const [n, t, x, y, z, s, at] = open().shapes[k[far ? 1 : 0]], P = new Uint16Array(bytes, at, n * 3), tris = new Uint16Array(bytes, at + n * 6, t * 3), N = new Int8Array(bytes, at + n * 6 + t * 6, n * 3), L = new Uint8Array(bytes, at + n * 9 + t * 6, n)
  const pos = new Float32Array(n * 3), o = [x, y, z]; for (let i = 0; i < n * 3; i++) pos[i] = o[i % 3] + P[i] * s
  return { pos, nor: Float32Array.from(N, (v) => v / 127), light: Float32Array.from(L, (v) => v / 150), tris }
}
/** The other way round: everything into one file. */
export function save(all: Map<string, { near: Carved; far: Carved; mark: number }>): Uint8Array {
  const parts: Uint8Array[] = [], shapes: Entry[] = [], keys: Head['keys'] = {}, seen = new Map<string, number>(); let at = 0
  const put = (c: Carved) => {
    const n = c.light.length, t = c.tris.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; if (n > 65535) throw new Error('Too many corners')
    for (let i = 0; i < n * 3; i++) { lo[i % 3] = Math.min(lo[i % 3], c.pos[i]); hi[i % 3] = Math.max(hi[i % 3], c.pos[i]) }
    const s = Math.max(...hi.map((v, i) => v - lo[i])) / 65535, size = Math.ceil((n * 10 + t * 6) / 4) * 4, out = new Uint8Array(size)
    new Uint16Array(out.buffer, 0, n * 3).set(c.pos.map((v, i) => Math.round((v - lo[i % 3]) / s))); new Uint16Array(out.buffer, n * 6, t * 3).set(c.tris)
    new Int8Array(out.buffer, n * 6 + t * 6, n * 3).set(c.nor.map((v) => Math.round(v * 127))); new Uint8Array(out.buffer, n * 9 + t * 6, n).set(c.light.map((v) => Math.min(255, Math.round(v * 150))))
    const id = `${lo.map((v) => v.toFixed(5))}|${n}|${t}|${out.reduce((h, v) => (Math.imul(h, 31) + v) | 0, 7)}`, old = seen.get(id); if (old !== undefined) return old
    seen.set(id, shapes.length); shapes.push([n, t, lo[0], lo[1], lo[2], s, at]); parts.push(out); at += size; return shapes.length - 1
  }
  for (const [k, { near, far, mark }] of all) keys[k] = [put(near), put(far), mark]
  const text = (o: number) => new TextEncoder().encode(JSON.stringify({ shapes: shapes.map((e) => [...e.slice(0, 6), e[6] + o]), keys })); let start = 0
  for (let i = 0; i < 4; i++) start = Math.ceil((4 + text(start).length) / 4) * 4 + 8 // the places are in the heading, and the heading's length moves them
  const h = text(start), out = new Uint8Array(start + at); new DataView(out.buffer).setUint32(0, h.length, true); out.set(h, 4)
  let o = start; for (const p of parts) { out.set(p, o); o += p.length } return out
}
