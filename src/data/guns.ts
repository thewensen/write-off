import type { GunType } from './tuning'

/** Everything about guns that is a number or a word. src/sim/loot.ts turns it into guns. */
export type Element = 'burn' | 'shock' | 'corrode'
export type Legend = 'nature' | 'custody' | 'condition' | 'notice' | 'grace' | 'refund' | 'cover' | 'deductible'
export const TYPES: GunType[] = ['pistol', 'shotgun', 'rifle', 'launcher']

/** Maker 0 is company issue. The rest each have one idea. */
export const MAKERS = [
  { name: 'Company issue', does: 'Does what it says. Nothing else.', damage: 1 },
  { name: 'Tantrum', does: 'Shoots faster the longer you hold. Hold too long and it bursts.', damage: 1.05 },
  { name: 'Second Opinion', does: 'A miss bounces once, towards the nearest enemy.', damage: 0.52 },
  { name: 'Lowball', does: 'Shoots your money. Hits knock coins out. Never reloads.', damage: 1 },
  { name: 'Hark & Daughters', does: 'Hold to charge. Let go on the gold ring for a sure critical hit.', damage: 1 },
  { name: 'Kindly', does: 'Darts stick. They all go off when you reload.', damage: 1.06 },
]
export const RAMP = { time: 1.7, start: 0.8, top: 2.1, burst: 3.1, blast: 4.5, hurt: 14, rest: 0.9 }
export const CHARGE = { time: 0.6, from: 0.88, to: 1.25, most: 1.9, damage: 1 }
export const STICK = { hit: 0.3, blast: 0.95, radius: 1.9, most: 40 }
export const COIN = { price: 1, back: 1.75, credit: 0.5 }
export const BOUNCE = { range: 20, damage: 0.8 }

export interface Rarity { name: string; mark: string; color: number; css: string; odds: number; damage: number }
/** The mark says it without colour. */
export const RARITIES: Rarity[] = [
  { name: 'Common', mark: '●', color: 0xd8d4c8, css: '#e8e4d8', odds: 60, damage: 1 },
  { name: 'Uncommon', mark: '●●', color: 0x6fd06a, css: '#8fe08a', odds: 25, damage: 1.09 },
  { name: 'Rare', mark: '●●●', color: 0x4aa8ff, css: '#7cc0ff', odds: 11, damage: 1.18 },
  { name: 'Epic', mark: '●●●●', color: 0xc070ff, css: '#d49aff', odds: 3.4, damage: 1.28 },
  { name: 'Legendary', mark: '★', color: 0xffa020, css: '#ffb648', odds: 0.6, damage: 1.32 },
]
/** Where a gun comes from shifts the odds. Each number multiplies one rarity. */
export const LUCK = { ground: [1, 1, 1, 1, 1], chest: [0.45, 1.1, 1.8, 2.4, 2.6], named: [0, 0.6, 2, 4, 8], prize: [0.1, 1, 2.2, 3.2, 3.6] }
export type Luck = keyof typeof LUCK
export const DROPS = { gun: 0.2, cash: [5, 13], keep: 120, pack: 12, crate: 250, level: 1.1, spread: 0.06 }

type Mods = { damage?: number; rate?: number; mag?: number; reload?: number; spread?: number; crit?: number; kick?: number; far?: number; swap?: number; pellets?: number; burst?: number; through?: boolean; blast?: number; split?: number; speed?: number }
export interface Part { name: string; does: string; mod: Mods }
export type Slot = 'barrel' | 'grip' | 'sight' | 'mag'
export const SLOT_NAMES: Record<Slot, string> = { barrel: 'Barrel', grip: 'Grip', sight: 'Sight', mag: 'Magazine' }
export const BARRELS: Record<GunType, Part[]> = {
  pistol: [{ name: 'Plain barrel', does: '', mod: {} }, { name: 'Long barrel', does: 'Goes through people', mod: { damage: 1.12, far: 1.5, rate: 0.85, through: true } }, { name: 'Three-shot barrel', does: 'Fires three at a time', mod: { burst: 3, damage: 0.62, rate: 0.55 } }],
  shotgun: [{ name: 'Plain barrel', does: '', mod: {} }, { name: 'Double barrel', does: 'Fires both barrels at once', mod: { pellets: 2, damage: 0.94, rate: 0.6, mag: 0.7, kick: 1.5 } }, { name: 'Long barrel', does: 'Tight, for longer range', mod: { spread: 0.45, far: 1.8, damage: 0.94 } }],
  rifle: [{ name: 'Plain barrel', does: '', mod: {} }, { name: 'Short barrel', does: 'Very fast, not very exact', mod: { rate: 1.4, damage: 0.8, spread: 1.7, far: 0.6 } }, { name: 'Long barrel', does: 'Slow and heavy, with a scope', mod: { rate: 0.42, damage: 2.35, far: 1.7, spread: 0.4, mag: 0.6, kick: 2 } }],
  launcher: [{ name: 'Plain tube', does: '', mod: {} }, { name: 'Wide tube', does: 'Splits into three', mod: { split: 3, damage: 0.8, blast: 0.8 } }, { name: 'Long tube', does: 'Fast and flat', mod: { speed: 2, damage: 1.05, blast: 0.8 } }],
}
export const PARTS: Record<Exclude<Slot, 'barrel'>, Part[]> = {
  grip: [{ name: 'Table-leg grip', does: '', mod: {} }, { name: 'Rubber grip', does: 'Hardly kicks', mod: { kick: 0.4, spread: 0.85 } }, { name: 'Bare grip', does: 'Out in a blink', mod: { swap: 0.35, reload: 0.88 } }],
  sight: [{ name: 'Iron sight', does: '', mod: {} }, { name: 'Ring sight', does: 'Tighter shots', mod: { spread: 0.65, far: 1.1 } }, { name: 'Scope', does: 'Zooms in. Heads hurt more', mod: { crit: 1.35, spread: 0.55 } }],
  mag: [{ name: 'Plain magazine', does: '', mod: {} }, { name: 'Quick magazine', does: 'Reloads fast', mod: { mag: 0.75, reload: 0.55 } }, { name: 'Big magazine', does: 'Holds a lot more', mod: { mag: 1.7, reload: 1.2 } }],
}
export const ELEMENTS: Record<Element, { name: string; word: string; does: string; color: number; css: string; flesh: number; shield: number; armor: number }> = {
  burn: { name: 'Burning', word: 'Flammable', does: 'Burns people', color: 0xff7a2a, css: '#ff9a55', flesh: 1.12, shield: 0.6, armor: 0.7 },
  shock: { name: 'Shocking', word: 'Badly Wired', does: 'Eats shields', color: 0x6fd8ff, css: '#8fe2ff', flesh: 0.95, shield: 2.4, armor: 0.8 },
  corrode: { name: 'Corroding', word: 'Damp', does: 'Eats armor', color: 0x9be04a, css: '#b4ec70', flesh: 0.95, shield: 0.8, armor: 2.6 },
}
export const BURN = { time: 2.5, part: 0.4 }
/** What each maker calls its guns, by type. */
export const NOUNS: Record<GunType, string[][]> = {
  pistol: [['Standard Issue'], ['Outburst', 'Door Slam'], ['Referral', 'Biopsy'], ['Haggle', 'Small Change'], ['Opening Argument', 'Heirloom'], ['Get Well Soon', 'Thinking of You']],
  shotgun: [['Exit Interview'], ['Table Flip', 'Raised Voice'], ['Group Session', 'Invasive Procedure'], ['Bulk Discount', 'Clearance'], ['Closing Statement', 'Family Portrait'], ['Big Hug', 'Get-Together']],
  rifle: [['Long Division'], ['Long Rant', 'Whole Scene'], ['Follow-Up', 'Test Results'], ['Running Total', 'Hidden Fees'], ['Good Silver', 'Will and Testament'], ['Constant Contact', 'Checking In']],
  launcher: [['Return to Sender'], ['Meltdown', 'Broken Plate'], ['Radical Surgery', 'House Call'], ['Big Spender', 'Golden Handshake'], ['Inheritance', 'Grandfather'], ['Care Package', 'Surprise Party']],
}
/** One word before the name, from the part that matters most. */
export const FIRST: Record<string, string> = { 'barrel1': 'Extended', 'barrel2': 'Itemised', 'grip1': 'Orthopaedic', 'grip2': 'Bare-Bones', 'sight1': 'Peer-Reviewed', 'sight2': 'Scrutinised', 'mag1': 'Expedited', 'mag2': 'Bottomless' }

/** The famous eight. The fine print is true. */
export const LEGENDS: Record<Legend, { name: string; type: GunType; maker: number; does: string; catch: string; damage: number; element?: Element }> = {
  nature: { name: 'Act of Nature', type: 'rifle', maker: 2, does: 'Every fourth shot calls down a small meteor.', catch: 'You are not exempt.', damage: 1.05, element: 'burn' },
  custody: { name: 'Joint Custody', type: 'pistol', maker: 4, does: 'Double damage to anyone you have robbed.', catch: 'They get their things back.', damage: 1.15 },
  condition: { name: 'Pre-existing Condition', type: 'pistol', maker: 2, does: 'Anyone below half health is finished at once.', catch: 'Does nothing at all to the healthy.', damage: 1.1 },
  notice: { name: 'Final Notice', type: 'shotgun', maker: 1, does: 'Triple damage to the last enemy standing.', catch: 'A little less to all the others.', damage: 1 },
  grace: { name: 'Grace Period', type: 'rifle', maker: 0, does: 'Damage is doubled, and arrives two seconds later.', catch: 'Until then they feel fine.', damage: 1.05, element: 'corrode' },
  refund: { name: 'No Refunds', type: 'pistol', maker: 1, does: 'Never reloads. When empty it is thrown, and explodes.', catch: 'The next one takes a while to arrive.', damage: 1.2 },
  cover: { name: 'Group Cover', type: 'rifle', maker: 5, does: 'Every hit heals you.', catch: 'It also heals everyone else near the target.', damage: 1.05, element: 'shock' },
  deductible: { name: 'The Deductible', type: 'launcher', maker: 3, does: 'Two and a half times the damage.', catch: 'Every shot costs you some health.', damage: 2.5 },
}
