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
  /** 2: on screen. 1: only its shadow or its reflection is. 0: neither. */
  sees(s: THREE.Sphere) {
    if (this.inside(s.center, s.radius)) return 2
    if (this.sun) { const d = tmp.subVectors(s.center, this.sun.at); d.addScaledVector(this.sun.dir, -d.dot(this.sun.dir)); if (d.length() < this.sun.reach + s.radius + 1) return 1 }
    if (this.water) { const { up, level } = this.water; tmp.copy(s.center).addScaledVector(up, -2 * (s.center.dot(up) - level)); if (this.inside(tmp, s.radius + 1)) return 1 }
    return 0
  }
}
const tmp = v3()

/** Is a ball behind the curve of a planet? `top` is how far its highest point is from the middle of the planet, if you know better. The water level is the biggest ball the ground can't dip under, so nothing in sight is ever lost. */
export function sunk(eye: V3, at: V3, r: number, sea: number, top = at.length() + r) {
  const a = eye.length(), b = at.length(); if (a <= sea || b - r <= sea * 0.5) return false
  const far = Math.acos(Math.min(1, sea / a)) + Math.acos(Math.min(1, sea / top)) + Math.asin(Math.min(1, r / b))
  return far < Math.PI && eye.dot(at) < a * b * Math.cos(far)
}
