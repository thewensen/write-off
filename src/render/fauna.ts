import * as THREE from 'three'
import { anyTangent, clamp, flatten, frame, smooth, v3, Y, type V3 } from '../core/math'
import { Kit } from '../art/kit'
import type { Planet } from '../world/planet'
import { ink } from './surface'

/** Birds in the air, small things on the ground. They hurt nobody, can't be hurt, and run when you come close. */
interface Bird { a: number; r: number; h: number; speed: number; beat: number }
interface Critter { pos: V3; way: V3; hop: number; wait: number; fear: number; size: number }

function bird(biome: number) { // wings level; they beat by being stretched up and down
  const k = new Kit('bird'), c = biome ? 0x2e2430 : 0x1e1a1c, tip = biome ? 0x5a2a30 : 0x5c5044
  k.paint(c, { skin: 'cloth', rough: 0.8 }).ball(0.1, 0.07, 0.3, { detail: 1 }).ball(0.065, 0.06, 0.09, { at: [0, 0.0, -0.33], detail: 1 }).paint(0x8a7a5a).lathe([[0.03, 0], [0.001, 0.12]], 5, { at: [0, 0, -0.4], rot: [-1.57, 0, 0] })
  for (const s of [-1, 1]) k.paint(c, { skin: 'cloth', rough: 0.8 }).tube([[s * 0.05, 0.02, -0.12], [s * 0.45, 0.26, -0.16], [s * 1.0, 0.5, 0.06]], [0.05, 0.035, 0.01], 4).strip([[[0.03, 0], [0.45, 0.24], [0.7, 0.36], [1.0, 0.5]], [[0.03, 0], [0.45, 0.22], [0.7, 0.34], [1.02, 0.5]]].map((row, i) => row.map(([x, y], j) => v3(s * x, y, i ? [0.16, 0.2, 0.2, 0.16][j] : [-0.16, -0.18, -0.08, 0.06][j]))), v3(0, -9, 0), [1, 0.85, 0.6]).paint(tip).strip([[[0.03, 0], [0.45, 0.24], [0.7, 0.36], [1.0, 0.5]], [[0.03, 0], [0.45, 0.22], [0.7, 0.34], [1.02, 0.5]]].map((row, i) => row.map(([x, y], j) => v3(s * x, y - 0.012, i ? [0.16, 0.2, 0.2, 0.16][j] : [-0.16, -0.18, -0.08, 0.06][j]))), v3(0, 9, 0), [1, 0.85, 0.6])
  return k.paint(tip, { skin: 'cloth', rough: 0.8 }).plate([[-0.05, 0], [0.05, 0], [0.14, 0.26], [-0.14, 0.26]], 0.02, { at: [0, 0, 0.24], rot: [1.57, 0, 0] }).done()
}
function critter(biome: number) { // low, spined, all teeth, and not afraid enough
  const k = new Kit('critter'), hide = biome ? 0x4a3a44 : 0x54402e, under = biome ? 0x6a5054 : 0x7a6244, f = { skin: 'rock', rough: 0.9 } as const
  k.paint(hide, f).ball(0.12, 0.1, 0.24, { at: [0, 0.16, 0.05], detail: 1, rough: 0.06 }).box(0.13, 0.085, 0.24, { at: [0, 0.19, -0.27], cut: 0.025, top: [0.7, 0.8] }).tube([[0, 0.16, 0.26], [0.05, 0.1, 0.5], [-0.03, 0.06, 0.78]], [0.07, 0.035, 0.003], 5).paint(under, f).box(0.11, 0.03, 0.2, { at: [0, 0.12, -0.27], rot: [0.28, 0, 0], cut: 0.008 })
  k.paint(0xa89878, { rough: 0.7 }).repeat(5, (i) => { for (const s of [-1, 1]) k.lathe([[0.009, 0], [0.0005, 0.04]], 3, { at: [s * 0.045, 0.152, -0.22 - i * 0.034], rot: [3.14, 0, 0] }) }).paint(0x241c1a, { rough: 0.8 }).repeat(7, (i) => k.lathe([[0.022, 0], [0.001, 0.15 - Math.abs(i - 2) * 0.014]], 4, { at: [0, 0.22 - Math.max(0, i - 3) * 0.025, -0.13 + i * 0.07], rot: [0.55, 0, (i % 2 - 0.5) * 0.3] }))
  for (const s of [-1, 1]) for (const z of [-0.09, 0.15]) k.paint(hide, f).tube([[s * 0.08, 0.15, z], [s * 0.2, 0.15, z + 0.02], [s * 0.19, 0.0, z - 0.05]], [0.045, 0.03, 0.018], 5)
  for (const s of [-1, 1]) k.paint(0xff6a20, { glow: 0.9 }).ball(0.014, 0.01, 0.014, { at: [s * 0.055, 0.215, -0.31], detail: 0 })
  return k.done()
}
function weed(biome: number) { // what the wind rolls along: a ball of thorns, or a bubble with seeds in it
  const k = new Kit('weed')
  if (biome) return k.paint(0x54282c, { rough: 0.5, glow: 0.03 }).ball(0.3, 0.26, 0.3, { detail: 2 }).paint(0x2c1e26, { rough: 0.8 }).repeat(6, (i) => { const a = i * 1.047; k.tube([[Math.cos(a) * 0.2, -0.18, Math.sin(a) * 0.2], [Math.cos(a) * 0.26, -0.5, Math.sin(a) * 0.26], [Math.cos(a + 0.4) * 0.2, -0.85, Math.sin(a + 0.4) * 0.2]], [0.02, 0.016, 0.004], 4) }).done()
  for (let i = 0; i < 9; i++) { const a = i * 0.7, b = i * 1.9; k.paint(i % 2 ? 0x6a5236 : 0x4e3c28, { skin: 'bark', rough: 0.95 }).tube(Array.from({ length: 9 }, (_, j) => { const t = (j / 8) * 6.283, r = 0.36 + 0.06 * Math.sin(t * 3 + i), q = v3(Math.cos(t) * r, Math.sin(t) * r, 0.06 * Math.sin(t * 2 + i)).applyEuler(new THREE.Euler(a, b, 0)); return [q.x, q.y, q.z] as [number, number, number] }), 0.014, 3) }
  return k.done()
}

const BIRDS = 11, CRITTERS = 7, WEEDS = 5
export class Fauna {
  readonly root = new THREE.Group()
  private birds: THREE.InstancedMesh; private critters: THREE.InstancedMesh; private weeds: THREE.InstancedMesh
  private flock: Bird[] = Array.from({ length: BIRDS }, (_, i) => ({ a: i * 0.16 + (i % 3) * 0.05, r: 26 + (i % 4) * 2.6, h: 17 + (i * 7) % 5, speed: 0.19, beat: i * 1.7 })); private middle = v3(1e9, 0, 0)
  private small: Critter[] = []; private balls: { pos: V3; turn: number; age: number }[] = []
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private spin = new THREE.Quaternion()
  constructor(private planet: Planet, stuff: THREE.Material) {
    const b = planet.def.biome, many = (g: THREE.BufferGeometry, n: number) => { const o = ink(new THREE.InstancedMesh(g, stuff, n)); o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); (o.children[0] as THREE.InstancedMesh).count = n; this.root.add(o); return o }
    Kit.far = true // small and never near: the light version will do
    this.birds = many(bird(b), BIRDS); this.critters = many(critter(b), CRITTERS); this.weeds = many(weed(b), WEEDS); Kit.far = false
  }
  dispose() { for (const o of [this.birds, this.critters, this.weeds]) { o.geometry.dispose(); o.dispose(); (o.children[0] as THREE.InstancedMesh).dispose() } }
  /** A dry spot some way off, away from camps. */
  private spot(eye: V3, lo: number, hi: number) {
    const up = eye.clone().normalize(), R = this.planet.def.radius
    for (let i = 0; i < 6; i++) { const d = up.clone().multiplyScalar(R).addScaledVector(anyTangent(up).applyAxisAngle(up, Math.random() * 6.283), lo + Math.random() * (hi - lo)).normalize(); if (this.planet.ground(d) > R + this.planet.def.sea + 0.5 && !this.planet.sites.some((s) => s.dir.distanceTo(d) * R < s.radius * 0.8)) return d.multiplyScalar(this.planet.ground(d)) }
    return null
  }
  private stop(o: THREE.InstancedMesh) { o.instanceMatrix.needsUpdate = true }
  /** `eye` is where you are, in the planet's measure. */
  update(eye: V3, time: number, dt: number) {
    const { planet, m, q } = this, R = planet.def.radius, one = v3(1, 1, 1), up0 = eye.clone().normalize(); this.root.visible = eye.length() - R < 220; if (!this.root.visible) return
    // Birds turn in wide circles over the nearest trees.
    if (this.middle.distanceTo(eye) > 120) { const t = planet.props.filter((p) => p.kind === 'tree' && p.pos.distanceTo(eye) < 90)[0]; this.middle.copy(t ? t.pos : eye) }
    const up = this.middle.clone().normalize(), e = anyTangent(up), f = v3().crossVectors(up, e), base = this.middle.length()
    this.flock.forEach((b, i) => {
      const a = b.a + time * b.speed, r = b.r + Math.sin(time * 0.3 + i) * 2, at = this.middle.clone().addScaledVector(e, Math.cos(a) * r).addScaledVector(f, Math.sin(a) * r), ahead = e.clone().multiplyScalar(-Math.sin(a)).addScaledVector(f, Math.cos(a)); at.normalize().multiplyScalar(base + b.h + Math.sin(time * 0.7 + i * 2) * 1.2)
      const glide = smooth(-0.2, 0.5, Math.sin(time * 0.6 + i * 0.9)), beat = Math.sin(time * 9 + b.beat) * (1 - glide) + 0.35 * glide
      q.copy(frame(up, ahead)).multiply(this.spin.setFromAxisAngle(v3(0, 0, 1), 0.35)); this.birds.setMatrixAt(i, m.compose(at, q, one.set(1, Math.abs(beat) < 0.08 ? 0.08 : beat, 1)))
    }); this.stop(this.birds)
    // Critters nibble, look up, hop on. Within nine metres they bolt.
    for (let i = 0; i < CRITTERS; i++) {
      let c = this.small[i]
      if (!c || c.pos.distanceTo(eye) > 75) { const p = this.spot(eye, c ? 42 : 14, c ? 62 : 55); if (!p) { if (!c) this.critters.setMatrixAt(i, m.makeScale(0, 0, 0)); continue } c = this.small[i] = { pos: p, way: anyTangent(p.clone().normalize()).applyAxisAngle(p.clone().normalize(), Math.random() * 6.28), hop: 0, wait: Math.random() * 3, fear: 0, size: 0.85 + Math.random() * 0.5 } }
      const u = c.pos.clone().normalize(), d = c.pos.distanceTo(eye), scared = d < 9; c.fear = scared ? 1.6 : Math.max(0, c.fear - dt)
      if (c.hop <= 0) { c.wait -= dt * (c.fear ? 30 : 1); if (c.wait <= 0) { c.wait = Math.random() < 0.6 ? 0.1 : 1 + Math.random() * 4; c.hop = 1; if (c.fear) c.way.copy(c.pos).sub(eye); c.way.applyAxisAngle(u, (Math.random() - 0.5) * (c.fear ? 0.9 : 1.6)); flatten(c.way, u).normalize() } }
      let high = 0
      if (c.hop > 0) { const next = c.pos.clone().addScaledVector(c.way, dt * (c.fear ? 7.5 : 2)).normalize(), h = planet.ground(next); if (h > R + planet.def.sea + 0.3) c.pos.copy(next).multiplyScalar(h); else c.way.negate(); c.hop -= dt * (c.fear ? 6.5 : 4); high = Math.sin(clamp(1 - c.hop, 0, 1) * 3.1416) * (c.fear ? 0.12 : 0.04) }
      const nod = c.hop > 0 ? -high * 1.2 : Math.max(0, Math.sin(time * 1.3 + i * 2)) * 0.25
      q.copy(frame(u, flatten(c.way.clone(), u))).multiply(this.spin.setFromAxisAngle(v3(1, 0, 0), -nod)); this.critters.setMatrixAt(i, m.compose(c.pos.clone().addScaledVector(u, high), q, one.setScalar(c.size)))
    } this.stop(this.critters)
    // And the wind has something to play with.
    const gust = 0.6 + 0.4 * Math.sin(time * 0.37), wind = flatten(v3(0.7, 0.2, -0.6), up0).normalize()
    for (let i = 0; i < WEEDS; i++) {
      let w = this.balls[i]
      if (!w || w.pos.distanceTo(eye) > 80 || w.age > 60) { const p = this.spot(eye, w ? 35 : 10, 60); if (!p) { if (!w) this.weeds.setMatrixAt(i, m.makeScale(0, 0, 0)); continue } w = this.balls[i] = { pos: p, turn: i, age: 0 } }
      const u = w.pos.clone().normalize(), way = flatten(wind.clone(), u).normalize(), fly = planet.def.biome, v = (fly ? 0.9 : 2.6) * gust; w.age += dt; w.turn += (v * dt) / 0.42; w.pos.addScaledVector(way, v * dt).normalize(); const g = planet.ground(w.pos); w.pos.multiplyScalar(Math.max(g, R + planet.def.sea))
      const lift = fly ? 2.6 + Math.sin(time * 0.5 + i * 2) * 0.9 + i * 0.5 : 0.36 + Math.abs(Math.sin(w.turn * 0.8 + i)) * 0.35 * gust, grow = smooth(0, 1.5, w.age) * smooth(60, 57, w.age) * (0.8 + (i % 3) * 0.3)
      if (fly) q.setFromUnitVectors(Y, u); else q.copy(frame(u, way)).multiply(this.spin.setFromAxisAngle(v3(1, 0, 0), -w.turn))
      this.weeds.setMatrixAt(i, m.compose(w.pos.clone().addScaledVector(u, lift), q, one.setScalar(grow)))
    } this.stop(this.weeds);
  }
}
