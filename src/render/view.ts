import * as THREE from 'three'
import { clamp, damp, lerp, smooth, v3, type V3 } from '../core/math'
import { makeRng } from '../core/rng'
import { PISTOL, SHIP } from '../data/tuning'
import type { Game, GameEvent } from '../sim/game'
import type { Grunt } from '../sim/grunt'
import { GRID, type Planet, type Prop } from '../world/planet'
import { LEVELS, PRESETS, type Fx } from './fx'
import { Mirror } from './mirror'
import { Particles } from './particles'
import { Post } from './post'
import { Sky } from './sky'
import { surf, surface, type Look } from './surface'

/** The only file that draws the 3D world. Swap this module to change renderer. */
const CHUNKS = 8
const flat = (color: number, look: Look = {}) => surface({ color, ...look })
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; return o }

class PlanetView {
  readonly root = new THREE.Group()
  private near = new THREE.Group()
  private chunks: { mesh: THREE.Mesh; dir: V3; wet: boolean }[] = []
  private far: THREE.Mesh
  private halo: THREE.Mesh
  constructor(readonly planet: Planet) {
    this.root.position.copy(planet.center)
    const ground = { sea: planet.def.radius + planet.def.sea, water: planet.def.colors.sea }
    const land = surface({ skin: 'earth', size: 3.2, grain: 0.55, bump: 0.8, ground, rough: 0.9, extra: { vertexColors: true } })
    const size = GRID / CHUNKS
    for (let f = 0; f < 6; f++) for (let cy = 0; cy < CHUNKS; cy++) for (let cx = 0; cx < CHUNKS; cx++) {
      const geo = this.patch([f], cx * size, cy * size, size, 1), dir = v3()
      planet.gridDir(f, (cx + 0.5) * size, (cy + 0.5) * size, dir)
      const mesh = new THREE.Mesh(geo, land)
      mesh.receiveShadow = true
      this.near.add(mesh); this.chunks.push({ mesh, dir, wet: this.wet(geo) })
    }
    this.far = new THREE.Mesh(this.patch([0, 1, 2, 3, 4, 5], 0, 0, GRID, 4), surface({ skin: 'earth', size: 90, grain: 0.7, bump: 0.8, ground, rough: 0.9, extra: { vertexColors: true, fog: false } }))
    this.halo = new THREE.Mesh(new THREE.SphereGeometry(planet.def.radius * 1.09, 48, 32), new THREE.MeshBasicMaterial({ color: planet.def.colors.sky, transparent: true, opacity: 0.22, side: THREE.BackSide, depthWrite: false, fog: false }))
    this.near.add(...this.props())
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

  private props(): THREE.Object3D[] {
    const { planet } = this, c = planet.def.colors, out: THREE.Object3D[] = []
    const make = (kinds: Prop['kind'][], geo: THREE.BufferGeometry, tint: (p: Prop) => number, place: (p: Prop, m: THREE.Matrix4) => void, look: Look = {}) => {
      const list = planet.props.filter((p) => kinds.includes(p.kind))
      if (!list.length) return
      const mesh = new THREE.InstancedMesh(geo, flat(0xffffff, look), list.length), m = new THREE.Matrix4(), col = new THREE.Color()
      list.forEach((p, i) => { place(p, m); mesh.setMatrixAt(i, m); mesh.setColorAt(i, col.set(tint(p)).multiplyScalar(0.85 + p.tint * 0.3)) })
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false
      out.push(mesh)
    }
    const full = (p: Prop, m: THREE.Matrix4) => m.compose(p.pos, p.quat, v3(p.half.x * 2, p.half.y * 2, p.half.z * 2))
    const cube = new THREE.BoxGeometry(1, 1, 1)
    const paint: Record<string, number> = { crate: 0xd98032, wall: 0x8f9ba3, hut: 0xe4dcc8, tower: 0xc4473a, pad: 0x5d6970, plinth: 0xf3efe4 }
    make(['crate', 'wall', 'hut', 'tower', 'pad', 'plinth'], cube, (p) => paint[p.kind], full, { rough: 0.6, metal: 0.02 })
    make(['hut'], cube, () => 0x9c3f35, (p, m) => m.compose(p.pos.clone().add(v3(0, p.half.y + 0.12, 0).applyQuaternion(p.quat)), p.quat, v3(p.half.x * 2.25, 0.35, p.half.z * 2.25)))
    make(['rock'], new THREE.DodecahedronGeometry(1), () => c.rock, (p, m) => m.compose(p.pos, p.quat, v3(p.half.x, p.half.x, p.half.x)), { skin: 'earth', size: 3, grain: 0.9, bump: 1.3, rough: 0.85 })
    make(['tree'], cube, () => 0x6b4a35, full, { skin: 'earth', size: 0.9, grain: 1, bump: 1, rough: 0.9 })
    make(['tree'], new THREE.ConeGeometry(1, 2, 6), () => c.leaf, (p, m) => m.compose(p.pos.clone().add(v3(0, p.half.y + 1.1, 0).applyQuaternion(p.quat)), p.quat, v3(1.5 + p.tint, 1.5 + p.half.y * 0.45, 1.5 + p.tint)), { skin: 'earth', size: 1.6, grain: 1, bump: 1.4, rough: 0.6, glow: new THREE.Color(c.leaf).lerp(new THREE.Color(0xc8e03a), 0.3).getHex() })
    return out
  }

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
  }
}

class GruntView {
  readonly root = new THREE.Group()
  private body = new THREE.Group()
  private legs: THREE.Mesh[] = []
  private mats: THREE.MeshStandardMaterial[]
  private walk = 0
  private glow: THREE.Mesh
  constructor() {
    const coat = flat(0xc93f2e, { size: 1.1, rough: 0.8 }), skin = flat(0xf0c08a, { skin: 'earth', size: 0.8, grain: 0.3, bump: 0.2, rough: 0.55, glow: 0xff5a30 }), dark = flat(0x35302f, { size: 1.1, rough: 0.5 })
    this.mats = [coat, skin, dark]
    const torso = box(0.72, 0.72, 0.42, coat, 0, 1.12, 0), head = box(0.4, 0.42, 0.4, skin, 0, 1.68, 0)
    const visor = box(0.44, 0.13, 0.1, new THREE.MeshBasicMaterial({ color: 0xffe14a }), 0, 1.7, -0.19)
    const hat = box(0.5, 0.12, 0.5, dark, 0, 1.92, 0)
    const gun = box(0.12, 0.16, 0.85, dark, 0.3, 1.15, -0.45), arm = box(0.16, 0.16, 0.5, coat, 0.36, 1.18, -0.2)
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffa21f }))
    this.glow.position.set(0.3, 1.15, -0.95)
    this.body.add(torso, head, visor, hat, gun, arm, this.glow)
    for (const x of [-0.19, 0.19]) { const l = box(0.24, 0.8, 0.28, dark, x, 0.4, 0); this.legs.push(l); this.root.add(l) }
    this.root.add(this.body)
  }
  update(g: Grunt, center: V3, pos: V3, dt: number) {
    this.root.visible = g.gone < 1.4
    if (!this.root.visible) return
    this.root.position.copy(pos).add(center)
    const x = v3().crossVectors(g.up, v3().copy(g.facing).negate()), m = new THREE.Matrix4().makeBasis(x, g.up, v3().copy(g.facing).negate())
    this.root.quaternion.setFromRotationMatrix(m)
    const speed = g.vel.length()
    this.walk += speed * dt * 1.9
    const s = Math.sin(this.walk) * clamp(speed / 5, 0, 1) * 0.7
    this.legs[0].rotation.x = s; this.legs[1].rotation.x = -s
    this.body.position.y = -g.crouch * 0.62 + Math.abs(Math.cos(this.walk)) * 0.05 * clamp(speed / 5, 0, 1)
    for (const l of this.legs) l.scale.y = 1 - g.crouch * 0.6
    this.body.rotation.x = g.flinch * 0.3
    this.glow.visible = g.alive && g.windup > 0
    this.glow.scale.setScalar(1.8 - g.windup * 2)
    for (const mat of this.mats) mat.emissive.setScalar(g.flinch > 0.55 ? 0.75 : 0)
    if (!g.alive) { const k = Math.min(1, g.gone * 3.5); this.root.rotateX(k * 1.5); this.root.scale.setScalar(g.gone > 1 ? Math.max(0.01, 1 - (g.gone - 1) * 2.5) : 1) } else this.root.scale.setScalar(1)
  }
}

function buildShip() {
  const g = new THREE.Group(), hull = flat(0xf2b632, { rough: 0.38, metal: 0.05 }), dark = flat(0x3a4149, { rough: 0.45, metal: 0.4 }), pale = flat(0xe9e4d6, { rough: 0.4, metal: 0.05 })
  g.add(box(2.6, 1.5, 6.2, hull), box(1.8, 0.9, 2.2, pale, 0, 0.35, -3.6), box(1.7, 0.75, 1.6, flat(0x5fc4d8, { rough: 0.12, grain: 0.1, bump: 0.05 }), 0, 1, -1.9))
  g.add(box(7.6, 0.28, 2.2, hull, 0, 0.1, 1), box(0.3, 1.9, 1.5, dark, -3.6, 0.5, 1.4), box(0.3, 1.9, 1.5, dark, 3.6, 0.5, 1.4))
  for (const x of [-1.5, 1.5]) g.add(box(0.95, 0.95, 2.4, dark, x, 0.2, 2.7), box(0.3, 1.1, 0.3, dark, x * 0.8, -1, -1.4), box(0.3, 1.1, 0.3, dark, x * 0.8, -1, 1.8))
  const flames = [-1.5, 1.5].map((x) => { const f = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1, 7), new THREE.MeshBasicMaterial({ color: 0x8fe9ff, fog: false })); f.rotation.x = Math.PI / 2; f.position.set(x, 0.2, 4); g.add(f); return f })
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
  private grunts = new Map<Grunt, GruntView>()
  private ship = buildShip()
  private hemi = new THREE.HemisphereLight(0xffffff, 0x8a7d72, 0.25)
  private sun = new THREE.DirectionalLight(0xffe2b8, 3.4)
  private stars: THREE.Points
  private gun = new THREE.Group()
  private slide: THREE.Mesh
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
    this.planets = game.bodies.map((b) => new PlanetView(b.planet))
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

    const steel = flat(0x4b5560, { size: 0.35, grain: 0.7, rough: 0.35, metal: 0.6 }), grip = flat(0x8d4f2d, { size: 0.3, rough: 0.7 }), trim = flat(0xf2b632, { size: 0.35, grain: 0.7, rough: 0.35, metal: 0.1 })
    this.slide = box(0.09, 0.09, 0.42, steel, 0, 0.055, -0.1)
    this.gun.add(this.slide, box(0.07, 0.06, 0.36, trim, 0, -0.015, -0.08), box(0.075, 0.2, 0.1, grip, 0, -0.12, 0.07), box(0.02, 0.03, 0.03, trim, 0, 0.115, -0.28))
    this.muzzle = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshBasicMaterial({ color: 0xffe9a0, fog: false }))
    this.muzzle.position.set(0, 0.055, -0.42)
    this.gun.add(this.muzzle)
    this.gun.traverse((o) => { o.castShadow = false })
    this.gun.scale.setScalar(0.8)
    this.camera.add(this.gun)
    this.scene.add(this.dust.points, this.dust.motes)
    // Your own gun is not in reflections.
    this.gun.traverse((o) => o.layers.set(1)); this.dust.motes.layers.set(1); this.camera.layers.enable(1)
    this.mirror = new Mirror(this.renderer, this.scene)
    this.post = new Post(this.renderer, this.scene, this.camera)
    this.phone = phone
    this.quality(0)
  }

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
    surf.uNoise.value = fx.noise; surf.uNormal.value = fx.normals; surf.uRough.value = fx.rough; surf.uThin.value = fx.sss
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
        this.kick = 1; this.flash = 0.045; this.shake += 0.16
        const from = this.muzzle.getWorldPosition(v3()), d = v3().subVectors(e.to, from), len = d.length()
        const t = this.bit(from.clone().addScaledVector(d, 0.5), 0xfff0b8, 1, v3(), 0.06)
        if (t) { t.mesh.scale.set(0.025, 0.025, len); t.mesh.lookAt(e.to) }
        if (e.solid) { this.burst(e.to, 0xffc070, 5, 5, 0.05, 3); this.cloud(e.to, 4, 2, 0.3, 0xcdb89a, 0.7) }
        this.dust.add(from, d.multiplyScalar(2 / len), { color: 0xffb040, size: 0.5, to: 0.15, life: 0.07, glow: 1, power: 2.5 })
        this.cloud(from, 1, 0.5, 0.1, 0xd8d4cc, 0.5, 0.18)
        break
      }
      case 'hit': this.shake += e.kill ? 0.5 : e.crit ? 0.32 : 0.14; this.burst(e.at, e.crit ? 0xffe14a : 0xff5a3c, e.kill ? 22 : e.crit ? 11 : 6, e.kill ? 9 : 6, e.kill ? 0.13 : 0.08, e.kill ? 9 : 2); if (e.kill) this.cloud(e.at, 8, 3, 0.7, 0x8a3b30, 0.8, 0.45); break
      case 'enemyShot': this.dust.add(e.at, v3(), { color: 0xffa030, size: 1.3, to: 0.4, life: 0.12, glow: 1, power: 3 }); break
      case 'spark': this.burst(e.at, 0xff9a3a, 6, 5, 0.06); this.cloud(e.at, 2, 1.5, 0.25, 0xcdb89a, 0.6); break
      case 'hurt': this.shake += e.shield ? 0.35 : 0.65; break
      case 'land': this.dip = Math.min(1, e.speed / 14); this.cloud(this.feet(), Math.min(10, 2 + e.speed * 0.6), 2.2, 0.35); break
      case 'step': if (this.game.player.vel.length() > 7) this.cloud(this.feet(), 2, 0.8, 0.22, undefined, 0.8, 0.35); break
      case 'bump': this.shake += 1; break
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

  /** pos/quat: the camera, already interpolated between ticks. a: how far we are into the next tick. */
  draw(pos: V3, quat: THREE.Quaternion, at: { ship: V3; shipQ: THREE.Quaternion; grunt: (g: Grunt) => V3; bullet: (i: number) => V3 }, dt: number, moving: number) {
    const g = this.game, cam = this.camera
    this.shake = Math.min(1.4, this.shake) * Math.exp(-9 * dt)
    this.kick *= Math.exp(-14 * dt); this.dip *= Math.exp(-7 * dt)
    cam.position.copy(pos); cam.quaternion.copy(quat)
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 0.55)
      const k = smooth(0, 1, this.blend)
      cam.position.lerpVectors(this.from.pos, pos, k); cam.quaternion.slerpQuaternions(this.from.quat, quat, k)
    }
    const s = this.shake * this.shakeScale * 0.022
    cam.rotateX((Math.random() - 0.5) * s); cam.rotateY((Math.random() - 0.5) * s); cam.rotateZ((Math.random() - 0.5) * s * 1.6)
    const boost = g.aboard ? smooth(80, SHIP.cruiseHigh * SHIP.boost, g.ship.vel.length()) * 22 : 0
    // Tall screens need a taller view, or you would be looking through a slot.
    const tall = (2 * Math.atan(Math.tan(0.5) / cam.aspect) * 180) / Math.PI
    const fov = Math.min(112, Math.max(this.baseFov, Math.min(98, tall)) + boost * (cam.aspect < 1 ? 0.6 : 1))
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = lerp(cam.fov, fov, damp(6, dt)); cam.updateProjectionMatrix() }
    const near = g.aboard && this.blend >= 1 ? 0.8 : 0.08
    if (cam.near !== near) { cam.near = near; cam.updateProjectionMatrix() }

    // Sky, fog and light follow where you are.
    const local = v3().subVectors(cam.position, g.center), alt = local.length() - g.phys.planet.def.radius, up = local.normalize()
    this.up.copy(up)
    // On foot the sun never sinks below about 20 degrees for whoever is looking, so there is no dark half to stumble round.
    const sd = v3().copy(this.sunDir), low = smooth(620, 60, alt)
    if (sd.dot(up) < 0.35 && low > 0) sd.addScaledVector(up, (0.35 - sd.dot(up)) * low).normalize()
    this.time += dt
    const out = this.sky.update(this.scene, g.phys.planet, v3().subVectors(cam.position, g.center), up, sd, alt, this.time)
    this.fog.color.copy(this.sky.haze)
    this.fog.near = lerp(110, 4000, out); this.fog.far = lerp(620, 14000, out)
    this.stars.position.copy(cam.position); (this.stars.material as THREE.PointsMaterial).opacity = out * 0.95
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
    for (const f of this.ship.flames) { f.visible = burn > 0; f.scale.set(1, Math.min(6, burn) * (0.85 + Math.random() * 0.3), 1); f.position.z = 3.9 + f.scale.y / 2 }

    this.scenery(burn, dt, alt)
    const live = new Set(g.grunts[g.body])
    for (const [k, v] of this.grunts) if (!live.has(k)) { this.scene.remove(v.root); this.grunts.delete(k) }
    for (const e of live) {
      let v = this.grunts.get(e)
      if (!v) { v = new GruntView(); this.grunts.set(e, v); this.scene.add(v.root) }
      v.update(e, g.center, at.grunt(e), dt)
    }
    g.bullets.forEach((b, i) => {
      const m = (this.bulletPool[i] ??= (() => { const m = new THREE.Mesh(BIT, this.bulletMat); this.scene.add(m); return m })())
      m.visible = true; m.position.copy(at.bullet(i)).add(g.center); m.scale.set(0.13, 0.13, 0.75); m.lookAt(v3().copy(m.position).add(b.vel))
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

    // The gun in your hand.
    const p = g.player
    this.gun.visible = !g.aboard && !p.dead && this.blend > 0.6
    this.bob += moving * dt * 1.05
    const r = p.reloading > 0 ? Math.sin((1 - p.reloading / PISTOL.reload) * Math.PI) : 0, sway = p.grounded ? clamp(moving / 10, 0, 1) : 0.1
    this.gun.position.set(0.27 * clamp(cam.aspect, 0.55, 1) + Math.sin(this.bob) * 0.014 * sway, -0.25 + Math.abs(Math.cos(this.bob)) * 0.016 * sway - r * 0.22 - this.dip * 0.07, -0.62 + this.kick * 0.11)
    this.gun.rotation.set(this.kick * 0.34 - r * 0.9, 0.03, r * 0.5)
    this.slide.position.z = -0.1 + this.kick * 0.09
    this.flash -= dt; this.muzzle.visible = this.flash > 0; this.muzzle.rotation.z = Math.random() * 3; this.muzzle.scale.setScalar(0.8 + Math.random() * 0.8)
    surf.uTime.value = this.time
    this.dust.update(this.time, cam, surf.uScreen.value.y, v3().crossVectors(up, this.sunDir).multiplyScalar(0.5).addScaledVector(up, 0.08), this.mote.set(g.phys.planet.def.colors.high).multiplyScalar(1.1), 1 - out)
    cam.updateMatrixWorld()
    const here = this.planets.find((p) => p.planet === g.phys.planet)!, level = g.phys.planet.def.radius + g.phys.planet.def.sea
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    this.mirror.draw(cam, v3().copy(g.center).addScaledVector(up, level), up, here.seesWater(this.frustum) ? smooth(260, 120, alt) : 0)
    this.post.render(g.aboard ? 20 : 1.2, sd, 1 - out, dt)
    this.adapt(dt)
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
const BIT = new THREE.BoxGeometry(1, 1, 1), WHITE = new THREE.Color(0xffffff)
