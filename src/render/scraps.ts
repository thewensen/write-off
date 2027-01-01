import * as THREE from 'three'
import { v3, type V3 } from '../core/math'

const MAX = 340, SCRAPS = 260
const NONE = v3()
interface Scrap { at: V3; vel: V3; size: V3; way: THREE.Quaternion; life: number; r: number; g: number; b: number }

/** Solid bits that fly about, and bullets: small boxes, all of them in one draw. Everything is made once and used again and again, so a long fight leaves no rubbish behind. */
export class Scraps {
  readonly mesh: THREE.InstancedMesh
  private pool: Scrap[] = Array.from({ length: SCRAPS }, () => ({ at: v3(), vel: v3(), size: v3(), way: new THREE.Quaternion(), life: 0, r: 0, g: 0, b: 0 })); private used = 0; private n = 0
  private c = new THREE.Color(); private m = new THREE.Matrix4(); private p = v3(); private q = new THREE.Quaternion(); private o = new THREE.Object3D()
  constructor(box: THREE.BufferGeometry) {
    this.mesh = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
  }
  /** One that flies off, falls and shrinks. `thin` is how deep it is next to how wide. */
  toss(at: V3, color: number, size: number, vel: V3, life: number, thin = 1) {
    if (this.used >= SCRAPS) return null
    const s = this.pool[this.used++]; s.at.copy(at); s.vel.copy(vel); s.size.set(size, size, size * thin); s.life = life; this.c.set(color); s.r = this.c.r; s.g = this.c.g; s.b = this.c.b; s.way.identity(); return s
  }
  /** The bright line a shot leaves for a moment. */
  streak(from: V3, to: V3, wide: number, color: number, life: number) {
    const s = this.toss(this.p.copy(from).add(to).multiplyScalar(0.5), color, wide, NONE, life); if (!s) return
    s.size.z = from.distanceTo(to); this.o.position.copy(s.at); this.o.lookAt(to); s.way.copy(this.o.quaternion)
  }
  /** Starts a new picture. Places are kept relative to the eye, so nothing shivers far from the middle of the map. */
  begin(eye: V3, up: V3, dt: number) {
    this.mesh.position.copy(eye); this.n = 0
    for (let i = 0; i < this.used; i++) {
      const s = this.pool[i]; s.life -= dt
      if (s.life <= 0) { this.pool[i] = this.pool[--this.used]; this.pool[this.used] = s; i--; continue }
      s.at.addScaledVector(s.vel, dt); if (s.vel.lengthSq()) { s.vel.addScaledVector(up, -14 * dt); s.size.multiplyScalar(1 - dt * 2) }
      this.put(this.p.copy(s.at).sub(eye), s.way, s.size, s.r, s.g, s.b)
    }
  }
  /** A bullet, for this picture only. */
  bullet(at: V3, vel: V3, size: V3, color: THREE.Color) {
    this.o.position.copy(at); this.o.lookAt(this.p.copy(at).add(vel)); this.q.copy(this.o.quaternion)
    this.put(this.p.copy(at).sub(this.mesh.position), this.q, size, color.r, color.g, color.b)
  }
  private put(at: V3, q: THREE.Quaternion, size: V3, r: number, g: number, b: number) { if (this.n >= MAX) return; this.mesh.setMatrixAt(this.n, this.m.compose(at, q, size)); this.mesh.instanceColor!.setXYZ(this.n++, r, g, b) }
  done() {
    const { mesh, n } = this; mesh.count = n; mesh.visible = n > 0; if (!n) return
    for (const a of [mesh.instanceMatrix, mesh.instanceColor!]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true }
  }
}
