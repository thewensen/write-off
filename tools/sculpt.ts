// Works out every clay shape in the game once and writes it down. `npm run sculpt`
import { Color } from 'three'
import { save, type Carved } from '../src/art/carve'
import type { Clay } from '../src/art/clay'
import { buildPerson } from '../src/art/crew'
import { buildGrunt, CREWS, FACES } from '../src/art/grunt'
import { Kit, whole, type Tint } from '../src/art/kit'
import { buildArch, buildBones, buildBoulders, buildDead, buildLog, buildMesa } from '../src/art/wild'
import { PLANETS } from '../src/data/planets'
import { v3 } from '../src/core/math'
import { simplify } from './simplify'

/** Everything that uses clay. The tests go through the same list. */
export function everything() {
  for (const sort of [0, 1, 2]) for (let who = 0; who < FACES; who++) buildGrunt(sort, CREWS[0], who)
  for (const who of ['od', 'dez']) buildPerson(who)
  const c = PLANETS[0].colors; buildMesa(c, 0); buildMesa(c, 1); buildArch(c); buildBoulders(c); buildLog(c, 0); buildDead(0); buildBones()
}
export function sculpt(note: (s: string) => void = () => {}) {
  const all = new Map<string, { near: Carved; far: Carved; mark: number }>()
  Kit.carver = (key: string, c: Clay, tint?: Tint) => {
    const s = whole(c.skin()), ink = new Float32Array(s.pos.length), k = new Color()
    for (let i = 0; i < s.light.length; i++) { k.setRGB(0.3, 0.3, 0.3).multiplyScalar(s.light[i]); tint?.(v3().fromArray(s.pos, i * 3), v3().fromArray(s.nor, i * 3), k); ink.set([k.r ** 0.5, k.g ** 0.5, k.b ** 0.5], i * 3) }
    const near = simplify(s, c.cell * (c.cell < 0.008 ? 0.09 : 0.14), ink), far = simplify(s, c.cell * 0.6, ink)
    all.set(key, { near, far, mark: c.mark }); note(`${key}: ${s.tris.length / 3} -> ${near.tris.length / 3} / ${far.tris.length / 3}`); return near
  }
  try { everything() } finally { Kit.carver = null }
  return save(all)
}
