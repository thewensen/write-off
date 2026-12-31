import type { FoeId } from './tuning'
/** Who turns up, wave by wave. A plus sign means they wear a plate. Every wave mixes at least two jobs. */
export type Arrival = FoeId | `${FoeId}+`
export const WAVES: Arrival[][] = [
  ['rusher', 'rusher', 'longshot'],
  ['doorman', 'rusher', 'rusher'],
  ['rusher', 'doorman', 'longshot', 'rusher+'],
  ['longshot', 'longshot', 'rusher', 'rusher', 'rusher+'],
  ['doorman', 'rusher', 'doorman', 'longshot', 'rusher+', 'rusher'],
  ['notary', 'rusher', 'rusher+', 'doorman', 'clerk', 'clerk'],
  ['bailiff', 'clerk', 'clerk', 'clerk', 'longshot'],
  ['doorman+', 'longshot+', 'rusher', 'rusher+', 'rusher', 'longshot', 'doorman'],
]
/** After the written waves: the last ones again, with one more person each time. */
export function wave(n: number): Arrival[] {
  if (n < WAVES.length) return WAVES[n]
  const more = n - WAVES.length + 1, extra: Arrival[] = ['rusher+', 'longshot+', 'doorman+', 'rusher+']
  return [...WAVES[3 + (n % 3)], ...Array.from({ length: more }, (_, i) => extra[(i + n) % 4])]
}
/** Points for a kill, and for how it was done. Moving and stealing pay; standing about does not. */
export const POINTS = { kill: 100, air: 50, slide: 50, hook: 75, thrown: 100, stolen: 75, head: 25, down: 150, close: 25, lured: 75 }
export type Style = keyof Omit<typeof POINTS, 'kill'>
export const STYLE: Record<Style, string> = {
  air: 'No fixed address', slide: 'Sliding scale', hook: 'With attachments', thrown: 'Returned to sender', stolen: 'Their own paperwork',
  head: 'Over their head', down: 'Appeal granted', close: 'Meeting in person', lured: 'Delegated',
}
export const ARENA_WORDS = {
  name: 'Dispute resolution', start: 'First claimants are coming.', wave: (n: number) => `Dispute ${n}`, clear: 'Settled. Next one in a moment.',
  over: 'Your appeal has lapsed.', best: 'Best',
}
