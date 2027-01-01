import { v3, type V3 } from '../core/math'
import { makeRng } from '../core/rng'
import { PLANETS, SLOTS_AT, type PlanetDef } from '../data/planets'
import { deal, type Hand } from './dealer'

/** How many planets wait for you at any time, how far apart they hang, and how near you must be before one is built in full (less than half the gap, so never two at once). */
export const CHART = { open: 6, gap: 3400, build: 1050, seen: 12000 }
/** A planet that hangs in one place for good. Number 0 is where you started; the others come from the dealer. */
export interface World { n: number; hand: Hand | null; def: PlanetDef }

const places = new Map<string, V3[]>()
/** Where planet `n` hangs. Every new one goes as near to the first as the others leave room for, so there is always more to fly to. */
export function placeOf(salt: string, n: number): V3 {
  let all = places.get(salt); if (!all) places.set(salt, (all = [v3()]))
  while (all.length <= n) {
    const rng = makeRng(`place-${salt}-${all.length}`); let best: V3 | null = null
    for (let wide = CHART.gap * 1.25; !best; wide += CHART.gap * 0.5) for (let i = 0; i < 160; i++) {
      const p = v3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1).multiplyScalar(wide)
      if (best && p.length() > best.length()) continue
      if (all.every((q) => q.distanceTo(p) > CHART.gap) && SLOTS_AT.every((q) => p.distanceTo(v3(...q)) > CHART.gap)) best = p
    }
    all.push(best)
  }
  return all[n]
}

const HOME: World = { n: 0, hand: null, def: PLANETS[0] }, worlds = new Map<string, World>()
/** Planet `n` of this player: the same one every time, however often you leave. */
export function world(salt: string, n: number): World {
  if (n === 0) return HOME
  const key = `${salt}-w${n}`, old = worlds.get(key); if (old) return old
  const before = n > 1 ? world(salt, n - 1).hand! : null, hand = deal(key, before ? { rule: before.rule, job: before.job, claim: before.claim.id } : {})
  hand.planet.center = placeOf(salt, n).toArray() as [number, number, number]; hand.planet.fixed = true
  const w: World = { n, hand, def: hand.planet }; worlds.set(key, w); return w
}
/** The planet a seed stands for, if it has a place of its own. */
export function worldOf(seed: string): World | null { const m = /^(.*)-w(\d+)$/.exec(seed); return m ? world(m[1], +m[2]) : null }

/** All planets you can fly to. Finishing a contract brings one more into view. */
export function chart(salt: string, done: Set<number>): World[] {
  const out = [world(salt, 0)]
  for (let n = 1, open = 0; open < CHART.open; n++) { out.push(world(salt, n)); if (!done.has(n)) open++ }
  return out
}
