import * as THREE from 'three'
import { smooth, v3, type V3 } from '../core/math'
import { makeNoise3, makeRng } from '../core/rng'
import type { PlanetDef } from '../data/planets'
import { CHART, type World } from '../sim/chart'
import { relief } from '../world/planet'
import { green } from '../world/wilds'

type Look = { sea: number; water: number; rock: number; ice?: boolean }
const SIDE = 40
/**
 * The planets that are too far off to be built: a ball each, with the real hills, lakes and colours, so that nothing jumps when you come near
 * and the real one takes its place. One is made per frame.
 */
export class Worlds {
  readonly root = new THREE.Group()
  private balls = new Map<string, THREE.Group>()
  constructor(private skin: (l: Look) => THREE.Material, private letGo: (g: THREE.BufferGeometry) => THREE.BufferGeometry) {}

  update(list: World[], eye: V3) {
    let made = false
    for (const g of this.balls.values()) g.visible = false
    for (const { def } of list) {
      if (eye.distanceTo(v3(...def.center)) > CHART.seen) continue
      let b = this.balls.get(def.id)
      if (!b) { if (made) continue; made = true; b = this.make(def); this.balls.set(def.id, b); this.root.add(b) }
      b.visible = true
    }
    // Another player's planets, or ones far behind you.
    if (this.balls.size > 16) for (const [id, b] of this.balls) if (!b.visible) { b.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose() } }); b.removeFromParent(); this.balls.delete(id) }
  }

  private make(def: PlanetDef) {
    const noise = makeNoise3(makeRng(def.seed)), geo = new THREE.BoxGeometry(1, 1, 1, SIDE, SIDE, SIDE), p = geo.getAttribute('position'), R = def.radius, c = def.colors, col = new Float32Array(p.count * 3), d = v3(), out = new THREE.Color(), m = new THREE.Color()
    geo.deleteAttribute('uv')
    for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).multiplyScalar(Math.PI / 2); d.set(Math.tan(d.x), Math.tan(d.y), Math.tan(d.z)).normalize(); d.multiplyScalar(R + relief(def, noise, d)); p.setXYZ(i, d.x, d.y, d.z) }
    // Across the edges of the box the two sides must agree, so the slope is taken from the hills and not from the triangles.
    const n = geo.getAttribute('normal'), a = v3(), b = v3(), e = 0.02, at = (q: V3) => q.normalize().multiplyScalar(R + relief(def, noise, q, 4))
    for (let i = 0; i < p.count; i++) {
      const up = v3().fromBufferAttribute(p, i), h = up.length() - R; up.normalize(); const x = v3(up.y, up.z, -up.x).cross(up).normalize(), y = v3().crossVectors(up, x)
      a.copy(at(up.clone().addScaledVector(x, e))).sub(at(up.clone().addScaledVector(x, -e))); b.copy(at(up.clone().addScaledVector(y, e))).sub(at(up.clone().addScaledVector(y, -e))); const f = a.cross(b).normalize(); if (f.dot(up) < 0) f.negate()
      n.setXYZ(i, f.x, f.y, f.z); const k = (h - def.sea) / (def.bumps * 1.5), level = f.dot(up)
      out.set(c.low); if (h > def.sea + 0.05) { out.lerp(m.set(c.mid), smooth(0.1, 0.45, k)).lerp(m.set(c.high), smooth(0.6, 0.95, k)).lerp(m.set(c.rock), smooth(0.9, 0.78, level)); if (h > def.sea + 0.4) out.lerp(m.set(def.biome ? 0x5c3c44 : 0x77694a), 0.6 * smooth(0.3, 0.75, green(up)) * smooth(0.74, 0.9, level)) }
      col.set([out.r, out.g, out.b], i * 3)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeBoundingSphere()
    const g = new THREE.Group(); g.position.set(...def.center)
    g.add(new THREE.Mesh(this.letGo(geo), this.skin({ sea: R + def.sea, water: c.sea, rock: c.rock, ice: !!c.ice && def.rule !== 'static' })), new THREE.Mesh(new THREE.SphereGeometry(R * 1.09, 32, 20), new THREE.MeshBasicMaterial({ color: c.sky, transparent: true, opacity: 0.22, side: THREE.BackSide, depthWrite: false, fog: false })))
    return g
  }
}
