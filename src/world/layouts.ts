import { v3, type V3 } from '../core/math'
import { range, type Rng } from '../core/rng'
import type { Prop, Site } from './planet'
import { CLAIM_PLACES, LANDMARKS, YARDS } from './places'

/** What a layout may use: the site, its dice, ground directions in metres right and back, and `put`. */
export interface Lay { s: Site; rng: Rng; at: (x: number, z: number) => V3; put: (kind: Prop['kind'], dir: V3, half: V3, yaw?: number, tint?: number, sink?: number, art?: string) => void }
/** Colours a plain panel can have, by number: all of them have stood in the sun for years. The number is the prop's tint. */
export const PANELS = [0x3d5f84, 0xb3a684, 0x6f5138, 0x86382a, 0x6a7072, 0x426a66, 0xa87a2c, 0x35363a, 0xb8b2a2, 0x4c6238, 0xa6726a, 0x84503c, 0x5f8299]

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
for (const [k, f] of Object.entries(CLAIM_PLACES)) LAYOUT['claim-' + k] = f
for (const [k, l] of Object.entries(LANDMARKS)) LAYOUT['mark-' + k] = l.build
Object.assign(LAYOUT, YARDS)
