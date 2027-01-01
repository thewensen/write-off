/** What a player (or a test bot) wants this tick. Look is in radians and may be applied between ticks. */
export interface Input {
  x: number; z: number
  sprint: boolean; fire: boolean
  /** Look down the sights. */
  aim: boolean
  up: boolean; down: boolean; brake: boolean
  // Presses: true for one tick.
  jump: boolean; reload: boolean; interact: boolean
  /** Slide on the ground, dash in the air. */
  dash: boolean
  /** Repossess, or throw what you took. */
  grab: boolean
  hook: boolean
  /** 1 to 3 picks a gun, -1 the next one, 0 nothing. */
  swap: number
}
export const PRESSES = ['jump', 'reload', 'interact', 'dash', 'grab', 'hook'] as const
export const noInput = (): Input => ({ x: 0, z: 0, sprint: false, fire: false, aim: false, up: false, down: false, brake: false, jump: false, reload: false, interact: false, dash: false, grab: false, hook: false, swap: 0 })
