import { v3, type V3 } from '../core/math'
import { range, type Rng } from '../core/rng'
import type { Prop, Site } from './planet'
import { CLAIM_PLACES, LANDMARKS, YARDS } from './places'

/** What a layout may use: the site, its dice, ground directions in metres right and back, and `put`. */
export interface Lay { s: Site; rng: Rng; at: (x: number, z: number) => V3; put: (kind: Prop['kind'], dir: V3, half: V3, yaw?: number, tint?: number, sink?: number, art?: string) => void }
/** Colours a plain panel can have, by number: all of them have stood in the sun for years. The number is the prop's tint. */
export const PANELS = [0x3d5f84, 0xb3a684, 0x6f5138, 0x86382a, 0x6a7072, 0x426a66, 0xa87a2c, 0x35363a, 0xb8b2a2, 0x4c6238, 0xa6726a, 0x84503c, 0x5f8299]

/** What a planet's people make their walls and roofs of, by the numbers above: first walls, then roofs. Houses elsewhere were all one street. */
const HABITS: Record<string, [number[], number[]]> = { timber: [[2, 2, 9], [7, 3]], brick: [[11, 11, 1], [7, 4]], can: [[4, 5, 6, 0], [7, 4]], canvas: [[1, 2, 10], [2, 3, 9]], adobe: [[1, 8, 10], [1, 11, 12]] }
export function paintOf(style: string | undefined, kind: Prop['kind'], tint: number, art?: string): number {
  const h = HABITS[style ?? '']; if (!h) return tint
  const wall = kind === 'panel' && !!art && /^(wall|low)/.test(art), roof = kind === 'gable' || (kind === 'panel' && !!art && art.startsWith('roof'))
  return wall ? h[0][tint % h[0].length] : roof ? h[1][tint % h[1].length] : tint
}
/** The big things in a camp: what, where, half its size, and how far it is turned. The ground at its middle, in front of it and on the way in stays free. */
type Big = ['hut' | 'tower' | 'hull' | 'wall', number, number, [number, number, number], number]
const CAMPS: Big[][] = [
  // Two rows with a lane between them
  [['hut', -18, -10, [3.4, 2.3, 4], 1.4], ['hut', -18, 6, [3.4, 2.2, 3.2], 1.7], ['hut', 18, -8, [4.2, 2.4, 3.2], -1.5], ['hut', 18, 8, [3.2, 2.1, 3.4], -1.7], ['tower', 0, -25, [1.7, 6.2, 1.7], 0.1]],
  // A ring that looks inwards
  [0, 1, 2, 3, 4].map((i): Big => { const a = -2.9 + i * 0.68; return i === 2 ? ['tower', Math.cos(a) * 22, Math.sin(a) * 22, [2, 5, 2], 0] : ['hut', Math.cos(a) * 20, Math.sin(a) * 20, [3.3, 2.2, 3], 1.5708 - a + 3.1416] }),
  // A fort: four corners, walls between, and a gap to walk in by
  [['tower', -21, -19, [1.7, 4.6, 1.7], 0], ['tower', 21, -19, [1.7, 4.6, 1.7], 0], ['tower', 21, 15, [1.5, 3.6, 1.5], 0], ['tower', -21, 15, [1.5, 3.6, 1.5], 0], ['hut', 0, -18, [5.4, 2.6, 3.4], 0], ...[-14, -7, 0, 7].flatMap((z): Big[] => [['wall', -21, z, [3, 1.3, 0.45], 1.5708], ['wall', 21, z, [3, 1.3, 0.45], 1.5708]]), ...[-14, 14].map((x): Big => ['wall', x, 16, [3, 1.3, 0.45], 0])],
  // One long hall and its sheds
  [['hut', -3, -18, [8, 3.1, 4.2], 0.05], ['hut', 19, 2, [2.6, 2, 2.6], -1.3], ['hut', -20, 4, [2.6, 2, 3], 1.5], ['tower', 15, -19, [1.5, 7, 1.5], 0.4]],
  // Everybody where they liked
  [['hut', -14, -15, [3, 2.1, 2.8], 0.7], ['hut', 4, -21, [3.2, 2.3, 3], -0.2], ['hut', 19, -12, [2.8, 2, 3], -0.9], ['hut', 21, 7, [3, 2.2, 2.6], -1.9], ['hut', -22, 2, [2.7, 2, 2.7], 1.2], ['tower', -16, 15, [1.5, 4.2, 1.5], 0.6], ['hull', 13, 17, [1.9, 1.5, 3.6], 0.8]],
]

/** Every kind of place, and how it is built. */
export const LAYOUT: Record<string, (l: Lay) => void> = {
  pad({ s, put }) { put('pad', s.dir, v3(6, 0.3, 6), 0, 0.5, 0.45) },
  landmark: LANDMARKS.memorial.build,
  arena({ s, at, put }) {
    // Levels to jump between, towers to swing from, and nowhere that is safe from every side.
    put('slab', s.dir, v3(4, 0.75, 4), 0.785, 0.2)
    for (let i = 0; i < 4; i++) {
      const a = i * 1.5708, r = 15.5, t = (n: number) => (i * 0.27 + n) % 1
      put('slab', at(Math.cos(a) * r, Math.sin(a) * r), v3(3, 1.45, 2.2), -a + 1.57, t(0.4))
      put(i % 2 ? 'tower' : 'crate', at(Math.cos(a + 0.785) * 21, Math.sin(a + 0.785) * 21), i % 2 ? v3(1.6, 4.6, 1.6) : v3(1.2, 1.35, 1.2), -a, t(0.1))
      for (const [b, q, w] of [[0.42, 9.5, 1.9], [0.95, 13, 2.3], [1.2, 24, 2.6], [0.3, 23, 2.1]]) put('wall', at(Math.cos(a + b) * q, Math.sin(a + b) * q), v3(w, 0.95, 0.4), -(a + b) + 1.57, t(b))
    }
  },
  camp({ s, rng, at, put }) {
    put('hut', at(-13, -12), v3(4.5, 2.4, 3.4), 0.5, 0.3)
    put('hut', at(16, -9), v3(3.4, 2.2, 4.2), -0.3, 0.7)
    put('tower', at(3, -20), v3(1.8, 5.5, 1.8), 0.2, 0.5)
    const used: [number, number][] = [[-13, -12], [16, -9], [3, -20]]
    for (let tries = 0, n = 0; n < 14 && tries < 300; tries++) {
      const a = rng() * Math.PI * 2, r = 4 + Math.sqrt(rng()) * (s.radius - 9)
      const x = Math.cos(a) * r, z = Math.sin(a) * r
      if (used.some(([ux, uz]) => Math.hypot(ux - x, uz - z) < (uz < -8 ? 7.5 : 5.2))) continue
      used.push([x, z]); n++
      if (rng() < 0.5) put('wall', at(x, z), v3(range(rng, 1.7, 2.8), 0.95, 0.4), rng() * 3.14, rng())
      else put('crate', at(x, z), v3(1.1, range(rng, 0.95, 1.4), 1.1), rng() * 3.14, rng())
    }
  },
  /** The bus you woke up in, in four pieces. Its middle is open to the sky; the way out is towards -z. */
  wreck({ at, put }) {
    put('hull', at(-3.4, 5), v3(0.9, 1.7, 4), 0.12, 0.2, 0.5)
    put('hull', at(3.5, 4), v3(0.9, 1.5, 4.4), -0.16, 0.7, 0.4)
    put('hull', at(0.6, 10.5), v3(2.6, 1.9, 1.2), 0.1, 0.5, 0.5)
    put('hull', at(-9, -9), v3(2.2, 1.3, 3), 0.8, 0.4, 0.8)
    put('hull', at(11, -14), v3(1.6, 1.1, 2.4), -0.6, 0.9, 0.5)
    for (const [x, z, w, yaw] of [[-5, -15, 2.2, 0.3], [5.5, -20, 2.4, -0.4], [-1, -26, 2, 0.1], [-13, -22, 1.8, 0.9]]) put('wall', at(x, z), v3(w, 0.95, 0.4), yaw, 0.2)
    for (const [x, z, t] of [[8, -7, 0.2], [-7, -20.5, 0.7], [12, -24, 0.4]]) put('crate', at(x, z), v3(1, 1, 1), x, t)
  },
}
CAMPS.forEach((big, i) => { LAYOUT[`camp-${i + 1}`] = ({ s, rng, at, put }) => {
  for (const [kind, x, z, half, yaw] of big) put(kind, at(x, z), v3(...half), yaw, rng(), kind === 'hull' ? 0.5 : undefined)
  // Something to hide behind, but never on top of what a job needs: the chest, the alarm and the way in.
  const used: [number, number, number][] = [...big.map(([, x, z, h]): [number, number, number] => [x, z, Math.max(h[0], h[2]) + 2.6]), [0, 6, 4], [0, 24, 4.5]]
  for (let tries = 0, n = 0; n < 14 && tries < 300; tries++) {
    const a = rng() * Math.PI * 2, r = 4 + Math.sqrt(rng()) * (s.radius - 9), x = Math.cos(a) * r, z = Math.sin(a) * r; if (used.some(([X, Z, R]) => Math.hypot(X - x, Z - z) < R)) continue
    used.push([x, z, 5.2]); n++; if (rng() < 0.5) put('wall', at(x, z), v3(range(rng, 1.7, 2.8), 0.95, 0.4), rng() * 3.14, rng()); else put('crate', at(x, z), v3(1.1, range(rng, 0.95, 1.4), 1.1), rng() * 3.14, rng())
  }
} })
for (const [k, f] of Object.entries(CLAIM_PLACES)) LAYOUT['claim-' + k] = f
for (const [k, l] of Object.entries(LANDMARKS)) LAYOUT['mark-' + k] = l.build
Object.assign(LAYOUT, YARDS)
