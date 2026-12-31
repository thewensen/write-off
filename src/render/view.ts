import * as THREE from 'three'
import { clamp, damp, frame, lerp, smooth, v3, Y, type V3 } from '../core/math'
import { makeRng } from '../core/rng'
import { SHIP, type FoeId, type GunId } from '../data/tuning'
import type { Game, GameEvent, Thrown } from '../sim/game'
import { issue, type Held, type Loot } from '../sim/player'
import { Bailiff, Burrower, Notary } from '../sim/foes'
import type { Grunt } from '../sim/grunt'
import { GRID, type Planet, type Prop } from '../world/planet'
import { LEVELS, PRESETS, type Fx } from './fx'
import { Mirror } from './mirror'
import { Particles } from './particles'
import { Post } from './post'
import { Sky } from './sky'
import { OtherView, type FoeView } from './foes'
import { ground, ink, inked, outline, cutWorld, surf } from './surface'
import { build, built } from '../art/camp'
import { buildArm, buildDoor, buildGrunt, buildPlate, CREWS, HELD, JOINTS, type GruntParts } from '../art/grunt'
import { buildGun, buildHands, type GunParts } from '../art/gun'
import { Kit } from '../art/kit'
import { buildLitter, buildRocks, buildStack, buildTrees } from '../art/nature'
import { buildPerson, buildThing, NECK } from '../art/things'
import { BossView } from './boss'
import { Assessor } from '../sim/boss'
import { buildSpace } from '../art/space'
import { ELEMENTS, RARITIES } from '../data/guns'
import { build as fit } from '../sim/loot'
import type { Thing } from '../sim/things'
import { buildShip, ENGINES } from '../art/ship'
import { Signs } from '../art/signs'

/** The only file that draws the 3D world. Swap this module to change renderer. */
const CHUNKS = 8
/** What everything built or grown is made of. */
const stuff = inked()

/** Many copies of a few shapes. Only those near the eye are drawn, and only the nearest get an outline. */
class Flock {
  readonly mesh: THREE.InstancedMesh
  private line: THREE.InstancedMesh
  constructor(geo: THREE.BufferGeometry, private most: number, shadow = true) {
    this.mesh = ink(new THREE.InstancedMesh(geo, stuff, most), shadow)
    this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0
    this.line = this.mesh.children[0] as THREE.InstancedMesh
  }
  /** `list` has the nearest first. */
  show(list: { m: THREE.Matrix4; d: number }[], lined: number) {
    const n = Math.min(this.most, list.length)
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, list[i].m)
    this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true
    let k = 0; while (k < n && list[k].d < lined) k++
    this.line.count = k; this.line.visible = k > 0
  }
}

class PlanetView {
  readonly root = new THREE.Group()
  private near = new THREE.Group()
  private chunks: { mesh: THREE.Mesh; dir: V3; wet: boolean }[] = []
  private far: THREE.Mesh
  private halo: THREE.Mesh
  private index: number
  constructor(readonly planet: Planet) {
    this.index = planet.def.biome
    this.root.position.copy(planet.center)
    const look = { sea: planet.def.radius + planet.def.sea, water: planet.def.colors.sea, rock: planet.def.colors.rock }, land = ground(look)
    const size = GRID / CHUNKS
    for (let f = 0; f < 6; f++) for (let cy = 0; cy < CHUNKS; cy++) for (let cx = 0; cx < CHUNKS; cx++) {
      const geo = this.patch([f], cx * size, cy * size, size, 1), dir = v3()
      planet.gridDir(f, (cx + 0.5) * size, (cy + 0.5) * size, dir)
      const mesh = new THREE.Mesh(geo, land)
      mesh.receiveShadow = true
      this.near.add(mesh); this.chunks.push({ mesh, dir, wet: this.wet(geo) })
    }
    this.far = new THREE.Mesh(this.patch([0, 1, 2, 3, 4, 5], 0, 0, GRID, 4), ground({ ...look, far: true }))
    this.halo = new THREE.Mesh(new THREE.SphereGeometry(planet.def.radius * 1.09, 48, 32), new THREE.MeshBasicMaterial({ color: planet.def.colors.sky, transparent: true, opacity: 0.22, side: THREE.BackSide, depthWrite: false, fog: false }))
    this.camps(); this.wilds()
    this.root.add(this.near, this.far, this.halo)
  }

  private wet(geo: THREE.BufferGeometry) { const p = geo.getAttribute('position'), a = v3(), sea = this.planet.def.radius + this.planet.def.sea + 0.05; for (let i = 0; i < p.count; i++) if (a.fromBufferAttribute(p, i).length() < sea) return true; return false }
  /** Is any water on screen? */
  seesWater(view: THREE.Frustum) { return this.near.visible && this.chunks.some((c) => c.wet && c.mesh.visible && view.intersectsObject(c.mesh)) }

  /** Part of the ground mesh. Uses the same vertices, and splits quads the same way, as Planet.ground(). */
  private patch(faces: number[], i0: number, j0: number, size: number, stride: number) {
    const { planet } = this, c = planet.def.colors, pos: number[] = [], col: number[] = [], idx: number[] = []
    const p = v3(), n = v3(), color = new THREE.Color(), mix = new THREE.Color()
    for (const f of faces) {
      const base = pos.length / 3, w = size / stride + 1
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
        planet.vertex(f, i0 + i * stride, j0 + j * stride, p)
        pos.push(p.x, p.y, p.z)
        const h = p.length() - planet.def.radius, up = p.clone().normalize()
        planet.ground(up, n)
        const k = (h - planet.def.sea) / (planet.def.bumps * 1.5)
        if (h <= planet.def.sea + 0.05) color.set(c.low)
        else { color.set(c.low).lerp(mix.set(c.mid), smooth(0.1, 0.45, k)).lerp(mix.set(c.high), smooth(0.6, 0.95, k)).lerp(mix.set(c.rock), smooth(0.9, 0.78, n.dot(up)) || (n.dot(up) < 0.78 ? 1 : 0)) }
        const g = 0.95 + 0.1 * Math.abs(Math.sin((i0 + i) * 12.98 + (j0 + j) * 78.23 + f))
        col.push(color.r * g, color.g * g, color.b * g)
      }
      for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) {
        const a = base + j * w + i
        idx.push(a, a + 1, a + w + 1, a, a + w + 1, a + w)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere()
    return geo
  }

  /** Every place people built is one mesh, plus one for its signs. */
  private camps() {
    const { planet } = this
    for (const site of planet.sites) {
      const mid = site.dir.clone().multiplyScalar(site.height + planet.def.radius), k = new Kit(planet.def.seed + site.id), signs = new Signs()
      for (const p of planet.props) if (built(p.kind) && p.pos.distanceTo(mid) < site.radius + 12) {
        const m = new THREE.Matrix4().compose(p.pos.clone().sub(mid), p.quat, v3(1, 1, 1))
        k.frame(m, () => build(k, p, signs.frame(m)))
      }
      const mesh = ink(new THREE.Mesh(k.done(), stuff)); mesh.add(signs.done()); mesh.position.copy(mid)
      this.near.add(mesh)
    }
  }

  private wild: { flock: Flock; all: { m: THREE.Matrix4; at: V3; d: number }[] }[] = []
  private litter: Flock[] = []
  private seen = v3(1e9, 0, 0); private trod = v3(1e9, 0, 0)
  /** Rocks, trees and stacks where the planet put them. */
  private wilds() {
    const { planet, index } = this, c = planet.def.colors, rocks = buildRocks(c, index), trees = buildTrees(c, index), stack = buildStack(c, index)
    const add = (geo: THREE.BufferGeometry, list: Prop[], place: (p: Prop) => [V3, V3]) => {
      const all = list.map((p) => { const [at, size] = place(p); return { m: new THREE.Matrix4().compose(at, p.quat, size), at, d: 0 } }), flock = new Flock(geo, Math.max(1, all.length))
      this.wild.push({ flock, all }); this.near.add(flock.mesh)
    }
    const some = (kind: Prop['kind'], n: number, i: number) => planet.props.filter((p) => p.kind === kind && Math.floor(p.tint * 997) % n === i)
    rocks.forEach((g, i) => add(g, some('rock', rocks.length, i), (p) => [p.pos, v3(p.half.x, p.half.x, p.half.x)]))
    trees.forEach((g, i) => add(g, some('tree', trees.length, i), (p) => { const h = p.half.y * 2; return [p.pos.clone().addScaledVector(v3(0, 1, 0).applyQuaternion(p.quat), -p.half.y + 0.2), v3(h * 1.05, h, h * 1.05)] }))
    add(stack, some('stack', 1, 0), (p) => [p.pos, p.half])
    this.litter = buildLitter(c, index).map((g) => new Flock(g, 260, false))
    this.near.add(...this.litter.map((l) => l.mesh))
  }

  /** How thick the small plants grow, 0 to 1. */
  lush = 1
  private grow(l: V3) {
    const { planet } = this, R = planet.def.radius, up = l.clone().normalize(), lists: { m: THREE.Matrix4; d: number }[][] = this.litter.map(() => []), dir = v3(), n = v3(), q = new THREE.Quaternion(), spin = new THREE.Quaternion()
    for (let f = 0; f < 6; f++) {
      const c = planet.cell(f, up); if (!c) continue
      for (let j = Math.max(0, c[1] - 10); j < Math.min(GRID, c[1] + 11); j++) for (let i = Math.max(0, c[0] - 10); i < Math.min(GRID, c[0] + 11); i++) {
        const r = makeRng(f * 1e6 + j * 1000 + i + this.index * 7e6), thick = 0.5 + 0.5 * Math.sin(i * 0.31 + f) * Math.cos(j * 0.27 - f) // clumps
        for (let k = 0; k < 4; k++) {
          const x = r(), y = r(), roll = r(), size = 0.5 + r() * 0.55, yaw = r() * 6.28
          if (roll > (0.12 + thick * 0.5) * this.lush) continue
          planet.gridDir(f, i, j, dir); planet.gridDir(f, i + 1, j, n); const a = v3().subVectors(n, dir); planet.gridDir(f, i, j + 1, n); const b = n.sub(dir)
          dir.addScaledVector(a, x).addScaledVector(b, y).normalize()
          const h = planet.ground(dir, n), at = dir.clone().multiplyScalar(h), d = at.distanceTo(l)
          if (d > 44 || h < R + planet.def.sea + 0.4) continue
          const site = planet.sites.find((s) => s.dir.distanceTo(dir) * R < s.radius * 0.9), pick = roll * 97 % 1
          if (site && (site.kind !== 'camp' || pick > 0.75 || planet.props.some((p) => p.pos.distanceTo(at) < p.half.x + 1.6))) continue
          q.setFromUnitVectors(Y, n).multiply(spin.setFromAxisAngle(Y, yaw))
          const s = size * smooth(44, 32, d)
          lists[pick < 0.62 ? 0 : pick < 0.86 ? 1 : 2].push({ m: new THREE.Matrix4().compose(at, q, v3(s, s, s)), d })
        }
      }
    }
    lists.forEach((list, i) => this.litter[i].show(list.sort((a, b) => a.d - b.d), 16))
  }

  /** Free everything that was made for this planet alone. */
  dispose() { this.root.removeFromParent(); this.root.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) { o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose() } }) }

  update(cam: V3) {
    const l = v3().subVectors(cam, this.root.position), r = l.length(), close = r < this.planet.def.radius + 900
    this.near.visible = close; this.far.visible = !close
    this.halo.visible = r > this.planet.def.radius + 260
    if (!close) return
    // Hide ground beyond the horizon.
    const R = this.planet.def.radius, edge = Math.acos(clamp((R - 30) / r, -1, 1)) + 0.55
    l.divideScalar(r)
    const cos = Math.cos(Math.min(Math.PI, edge))
    for (const c of this.chunks) c.mesh.visible = c.dir.dot(l) > cos
    l.multiplyScalar(r)
    if (l.distanceTo(this.seen) > 10) {
      this.seen.copy(l)
      const reach = 230 + Math.max(0, r - R) * 3
      for (const { flock, all } of this.wild) { for (const o of all) o.d = o.at.distanceTo(l); flock.show(all.filter((o) => o.d < reach).sort((a, b) => a.d - b.d), 110) }
    }
    const low = r - R < 70 && this.lush > 0
    for (const p of this.litter) p.mesh.visible = low && p.mesh.count > 0
    if (low && l.distanceTo(this.trod) > 4) { this.trod.copy(l); this.grow(l) }
  }
}

/** Which body each kind of enemy has. The outline says what it does. */
const SORT: Partial<Record<FoeId, number>> = { doorman: 0, rusher: 1, longshot: 2 }
/** Shapes that are built the first time they are needed. */
const shelf = new Map<string, THREE.BufferGeometry>()
const shape = (k: string, make: () => THREE.BufferGeometry) => { if (!shelf.has(k)) shelf.set(k, make()); return shelf.get(k)! }
const arm = (sort: number, crew: number) => shape(`arm-${sort}-${crew}`, () => buildArm(sort, CREWS[crew % CREWS.length]))
const door = (crew: number) => shape(`door-${crew}`, () => buildDoor(CREWS[crew % CREWS.length])), plate = (crew: number) => shape(`plate-${crew}`, () => buildPlate(CREWS[crew % CREWS.length]))
const STOLEN: Partial<Record<GunId, number>> = { carbine: 0, scatter: 1, rail: 2 }
/** One thing standing in the world. */
class ThingView {
  readonly root = new THREE.Group()
  private mesh: THREE.Object3D; private head: THREE.Mesh | null = null
  private state: string
  constructor(readonly t: Thing, private center: V3) {
    this.state = this.key; this.mesh = this.make(); this.root.add(this.mesh)
    this.root.position.copy(t.pos).add(center); this.root.quaternion.copy(frame(t.up, t.facing))
  }
  private get key() { return `${this.t.look}|${this.t.spent}` }
  private make(): THREE.Object3D {
    const { t } = this
    if (t.look === 'memory') return new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), new THREE.MeshBasicMaterial({ color: 0x9fd8ff }))
    if (t.gun) { // lies on its side in the light of its own importance
      const g = new THREE.Group(), p = buildGun(fit(t.gun).look!), tilt = new THREE.Group(), c = RARITIES[t.gun.rarity].color, high = 0.9 + t.gun.rarity * 0.9
      for (const [geo, at] of [[p.frame, [0, 0, 0]], [p.slide, p.slideAt], [p.mag, p.magAt]] as const) { const m = ink(new THREE.Mesh(geo, stuff)); m.position.set(at[0], at[1], at[2]); tilt.add(m) }
      tilt.scale.setScalar(p.long ? 1.7 : 2.4); tilt.rotation.z = 0.5; tilt.position.y = 0.55; tilt.position.z = p.long ? 0.3 : 0.1
      const beam = new THREE.Mesh(BEAM, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.scale.set(0.05 + t.gun.rarity * 0.015, high, 0.05 + t.gun.rarity * 0.015); beam.position.y = high / 2
      g.add(tilt, beam); return g
    }
    if (t.look.startsWith('person:')) {
      const who = t.look.slice(7), p = PEOPLE.get(who) ?? buildPerson(who); PEOPLE.set(who, p)
      const g = new THREE.Group(); this.head = ink(new THREE.Mesh(p.head, stuff)); this.head.position.y = NECK[who]; g.add(ink(new THREE.Mesh(p.body, stuff)), this.head)
      return g
    }
    return ink(new THREE.Mesh(shape('thing-' + this.key, () => buildThing(t.look, !t.spent)), stuff))
  }
  update(eye: V3, time: number, dust: (at: V3, up: V3) => void, fire: (at: V3) => void) {
    const { t } = this
    this.root.visible = !t.gone && t.look !== 'nothing'
    if (this.state !== this.key) { this.state = this.key; this.root.remove(this.mesh); this.mesh = this.make(); this.root.add(this.mesh) }
    if (t.gun) this.mesh.children[0].rotation.y = time * 0.9
    if (t.look === 'floater') { this.mesh.position.y = 1.6 + ((t.pos.x * 3) % 1) + Math.sin(time * 0.5 + t.pos.z) * 0.7; this.mesh.rotation.set(time * 0.13, time * 0.2 + t.pos.x, 0.3) }
    if (t.look === 'turret') this.root.quaternion.copy(frame(t.up, t.facing))
    if (t.look === 'drill') { this.mesh.position.set(0, 0, 0); if (!t.verb) this.mesh.position.x = Math.sin(time * 60) * 0.02 }
    if (t.look === 'panel' && !t.spent) fire(this.root.position.clone().addScaledVector(t.up, 1.35))
    if (t.look === 'memory') { this.mesh.position.y = 1.3 + Math.sin(time * 1.6) * 0.12; this.mesh.rotation.y = time; if (Math.random() < 0.4) dust(this.root.position.clone().addScaledVector(t.up, 0.6 + Math.random() * 1.4), t.up) }
    if (t.look.startsWith('person:') && !t.id.startsWith('crew-')) { this.root.position.lerp(t.pos.clone().add(this.center), 0.35); this.root.quaternion.slerp(frame(t.up, t.facing), 0.15); const v = typeof t.data === 'number' ? t.data : 0; this.mesh.position.y = v ? Math.abs(Math.sin(time * (v > 6 ? 11 : 6.5))) * (v > 6 ? 0.16 : 0.07) : 0; this.mesh.rotation.x = v > 6 ? -0.22 : 0 }
    if (this.head) { // people look at you, and shift their weight
      const to = this.root.worldToLocal(eye.clone()), d = Math.hypot(to.x, to.z), yaw = d < 14 ? clamp(Math.atan2(-to.x, -to.z), -1.15, 1.15) : Math.sin(time * 0.4) * 0.5
      this.head.rotation.y += (yaw - this.head.rotation.y) * 0.08; this.head.rotation.x = clamp((to.y - 1.6) / Math.max(1, d), -0.3, 0.4) * 0.6 + Math.sin(time * 1.1) * 0.02
      this.mesh.rotation.z = Math.sin(time * 0.8) * 0.012; this.mesh.scale.y = 1 + Math.sin(time * 2) * 0.003
    }
  }
}
const POOL = (() => { const s = new THREE.Shape(); for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2, r = 1 + Math.sin(a * 3 + 1) * 0.09 + Math.sin(a * 5) * 0.06; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r) } return new THREE.ShapeGeometry(s, 1).rotateX(-Math.PI / 2) })()
const BEAM = new THREE.CylinderGeometry(1, 1.5, 1, 10, 1, true)
const PEOPLE = new Map<string, ReturnType<typeof buildPerson>>()

const crowd = new Map<string, GruntParts>()
const partsOf = (sort: number, crew: number) => { const k = `${sort}-${crew}`; if (!crowd.has(k)) crowd.set(k, buildGrunt(sort, CREWS[crew % CREWS.length])); return crowd.get(k)! }
const THIGH = JOINTS.knee, SHIN = JOINTS.hip - JOINTS.knee

class GruntView implements FoeView {
  readonly root = new THREE.Group()
  private torso: THREE.Mesh; private head: THREE.Mesh
  private legs: { thigh: THREE.Mesh; shin: THREE.Mesh }[]
  private skin = inked({ uFill: { value: 1.8 } })
  private walk = Math.random() * 6
  private glow: THREE.Mesh
  private age = Math.random() * 9
  /** Set to 1 when it fires. */
  kick = 0
  private gun: THREE.Mesh; private door: THREE.Mesh | null = null; private plate: THREE.Mesh | null = null
  private swing = 0; private pop = 0
  constructor(kind: FoeId, crew: number) {
    const sort = SORT[kind]!
    const p = partsOf(sort, crew), part = (g: THREE.BufferGeometry) => ink(new THREE.Mesh(g, this.skin))
    this.torso = part(p.torso); this.head = part(p.head); this.head.position.y = JOINTS.neck; this.torso.add(this.head)
    this.glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.15), new THREE.MeshBasicMaterial({ color: 0xffa21f })); this.glow.position.set(0.076, 0.28, -0.78); this.torso.add(this.glow)
    this.legs = [-1, 1].map((x) => { const thigh = part(p.thigh), shin = part(p.shin); thigh.position.x = x * JOINTS.side; thigh.rotation.set(0, x * -0.3, x * 0.11, 'YXZ'); shin.position.y = -THIGH; thigh.add(shin); this.root.add(thigh); return { thigh, shin } })
    this.gun = part(arm(sort, crew)); this.gun.position.set(...HELD); this.gun.rotation.x = -0.03; this.torso.add(this.gun)
    if (kind === 'doorman') { this.door = part(door(crew)); this.root.add(this.door) }
    this.plate = part(plate(crew)); this.plate.position.set(0, 0.26, -0.165); this.torso.add(this.plate)
    this.root.add(this.torso)
  }
  update(g: Grunt, center: V3, pos: V3, dt: number) {
    this.root.visible = g.gone < 1.4 && g.arrive <= 0
    if (!this.root.visible) return
    this.root.position.copy(pos).add(center)
    const back = v3().copy(g.facing).negate(), x = v3().crossVectors(g.up, back)
    this.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, g.up, back))
    // Legs follow the way it really moves, also backwards and sideways.
    const speed = g.vel.length(), ahead = g.vel.dot(g.facing) < -0.3 ? -1 : 1, go = clamp(speed / 4.5, 0, 1), c = g.crouch
    this.walk += speed * dt * 1.75 * ahead; this.age += dt; this.kick *= Math.exp(-11 * dt)
    let hip = 0
    this.legs.forEach(({ thigh, shin }, i) => {
      const a = this.walk + i * Math.PI, up = Math.sin(a) * 0.62 * go + c * (i ? 0.95 : 1.5) + (i ? -0.1 : 0.3) * (1 - go) * (1 - c) + 0.05, bend = (Math.max(0, Math.cos(a)) * 1.15 + 0.12) * go + c * (i ? 2.35 : 1.9) + 0.14
      thigh.rotation.x = up; shin.rotation.x = -bend
      hip = Math.max(hip, THIGH * Math.cos(up) + SHIN * Math.cos(up - bend))
    })
    const breath = Math.sin(this.age * 2.2) * 0.012
    for (const l of this.legs) l.thigh.position.y = hip
    this.torso.position.y = hip + 0.02 + breath
    this.torso.rotation.set(-0.06 - go * 0.17 - c * 0.3 + g.flinch * 0.4 + this.kick * 0.13, -0.32 + Math.sin(this.walk) * 0.1 * go, Math.cos(this.walk) * 0.04 * go)
    this.head.rotation.set(0.04 + go * 0.13 + c * 0.25 - g.flinch * 0.3, 0.32 + Math.sin(this.age * 0.7) * 0.22 * (g.awake ? 0.25 : 1.6), Math.sin(this.age * 1.3) * 0.05)
    this.gun.visible = g.armed; this.plate!.visible = g.plate
    this.pop = Math.min(1, this.pop + dt * 4)
    if (this.door) {
      this.swing += ((g.open || !g.alive ? 1 : 0) - this.swing) * damp(16, dt); this.door.visible = g.door
      this.door.position.set(-0.12 - this.swing * 0.5, 0.94 - c * 0.12 + Math.sin(this.walk * 2) * 0.02 * go, -0.7 + this.swing * 0.35); this.door.rotation.set(g.flinch * 0.12, this.swing * 1.25, -0.03)
    }
    if (g.mood === 'scramble') { this.torso.rotation.z += Math.sin(this.age * 17) * 0.16; this.torso.rotation.x -= 0.22; this.head.rotation.y += Math.sin(this.age * 13) * 0.5 }
    this.glow.visible = g.alive && g.windup > 0
    this.glow.scale.setScalar(1.8 - g.windup * 2); this.glow.rotation.z = this.age * 9
    this.skin.userData.own.uFlash.value = g.flinch > 0.55 ? 0.9 : 0
    if (!g.alive) { // over backwards, limbs everywhere
      if (g.waits > 0 && g.waits < 1.3) this.torso.rotation.x += Math.sin(this.age * 40) * 0.12 // it is remembering itself
      const k = Math.min(1, g.gone * 3.2), fall = k * k
      this.root.rotateX(fall * 1.5); this.root.translateY(Math.sin(k * 3.1) * 0.35)
      this.torso.rotation.z = fall * 0.5; this.head.rotation.x = 0.7 * fall
      this.legs.forEach((l, i) => { l.thigh.rotation.x = fall * (i ? 1.1 : 0.4); l.shin.rotation.x = -fall * (i ? 1.4 : 0.5) })
      this.root.scale.setScalar(g.gone > 1 ? Math.max(0.01, 1 - (g.gone - 1) * 2.5) : 1)
    } else this.root.scale.setScalar(0.4 + 0.6 * smooth(0, 1, this.pop))
  }
}

function shipModel() {
  const g = new THREE.Group(), body = ink(new THREE.Mesh(buildShip(), stuff)), signs = new Signs()
  signs.put('ship', [0, 0.27, 3.075], 1.1).put('total', [0, -0.13, 3.15], 0.42)
  body.add(signs.done()); g.add(body)
  const flames = ENGINES.map(([x, y]) => { const f = new THREE.Mesh(new THREE.ConeGeometry(0.33, 1, 8), new THREE.MeshBasicMaterial({ color: 0x8fe9ff, fog: false })); f.rotation.x = Math.PI / 2; f.position.set(x, y, 4); g.add(f); return f })
  return { g, flames }
}

interface Bit { mesh: THREE.Mesh; vel: V3; life: number; full: number; grow: number }

export class View {
  readonly renderer: THREE.WebGLRenderer
  readonly camera = new THREE.PerspectiveCamera(80, 1, 0.08, 14000)
  shakeScale = 1
  /** Lower the resolution by itself when frames are slow. */
  adaptive = true
  baseFov = 80
  private scene = new THREE.Scene()
  private planets: PlanetView[]
  private grunts = new Map<Grunt, FoeView>()
  private ship = shipModel()
  private hemi = new THREE.HemisphereLight(0xffffff, 0x8a7d72, 0.25)
  private sun = new THREE.DirectionalLight(0xffe2b8, 3.4)
  private stars: THREE.Points
  private gun = new THREE.Group()
  private arms: Record<string, { g: THREE.Group; parts: GunParts | null; slide?: THREE.Mesh; mag?: THREE.Mesh }> = {}
  private left: THREE.Mesh
  /** What you took, in your other hand. */
  private off = new THREE.Group(); private offWhat: Loot | null = null
  private rope: THREE.Mesh; private claw: THREE.Mesh
  private lasers: THREE.Mesh[] = []
  private fling = new Map<Thrown, THREE.Mesh>()
  private tug: { from: V3; t: number; mesh: THREE.Mesh } | null = null
  private raise = 0; private lean = 0; private rush = 0
  private muzzle: THREE.Mesh
  private bits: Bit[] = []
  private bulletPool: THREE.Mesh[] = []
  private bulletMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a })
  private up = v3(0, 1, 0)
  private shake = 0; private kick = 0; private flash = 0; private dip = 0; private bob = 0; private blend = 1
  private from = { pos: v3(), quat: new THREE.Quaternion() }
  private scale = 1; private slow = 0; private quick = 0
  private sky: Sky; private time = 0
  private fog = new THREE.Fog(0, 100, 900)
  private post: Post
  private dust = new Particles()
  private smoke = 0; private trail = 0
  private mirror: Mirror
  private frustum = new THREE.Frustum()
  readonly fx: Fx = { ...PRESETS.high }
  readonly sunDir = v3(0.62, 0.5, 0.72).normalize()

  constructor(private game: Game, canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.planets = game.bodies.map((b) => new PlanetView(b.planet)); this.planets.forEach((p) => [0, 1, 2].forEach((k) => partsOf(k, p.planet.def.biome)))
    this.scene.fog = this.fog
    this.sun.castShadow = true
    const phone = matchMedia('(pointer: coarse)').matches
    Object.assign(this.sun.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: 60, far: 340 })
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05
    this.sky = new Sky(this.renderer, game.bodies.map((b) => b.planet), this.sunDir)
    this.scene.add(this.sky.mesh, ...this.planets.map((p) => p.root), this.hemi, this.sun, this.sun.target, this.ship.g, this.camera)

    const rng = makeRng('stars'), pts: number[] = []
    for (let i = 0; i < 1800; i++) { const d = v3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize().multiplyScalar(9000); pts.push(d.x, d.y, d.z) }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }))
    this.stars.frustumCulled = false
    this.scene.add(this.stars)

    const h = buildHands(), hold = (geo: THREE.BufferGeometry) => { const o = ink(new THREE.Mesh(geo, stuff), false); o.receiveShadow = true; this.gun.add(o); return o }
    hold(h.right); this.left = hold(h.left)
    const beam = (color: number) => { const m = new THREE.Mesh(BIT, new THREE.MeshBasicMaterial({ color })); m.visible = false; this.scene.add(m); return m }
    this.rope = beam(0xf7b92b); this.claw = beam(0x2a2a30); this.lasers = Array.from({ length: 5 }, () => beam(0xff2a1a))
    this.camera.add(this.off)
    this.muzzle = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshBasicMaterial({ color: 0xffe9a0, fog: false }))
    this.muzzle.scale.setScalar(0.5)
    this.gun.add(this.muzzle)
    this.camera.add(this.gun)
    this.scene.add(this.dust.points, this.dust.motes)
    // Your own gun is not in reflections.
    this.gun.traverse((o) => o.layers.set(1)); this.arm(this.lastArm); this.dust.motes.layers.set(1); this.camera.layers.enable(1)
    this.mirror = new Mirror(this.renderer, this.scene)
    this.post = new Post(this.renderer, this.scene, this.camera)
    this.phone = phone
    this.quality(0)
  }

  /** The model for a gun, ready in the hand. */
  /** A small fire: flames, sparks and dark smoke. */
  flame(at: V3, up: V3, size = 1) {
    if (Math.random() < 0.7) this.dust.add(at.clone().add(this.any(0.3 * size)), up.clone().multiplyScalar(1.6), { color: Math.random() < 0.5 ? 0xff9a2a : 0xffd24a, size: 0.34 * size, to: 0.05, life: 0.45, glow: 1, power: 1.5 })
    if (Math.random() < 0.25) this.dust.add(at.clone().add(this.any(0.2)).addScaledVector(up, 0.4), up.clone().multiplyScalar(1.9).add(this.any(0.3)), { color: 0x3a3230, size: 0.3 * size, to: 1.3 * size, life: 1.8 })
  }
  private lastArm: Held = issue('pistol')
  private arm(h: Held) {
    const sort = h.def.look ? undefined : STOLEN[h.id as GunId], key = sort === undefined ? JSON.stringify(h.def.look) : `stolen-${sort}-${this.game.phys.planet.def.biome}`
    if (!this.arms[key]) {
      const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, at: readonly number[]) => { const o = ink(new THREE.Mesh(geo, stuff), false); o.receiveShadow = true; o.position.set(at[0], at[1], at[2]); g.add(o); return o }
      if (sort !== undefined) { add(arm(sort, this.game.phys.planet.def.biome), [0, 0.065, -0.1]); this.arms[key] = { g, parts: null } } else {
        const parts = buildGun(h.def.look!); add(parts.frame, [0, 0, 0])
        this.arms[key] = { g, parts, slide: add(parts.slide, parts.slideAt), mag: add(parts.mag, parts.magAt) }
      }
      g.traverse((o) => o.layers.set(1)); this.gun.add(g)
    }
    for (const k in this.arms) this.arms[k].g.visible = k === key
    return this.arms[key]
  }
  private lootMesh(l: Loot, crew: number) {
    return ink(new THREE.Mesh(l.what === 'door' ? door(crew) : l.what === 'plate' ? plate(crew) : arm(STOLEN[l.gun!.id as GunId] ?? 0, crew), stuff))
  }
  /** Stretch a box between two points. */
  private span(m: THREE.Mesh, a: V3, b: V3, w: number) { m.visible = true; m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(w, w, a.distanceTo(b)); m.lookAt(b) }

  private phone = false; private level = 2; private auto = true
  /** Effects switched on or off by hand, over whatever the level says. */
  private own: Partial<Fx> = {}
  onFx = () => {}
  /** 0 picks a level by itself and steps down when frames are slow. 1 to 3 are low, medium and high. */
  quality(choice: number, own: Partial<Fx> = {}) {
    this.auto = choice === 0; this.own = own
    this.level = choice ? choice - 1 : this.phone ? 1 : 2
    this.setFx({ ...PRESETS[LEVELS[this.level]], ...own })
  }

  setOwn(own: Partial<Fx>) { this.own = own; this.setFx({ ...PRESETS[LEVELS[this.level]], ...own }) }

  setFx(change: Partial<Fx>) {
    const fx = Object.assign(this.fx, change)
    surf.uNoise.value = fx.noise; surf.uNormal.value = fx.normals; surf.uRough.value = fx.rough; surf.uThin.value = fx.sss; surf.uToon.value = fx.toon; outline.visible = fx.ink > 0
    for (const p of this.planets) p.lush = [0.35, 0.7, 1][fx.particles]
    this.sky.clouds = fx.sky
    // Softness is measured in shadow pixels, so a finer map needs a wider blur for the same soft edge.
    const map = [1024, 1536, 2560][fx.shadows], shadow = this.sun.shadow
    shadow.radius = [1, 2, 3.6][fx.shadows]
    if (shadow.mapSize.x !== map) { shadow.mapSize.setScalar(map); shadow.map?.dispose(); shadow.map = null }
    this.dust.density = fx.particles / 2
    this.mirror.part = [0, 0.3, 0.5][fx.mirror]; this.mirror.resize()
    this.post.set(fx)
    this.onFx()
  }

  private bit(at: V3, color: number, size: number, vel: V3, life: number, grow = 0, geo: THREE.BufferGeometry = BIT) {
    if (this.bits.length > 260) return null
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: grow !== 0 }))
    mesh.position.copy(at); mesh.scale.setScalar(size); this.scene.add(mesh)
    const b = { mesh, vel, life, full: life, grow }
    this.bits.push(b)
    return b
  }
  private any = (speed: number) => v3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random()))
  /** Glowing sparks, with solid scraps among them when `scraps` is set. */
  private burst(at: V3, color: number, n: number, speed: number, size: number, scraps = 0) {
    for (let i = 0; i < n; i++) this.dust.add(at, this.any(speed * 1.4), { color, size: size * (1.2 + Math.random() * 1.6), life: 0.3 + Math.random() * 0.4, glow: 1, power: 3, fall: 12 }, this.up)
    for (let i = 0; i < scraps; i++) this.bit(at, color, size * (0.5 + Math.random()), this.any(speed), 0.3 + Math.random() * 0.35)
  }
  /** Soft clouds of whatever the ground is made of. */
  private cloud(at: V3, n: number, speed: number, size: number, color: number = this.game.phys.planet.def.colors.low, life = 0.9, alpha = 0.5) {
    for (let i = 0; i < n; i++) { const d = this.any(speed); this.dust.add(at, d.addScaledVector(this.up, Math.max(0, -d.dot(this.up)) + speed * 0.25), { color, size: size * (0.5 + Math.random() * 0.5), to: size * (2 + Math.random() * 1.5), life: life * (0.6 + Math.random() * 0.7), alpha }) }
  }

  private feet = () => this.game.player.pos.clone().add(this.game.center).addScaledVector(this.up, 0.15)

  react(e: GameEvent) {
    switch (e.type) {
      case 'shot': {
        const gun = this.game.player.gun
        if (e.first) { this.kick = Math.min(1.8, 0.75 + gun.shake * 1.7); this.flash = 0.045; this.shake += gun.shake }
        const from = e.bounced ? e.from.clone() : this.muzzle.getWorldPosition(v3()), d = v3().subVectors(e.to, from), len = d.length()
        const t = this.bit(from.clone().addScaledVector(d, 0.5), e.element ? ELEMENTS[e.element].color : 0xfff0b8, 1, v3(), 0.06)
        const w = gun.through ? 0.09 : gun.pellets > 1 ? 0.014 : 0.025
        if (t) { t.mesh.scale.set(w, w, len); t.mesh.lookAt(e.to); if (gun.through) t.life = t.full = 0.16 }
        if (e.solid) { this.burst(e.to, 0xffc070, 5, 5, 0.05, 3); this.cloud(e.to, 4, 2, 0.3, 0xcdb89a, 0.7) }
        if (!e.first) break
        this.dust.add(from, d.multiplyScalar(2 / len), { color: 0xffb040, size: 0.5, to: 0.15, life: 0.07, glow: 1, power: 2.5 })
        this.cloud(from, 1, 0.5, 0.1, 0xd8d4cc, 0.5, 0.18)
        break
      }
      case 'hit': this.shake += e.kill ? 0.5 : e.crit ? 0.32 : 0.14; this.burst(e.at, e.crit ? 0xffe14a : 0xff5a3c, e.kill ? 22 : e.crit ? 11 : 6, e.kill ? 9 : 6, e.kill ? 0.13 : 0.08, e.kill ? 9 : 2); if (e.weak) this.burst(e.at, 0xcfd8dc, 5, 6, 0.06, 2); if (e.kill) this.cloud(e.at, 8, 3, 0.7, 0x8a3b30, 0.8, 0.45); break
      case 'blocked': this.burst(e.at, 0xfff0b0, 7, 8, 0.05); this.shake += 0.08; break
      case 'moved': {
        const p = this.game.player, at = this.feet(), back = p.vel.clone().normalize().negate()
        if (e.how === 'jump2') { this.cloud(at, 7, 2.5, 0.3, 0xf2ead8, 0.5, 0.6); this.dip = -0.4 }
        if (e.how === 'dash') { this.rush = 1; this.shake += 0.25; for (let i = 0; i < 14; i++) this.dust.add(at.clone().addScaledVector(this.up, 0.2 + Math.random() * 1.3).add(this.any(0.4)), back.clone().multiplyScalar(-6), { color: 0xfff3d0, size: 0.16, to: 0.02, life: 0.28, glow: 1, power: 1.4 }) }
        if (e.how === 'slide') { this.rush = 0.6; this.cloud(at, 8, 3, 0.4) }
        if (e.how === 'hook') { this.rush = 0.8; this.shake += 0.2; this.burst(p.hook!.clone().add(this.game.center), 0xffe9a0, 9, 6, 0.06, 3) }
        break
      }
      case 'grab': { const crew = this.game.phys.planet.def.biome, l = this.game.player.loot!, mesh = this.lootMesh(l, crew); this.scene.add(mesh); if (this.tug) this.scene.remove(this.tug.mesh); this.tug = { from: e.at.clone(), t: 0, mesh }; this.shake += 0.6; this.burst(e.at, 0xffd23a, 14, 8, 0.09, 6); break }
      case 'boom': {
        const c = e.element ? ELEMENTS[e.element].color : 0xffa030, n = Math.min(1, e.size / 3.5), near = 1 / (1 + e.at.distanceTo(this.camera.position) * 0.06)
        this.shake += 1.1 * n * near; this.burst(e.at, c, Math.round(8 + 26 * n), 5 + 9 * n, 0.06 + 0.08 * n, Math.round(12 * n)); this.cloud(e.at, Math.round(4 + 8 * n), 2 + 3 * n, 0.4 + 0.7 * n, 0x4a403c, 1, 0.55)
        for (let i = 0; i < 3 + 8 * n; i++) this.dust.add(e.at.clone().add(this.any(0.3 * e.size)), this.any(1.5), { color: i % 2 ? c : 0xfff0c0, size: 0.6 + e.size * 0.45, to: 0.1, life: 0.16 + Math.random() * 0.16, glow: 1, power: 2.4 })
        break
      }
      case 'meteor': { const off = this.any(6); for (let i = 0; i < 40; i++) { const k = i / 40; this.dust.add(e.at.clone().addScaledVector(this.up, 34 * k + 6).addScaledVector(off, k), v3().copy(this.up).multiplyScalar(-(34 * k + 6) / 0.7).addScaledVector(off, -k / 0.7), { color: 0xff8a2a, size: 1.1 - k * 0.7, to: 0.3, life: 0.7, glow: 1, power: 2 }) } break }
      case 'maul': this.shake += Math.min(1, e.size / 5) / (1 + e.at.distanceTo(this.camera.position) * 0.05); if (e.size > 3) { this.cloud(e.at, 14, 6, 1.1, undefined, 1.2, 0.7); this.burst(e.at, this.game.phys.planet.def.colors.rock, 10, 8, 0.12, 14) } break
      case 'zap': this.shake += 0.12 / (1 + e.at.distanceTo(this.camera.position) * 0.05); break
      case 'skyHit': this.burst(e.at, 0xffc060, 8, 14, 0.5, 0); break
      case 'hull': this.shake += 0.5; break
      case 'charged': this.dust.add(this.muzzle.getWorldPosition(v3()), v3(), { color: 0xffd23a, size: 0.35, to: 0.7, life: 0.16, glow: 1, power: 2.5 }); break
      case 'cash': for (let i = 0; i < Math.min(7, 2 + e.n / 6); i++) { const b = this.bit(e.at, 0xf0b838, 0.055, this.any(2.4).addScaledVector(this.up, 3), 0.6); if (b) b.mesh.scale.set(0.07, 0.07, 0.018) } break
      case 'drop': this.burst(e.at.clone().addScaledVector(this.up, 0.6), RARITIES[e.rarity].color, 8 + e.rarity * 10, 4 + e.rarity * 2, 0.07); if (e.rarity === 4) this.shake += 0.6; break
      case 'throw': this.kick = 1.3; this.shake += 0.25; break
      case 'slam': this.shake += 1; this.burst(e.at, 0xffb040, 26, 11, 0.12, 12); this.cloud(e.at, 9, 4, 0.8); break
      case 'down': this.shake += 1.3; break
      case 'up': this.rush = 1; this.shake += 0.6; break
      case 'arrive': for (let i = 0; i < 34; i++) this.dust.add(e.at.clone().addScaledVector(this.up, Math.random() * 14), v3().copy(this.up).multiplyScalar(-9 - Math.random() * 6), { color: 0xff8a3a, size: 0.5, to: 0.1, life: 0.5 + Math.random() * 0.4, glow: 1, power: 1.6 }); this.cloud(e.at, 6, 3, 0.6, undefined, 1.1); break
      case 'enemyShot': { if (!e.first) break; let who: FoeView | null = null, near = 9; for (const v of this.grunts.values()) { const d = v.root.position.distanceTo(e.at); if (d < near) { near = d; who = v } } if (who) who.kick = 1 } this.dust.add(e.at, v3(), { color: 0xffa030, size: e.kind === 'longshot' && e.armed ? 2.6 : 1.3, to: 0.4, life: 0.12, glow: 1, power: 3 }); break
      case 'spark': this.burst(e.at, 0xff9a3a, 6, 5, 0.06); this.cloud(e.at, 2, 1.5, 0.25, 0xcdb89a, 0.6); break
      case 'hurt': this.shake += e.shield ? 0.35 : 0.65; break
      case 'land': this.dip = Math.min(1, e.speed / 14); this.cloud(this.feet(), Math.min(10, 2 + e.speed * 0.6), 2.2, 0.35); break
      case 'step': if (this.game.player.vel.length() > 7) this.cloud(this.feet(), 2, 0.8, 0.22, undefined, 0.8, 0.35); break
      case 'bump': this.shake += 1; break
      case 'used': this.burst(e.at, 0xffe9a0, 8, 3, 0.05); break
      case 'touchdown': case 'takeoff': {
        this.shake += 0.35
        const low = this.game.ship.pos.clone().addScaledVector(this.up, -1.2)
        for (let i = 0; i < 34; i++) { const o = this.any(1).cross(this.up).normalize(); this.dust.add(low.clone().addScaledVector(o, 1.5), o.multiplyScalar(7 + Math.random() * 9), { color: this.game.phys.planet.def.colors.low, size: 1, to: 4 + Math.random() * 3, life: 1.2 + Math.random(), alpha: 0.55, fall: -0.6 }, this.up) }
        break
      }
      case 'board': case 'exit': case 'respawn': this.from.pos.copy(this.camera.position); this.from.quat.copy(this.camera.quaternion); this.blend = e.type === 'respawn' ? 1 : 0; break
    }
  }

  private mote = new THREE.Color()
  /** Smoke from the huts and light from the engines. */
  private scenery(burn: number, dt: number, alt: number) {
    const g = this.game, { planet } = g.phys
    this.smoke += dt * this.fx.particles
    if (this.smoke > 0.32) {
      this.smoke = 0
      if (alt < 300) for (const p of planet.props) if (p.kind === 'hut' && p.pos.distanceToSquared(v3().subVectors(this.camera.position, g.center)) < 250 ** 2) {
        const up = p.pos.clone().normalize(), top = v3(p.half.x * 0.5, p.half.y + 0.4, 0).applyQuaternion(p.quat).add(p.pos).add(g.center)
        this.dust.add(top, up.clone().multiplyScalar(2.6).add(this.any(0.4)), { color: 0x9a938c, size: 0.6, to: 4.5, life: 5 + Math.random() * 2, alpha: 0.42, fall: -0.5 }, up)
      }
    }
    this.trail += dt
    if (burn > 0 && this.trail > 1 / 60) {
      this.trail = 0
      for (const f of this.ship.flames) this.dust.add(f.getWorldPosition(v3()), v3().copy(g.ship.vel).multiplyScalar(0.55).add(this.any(1.2)), { color: 0x59c8ff, size: 1.3, to: 0.2, life: 0.35, glow: 1, power: 1.2, alpha: 0.6 })
      if (alt < 14) this.cloud(this.ship.g.position.clone().addScaledVector(this.up, -Math.max(0.5, alt - 1)), 1, 7, 1.2, undefined, 1.2, 0.4)
    }
  }

  private stand = new Map<Thing, ThingView>()
  /** Draw whatever planets are printed now. */
  sync() {
    this.game.bodies.forEach((b, i) => {
      const old = this.planets[i]
      if (old.planet === b.planet) return
      old.dispose(); this.sky.swap(old.planet, b.planet)
      const p = (this.planets[i] = new PlanetView(b.planet)); p.lush = [0.35, 0.7, 1][this.fx.particles]; this.scene.add(p.root)
    })
  }

  /** pos/quat: the camera, already interpolated between ticks. a: how far we are into the next tick. */
  draw(pos: V3, quat: THREE.Quaternion, at: { ship: V3; shipQ: THREE.Quaternion; grunt: (g: Grunt) => V3; bullet: (i: number) => V3 }, dt: number, moving: number) {
    const g = this.game, cam = this.camera
    this.sync()
    this.shake = Math.min(1.4, this.shake) * Math.exp(-9 * dt)
    this.kick *= Math.exp(-14 * dt); this.dip *= Math.exp(-7 * dt)
    cam.position.copy(pos); cam.quaternion.copy(quat)
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 0.55)
      const k = smooth(0, 1, this.blend)
      cam.position.lerpVectors(this.from.pos, pos, k); cam.quaternion.slerpQuaternions(this.from.quat, quat, k)
    }
    const me = g.player, foot = !g.aboard
    this.rush *= Math.exp(-5 * dt); this.lean += ((foot && me.down > 0 ? 0.24 : foot && me.sliding ? -0.055 : 0) - this.lean) * damp(9, dt)
    cam.rotateZ(this.lean)
    const s = this.shake * this.shakeScale * 0.022
    cam.rotateX((Math.random() - 0.5) * s); cam.rotateY((Math.random() - 0.5) * s); cam.rotateZ((Math.random() - 0.5) * s * 1.6)
    const boost = g.aboard ? smooth(80, SHIP.cruiseHigh * SHIP.boost, g.ship.vel.length()) * 22 : 0
    // Tall screens need a taller view, or you would be looking through a slot.
    const tall = (2 * Math.atan(Math.tan(0.5) / cam.aspect) * 180) / Math.PI
    const fov = Math.min(112, Math.max(this.baseFov, Math.min(98, tall)) + boost * (cam.aspect < 1 ? 0.6 : 1) + (foot ? this.rush * 9 + (me.hook ? 6 : 0) + (me.sliding ? 4 : 0) : 0))
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = lerp(cam.fov, fov, damp(foot ? 14 : 6, dt)); cam.updateProjectionMatrix() }
    const near = g.aboard && this.blend >= 1 ? 0.8 : 0.08
    if (cam.near !== near) { cam.near = near; cam.updateProjectionMatrix() }

    // Sky, fog and light follow where you are.
    const local = v3().subVectors(cam.position, g.center), alt = local.length() - g.phys.planet.def.radius, up = local.normalize()
    this.up.copy(up)
    // On foot the sun never sinks below about 20 degrees for whoever is looking, so there is no dark half to stumble round.
    const sd = v3().copy(this.sunDir), low = smooth(620, 60, alt)
    if (sd.dot(up) < 0.35 && low > 0) sd.addScaledVector(up, (0.35 - sd.dot(up)) * low).normalize()
    this.time += dt
    const out = this.sky.update(this.scene, g.phys.planet, v3().subVectors(cam.position, g.center), up, sd, alt, this.time, g.rules.dark * (1 - smooth(200, 700, alt)), g.edge ? 0.86 : 0)
    { const k = g.rules.dark; this.sun.intensity = 3.4 * (1 - k * 0.86); this.sun.color.set(0xffe2b8).lerp(MOON, k); this.hemi.intensity = 0.25 + k * 0.12 + out * 0.9 }
    this.fog.color.copy(this.sky.haze)
    this.fog.near = lerp(110, 4000, out); this.fog.far = lerp(620, 14000, out)
    this.stars.position.copy(cam.position); (this.stars.material as THREE.PointsMaterial).opacity = Math.max(out, g.rules.dark) * 0.95
    this.hemi.position.copy(up); this.hemi.color.set(g.phys.planet.def.colors.sky).lerp(WHITE, 0.55)
    const mid = g.aboard ? at.ship : cam.position
    // Look mostly ahead, and move the shadow picture in whole pixels, or its edges would crawl as you walk.
    const ahead = v3(0, 0, -1).applyQuaternion(cam.quaternion), aim = v3().copy(mid).addScaledVector(ahead.addScaledVector(up, -ahead.dot(up)), REACH * 0.6)
    const sx = v3().crossVectors(this.sun.up, sd).normalize(), sy = v3().crossVectors(sd, sx), px = (2 * REACH) / this.sun.shadow.mapSize.x
    const u = aim.dot(sx), v = aim.dot(sy)
    aim.addScaledVector(sx, Math.round(u / px) * px - u).addScaledVector(sy, Math.round(v / px) * px - v)
    this.sun.target.position.copy(aim); this.sun.position.copy(aim).addScaledVector(sd, 200)
    this.sun.castShadow = alt < 220
    for (const p of this.planets) p.update(cam.position)

    this.ship.g.position.copy(at.ship); this.ship.g.quaternion.copy(at.shipQ); this.ship.g.rotateZ(g.ship.bank)
    const burn = g.ship.state === 'parked' ? 0 : 0.6 + g.ship.speed / 70
    for (const f of this.ship.flames) { f.visible = burn > 0; f.scale.set(1, Math.min(6, burn) * (0.85 + Math.random() * 0.3), 1); f.position.z = 3.25 + f.scale.y / 2 }

    this.scenery(burn, dt, alt)
    for (const [t, v] of this.stand) if (!g.things.includes(t)) { this.scene.remove(v.root); this.stand.delete(t) }
    for (const t of g.things) {
      let v = this.stand.get(t)
      if (!v) { v = new ThingView(t, g.bodies[t.body].planet.center); this.stand.set(t, v); this.scene.add(v.root) }
      if (t.body === g.body) v.update(cam.position, this.time, (at, u) => this.dust.add(at, this.any(0.2), { color: 0x9fd8ff, size: 0.12, to: 0.02, life: 1.4, glow: 1, power: 1.4, fall: -0.4 }, u), (at) => this.flame(at, t.up))
    }
    const crew = g.phys.planet.def.biome, live = new Set(g.grunts[g.body])
    for (const [k, v] of this.grunts) if (!live.has(k)) { this.scene.remove(v.root); this.grunts.delete(k) }
    for (const e of live) {
      let v = this.grunts.get(e)
      if (!v) { v = e instanceof Assessor ? new BossView() : SORT[e.kind] === undefined ? new OtherView(e.kind, crew) : new GruntView(e.kind, crew); this.grunts.set(e, v); this.scene.add(v.root) }
      v.update(e, g.center, at.grunt(e), dt)
    }
    g.bullets.forEach((b, i) => {
      const m = (this.bulletPool[i] ??= (() => { const m = new THREE.Mesh(BIT, this.bulletMat); this.scene.add(m); return m })())
      const long = b.kind === 'longshot' && b.damage > 20; m.visible = true; m.position.copy(at.bullet(i)).add(g.center); m.scale.set(long ? 0.09 : 0.13, long ? 0.09 : 0.13, long ? 5 : b.kind === 'rusher' ? 0.35 : 0.75); m.lookAt(v3().copy(m.position).add(b.vel))
      if (dt > 0) this.dust.add(m.position, v3(), { color: 0xff7a1a, size: 0.5, to: 0.1, life: 0.13, glow: 1, power: 1.6 })
    })
    for (let i = g.bullets.length; i < this.bulletPool.length; i++) this.bulletPool[i].visible = false

    this.bits = this.bits.filter((b) => {
      b.life -= dt
      if (b.life <= 0) { this.scene.remove(b.mesh); (b.mesh.material as THREE.Material).dispose(); return false }
      b.mesh.position.addScaledVector(b.vel, dt)
      if (b.grow) { b.mesh.scale.addScalar(b.grow * dt); (b.mesh.material as THREE.MeshBasicMaterial).opacity = (b.life / b.full) * 0.6 } else if (b.vel.lengthSq()) { b.vel.addScaledVector(up, -14 * dt); b.mesh.scale.multiplyScalar(1 - dt * 2) }
      return true
    })

    this.warnings(g, up); this.flung(g, dt); this.flying(g, dt); this.omens(g, dt); this.laws(g, dt, up); this.heavens(g, dt)

    // The gun in your hand.
    const p = g.player, held = p.empty ? this.lastArm : p.held, d = held.def, a = this.arm(held), long = !a.parts || a.parts.long, loot = p.loot && !p.stolen ? p.loot : null
    this.gun.visible = !g.aboard && !p.dead && !p.empty && this.blend > 0.6
    this.bob += moving * dt * (p.sliding ? 0 : 1.05); this.raise += ((p.raising > 0 ? 1 : 0) - this.raise) * damp(18, dt)
    const r = p.reloading > 0 ? Math.sin((1 - p.reloading / d.reload) * Math.PI) : 0, sway = p.grounded && !p.sliding ? clamp(moving / 10, 0, 1) : 0.1, k = Math.min(1.8, this.kick)
    this.gun.position.set((long ? 0.12 : 0.135) * clamp(cam.aspect, 0.6, 1) + Math.sin(this.bob) * 0.009 * sway, (long ? -0.15 : -0.135) + Math.abs(Math.cos(this.bob)) * 0.01 * sway - r * 0.05 - this.dip * 0.045 - this.raise * 0.2, (long ? -0.33 : -0.37) + k * 0.055)
    if (long && cam.aspect < 1) { this.gun.position.x += 0.012; this.gun.position.y -= 0.035; this.gun.position.z -= 0.09 }
    if (!a.parts) this.gun.position.z -= 0.1
    this.gun.rotation.set(k * (long ? 0.12 : 0.26) + r * 0.45 - this.raise * 0.7, 0.04 + r * 0.3, r * -0.35 + (p.sliding ? 0.22 : 0))
    const swap = p.reloading > 0 ? smooth(0.1, 0.4, 1 - p.reloading / d.reload) * smooth(0.92, 0.62, 1 - p.reloading / d.reload) : 0
    if (a.parts) {
      const [sx, sy, sz] = a.parts.slideAt, [mx, my, mz] = a.parts.magAt, shot = d.look?.type === 'shotgun', cycle = shot ? Math.sin(clamp((1 / d.rate - Math.max(0, p.cooldown)) * d.rate * 1.6 - 0.35, 0, 1) * Math.PI) * 0.075 : k * 0.04
      a.slide!.position.set(sx, sy, sz + cycle)
      a.mag!.position.set(mx - swap * 0.02, my - swap * 0.17, mz + swap * 0.05)
      this.muzzle.position.set(...a.parts.muzzle)
    } else this.muzzle.position.set(0, 0.075, held.id === 'rail' ? -1 : -0.55)
    // The other hand steadies the gun, fetches the magazine, or holds what you took.
    const [lx, ly, lz] = a.parts?.left ?? [0.004, 0.02, -0.24]
    this.left.visible = !loot && !p.load
    this.left.position.set(lx - swap * 0.03, ly - swap * 0.19, lz + swap * 0.05); this.left.rotation.set(0, 0, swap * 0.25)
    if (p.load && !this.box) { this.box = ink(new THREE.Mesh(shape('thing-safe|true', () => buildThing('safe', true)), stuff), false); this.box.traverse((o) => o.layers.set(1)); this.box.scale.setScalar(0.42); cam.add(this.box) }
    if (this.box) { this.box.visible = !!p.load && !g.aboard; this.box.position.set(-0.4 * clamp(cam.aspect, 0.55, 1.2) + Math.sin(this.bob) * 0.02 * sway, -0.5 + Math.abs(Math.cos(this.bob)) * 0.03 * sway, -0.72); this.box.rotation.set(0.1, 0.5, 0.12) }
    if (loot !== this.offWhat) { this.offWhat = loot; this.off.clear(); if (loot) { const m = this.lootMesh(loot, g.phys.planet.def.biome); m.traverse((o) => o.layers.set(1)); this.off.add(m) } }
    this.off.visible = !!loot && this.gun.visible && !this.tug
    if (loot) {
      const x = clamp(cam.aspect, 0.5, 1.2), wob = Math.sin(this.bob) * 0.012 * sway, give = loot.spent ? 0.09 : 0, late = loot.left < 1.5 ? Math.sin(this.time * 30) * 0.01 : 0
      if (loot.what === 'door') { this.off.position.set(-0.47 * x + wob - give * 2, -0.36 - give, -0.72); this.off.rotation.set(0, 0.55 + give, 0.06 + late); this.off.scale.setScalar(0.62) }
      else if (loot.what === 'plate') { this.off.position.set(-0.26 * x + wob, -0.24, -0.5); this.off.rotation.set(-0.3, 0.5, 0.25 + late); this.off.scale.setScalar(0.55) }
      else { this.off.position.set(-0.2 * x + wob, -0.2, -0.42); this.off.rotation.set(0.7, 0.5, 0.5 + late); this.off.scale.setScalar(0.8) }
    }
    if (p.hook) { const from = cam.localToWorld(v3(-0.22, -0.2, -0.45)), to = p.hook.clone().add(g.center); this.span(this.rope, from, to, 0.028); this.claw.visible = true; this.claw.position.copy(to); this.claw.scale.setScalar(0.22); this.claw.rotation.z = this.time } else if (!this.tug) this.rope.visible = this.claw.visible = false; else this.claw.visible = false
    if (this.tug) { // what you took comes flying along the tether
      const t = this.tug, to = cam.localToWorld(v3(-0.2, -0.15, -0.6)); t.t += dt / 0.2
      const at = t.from.clone().lerp(to, smooth(0, 1, t.t)); t.mesh.position.copy(at); t.mesh.rotation.set(t.t * 5, t.t * 4, 0); this.span(this.rope, to, at, 0.035)
      if (t.t >= 1 || g.aboard) { this.scene.remove(t.mesh); this.tug = null; this.rope.visible = false }
    }
    if (p.sliding && dt > 0 && g.pause <= 0) this.cloud(this.feet(), 1, 1.6, 0.3, undefined, 0.7, 0.45)
    this.flash -= dt; this.muzzle.visible = this.flash > 0; this.muzzle.rotation.z = Math.random() * 3; this.muzzle.scale.setScalar((0.4 + Math.random() * 0.4) * (d.pellets > 1 ? 1.8 : 1))
    surf.uTime.value = this.time
    this.dust.update(this.time, cam, surf.uScreen.value.y, v3().crossVectors(up, this.sunDir).multiplyScalar(0.5).addScaledVector(up, 0.08), this.mote.set(g.phys.planet.def.colors.high).multiplyScalar(1.1), 1 - out)
    cam.updateMatrixWorld()
    const here = this.planets.find((p) => p.planet === g.phys.planet)!, level = g.phys.planet.def.radius + g.phys.planet.def.sea
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    this.mirror.draw(cam, v3().copy(g.center).addScaledVector(up, level), up, here.seesWater(this.frustum) ? smooth(260, 120, alt) : 0)
    this.post.render(g.aboard ? 20 : 1.2, sd, 1 - out, dt)
    this.adapt(dt)
  }

  /** The line a long shot draws before it fires: thin and red while it follows you, thick and pale once it is fixed. */
  private warnings(g: Game, up: V3) {
    let n = 0
    for (const e of g.grunts[g.body]) {
      if (!e.laser || !e.real || n >= this.lasers.length) continue
      const from = e.head().addScaledVector(up, -0.26), dir = v3().subVectors(e.laser, from).normalize(), far = Math.min(90, g.phys.ray(from, dir, 90)), m = this.lasers[n++]
      this.span(m, from.clone().addScaledVector(dir, 0.8).add(g.center), from.addScaledVector(dir, far).add(g.center), e.locked ? 0.075 : 0.022 + 0.008 * Math.sin(this.time * 30))
      ;(m.material as THREE.MeshBasicMaterial).color.set(e.locked ? 0xfff2e0 : 0xff2a1a)
    }
    for (; n < this.lasers.length; n++) this.lasers[n].visible = false
  }
  /** Things you threw. */
  private flung(g: Game, dt: number) {
    for (const [t, m] of this.fling) if (!g.thrown.includes(t)) { this.scene.remove(m); this.fling.delete(t) }
    for (const t of g.thrown) {
      let m = this.fling.get(t)
      if (!m) { m = this.lootMesh(t.loot, g.phys.planet.def.biome); this.fling.set(t, m); this.scene.add(m) }
      m.position.copy(t.pos).add(g.center); m.rotation.x += dt * 14; m.rotation.y += dt * 5
      if (dt > 0) this.dust.add(m.position, v3(), { color: 0xffd23a, size: 0.35, to: 0.05, life: 0.25, glow: 1, power: 1.5 })
    }
  }

  private rings: THREE.Mesh[] = []
  /** Dirt thrown up by something underground, the place it will come out, and where a foot is about to land. Ropes from a notary to its wards. */
  private omens(g: Game, dt: number) {
    let n = 0, w = 0
    const ring = (at: V3, up: V3, r: number, k: number, color: number) => {
      const m = (this.rings[n++] ??= (() => { const m = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.scene.add(m); return m })())
      m.visible = true; m.position.copy(at).add(g.center).addScaledVector(up, 0.12); m.quaternion.setFromUnitVectors(v3(0, 1, 0), up); m.scale.set(r, 1, r); const mt = m.material as THREE.MeshBasicMaterial; mt.color.set(color); mt.opacity = 0.35 + 0.5 * k
    }
    for (const e of g.grunts[g.body]) {
      if (!e.alive || e.pos.distanceTo(g.player.pos) > 120) continue
      if (e instanceof Burrower) { if (e.rise > 0) { ring(e.pos, e.up, 3.4, 1 - e.rise, 0xff5a2a); if (dt > 0) this.cloud(e.pos.clone().add(g.center).add(this.any(1.4)), 2, 4, 0.5) } else if (e.out <= 0 && dt > 0 && Math.random() < 0.6) this.cloud(e.pos.clone().add(g.center), 1, 1.8, 0.7, undefined, 1.1, 0.7) }
      if (e instanceof Assessor) { if (e.stomp > 0) ring(e.pos, e.up, 9, 1 - e.stomp, 0xff5a2a); for (const m of e.marks) { const u2 = m.at.clone().normalize(); ring(m.at, u2, 4.2, 1 - Math.min(1, m.t), 0xff3a2a); ring(m.at, u2, 4.2 * Math.max(0.05, 1 - m.t / 1.4), 0.6, 0xffd23a) } if (e.phase > 1 && dt > 0 && Math.random() < 0.4) this.cloud(e.chest().add(g.center).addScaledVector(e.up, 2), 1, 1, 0.6, 0x3a3230, 1.6, 0.6) }
      if (e instanceof Bailiff && e.stomping > 0) ring(e.pos, e.up, 6.5, 1 - e.stomping, 0xff5a2a)
      if (e instanceof Notary && e.real) for (const t of e.wards) if (w < 6) this.span((this.vows[w] ??= (() => { const m = new THREE.Mesh(BIT, new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.7 })); this.scene.add(m); return m })()), e.pos.clone().addScaledVector(e.up, 2.05).add(g.center), t.chest().add(g.center), 0.035 + 0.015 * Math.sin(this.time * 9)), w++
      if (e.shield > 0 && e.real && Math.random() < 0.5) this.dust.add(e.chest().add(g.center).add(this.any(0.6)), v3(), { color: 0x7fd8ff, size: 0.16, to: 0.03, life: 0.35, glow: 1, power: 1.8 })
    }
    for (; n < this.rings.length; n++) this.rings[n].visible = false
    for (; w < this.vows.length; w++) this.vows[w].visible = false
  }
  private pools: THREE.Mesh[] = []; private dots: THREE.Mesh[] = []; private drop = 0
  private poolMat = new THREE.MeshStandardMaterial({ color: 0x5aa7c4, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.82, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  private hotMat = new THREE.MeshBasicMaterial({ color: 0xbfeaff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  /** What a planet's rule looks like: puddles, pylons drawing drops of light round themselves, lamps, dust in low gravity, the edge of a deleted world. */
  private laws(g: Game, dt: number, up: V3) {
    const id = g.rules.id, eye = this.camera.position, tick = dt > 0
    const wet = id === 'static' ? g.rules.puddles : []
    wet.forEach((p, i) => {
      const m = (this.pools[i] ??= (() => { const m = new THREE.Mesh(POOL, this.poolMat); m.receiveShadow = true; this.scene.add(m); return m })()), n = p.at.clone().normalize()
      m.visible = true; m.material = p.hot && Math.sin(this.time * 50 + i) > -0.4 ? this.hotMat : this.poolMat; m.position.copy(p.at).add(g.center).addScaledVector(n, 0.07); m.quaternion.setFromUnitVectors(v3(0, 1, 0), n); m.scale.set(p.r, 1, p.r)
      if (tick && (p.hot || g.rules.warning) && m.position.distanceTo(eye) < 90) for (let k = 0; k < (p.hot ? 3 : 1); k++) { const o = this.any(1).cross(n).normalize().multiplyScalar(p.r * Math.random()); this.dust.add(m.position.clone().add(o).addScaledVector(n, 0.1 + Math.random() * (p.hot ? 1.3 : 0.3)), n.clone().multiplyScalar(2), { color: 0x9fe0ff, size: p.hot ? 0.34 : 0.16, to: 0.03, life: 0.16, glow: 1, power: 2.4 }) }
    })
    for (let i = wet.length; i < this.pools.length; i++) this.pools[i].visible = false
    if (tick) this.drop += dt
    if (this.drop > 0.05) {
      this.drop = 0
      for (const m of g.rules.magnets) { const at = m.clone().add(g.center); if (at.distanceTo(eye) > 70) continue; const n = m.clone().normalize(), o = this.any(1).cross(n).normalize(), r = 2 + Math.random() * 4; this.dust.add(at.clone().addScaledVector(o, r).addScaledVector(n, (Math.random() - 0.5) * 2), o.clone().cross(n).multiplyScalar(3.2).addScaledVector(o, -r * 0.7), { color: 0xffb060, size: 0.2, to: 0.05, life: 1.1, glow: 1, power: 1.7 }) }
      if (id === 'light' && g.phys.planet.altitude(v3().subVectors(eye, g.center)) < 60) this.dust.add(eye.clone().add(this.any(18)), up.clone().multiplyScalar(0.7), { color: 0xffffff, size: 0.1, to: 0.06, life: 3, alpha: 0.8 })
      const horn = g.things.find((t) => t.look === 'bait' && !!t.data && t.body === g.body); if (horn) this.dust.add(horn.pos.clone().add(g.center).addScaledVector(horn.up, 1.3), this.any(2).addScaledVector(horn.up, 3), { color: 0xffe080, size: 0.3, to: 1.2, life: 0.5, glow: 1, power: 1 })
    }
    if (id === 'echo' && tick) for (const e of g.grunts[g.body]) if (!e.alive && e.waits > 0) { const c = e.has ? 0xffd23a : 0x9fd8ff; if (Math.random() < 0.9) { const a = Math.random() * 6.28, q = 1.2 * (e.waits / 4.4) + 0.2, o = v3(e.up.y, e.up.z, -e.up.x).cross(e.up).normalize().applyAxisAngle(e.up, a).multiplyScalar(q); this.dust.add(e.pos.clone().add(g.center).add(o).addScaledVector(e.up, 0.15), e.up.clone().multiplyScalar(1.6), { color: c, size: 0.2, to: 0.05, life: 0.7, glow: 1, power: 1.8 }) } }
    // Where a shot would go, on a planet that bends it.
    let n = 0
    if (g.rules.magnets.length && !g.aboard && !g.player.dead && !g.player.empty) {
      const p = g.player, segs = g.rules.path(p.eye(), p.aim(), 46)
      for (let i = 3; i < segs.length && n < 22; i += 1) {
        const s = segs[i], m = (this.dots[n] ??= (() => { const m = new THREE.Mesh(BIT, new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.75, depthWrite: false })); this.scene.add(m); return m })())
        m.visible = true; m.position.copy(s.from).add(g.center); m.scale.setScalar(0.035 + 0.0032 * i); n++
        if (g.phys.ray(s.from, s.dir, s.len) < s.len) break
      }
    }
    for (; n < this.dots.length; n++) this.dots[n].visible = false
    if (id === 'day') for (const t of g.things) if (t.look === 'lamp' && t.body === g.body && !!t.data && tick && Math.random() < 0.5) this.dust.add(t.pos.clone().add(g.center).addScaledVector(t.up, 4).addScaledVector(t.facing, 0.4), v3(), { color: 0xffd890, size: 1.5, to: 1.1, life: 0.16, glow: 1, power: 0.9 + g.rules.dark })
    // The edge moves in camera space, because that is where the pictures are drawn.
    const e = g.edge, u = surf.uEdge.value; cutWorld(!!e)
    if (!e) { u.set(0, 0, 0, 1e9); return }
    this.camera.updateMatrixWorld(); const c = e.at.clone().add(g.bodies[g.job].planet.center).applyMatrix4(this.camera.matrixWorldInverse); u.set(c.x, c.y, c.z, e.r)
    if (tick && !g.aboard) for (let i = 0; i < 4; i++) { const me = v3().subVectors(eye, g.center), d = me.clone().sub(e.at); d.addScaledVector(up, -d.dot(up)).normalize().applyAxisAngle(up, (Math.random() - 0.5) * 1.6); const q = e.at.clone().addScaledVector(d, e.r - 0.5).normalize(); q.multiplyScalar(g.phys.planet.ground(q)); this.dust.add(q.add(g.center), up.clone().multiplyScalar(2 + Math.random() * 5), { color: 0xff8a2a, size: 0.5, to: 0.05, life: 1.2, glow: 1, power: 1.8 }) }
  }
  private birds = new Map<object, THREE.Object3D>(); private streaks: THREE.Mesh[] = []
  /** Everything between the planets. */
  private heavens(g: Game, dt: number) {
    const live = new Set<object>([...g.sky.skiffs, ...g.sky.drifts.filter((d) => !d.gone)])
    for (const [k, m] of this.birds) if (!live.has(k)) { this.scene.remove(m); this.birds.delete(k) }
    const get = (k: object, make: () => THREE.Object3D) => { let m = this.birds.get(k); if (!m) { m = make(); this.scene.add(m); this.birds.set(k, m) } return m }
    for (const k of g.sky.skiffs) {
      const m = get(k, () => { const own = inked({ uFill: { value: 7 } }), o = new THREE.Mesh(shape('skiff', () => buildSpace('skiff')), own); o.scale.setScalar(1.9); return ink(o, false) }) as THREE.Mesh
      m.position.copy(k.pos); m.quaternion.copy(k.quat); (m.material as THREE.Material).userData.own.uFlash.value = k.flash > 0.4 ? 1 : 0
      if (dt > 0) this.dust.add(k.pos.clone().add(v3(0, 0, 3.6).applyQuaternion(k.quat)), k.vel.clone().multiplyScalar(0.8), { color: 0xff7a3a, size: 1.6, to: 0.2, life: 0.3, glow: 1, power: 1.6 })
    }
    for (const d of g.sky.drifts) if (!d.gone) { const m = get(d, () => ink(new THREE.Mesh(shape('space-' + d.look, () => buildSpace(d.look)), inked({ uFill: { value: 6 } })), false)); m.position.copy(d.pos); m.quaternion.copy(d.quat); m.rotateY(this.time * (d.look === 'crate' ? 0.6 : 0.05)); if (d.look === 'crate' && Math.random() < 0.3) this.dust.add(d.pos.clone().add(this.any(2.5)), v3(), { color: 0x7dffd0, size: 1.2, to: 0.2, life: 0.6, glow: 1, power: 1.6 }) }
    g.sky.bolts.forEach((b, i) => { const m = (this.streaks[i] ??= (() => { const m = new THREE.Mesh(BIT, new THREE.MeshBasicMaterial({ fog: false })); this.scene.add(m); return m })()); m.visible = true; (m.material as THREE.MeshBasicMaterial).color.set(b.mine ? 0x9ff0ff : 0xff6a2a); m.position.copy(b.pos); m.scale.set(0.22, 0.22, b.mine ? 7 : 4); m.lookAt(v3().copy(b.pos).add(b.vel).sub(g.ship.vel)) })
    for (let i = g.sky.bolts.length; i < this.streaks.length; i++) this.streaks[i].visible = false
  }
  private box: THREE.Mesh | null = null
  private vows: THREE.Mesh[] = []
  private shot = new Map<object, THREE.Mesh>()
  /** Grenades in the air, darts in people, and whoever is on fire. */
  private flying(g: Game, dt: number) {
    const { shells, darts } = g.guns, live = new Set<object>([...shells, ...darts])
    for (const [k, m] of this.shot) if (!live.has(k)) { this.scene.remove(m); this.shot.delete(k) }
    const get = (k: object, color: number, sx: number, sz: number) => { let m = this.shot.get(k); if (!m) { m = new THREE.Mesh(PEBBLE, new THREE.MeshBasicMaterial({ color })); m.scale.set(sx, sx, sz); this.scene.add(m); this.shot.set(k, m) } return m }
    for (const s of shells) { const c = s.def.element ? ELEMENTS[s.def.element].color : 0xffc040, m = get(s, c, 0.13, 0.2); m.position.copy(s.pos).add(g.center); m.lookAt(v3().copy(m.position).add(s.vel)); if (dt > 0) this.dust.add(m.position, v3(), { color: c, size: 0.42, to: 0.08, life: 0.3, glow: 1, power: 1.7 }) }
    for (const d of darts) { const m = get(d, 0xf59ab0, 0.05, 0.05); m.position.copy(g.guns.where(d)).add(g.center); m.scale.setScalar(0.05 + 0.018 * Math.sin(this.time * 12 + d.at.x * 9)) }
    for (const e of g.grunts[g.body]) if (e.burning > 0 && e.real && Math.random() < 0.6) this.flame(e.pos.clone().add(g.center).addScaledVector(e.up, 0.4 + Math.random() * 1.1), e.up, 0.7)
  }

  /** Lower the drawing resolution when frames are slow, and raise it again when there is room. */
  private adapt(dt: number) {
    if (!this.adaptive) return
    if (dt > 1 / 45) { this.slow += dt; this.quick = 0 } else { this.quick += dt; this.slow = Math.max(0, this.slow - dt * 0.5) }
    // Once the picture would get too coarse, give up some effects instead.
    if (this.slow > 1.5 && this.scale < 0.75 && this.auto && this.level > 0) {
      this.level--; this.slow = 0; this.scale = 0.85; this.setFx({ ...PRESETS[LEVELS[this.level]], ...this.own }); this.resize()
    } else if (this.slow > 1.5 && this.scale > 0.55) { this.scale *= 0.85; this.slow = 0; this.resize() }
    if (this.quick > 12 && this.scale < 1) { this.scale = Math.min(1, this.scale * 1.12); this.quick = 0; this.resize() }
  }
  resize() {
    const w = innerWidth, h = innerHeight
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * this.scale)
    this.renderer.setSize(w, h, false); this.post.resize(); this.mirror.resize()
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix()
  }
  /** Global point to screen fractions. z > 0 means behind you. */
  toScreen(p: V3) {
    const c = p.clone().applyMatrix4(this.camera.matrixWorldInverse), behind = c.z > 0
    c.applyMatrix4(this.camera.projectionMatrix)
    return { x: c.x / 2 + 0.5, y: 0.5 - c.y / 2, behind }
  }
}
/** Half the width of the ground that gets shadows, metres. */
const REACH = 46
const RING = new THREE.RingGeometry(0.93, 1, 40).rotateX(-Math.PI / 2)
const PEBBLE = new THREE.IcosahedronGeometry(1, 1)
const BIT = new THREE.BoxGeometry(1, 1, 1), WHITE = new THREE.Color(0xffffff), MOON = new THREE.Color(0x8fb4ff)
