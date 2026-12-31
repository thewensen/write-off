import { contract, between } from '../sim/jobs'
import { deal, redeal } from '../sim/dealer'
import type { Game } from '../sim/game'
import type { Mission } from '../sim/story'
import { declaredDead } from './story/declared-dead'
/** Act 1, in order. Each one causes the next, and after the last one there are only contracts. */
export const ACT1: Mission[] = [declaredDead]
ACT1.forEach((m, i) => { const end = m.end; m.end = (g: Game) => { end?.(g); g.next = ACT1[i + 1] ? { mission: ACT1[i + 1], from: 0 } : { mission: contract(deal(`${g.salt}-first`)), from: 1 } } })
export const mission = (id: string): Mission | undefined => (id.startsWith('deal|') ? contract(redeal(id)) : id === 'between' ? between : ACT1.find((m) => m.id === id))
