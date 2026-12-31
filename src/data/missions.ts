import type { Mission } from '../sim/story'
import { declaredDead } from './story/declared-dead'
/** Act 1, in order. Each one causes the next. */
export const ACT1: Mission[] = [declaredDead]
ACT1.forEach((m, i) => { const end = m.end; m.end = (g) => { end?.(g); if (ACT1[i + 1]) g.next = { mission: ACT1[i + 1], from: 0 } } })
export const mission = (id: string) => ACT1.find((m) => m.id === id)
