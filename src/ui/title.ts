import { Matrix4, Quaternion } from 'three'
import { v3, type V3 } from '../core/math'
import type { Game } from '../sim/game'

/** The picture behind the front page: your ship on its pad, with the two people who still believe in it. It is the real world, not a painting. */
export class Title {
  private t = 0; private high = 0
  private readonly at: V3; private readonly up: V3; private readonly ahead: V3; private readonly right: V3
  constructor(private g: Game) {
    this.at = g.ship.pos.clone(); this.up = this.at.clone().sub(g.center).normalize()
    const f = g.ship.ahead(); this.ahead = f.addScaledVector(this.up, -f.dot(this.up)).normalize(); this.right = v3().crossVectors(this.ahead, this.up)
    for (const [who, x, z] of [['od', 2.5, 4.9], ['dez', -1.7, 4.4]] as const) {
      const spot = this.point(x, 0, z).sub(g.center).normalize(); spot.multiplyScalar(g.phys.planet.ground(spot)); this.high = this.at.distanceTo(g.center) - spot.length()
      const t = g.thing('title-' + who, 'person:' + who, () => spot.clone(), {})
      t.facing.copy(this.ahead)
    }
  }
  private point(x: number, y: number, z: number) { return this.at.clone().addScaledVector(this.right, x).addScaledVector(this.up, y).addScaledVector(this.ahead, z) }
  /** Where the camera is now. It drifts a little, like somebody breathing. */
  shot(dt: number, aspect: number) {
    this.t += dt
    const s = Math.sin(this.t * 0.22) * 0.5, breath = Math.sin(this.t * 0.31) * 0.08, y = (n: number) => n - this.high // metres above the pad
    // Upright phone: between the name and the buttons. Sideways phone: the gap in the middle. Anything wider: to the right of the menu.
    const [pos, to, fov] = aspect < 1 ? [this.point(2.4 + s, y(1.5) + breath, 16), this.point(0.5, y(0.55), 2), 50] : aspect > 2 ? [this.point(3.4 + s, y(1.3) + breath, 14.5), this.point(-1.7, y(1.5), 2), 42] : [this.point(3.4 + s, y(1.15) + breath, 12.4), this.point(2.3, y(1.85), 2), 42]
    return { pos, quat: new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(pos, to, this.up)), fov }
  }
  clear() { this.g.things = this.g.things.filter((t) => !t.id.startsWith('title-')) }
}
