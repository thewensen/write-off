import { makeRng, range, type Rng } from '../core/rng'
import { BARRELS, CHARGE, COIN, DROPS, ELEMENTS, FIRST, LEGENDS, LUCK, MAKERS, NOUNS, PARTS, RARITIES, TYPES, type Element, type Legend, type Luck, type Part, type Slot } from '../data/guns'
import { GUNS, LAUNCHER, scoped, zoomOf, type GunDef, type GunType } from '../data/tuning'

/** Everything that makes a gun the gun it is. The numbers are worked out from this, so this is all that gets saved. */
export interface Recipe {
  seed: string; type: GunType; maker: number; rarity: number; level: number
  barrel: number; grip: number; sight: number; mag: number
  element?: Element; legend?: Legend; name: string
  /** What it has been through. */
  kills: number; worlds: string[]; repairs: number
}
export const SLOTS_OF: Slot[] = ['barrel', 'grip', 'sight', 'mag']
export const partOf = (r: Recipe, s: Slot): Part => (s === 'barrel' ? BARRELS[r.type] : PARTS[s])[r[s]]
export const power = (level: number) => DROPS.level ** (level - 1)

const choose = <T,>(rng: Rng, list: readonly T[]) => list[Math.floor(rng() * list.length)]
export function rarityOf(rng: Rng, luck: Luck) {
  const w = RARITIES.map((r, i) => r.odds * LUCK[luck][i]); let x = rng() * w.reduce((a, b) => a + b)
  for (let i = 0; i < w.length; i++) if ((x -= w[i]) < 0) return i
  return 0
}
export interface Want { luck?: Luck; type?: GunType; maker?: number; rarity?: number; legend?: Legend }
/** The same seed always gives the same gun. */
export function roll(seed: string, level: number, want: Want = {}): Recipe {
  const rng = makeRng('gun' + seed), rarity = want.legend ? 4 : want.rarity ?? rarityOf(rng, want.luck ?? 'ground')
  const legend = rarity === 4 ? want.legend ?? choose(rng, Object.keys(LEGENDS) as Legend[]) : undefined, l = legend && LEGENDS[legend]
  const type = l?.type ?? want.type ?? choose(rng, [...TYPES.slice(0, 3), ...TYPES]), maker = l?.maker ?? want.maker ?? 1 + Math.floor(rng() * 5)
  // Better guns have more parts that are not the plain one.
  const special = [0.25, 0.5, 0.75, 1, 1][rarity], part = () => (rng() < special ? 1 + Math.floor(rng() * 2) : 0)
  const r: Recipe = { seed, type, maker, rarity, level, barrel: part(), grip: part(), sight: part(), mag: part(), legend, name: '', kills: 0, worlds: [], repairs: 0 }
  if (l) r.element = l.element; else if (rng() < [0.08, 0.2, 0.4, 0.7, 0][rarity]) r.element = choose(rng, Object.keys(ELEMENTS) as Element[])
  if (legend === 'grace') r.barrel = 2
  r.name = l?.name ?? `${r.element ? ELEMENTS[r.element].word + ' ' : (() => { const s = SLOTS_OF.find((s) => r[s]); return s ? FIRST[s + r[s]] + ' ' : '' })()}${choose(rng, NOUNS[type][maker])}`
  return r
}
/** The three guns the company hands out. */
export const starter = (type: GunType, level = 1): Recipe => ({ seed: 'issue', type, maker: 0, rarity: 0, level, barrel: 0, grip: 0, sight: 0, mag: 0, name: NOUNS[type][0][0], kills: 0, worlds: [], repairs: 0 })

/** Work out the numbers. */
export function build(r: Recipe): GunDef {
  const b = r.type === 'launcher' ? LAUNCHER : GUNS[r.type], rng = makeRng('fit' + r.seed), m = MAKERS[r.maker]
  const d: GunDef = { ...b, name: r.name, look: { type: r.type, maker: r.maker, barrel: r.barrel, grip: r.grip, sight: r.sight, mag: r.mag }, fade: [...b.fade], element: r.element, legend: r.legend, swap: 0.22 }
  d.damage *= m.damage * (r.legend ? LEGENDS[r.legend].damage : 1) * RARITIES[r.rarity].damage * power(r.level) * (r.maker ? range(rng, 1 - DROPS.spread, 1 + DROPS.spread) : 1)
  if (r.element) d.damage *= 0.94
  for (const s of SLOTS_OF) {
    const p = partOf(r, s).mod
    d.damage *= p.damage ?? 1; d.rate *= p.rate ?? 1; d.mag *= p.mag ?? 1; d.reload *= p.reload ?? 1; d.spread *= p.spread ?? 1; d.bloomMax *= p.spread ?? 1; d.bloom *= p.spread ?? 1
    d.crit *= p.crit ?? 1; d.kick *= p.kick ?? 1; d.fade = [d.fade[0] * (p.far ?? 1), d.fade[1] * (p.far ?? 1)]; d.swap! *= p.swap ?? 1; d.pellets *= p.pellets ?? 1; d.burst = p.burst ?? d.burst; d.through ||= p.through
    if (d.shell) d.shell = { speed: d.shell.speed * (p.speed ?? 1), blast: d.shell.blast * (p.blast ?? 1), split: p.split ?? d.shell.split }
  }
  if (r.maker === 1) d.ramp = true
  if (r.maker === 2) d.bounce = true
  if (r.maker === 3) d.price = Math.max(1, Math.round((COIN.price * d.damage * d.pellets * (d.burst ?? 1)) / (14 * power(r.level) * RARITIES[r.rarity].damage)))
  if (r.maker === 4) { // one big shot for all the small ones that would have fit in the charge
    const wait = CHARGE.time + 0.12, one = d.shell ? 1.5 : Math.max(1.35, d.rate * (d.burst ?? 1) * wait * CHARGE.damage)
    d.charge = CHARGE.time; d.damage *= one; d.rate = 1 / 0.12; d.mag = Math.max(3, d.mag / one * 1.25); d.kick *= 1.8; d.burst = undefined; d.bloom *= 2; if (!d.shell) d.fade = [d.fade[0] * 1.25, d.fade[1] * 1.25]
  }
  if (r.maker === 5) { d.sticky = true; d.through = false }
  d.scoped = scoped(d.look!); d.zoom = zoomOf(d.look!)
  d.mag = Math.max(1, Math.round(d.mag))
  if (d.burst) d.mag = Math.ceil(d.mag / d.burst) * d.burst
  return d
}
/** Damage a second including reloads, on somebody standing still. For the comparison card and the tests. */
export function dps(d: GunDef) {
  const one = d.damage * d.pellets * (d.shell?.split ? 1.6 : 1) * (d.sticky ? 1.25 : 1) * (d.charge ? d.crit : 1) * (d.legend === 'grace' ? 2 : 1), shots = d.burst ?? 1
  const gap = (d.charge ? d.charge + 0.12 : 1 / (d.rate * (d.ramp ? 1.65 : 1))), rounds = d.mag / shots
  return (one * d.mag) / (rounds * gap + (d.price ? 0 : d.reload))
}
/** Move one part from a gun you give up onto one you keep. It keeps its name, its record and its scratches, and comes up to date. */
export function repair(keep: Recipe, give: Recipe, slot: Slot): Recipe | null {
  if (keep.type !== give.type && slot === 'barrel') return null
  return { ...keep, [slot]: give[slot], level: Math.max(keep.level, give.level), rarity: keep.legend ? 4 : Math.min(3, Math.max(keep.rarity, Math.min(keep.rarity + 1, give.rarity))), repairs: keep.repairs + 1 }
}
export const worth = (r: Recipe) => Math.round((8 + r.level * 3) * [1, 1.8, 3.2, 6, 14][r.rarity])
