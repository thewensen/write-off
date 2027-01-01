import { makeRng, range } from '../core/rng'
import { CLAIMS, JOBS, OUTFITS, PALETTES, PLACE_NAMES, STYLES, WANTED, type Claim, type JobId } from '../data/deal'
import type { PlanetDef } from '../data/planets'
import { RULES, type RuleId } from '../data/rules'
import { LANDMARKS } from '../world/places'

/** One hand: everything that makes a planet different from the last one. */
export interface Hand { id: string; seed: string; claim: Claim; rule: RuleId; job: JobId; side: 'gang' | 'company'; /** Who lives here (data/deal.ts). */ outfit: string; marks: [string, string]; wanted: (typeof WANTED)[number]; planet: PlanetDef; /** What happens on the way. */ sky: 'skiffs' | 'wreck' | 'distress' | 'trap' | 'quiet' }
export interface Not { rule?: string; job?: string; claim?: string }

/** Same words in, same planet out. */
export function deal(seed: string, not: Not = {}): Hand {
  const rng = makeRng('deal-' + seed), one = <T,>(list: readonly T[]) => list[Math.floor(rng() * list.length)]
  const rule = one((Object.keys(RULES) as RuleId[]).filter((r) => r !== not.rule)), job = one((Object.keys(JOBS) as JobId[]).filter((j) => j !== not.job)), claim = one(CLAIMS.filter((c) => c.id !== not.claim))
  const side = rng() < 0.55 ? 'gang' as const : 'company' as const, pal = PALETTES[one(claim.suits)]
  const free = Object.keys(LANDMARKS).filter((m) => 'mark-' + m !== JOBS[job].site), a = one(free), b = one(free.filter((m) => m !== a)), wanted = one(WANTED), n = 2 + Math.floor(rng() * 97)
  // Places lie along a bending line, so the next one is always ahead of you and never far.
  const pts: [number, number][] = [[0, 0]]; let head = rng() * 6.28
  for (let i = 0; i < 3; i++) { head += range(rng, -0.55, 0.55); const [x, y] = pts[i], d = range(rng, 118, 150); pts.push([x + Math.cos(head) * d, y + Math.sin(head) * d]) }
  const off = head + (rng() < 0.5 ? 1.4 : -1.4), p1 = pts[1]; pts.push([p1[0] + Math.cos(off) * 105, p1[1] + Math.sin(off) * 105])
  const site = (i: number, id: string, kind: string, name: string, radius: number, face?: string) => ({ id, kind, name, distance: Math.hypot(...pts[i]), angle: Math.atan2(pts[i][1], pts[i][0]), radius, face })
  const u = range(rng, -0.6, 0.6), t = rng() * 6.28, w = Math.sqrt(1 - u * u)
  const planet: PlanetDef = {
    id: 'deal-' + seed, name: `${claim.name} No. ${n}`, biome: pal.biome, seed: 'deal-' + seed, center: [0, 0, 0], pad: [Math.cos(t) * w, u, Math.sin(t) * w], rule, radius: 600, gravity: RULES[rule].gravity, bumps: range(rng, 20, 36), sea: range(rng, -14, -7), colors: pal.colors,
    sites: [
      site(0, 'pad', 'pad', 'Landing pad', 26), site(1, 'first', 'mark-' + a, LANDMARKS[a].name, 26, 'pad'), site(2, 'claim', 'claim-' + claim.id, PLACE_NAMES[claim.id], 26, 'first'),
      site(3, 'job', JOBS[job].site, JOBS[job].place, 34, 'claim'), site(4, 'side', 'mark-' + b, LANDMARKS[b].name, 26, 'first'),
    ],
    posts: [], pools: [],
  }
  const at = (list: [string, number, number][]) => list.map(([site, x, z]) => ({ site, x, z }))
  if (rule === 'magnet') planet.posts = at([['pad', 9, -12], ['first', -6, -17], ['first', 12, 12], ['claim', 17, 9], ['claim', -17, -9], ['job', 9, 14], ['job', -11, -5], ['job', 17, -14]])
  if (rule === 'day') planet.posts = at([['pad', 8, -10], ['first', 8, 17], ['claim', 17, 12], ['job', -9, 17], ['job', 12, -19]])
  if (rule === 'light') planet.posts = [{ site: 'first', x: 17, z: 12, w: 3.4, h: 11 }, { site: 'claim', x: 18, z: 13, w: 3, h: 8 }, { site: 'job', x: -24, z: 6, w: 3.4, h: 10 }]
  if (rule === 'static') planet.pools = [{ site: 'pad', x: 10, z: -15, r: 3.6 }, { site: 'first', x: -5, z: 14, r: 5 }, ...(['claim', 'job'] as const).flatMap((s) => Array.from({ length: 5 }, (_, i) => { const q = i * 1.26 + rng() * 0.7, r = range(rng, 9, 20); return { site: s, x: Math.cos(q) * r, z: Math.sin(q) * r, r: range(rng, 3, 4.6) } }))]
  const sky = one(['skiffs', 'wreck', 'distress', 'trap', 'skiffs', 'quiet'] as const)
  // Who lives here and how they build. Their own dice, so that older saves keep their planets where they were.
  const own = makeRng(`folk-${seed}`), some = <T,>(list: readonly T[]) => list[Math.floor(own() * list.length)]
  const m = /^(.*)-w(\d+)$/.exec(seed), turn = m ? +m[2] + Math.floor(makeRng('turn-' + m[1])() * 30) : Math.floor(own() * 30) // one after another, so neighbours never match
  const outfit = some(Object.keys(OUTFITS).filter((o) => OUTFITS[o].side === side).filter((_o, i, l) => l.length < 2 || i % 2 === turn % 2))
  planet.style = STYLES[turn % STYLES.length]; planet.folk = turn % 5 + 1
  if (job === 'raid') planet.sites[3].kind = `camp-${1 + turn % 5}`
  return { id: `deal|${seed}|${not.rule ?? ''}|${not.job ?? ''}|${not.claim ?? ''}`, seed, claim, rule, job, side, outfit, marks: [a, b], wanted, planet, sky }
}
export function redeal(id: string): Hand { const [, seed, rule, job, claim] = id.split('|'); return deal(seed, { rule, job, claim }) }
