import type { Bark } from '../sim/talk'
/** Lines picked by how well they fit the moment. */
export const BARKS: Bark[] = [
  { who: 'fp', on: 'kill', text: 'One fewer signature to collect.' },
  { who: 'fp', on: 'kill', text: 'I have marked them as resolved.' },
  { who: 'fp', on: 'down', text: 'You are lying down. I will log it as a strategy.' },
  { who: 'fp', on: 'up', text: 'Appeal granted. Please do not make a habit of it.' },
]
