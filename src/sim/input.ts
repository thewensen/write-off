/** What a player (or a test bot) wants this tick. Look is in radians and may be applied between ticks. */
export interface Input {
  x: number; z: number
  sprint: boolean; fire: boolean
  up: boolean; down: boolean; brake: boolean
  // Presses: true for one tick.
  jump: boolean; reload: boolean; interact: boolean
}
export const noInput = (): Input => ({ x: 0, z: 0, sprint: false, fire: false, up: false, down: false, brake: false, jump: false, reload: false, interact: false })
