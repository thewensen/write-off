import { contract, between } from '../sim/jobs'
import { redeal } from '../sim/dealer'
import { worldOf } from '../sim/chart'
import type { Game } from '../sim/game'
import type { Mission } from '../sim/story'
import { declaredDead } from './story/declared-dead'
import { actOfGod, dinnerForSix, noPaperwork, totalLoss } from './story/act1'
/** Act 1, in order. Each one causes the next, and after the last one there are only contracts. */
export const ACT1: Mission[] = [declaredDead, totalLoss, noPaperwork, dinnerForSix, actOfGod]
ACT1.forEach((m, i) => { const end = m.end; m.then = ACT1[i + 1]; m.end = (g: Game) => { end?.(g); g.talk.flags.add('done-' + m.id); if (ACT1[i + 1]) g.next = { mission: ACT1[i + 1], from: 0, on: true } } })
export const mission = (id: string): Mission | undefined => (id.startsWith('deal|') ? contract(worldOf(id.split('|')[1])?.hand ?? redeal(id)) : id === 'between' ? between : ACT1.find((m) => m.id === id))
