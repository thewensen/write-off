import { Quaternion } from 'three'
import { anyTangent, flatten, frame, v3, Y, type V3 } from '../core/math'
import { makeRng, range } from '../core/rng'
import type { Planet, Prop } from './planet'

/**
 * Everything between the places people built. Things don't lie about evenly: trees stand in groves with young ones and dead wood round them,
 * boulders lie where a cliff broke, scrap collects along the roads, and something tall stands on every horizon to walk towards.
 * All of it has its own dice, so nothing that was there before moves.
 */
export interface Road { /** Ground directions, a few metres apart. */ path: V3[]; /** Poles along it, top first to last, in order. */ poles: V3[] }

/** Finds what is near a place without looking at everything. */
export class Near<T> {
  private cells = new Map<number, [V3, T][]>()
  constructor(private size: number) {}
  private key(x: number, y: number, z: number) { return (x + 500) * 1e6 + (y + 500) * 1e3 + z + 500 }
  add(p: V3, what: T) { const s = this.size, k = this.key(Math.floor(p.x / s), Math.floor(p.y / s), Math.floor(p.z / s)), l = this.cells.get(k); if (l) l.push([p, what]); else this.cells.set(k, [[p, what]]) }
  find(p: V3, r: number, f: (what: T, d: number) => boolean | void): boolean {
    const s = this.size, lo = [p.x, p.y, p.z].map((v) => Math.floor((v - r) / s)), hi = [p.x, p.y, p.z].map((v) => Math.floor((v + r) / s))
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (const [q, w] of this.cells.get(this.key(x, y, z)) ?? []) { const d = q.distanceTo(p); if (d < r && f(w, d)) return true }
    return false
  }
}

/** `walk` of x metres to the right and z ahead from a direction. */
export function step(d: V3, ahead: V3, x: number, z: number, R: number) { const r = v3().crossVectors(ahead, d).normalize(); return d.clone().multiplyScalar(R).addScaledVector(r, x).addScaledVector(ahead, z).normalize() }

export function fill(p: Planet): { roads: Road[]; track: Near<number> } {
  const { def } = p, R = def.radius, dice = makeRng(def.seed + '-wilds'), roads: Road[] = [], track = new Near<number>(12), lane = new Near<number>(12), things = new Near<Prop>(16), sea = R + def.sea
  const spot = (d: V3) => d.clone().multiplyScalar(p.ground(d)), arc = (a: V3, b: V3) => Math.acos(Math.min(1, a.dot(b))) * R
  for (const q of p.props) things.add(q.pos, q)

  // Roads join each place to its nearest neighbours.
  const done = new Set<string>()
  for (const a of p.sites) for (const b of [...p.sites].filter((s) => s !== a && arc(a.dir, s.dir) < 330).sort((x, y) => arc(a.dir, x.dir) - arc(a.dir, y.dir)).slice(0, 2)) {
    const id = [a.id, b.id].sort().join(); if (done.has(id)) continue; done.add(id)
    const long = arc(a.dir, b.dir), n = Math.ceil(long / 3), bend = range(dice, 5, 11) * (dice() < 0.5 ? -1 : 1), wave = range(dice, 1, 2.4), path: V3[] = [], poles: V3[] = [], from = (a.radius * 0.75) / long, to = 1 - (b.radius * 0.75) / long
    for (let i = 0; i <= n; i++) {
      const t = i / n, d = a.dir.clone().lerp(b.dir, t).normalize(); lane.add(d.clone().multiplyScalar(R), 0); if (t < from || t > to) continue
      const e = flatten(b.dir.clone().sub(a.dir), d).normalize(), k = (t - from) / (to - from), q = step(d, e, Math.sin(k * 3.1416 * wave) * bend * Math.sin(k * 3.1416), 0, R)
      path.push(q); track.add(q.clone().multiplyScalar(R), 0)
    }
    const side = dice() < 0.5 ? -1 : 1
    for (let i = 3; i < path.length - 3; i += 9) {
      const e = flatten(path[i + 1].clone().sub(path[i - 1]), path[i]).normalize(), q = step(path[i], e, side * 4.6, 0, R); if (p.ground(q) < sea + 0.2) continue
      poles.push(add('pole', q, v3(0.14, 3.7, 0.14), 0, dice(), 0.5, e).pos)
    }
    if (path.length > 6) roads.push({ path, poles })
  }

  /** How far a place is from the nearest built one, over its edge. */
  const away = (d: V3) => Math.min(...p.sites.map((s) => arc(d, s.dir) - s.radius))
  const clear = (d: V3, r: number, site: number, gap = 1.2) => {
    if (away(d) < site || p.ground(d) < sea + 0.35) return false
    const flat = d.clone().multiplyScalar(R), at = spot(d)
    if (track.find(flat, r + 3.4, () => true) || lane.find(flat, r + 2.6, () => true)) return false
    return !things.find(at, r + 24, (q, far) => far < r + Math.max(q.half.x, q.half.z) * (q.kind === 'mesa' ? 1.05 : 1) + gap)
  }
  function add(kind: Prop['kind'], d: V3, half: V3, yaw: number, tint: number, sink = 0.35, ahead?: V3, soft = false) {
    const q = frame(d, ahead ?? anyTangent(d)).multiply(new Quaternion().setFromAxisAngle(Y, yaw)), prop: Prop = { kind, pos: d.clone().multiplyScalar(p.ground(d) + half.y - sink), quat: q, half, tint, soft }
    p.props.push(prop); things.add(prop.pos, prop); return prop
  }
  const any = () => { const d = v3(dice() * 2 - 1, dice() * 2 - 1, dice() * 2 - 1); return d.lengthSq() < 0.01 ? v3(0, 1, 0) : d.normalize() }
  const round = (d: V3, r: number, a = dice() * 6.283) => step(d, anyTangent(d), Math.cos(a) * r, Math.sin(a) * r, R)
  /** Spots in the ring round every built place, where you spend your time, then some all over the planet. */
  const spots = (each: number, near: number, far: number, wide: number) => [...p.sites.flatMap((s) => Array.from({ length: each }, () => round(s.dir, s.radius + near + (far - near) * dice() ** 0.8))), ...Array.from({ length: wide }, any)]

  // Table mountains and arches: seen from far over the curve of the ground.
  for (const d of spots(7, 58, 190, 110)) {
    const r = range(dice, 8, 17), h = r * range(dice, 0.72, 1.25), yaw = dice() * 6.28, t = dice()
    if (!clear(d, r, 46, 5)) continue
    if (t > 0.76) { const s = r * 0.85; if (!clear(d, s * 1.1, 46, 3)) continue; add('arch', d, v3(s, s * 0.82, s * 0.34), yaw, dice(), s * 0.12) } else add('mesa', d, v3(r, h, r), yaw, dice(), h * 0.2)
    for (let i = 0, n = 3 + dice() * 4; i < n; i++) { const b = range(dice, 0.7, 2.6), q = round(d, r + b + dice() * 7); if (clear(q, b, 12, 0.3)) add('rock', q, v3(b, b, b), dice() * 6.28, dice(), b * 0.5) }
  }
  // Groves. The oldest tree stands in the middle.
  for (const d of spots(13, 7, 150, 330)) {
    if (!clear(d, 1, 7)) continue
    const n = 4 + Math.floor(dice() * 8), wide = range(dice, 6, 15), kind = dice()
    for (let i = 0; i < n; i++) {
      const q = i ? round(d, wide * Math.sqrt(dice())) : d, big = i ? dice() : 0.8 + dice() * 0.35, dead = dice() < 0.13; if (!clear(q, 0.4, 6, 2)) continue
      add(dead ? 'dead' : 'tree', q, v3(0.28, 1.5 + big * 2.9, 0.28), dice() * 6.28, kind < 0.7 ? Math.floor(kind * 3) / 2.0001 : dice())
    }
    for (let i = 0; i < 2; i++) if (dice() < 0.55) { const q = round(d, wide * (0.4 + dice() * 0.7)), l = range(dice, 1.3, 2.6); if (clear(q, l, 6, 0.2)) add('log', q, v3(l, 0.3, 0.3), dice() * 6.28, dice(), 0.1) }
    for (let i = 0; i < 3; i++) if (dice() < 0.6) { const q = round(d, wide * (0.3 + dice())), b = range(dice, 0.5, 1.5); if (clear(q, b, 6, 0.3)) add('rock', q, v3(b, b, b), dice() * 6.28, dice(), b * 0.5) }
  }
  // Where a cliff once was: one big boulder and everything that fell off it.
  for (const d of spots(9, 6, 150, 260)) {
    const r = range(dice, 2, 5.2); if (!clear(d, r, 9, 1)) continue
    add('rock', d, v3(r, r, r), dice() * 6.28, dice(), r * 0.45); const way = dice() * 6.28
    for (let i = 0, n = 4 + dice() * 5; i < n; i++) { const b = range(dice, 0.35, r * 0.45), q = round(d, r * 0.9 + b + dice() * r * 1.6, way + (dice() - 0.5) * 2.6); if (clear(q, b, 7, -b * 0.5)) add('rock', q, v3(b, b, b), dice() * 6.28, dice(), b * 0.5) }
  }
  // What came down and was never collected.
  for (const d of spots(1, 14, 130, 34)) { if (clear(d, 4, 12)) { add('hulk', d, v3(2.1, 1.25, 3.4), dice() * 6.28, dice(), 0.55); for (let i = 0; i < 5; i++) { const q = round(d, 4.5 + dice() * 5); if (clear(q, 0.5, 5, 0)) add('junk', q, v3(0.5, 0.4, 0.5), dice() * 6.28, dice(), 0.4, undefined, true) } } }
  for (const d of spots(1, 30, 170, 26)) if (clear(d, 7, 20)) add('bones', d, v3(3.2, 2.6, 6), dice() * 6.28, dice(), 2.9, undefined, true)
  // Along the roads: what fell off the back of things.
  for (const { path } of roads) for (let i = 2; i < path.length - 2; i += 3) {
    if (dice() < 0.45) continue
    const e = flatten(path[i + 1].clone().sub(path[i - 1]), path[i]).normalize(), q = step(path[i], e, (dice() < 0.5 ? -1 : 1) * range(dice, 3.0, 5.4), dice() * 3, R)
    if (p.ground(q) > sea + 0.2 && !things.find(spot(q), 1.6, () => true)) add('junk', q, v3(0.5, 0.4, 0.5), dice() * 6.28, dice(), 0.4, undefined, true)
  }
  return { roads, track }
}

/** How green a place is, 0 to 1: patches some forty metres wide, with smaller ones in them. The ground is painted by it and the plants follow it. */
export const green = (d: V3) => { const t = 0.5 + 0.42 * Math.sin(d.x * 31 + d.y * 17 + Math.sin(d.z * 23) * 1.3) * Math.cos(d.z * 27 - d.y * 11) + 0.24 * Math.sin(d.x * 73 + d.z * 61) + 0.14 * Math.sin(d.y * 140 + d.x * 90) * Math.cos(d.z * 120); return Math.max(0, Math.min(1, t)) }
