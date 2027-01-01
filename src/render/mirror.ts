import * as THREE from 'three'
import { v3, type V3 } from '../core/math'
import { bright } from './memory'
import { surf } from './surface'

/** Lakes that show what stands behind them. The world is drawn once more from below the water, upside down. */
export class Mirror {
  private target: THREE.WebGLRenderTarget
  private camera = new THREE.PerspectiveCamera()
  /** Size of the picture next to the screen's. 0 is off. */
  part = 0.5
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene) { this.camera.matrixAutoUpdate = false; this.target = new THREE.WebGLRenderTarget(1, 1, bright(renderer)) }

  private size = new THREE.Vector2(1, 1)
  resize(w = this.size.x, h = this.size.y) { if (!this.part) this.target.dispose(); const s = this.size.set(w, h); surf.uScreen.value.copy(s); this.target.setSize(Math.max(1, Math.round(s.x * this.part)), Math.max(1, Math.round(s.y * this.part))) }

  /** `level` is a point on the water straight below the eye, `up` the way out of it. The planet curves, but not enough to notice up close. */
  draw(eye: THREE.PerspectiveCamera, level: V3, up: V3, strength: number) {
    surf.uMirror.value = 0; surf.uReflection.value = null
    if (!this.part || strength <= 0) return
    eye.updateMatrixWorld()
    const flip = (v: V3) => v.addScaledVector(up, -2 * v.dot(up)), c = this.camera, x = v3(), y = v3(), z = v3()
    eye.matrixWorld.extractBasis(x, y, z)
    const at = v3().setFromMatrixPosition(eye.matrixWorld).sub(level)
    // A mirrored view is left-handed. Turning x round makes it a normal camera again, with the picture swapped left to right.
    c.matrixWorld.makeBasis(flip(x).negate(), flip(y), flip(z)).setPosition(flip(at).add(level))
    c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.matrix.copy(c.matrixWorld); c.matrixWorldAutoUpdate = false
    c.projectionMatrix.copy(eye.projectionMatrix)
    // Tilt the near plane onto the water, so nothing below the surface gets in (Lengyel's oblique clipping).
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(up, v3().copy(level).addScaledVector(up, -0.05)).applyMatrix4(c.matrixWorldInverse)
    const p = c.projectionMatrix.elements, clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const q = new THREE.Vector4((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14])
    clip.multiplyScalar(2 / clip.dot(q))
    p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    const auto = this.renderer.shadowMap.autoUpdate
    this.renderer.shadowMap.autoUpdate = false // the main picture's shadows will do
    this.renderer.setRenderTarget(this.target); this.renderer.render(this.scene, c); this.renderer.setRenderTarget(null)
    this.renderer.shadowMap.autoUpdate = auto
    surf.uMirror.value = strength; surf.uReflection.value = this.target.texture
  }
}
