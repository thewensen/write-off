import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion } from 'three'
import { Y, flatten, v3, type V3 } from '../core/math'
import { HULL } from '../data/tuning'
import type { Planet } from './planet'

export const initPhysics = () => RAPIER.init()

/**
 * One planet's solid things. Rapier holds the buildings and rocks; the ground itself is answered by Planet.ground().
 * Everything is in planet-local coordinates, so precision never depends on where the planet sits in space.
 */
export class PlanetPhysics {
  private world: RAPIER.World
  private body: RAPIER.Collider
  private ctl: RAPIER.KinematicCharacterController
  private q = new Quaternion()

  constructor(readonly planet: Planet) {
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 })
    const { ColliderDesc: C } = RAPIER
    for (const p of planet.props) {
      if (p.soft) continue
      const { x, y, z } = p.half, put = (c: RAPIER.ColliderDesc, at = p.pos) => this.world.createCollider(c.setTranslation(at.x, at.y, at.z).setRotation(p.quat))
      if (p.kind === 'rock') put(C.ball(x * 0.92))
      else if (p.kind === 'stack') put(C.cylinder(y, x * 0.95))
      else if (p.kind === 'mesa') put(C.cylinder(y, x * 0.86))
      else if (p.kind === 'arch') { const part = (c: RAPIER.ColliderDesc, a: number, b: number) => put(c, v3(a, b, 0).applyQuaternion(p.quat).add(p.pos)); part(C.cylinder(y, z * 0.86), -x * 0.76, 0); part(C.cylinder(y, z * 0.86), x * 0.76, 0); part(C.cuboid(x * 0.62, y * 0.17, z * 0.6), 0, y * 0.78) }
      else if (p.kind === 'gable') put(C.convexHull(new Float32Array([-x, -y, -z, x, -y, -z, -x, -y, z, x, -y, z, -x, y, 0, x, y, 0]))!)
      else put(C.cuboid(x, y, z))
    }
    // A capsule every walker borrows for its move. It is filtered out of all other queries.
    this.body = this.world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.38).setCollisionGroups(0x0002_0001).setTranslation(0, 0, 0))
    this.ctl = this.world.createCharacterController(0.03)
    this.ctl.enableAutostep(0.45, 0.2, false)
    this.ctl.setMaxSlopeClimbAngle(0.9)
    this.ctl.setMinSlopeSlideAngle(0.9)
    this.world.step() // props never move, so one step builds the query tree for good
  }

  free() { this.world.free() }
  /** Something built after the planet was printed. */
  addBox(pos: V3, quat: Quaternion, half: V3) { this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(pos.x, pos.y, pos.z).setRotation(quat)); this.world.step() }

  private hull: RAPIER.Collider[] = []
  private berth = { pos: v3(), quat: new Quaternion() }
  /** Make the parked ship solid where it stands (planet-local), or take it away again. Costs nothing while it stays put. */
  dock(ship: { pos: V3; quat: Quaternion } | null) {
    if (ship ? this.hull.length && this.berth.pos.distanceToSquared(ship.pos) < 1e-6 && this.berth.quat.angleTo(ship.quat) < 1e-3 : !this.hull.length) return
    for (const c of this.hull) this.world.removeCollider(c, false)
    this.hull = []
    if (ship) {
      this.berth.pos.copy(ship.pos); this.berth.quat.copy(ship.quat)
      for (const [x, y, z, a, b, c] of HULL) { const p = v3(x, y, z).applyQuaternion(ship.quat).add(ship.pos); this.hull.push(this.world.createCollider(RAPIER.ColliderDesc.cuboid(a, b, c).setTranslation(p.x, p.y, p.z).setRotation(ship.quat))) }
    }
    this.world.step()
  }

  private notBody = (c: RAPIER.Collider) => c.handle !== this.body.handle

  /** Slide a standing capsule through the props. Changes `delta` to the move allowed. Returns true when standing on one. */
  slide(feet: V3, up: V3, delta: V3): boolean {
    this.q.setFromUnitVectors(Y, up)
    this.body.setTranslation({ x: feet.x + up.x * 0.9, y: feet.y + up.y * 0.9, z: feet.z + up.z * 0.9 })
    this.body.setRotation(this.q)
    this.ctl.setUp(up)
    this.ctl.computeColliderMovement(this.body, delta, undefined, undefined, this.notBody)
    const m = this.ctl.computedMovement()
    delta.set(m.x, m.y, m.z)
    return this.ctl.computedGrounded()
  }

  rayProps(o: V3, dir: V3, max: number, normal?: V3): number {
    const hit = this.world.castRayAndGetNormal(new RAPIER.Ray(o, dir), max, true, undefined, undefined, undefined, undefined, this.notBody)
    if (!hit) return Infinity
    normal?.set(hit.normal.x, hit.normal.y, hit.normal.z)
    return hit.timeOfImpact
  }
  /** First solid thing along a ray, ground included. */
  ray(o: V3, dir: V3, max: number, normal?: V3): number {
    const a = this.rayProps(o, dir, max, normal)
    const b = this.planet.rayGround(o, dir, Math.min(a, max))
    if (b < a) { normal?.copy(o).addScaledVector(dir, b).normalize(); return b }
    return a
  }
  /** `from` skips the first metres, for blasts that start inside something. */
  sees(a: V3, b: V3, from = 0): boolean {
    const d = v3().subVectors(b, a), len = d.length()
    d.divideScalar(len || 1)
    if (from) { if (len < from) return true; a = a.clone().addScaledVector(d, from) }
    return this.rayProps(a, d, len) === Infinity && this.planet.rayGround(a, d, len, 3) === Infinity
  }
  /** Nearest prop surface to p: distance (0 when inside) and the way out. */
  nearest(p: V3, away?: V3): number {
    const hit = this.world.projectPoint(p, false, undefined, undefined, undefined, undefined, this.notBody)
    if (!hit) return Infinity
    const d = v3(p.x - hit.point.x, p.y - hit.point.y, p.z - hit.point.z)
    const len = d.length()
    if (hit.isInside) d.negate()
    away?.copy(d).normalize()
    return hit.isInside ? 0 : len
  }
}

export interface Walker { pos: V3; vel: V3; up: V3; grounded: boolean }

const delta = v3(), n = v3(), old = v3(), turn = new Quaternion()
/**
 * Move something that walks. pos is its feet, planet-local. `carry` vectors (facing, aim) are turned with the
 * curve of the ground, so walking over a pole can never spin or flip the view.
 */
export function walk(w: Walker, phys: PlanetPhysics, gravity: number, dt: number, carry: V3[]) {
  const { planet } = phys
  w.vel.addScaledVector(w.up, -gravity * dt)
  let rise = w.vel.dot(w.up)
  // Too steep to walk up: lose the uphill part.
  if (w.grounded && rise <= 0) {
    planet.ground(w.up, n)
    if (n.dot(w.up) < 0.62) {
      const uphill = flatten(n.clone().negate(), w.up).normalize()
      const s = w.vel.dot(uphill)
      if (s > 0) w.vel.addScaledVector(uphill, -s)
    }
  }
  delta.copy(w.vel).multiplyScalar(dt)
  const want = v3().copy(delta)
  const onProp = phys.slide(w.pos, w.up, delta)
  w.pos.add(delta)
  // Lose speed that went into a wall.
  if (delta.distanceToSquared(want) > 1e-7) {
    const got = v3().copy(delta).divideScalar(dt)
    const r2 = got.dot(w.up)
    flatten(got, w.up)
    w.vel.copy(got)
    rise = rise > 0 ? Math.min(rise, Math.max(r2, 0)) : rise
    w.vel.addScaledVector(w.up, rise)
  }
  old.copy(w.up)
  w.up.copy(w.pos).normalize()
  turn.setFromUnitVectors(old, w.up)
  w.vel.applyQuaternion(turn)
  for (const c of carry) flatten(c.applyQuaternion(turn), w.up).normalize()

  const g = planet.ground(w.up), r = w.pos.length()
  rise = w.vel.dot(w.up)
  if (r <= g || (w.grounded && rise <= 0 && r - g < 0.45 && !onProp)) {
    w.pos.copy(w.up).multiplyScalar(g)
    if (rise < 0) w.vel.addScaledVector(w.up, -rise)
    w.grounded = rise <= 0.01
  } else if (onProp && rise <= 0) {
    w.vel.addScaledVector(w.up, -rise)
    w.grounded = true
  } else w.grounded = false
}
