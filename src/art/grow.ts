import { v3, type V3 } from '../core/math'
import { makeRng, type Rng } from '../core/rng'
import type { Kit } from './kit'
import type { Leaf } from './leaves'

/**
 * How wood grows: a limb wanders a little, thins out, and forks; its children do the same. Thin twigs are more crooked than thick limbs, and every planet's trees
 * lean with its wind. Each branch rolls its own dice, so the light version of a tree for far off has the same skeleton with the thin parts left out.
 */
export interface Habit {
  seed: string
  /** Length of a branch at each level, in units, and into how many it forks at its end. */
  long: number[]; fork: number[]
  /** How far children turn away from their parent, and how crooked everything is. */
  spread: number[]; crooked: number
  /** Changes the way a branch is heading, step by step: up to the light, flat under a wind, down with its own weight. */
  steer?: (at: V3, way: V3, level: number) => void
  /** Side twigs along each branch from this level on. */
  shoots?: { from: number; n: number }
  flare?: number
}
/** A place where leaves grow: where, which way the twig was going, and how thick it was. */
export interface Tip { at: V3; way: V3; r: Rng; level: number }

/** `big` is metres per unit, `fine` the thinnest level that is still modelled, `seg` how round the trunk is. */
export function grow(k: Kit, root: V3, way: V3, thick: number, h: Habit, big: number, fine: number, seg = 8): Tip[] {
  const tips: Tip[] = [], last = h.long.length - 1
  const branch = (at: V3, dir: V3, rad: number, level: number, id: string) => {
    const r = makeRng(h.seed + id), long = h.long[level] * (0.78 + r() * 0.44), n = level === 0 ? 7 : level === last ? 3 : 4, pts = [at.clone()], rads = [rad], d = dir.clone().normalize(), p = at.clone(), end = level === last ? 0.25 : 0.66
    for (let i = 1; i <= n; i++) {
      const wild = h.crooked * (0.5 + level * 0.4); d.x += (r() - 0.5) * wild; d.y += (r() - 0.5) * wild * 0.6; d.z += (r() - 0.5) * wild; h.steer?.(p, d, level); d.normalize()
      p.addScaledVector(d, long / n); pts.push(p.clone()); rads.push(rad * (1 - (1 - end) * (i / n)))
      if (h.shoots && level >= h.shoots.from && i < n && level < last) for (let s = 0; s < h.shoots.n; s++) { const a = r() * 6.28; branch(p.clone(), turn(d, a, 0.9 + r() * 0.4), Math.min(rads[i] * 0.45, thick * 0.14), last, `${id}s${i}${s}`) }
      if (level === last && i === 2) tips.push({ at: p.clone(), way: d.clone(), r, level })
    }
    if (level <= fine) { const light = seg < 8 || level === last; k.limb(level === last ? [pts[0], pts[n]] : light ? [pts[0], pts[n >> 1], pts[n]] : pts, level === last ? [rads[0], rads[n]] : light ? [rads[0], rads[n >> 1], rads[n]] : rads, Math.max(3, Math.round(seg * Math.min(1, 0.3 + 0.8 * (rad / thick)))), big, level ? 0 : h.flare) }
    if (level === last) { tips.push({ at: p.clone(), way: d.clone(), r, level }); return }
    const kids = h.fork[level], a0 = r() * 6.28, from = p.clone().addScaledVector(d, -rads[n] * 0.5)
    for (let i = 0; i < kids; i++) branch(from, turn(d, a0 + (i / kids) * 6.28 + (r() - 0.5) * 0.9, h.spread[level] * (0.7 + r() * 0.6)), rads[n] * (kids > 2 ? 0.72 : 0.8) * (0.85 + r() * 0.3), level + 1, `${id}.${i}`)
  }
  branch(root, way, thick, 0, ''); return tips
}
/** A direction turned `by` radians away from d, to the side `a`. */
export function turn(d: V3, a: number, by: number) { const s = (Math.abs(d.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0)).cross(d).normalize(), u = v3().crossVectors(d, s); return d.clone().multiplyScalar(Math.cos(by)).addScaledVector(s, Math.cos(a) * Math.sin(by)).addScaledVector(u, Math.sin(a) * Math.sin(by)) }

/** Lights a crown as one round thing: every leaf is shaded by where it sits in it. */
export const crown = (mid: V3, size: V3) => ({
  light: (p: V3) => p.clone().sub(mid).divide(size).divide(size).normalize().add(v3(0, 0.25, 0)).normalize(),
  /** Dark in the middle and underneath, light outside. */
  deep: (p: V3) => { const q = p.clone().sub(mid).divide(size); return Math.max(0.3, Math.min(1, 0.28 + 0.62 * q.length() + 0.22 * q.y)) },
})

/** A sprig on a card: from `at` along `way`, hanging by `droop` of its length. `flat` lays it level like a shelf. */
export function sprig(k: Kit, kind: Leaf, at: V3, way: V3, long: number, wide: number, r: Rng, o: { droop?: number; flat?: number; body: ReturnType<typeof crown>; far?: boolean; tone?: [number, number]; through?: number }) {
  const d = way.clone().normalize(), face = turn(d, r() * 6.28, 1.57); if (r() < (o.flat ?? 0)) face.multiplyScalar(0.35).add(v3(0, 1, 0))
  const mid = at.clone().addScaledVector(d, long * 0.5), tip = at.clone().addScaledVector(d, long * 0.97); mid.y -= (o.droop ?? 0.1) * long * 0.28; tip.y -= (o.droop ?? 0.1) * long
  const deep = o.body.deep(mid)
  k.card(kind, o.far ? [at, tip] : [at, mid, tip], o.far ? [wide, wide] : [wide, wide, wide], face, { light: o.body.light, deep: [deep * 0.75, Math.min(1, deep * 1.1)], give: [0.25, 1], tone: o.tone, through: o.through })
}
