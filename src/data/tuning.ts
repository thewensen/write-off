/** Every number worth arguing about, in one place. */
export const PLAYER = {
  height: 1.8, eye: 1.62, radius: 0.38, walk: 6.4, sprint: 10, accel: 70, airAccel: 24,
  jumpSpeed: 7.9, airJump: 7.6, coyote: 0.12, jumpBuffer: 0.13,
  health: 60, shield: 50, shieldDelay: 2.8, shieldRate: 28, respawn: 1.6,
  /** Seconds to get a kill once you are down, and how you stand up. */
  down: 6, downWalk: 1.8, loadWalk: 4.9, downEye: 0.6, standHealth: 0.5,
  /** Health back for every kill: going forward heals, hiding does not. */
  killHeal: 7,
}
export const SLIDE = { speed: 13, drag: 6.5, end: 5.5, eye: 0.82, steer: 1.5, rest: 0.25 }
export const DASH = { speed: 21, time: 0.15, after: 12.5 }
/** `rest` starts when you let go. One hand is on the rope, so shots go `sway` wide, and a hit that gets past your shield cuts it. */
export const HOOK = { range: 28, speed: 23, pull: 85, near: 2.3, time: 1.5, rest: 7, hop: 5.5, sway: 0.07, cone: [0, 0.07, 0.14] }
/**
 * Repossess: take what they are using, use it, throw it. Doors and plates come off anybody. A gun only comes loose from somebody
 * who is below `loose` of their health, staggered, or has not noticed you. The rest before the next one starts once your hands are
 * empty, except for what missions and planets ask you to take (`quick`: the boss's plates and the dead).
 */
export const REPO = {
  range: 8, bossRange: 16, cone: 0.3, rest: { gun: 12, door: 8, plate: 8 }, quick: 3, loose: 0.6, hold: 6, spare: 5,
  throwSpeed: 36, throwDamage: 90, blast: 2.6, plateShield: 25,
  /** What is left in a gun you take. */
  shots: { scatter: 3, rail: 2, carbine: 18 } as Partial<Record<GunId, number>>,
}

import type { Element, Legend } from './guns'
export type GunId = 'pistol' | 'shotgun' | 'rifle' | 'scatter' | 'rail' | 'carbine'
export type GunType = 'pistol' | 'shotgun' | 'rifle' | 'launcher'
/** What a gun looks like: its type, who made it, and which of the interchangeable parts it has. */
export interface GunLook { type: GunType; maker: number; barrel: number; grip: number; sight: number; mag: number }
export interface GunDef {
  name: string; look?: GunLook; damage: number; pellets: number; crit: number; rate: number; mag: number; reload: number
  range: number
  /** Full damage up to the first distance, a third from the second on. */
  fade: [number, number]
  spread: number; bloom: number; bloomMax: number; bloomDecay: number; kick: number; shake: number
  /** Shots go through enemies. */
  through?: boolean
  // What makes one gun behave unlike another. See src/sim/gunplay.ts.
  ramp?: boolean; bounce?: boolean; price?: number; charge?: number; sticky?: boolean; burst?: number
  shell?: { speed: number; blast: number; split?: number }; blast0?: number
  element?: Element; legend?: Legend
  /** Seconds to get it up. */
  swap?: number
  /** How many times closer things look when you aim. */
  zoom?: number
  /** You look through glass, not over the barrel. */
  scoped?: boolean
}
export const GUNS: Record<GunId, GunDef> = {
  pistol: { name: 'Standard Issue', look: { type: 'pistol', maker: 0, barrel: 0, grip: 0, sight: 0, mag: 0 }, damage: 22, pellets: 1, crit: 2.3, rate: 5.6, mag: 12, reload: 1.05, range: 260, fade: [40, 120], spread: 0.004, bloom: 0.012, bloomMax: 0.045, bloomDecay: 0.12, kick: 0.017, shake: 0.16 },
  shotgun: { name: 'Exit Interview', look: { type: 'shotgun', maker: 0, barrel: 0, grip: 0, sight: 0, mag: 0 }, damage: 12, pellets: 9, crit: 1.5, rate: 1.35, mag: 5, reload: 1.5, range: 60, fade: [7, 20], spread: 0.062, bloom: 0.01, bloomMax: 0.02, bloomDecay: 0.1, kick: 0.055, shake: 0.55 },
  rifle: { name: 'Long Division', look: { type: 'rifle', maker: 0, barrel: 0, grip: 0, sight: 0, mag: 0 }, damage: 14.5, pellets: 1, crit: 1.8, rate: 10, mag: 28, reload: 1.55, range: 260, fade: [45, 120], spread: 0.007, bloom: 0.0045, bloomMax: 0.034, bloomDecay: 0.09, kick: 0.0085, shake: 0.1 },
  // Only ever borrowed.
  scatter: { name: 'Stolen scattergun', damage: 17, pellets: 8, crit: 1.5, rate: 3.2, mag: 99, reload: 1, range: 60, fade: [8, 22], spread: 0.075, bloom: 0, bloomMax: 0, bloomDecay: 1, kick: 0.035, shake: 0.4 },
  rail: { name: 'Stolen long gun', damage: 190, pellets: 1, crit: 1.5, rate: 1.5, mag: 99, reload: 1, range: 400, fade: [400, 500], spread: 0, bloom: 0, bloomMax: 0, bloomDecay: 1, kick: 0.05, shake: 0.6, through: true, zoom: 5, scoped: true },
  carbine: { name: 'Stolen carbine', damage: 25, pellets: 1, crit: 2, rate: 11, mag: 99, reload: 1, range: 200, fade: [40, 100], spread: 0.01, bloom: 0.003, bloomMax: 0.02, bloomDecay: 0.1, kick: 0.008, shake: 0.12 },
}
export const LAUNCHER: GunDef = { name: 'Return to Sender', damage: 90, pellets: 1, crit: 1.6, rate: 1.25, mag: 4, reload: 1.8, range: 200, fade: [60, 90], spread: 0.004, bloom: 0.01, bloomMax: 0.03, bloomDecay: 0.1, kick: 0.05, shake: 0.6, shell: { speed: 38, blast: 3.6 } }
/** Nothing at all, before the first locker. */
export const HANDS: GunDef = { ...GUNS.pistol, name: 'Empty hands', look: undefined, mag: 0, damage: 0, fade: [0, 1] }
export const SLOTS: GunId[] = ['pistol', 'shotgun', 'rifle']

export type FoeId = 'rusher' | 'doorman' | 'longshot' | 'clerk' | 'notary' | 'bailiff' | 'skitter' | 'burrower' | 'assessor'
/** Whose side it is on. Beasts are on nobody's. */
export type Team = 'gang' | 'company' | 'beast'
export interface FoeDef {
  name: string; health: number; speed: number; run: number; turn: number
  /** Where it likes to fight from. */
  near: number; far: number
  burst: number; pellets: number; shotGap: number; windup: number; rest: number
  bulletSpeed: number; bulletDamage: number; spread: number; gun: GunId; team: Team
}
/**
 * Three jobs in a fight: make you move, block your shots, and punish open ground.
 * `speed` is the walk between firing places, `run` the way in from far off. Both stay under your own walk (6.4), so you can always keep up.
 */
export const FOES: Record<FoeId, FoeDef> = {
  rusher: { name: 'Rusher', health: 125, speed: 3.6, run: 5.6, turn: 9, near: 3.5, far: 9, burst: 1, pellets: 5, shotGap: 0.2, windup: 0.42, rest: 0.75, bulletSpeed: 30, bulletDamage: 5.5, spread: 0.085, gun: 'scatter', team: 'gang' },
  doorman: { name: 'Doorman', health: 200, speed: 2.6, run: 3.6, turn: 1.7, near: 6, far: 17, burst: 4, pellets: 1, shotGap: 0.17, windup: 0.5, rest: 1.3, bulletSpeed: 40, bulletDamage: 6.5, spread: 0.034, gun: 'carbine', team: 'gang' },
  longshot: { name: 'Long Shot', health: 115, speed: 3.2, run: 5.4, turn: 6, near: 18, far: 44, burst: 1, pellets: 1, shotGap: 0.3, windup: 1.35, rest: 1.6, bulletSpeed: 170, bulletDamage: 38, spread: 0, gun: 'rail', team: 'gang' },
  // The company
  clerk: { name: 'Clerk', health: 42, speed: 2.6, run: 6, turn: 8, near: 6, far: 14, burst: 3, pellets: 1, shotGap: 0.16, windup: 0.4, rest: 1.6, bulletSpeed: 34, bulletDamage: 3.5, spread: 0.04, gun: 'carbine', team: 'company' },
  notary: { name: 'Notary', health: 105, speed: 3.2, run: 4.8, turn: 7, near: 15, far: 30, burst: 0, pellets: 0, shotGap: 1, windup: 0.6, rest: 5, bulletSpeed: 0, bulletDamage: 0, spread: 0, gun: 'carbine', team: 'company' },
  bailiff: { name: 'Bailiff', health: 520, speed: 2.9, run: 3.4, turn: 1.5, near: 4, far: 40, burst: 4, pellets: 3, shotGap: 0.3, windup: 0.75, rest: 1.9, bulletSpeed: 30, bulletDamage: 6, spread: 0.02, gun: 'carbine', team: 'company' },
  assessor: { name: 'Loss Assessor', health: 3900, speed: 3.4, run: 4, turn: 1.4, near: 6, far: 40, burst: 2, pellets: 5, shotGap: 0.5, windup: 0.7, rest: 1.8, bulletSpeed: 24, bulletDamage: 6, spread: 0, gun: 'carbine', team: 'company' },
  // Whatever lives there
  skitter: { name: 'Skitter', health: 52, speed: 4.6, run: 6, turn: 11, near: 1, far: 5, burst: 1, pellets: 1, shotGap: 1, windup: 0.5, rest: 1.4, bulletSpeed: 0, bulletDamage: 8, spread: 0, gun: 'carbine', team: 'beast' },
  burrower: { name: 'Burrower', health: 300, speed: 6, run: 7.5, turn: 9, near: 0, far: 3, burst: 1, pellets: 1, shotGap: 1, windup: 0.95, rest: 2.4, bulletSpeed: 0, bulletDamage: 32, spread: 0, gun: 'carbine', team: 'beast' },
}
/** After losing its gun an enemy has nothing but a small one. */
export const SIDEARM = { burst: 2, pellets: 1, shotGap: 0.24, windup: 0.5, rest: 1.4, bulletSpeed: 34, bulletDamage: 4, spread: 0.05 }
export const FOE = {
  see: 48, hear: 80, leash: 150, coverMin: 0.9, coverMax: 1.9, radius: 0.42,
  /** Seconds of panic after being robbed, and how much more it hurts then. */
  scramble: 2.6, scrambleHurt: 1.5,
  /** The last part of a long shot's aim no longer follows you: that is when to dash. */
  lock: 0.3, lead: 0.32,
  /** Body shots on a plated enemy do this much. */
  plate: 0.35,
}
/** How many may attack at the same moment, by kind of attack, and how much being in front of you counts for getting a turn. */
export const SQUAD = { shoot: 2, long: 1, bite: 2, front: 3, /** Seconds of standing still before two more join in. */ idle: 2.5 }
export const FIGHT = {
  /** Seconds standing still at a firing place, and after a burst: your chance. */
  plant: [0.8, 1.4], after: 0.45,
  /** How quickly they reach their speed. Lower means you see them lean into it first. */
  accel: 6,
  /** This much of its health lost in a short time stops an enemy for a moment, and then not again for a while. */
  staggerAt: 0.3, stagger: 0.6, staggerRest: 2.5,
  /** Below this part of its health it breaks off and hides, once. */
  breaks: 0.35,
  /** The first burst after spotting you goes past, this wide in metres. */
  wide: [0.8, 1.2], forget: 4,
}
export const ARENA = { most: 6, rest: 3.2, heal: 25, spawnAt: 33, warn: 0.8 }
export const SHIP = {
  radius: 3.2, board: 7.5, cruiseLow: 62, cruiseHigh: 330, boost: 1.7, accel: 1.5, strafe: 26,
  turn: 1.9, landFrom: 140, hover: 14,
}
/**
 * The solid parts of the parked ship, matched to art/ship.ts: centre, then half sizes, in metres. They reach lower than the
 * metal does, so that a wall and never an edge meets a person's head, which would push them under it.
 */
export const HULL: [number, number, number, number, number, number][] = [
  [0, -0.1, 0.6, 1.2, 1.15, 3.0], // body, down to the legs
  [0, -0.35, -3.8, 0.85, 0.8, 1.6], // nose
  [0, 1.1, -0.1, 0.75, 0.48, 2.9], // glass and luggage
  [1.98, 0.3, 1.95, 0.8, 1.0, 2.25], [-1.98, 0.3, 1.95, 0.8, 1.0, 2.25], // engines
  [3.5, -0.2, 1.3, 1.0, 0.5, 1.2], [-3.55, -0.2, 1.3, 1.05, 0.5, 1.2], // wings
  [2.25, 1.85, 3.2, 0.25, 0.65, 0.75], [-2.3, 1.95, 3.2, 0.3, 0.8, 0.75], // fins
]
/** Help for thumbs only: shots within `cone` radians of an enemy bend to it, and looking slows down there. */
export const ASSIST = { cone: 0.06, bend: 0.85, slow: 0.5, range: 60 }
/** Aiming: how long the gun takes to come up, and what it does to your feet, your spread and somebody's head under auto shoot. */
export const AIM = {
  time: 0.14, glassTime: 0.21, walk: 0.62, zoom: 1.35, ring: 1.6, glass: { pistol: 2.2, shotgun: 2, rifle: 3.2, launcher: 2 }, sniper: 5,
  spread: 0.5, glassSpread: 0.12, pellets: 0.75, bloom: 0.55,
  /** With a scope, auto shoot takes a head at once, and waits this long on a body so you can move up to the head. */
  settle: 0.45, reach: 150,
}
/** Long rifles are for far away: they always come with a scope, whatever else is bolted on. */
export const scoped = (l: GunLook) => l.sight === 2 || (l.type === 'rifle' && l.barrel === 2)
export const zoomOf = (l: GunLook) => (l.type === 'rifle' && l.barrel === 2 ? AIM.sniper : l.sight === 2 ? AIM.glass[l.type] : l.sight === 1 ? AIM.ring : AIM.zoom)
/** Hit pause in seconds. */
export const PAUSE = { hit: 0.022, crit: 0.05, kill: 0.08, grab: 0.07, slam: 0.11 }
