import * as THREE from 'three'
import { v3, type V3 } from '../core/math'

/**
 * What can be seen from where you are. three.js leaves out single objects outside the view by itself. This adds what it can't know:
 * which copies in a big group are in view, and what is hidden behind the curve of the planet.
 */
export class Sight {
  /** The view, a little wider than the screen, so the lists need not be made again for every small turn. */
  private planes: { n: V3; d: number }[] = []
  private at = v3(1e9, 0, 0); private way = v3(); private right = v3(); private lens = 0; private lit = v3(1e9, 0, 0); private wet = false
  /** Goes up when the lists have to be made again. */
  turn = 0
  private water: { up: V3; level: number } | null = null
  private sun: { at: V3; dir: V3; reach: number } | null = null

  /** Everything is in planet coordinates. `water` is the mirror, `sun` the round piece of ground that gets shadows. */
  aim(cam: THREE.PerspectiveCamera, center: V3, water: { up: V3; level: number } | null, sun: { at: V3; dir: V3; reach: number } | null) {
    const e = cam.matrixWorld.elements, at = v3(e[12], e[13], e[14]).sub(center), way = v3(-e[8], -e[9], -e[10]), right = v3(e[0], e[1], e[2]), lens = cam.projectionMatrix.elements[5]
    if (at.distanceTo(this.at) < 0.8 && way.dot(this.way) > Math.cos(0.05) && right.dot(this.right) > Math.cos(0.05) && Math.abs(lens - this.lens) < 0.02 && !!water === this.wet && (!sun || sun.at.distanceTo(this.lit) < 1)) return
    this.at.copy(at); this.way.copy(way); this.right.copy(right); this.lens = lens; this.wet = !!water; if (sun) this.lit.copy(sun.at)
    this.water = water; this.sun = sun; this.turn++
    const y = Math.atan(1 / lens) + 0.09, x = Math.atan(1 / cam.projectionMatrix.elements[0]) + 0.09, top = v3(e[4], e[5], e[6])
    const side = (s: V3, a: number, k: number) => { const n = way.clone().multiplyScalar(Math.sin(a)).addScaledVector(s, k * Math.cos(a)); this.planes.push({ n, d: 1.2 - n.dot(at) }) }
    this.planes = []; side(right, x, 1); side(right, x, -1); side(top, y, 1); side(top, y, -1)
  }
  private inside(p: V3, r: number) { for (const { n, d } of this.planes) if (n.dot(p) + d < -r) return false; return true }
  /** 3: on screen. 2: only its reflection is, and maybe its shadow. 1: only its shadow. 0: none of them. */
  sees(s: THREE.Sphere) {
    if (this.inside(s.center, s.radius)) return 3
    if (this.water && this.inside(this.flip(s.center), s.radius + 1)) return 2
    if (this.shades(s)) return 1
    return 0
  }
  /** The same place, upside down in the water. */
  private flip(p: V3) { const { up, level } = this.water!; return tmp.copy(p).addScaledVector(up, -2 * (p.dot(up) - level)) }
  /** Does its shadow, all the way along the light, cross anything in view or in the reflection? Things behind you with the sun in front throw theirs where nobody looks. */
  shades(s: THREE.Sphere) {
    if (!this.sun) return false
    const { at, dir, reach } = this.sun, d = tmp.subVectors(s.center, at); d.addScaledVector(dir, -d.dot(dir)); if (d.length() >= reach + s.radius + 1) return false
    if (this.swept(s.center, dir, s.radius)) return true
    if (!this.water) return false
    const p = this.flip(s.center); return this.swept(p, mirrored.copy(dir).addScaledVector(this.water.up, -2 * dir.dot(this.water.up)), s.radius + 1)
  }
  /** Could a ball pushed away from the sun for `LONG` metres touch the view? */
  private swept(p: V3, dir: V3, r: number) { for (const { n, d } of this.planes) if (n.dot(p) + d + Math.max(0, -n.dot(dir) * LONG) < -r) return false; return true }
}
/** As long as a shadow gets inside the round piece of ground that has them. */
const LONG = 120
const tmp = v3(), mirrored = v3()

/** Is a ball behind the curve of a planet? `top` is how far its highest point is from the middle of the planet, if you know better. The water level is the biggest ball the ground can't dip under, so nothing in sight is ever lost. */
export function sunk(eye: V3, at: V3, r: number, sea: number, top = at.length() + r) {
  const a = eye.length(), b = at.length(); if (a <= sea || b - r <= sea * 0.5) return false
  const far = Math.acos(Math.min(1, sea / a)) + Math.acos(Math.min(1, sea / top)) + Math.asin(Math.min(1, r / b))
  return far < Math.PI && eye.dot(at) < a * b * Math.cos(far)
}
