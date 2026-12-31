import type { V3 } from '../core/math'
import type { Recipe } from './loot'
import type { Game } from './game'

/** Anything you can walk up to: a locker, a person, a tape, a gun on the ground. */
export interface Thing {
  id: string
  /** Which model it is drawn with. */
  look: string
  body: number
  pos: V3; up: V3; facing: V3
  /** What the button says. Empty: it is only there to look at. */
  verb: string
  use?: (g: Game, t: Thing) => void
  /** Used up: the lid is open, the tape has played. */
  spent: boolean
  /** Taken away entirely. */
  gone: boolean
  /** How near you have to be. */
  reach: number
  /** Height of the part you look at. */
  high: number
  /** Happens by itself when you come near. */
  auto?: boolean
  /** The gun this is, when it is one. */
  gun?: Recipe
  /** Anything a model or a rule needs to know. */
  data?: unknown
  /** Fights on your side, and how hard. */
  ally?: number
  /** Seconds it has existed. */
  age: number
}
