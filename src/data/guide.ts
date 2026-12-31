import { WORDS } from './words'
import type { Game } from '../sim/game'
/** The walk-through for this test build, in order. `where` puts a marker on the horizon. */
export interface Step { text: (g: Game) => string; done: (g: Game) => boolean; where: (g: Game) => 'camp' | 'ship' | 'planet' | 'camp2' | null }
const left = (g: Game, b: number) => g.grunts[b].filter((e) => e.alive).length
export const GUIDE: Step[] = [
  { text: (g) => `Clear the claims camp (${left(g, 0)} left)`, done: (g) => left(g, 0) === 0, where: () => 'camp' },
  { text: () => `Go back to your ship and ${WORDS.board}`, done: (g) => g.aboard, where: () => 'ship' },
  { text: () => `${WORDS.takeOff}, then fly to the pink planet`, done: (g) => g.body === 1, where: () => 'planet' },
  { text: () => `Get close to the ground and ${WORDS.land}`, done: (g) => g.body === 1 && g.ship.state === 'parked', where: () => 'camp2' },
  { text: () => WORDS.getOut, done: (g) => !g.aboard, where: () => null },
  { text: (g) => `Clear the appeals camp (${left(g, 1)} left)`, done: (g) => left(g, 1) === 0, where: () => 'camp2' },
]
