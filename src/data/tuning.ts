/** Every number worth arguing about, in one place. */
export const PLAYER = {
  height: 1.8, eye: 1.62, radius: 0.38, walk: 6.2, sprint: 10, accel: 70, airAccel: 22,
  jumpSpeed: 7.9, coyote: 0.12, jumpBuffer: 0.13,
  health: 60, shield: 50, shieldDelay: 3.2, shieldRate: 28, respawn: 1.6,
}
export const PISTOL = {
  name: 'Standard Issue', damage: 20, crit: 2.2, rate: 5.6, mag: 12, reload: 1.15, range: 260,
  spread: 0.004, bloom: 0.012, bloomMax: 0.045, bloomDecay: 0.12, kick: 0.017,
}
export const GRUNT = {
  health: 90, radius: 0.42, height: 1.85, speed: 5.6, run: 7.4,
  see: 48, hear: 80, leash: 150, near: 12, far: 24,
  burst: 4, shotGap: 0.16, windup: 0.45, bulletSpeed: 42, bulletDamage: 9.5, spread: 0.032,
  coverMin: 1.0, coverMax: 2.2,
}
export const SHIP = {
  radius: 3.2, board: 7.5, cruiseLow: 62, cruiseHigh: 330, boost: 1.7, accel: 1.5, strafe: 26,
  turn: 1.9, landFrom: 140, hover: 14,
}
/** Help for thumbs only: shots within `cone` radians of an enemy bend to it, and looking slows down there. */
export const ASSIST = { cone: 0.06, bend: 0.85, slow: 0.5, range: 60 }
/** Hit pause in seconds. */
export const PAUSE = { hit: 0.028, crit: 0.055, kill: 0.085 }
