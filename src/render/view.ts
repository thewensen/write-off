import { FAR, NEAR, REACH } from './shadow'
import * as THREE from 'three'
import { anyTangent, clamp, damp, flatten, frame, lerp, smooth, v3, Y, type V3 } from '../core/math'
import { makeRng } from '../core/rng'
import { SHIP, type GunId, type GunLook } from '../data/tuning'
import type { Game, GameEvent, Thrown } from '../sim/game'
import { issue, type Held, type Loot } from '../sim/player'
import { Bailiff, Burrower, Notary } from '../sim/foes'
import type { Grunt } from '../sim/grunt'
import { GRID, type Planet, type Prop, type Site } from '../world/planet'
import { LEVELS, PRESETS, type Fx } from './fx'
import { letGo } from './memory'
import { Scraps } from './scraps'
import { StandIns } from './standins'
import { Mirror } from './mirror'
import { Particles } from './particles'
import { Post } from './post'
import { Sky } from './sky'
import { sunlight } from './air'
import { Sight, sunk } from './cull'
import { Fauna } from './fauna'
import { OtherView, type FoeView } from './foes'
import { grown, grownFirst, grownShade, outlineGrown, pens, ground, puddle, fades, ink, inked, LINED, outlineWhole, cutWorld, SMALL, surf } from './surface'
import type { PlanetDef } from '../data/planets'
import { Worlds } from './worlds'
import { build, built, dress, hearth, styled } from '../art/camp'
import { buildTrim, lay, rubble, TRIM, trim } from '../art/trim'
import { buildGun, buildHands, type GunParts } from '../art/gun'
import { Kit, type Mark } from '../art/kit'
import { TINY, tinies } from '../art/tiny'
import { buildDead, buildStack, buildTrees } from '../art/nature'
import { buildArch, buildBones, buildBoulders, buildHulk, buildJunk, buildLog, buildMesa, buildPlants, buildPole, PLANTS, WIRES, type Plant } from '../art/wild'
import { green, Near, step } from '../world/wilds'
import { buildThing } from '../art/things'
import { arm, bodyOf, chores, near, door, GruntView, PersonView, plate, shape, SORT } from './people'
import type { Ground } from './rig'
import { BossView } from './boss'
import { Spring } from './rig'
import { Assessor } from '../sim/boss'
import { buildSpace } from '../art/space'
import { ELEMENTS, RARITIES } from '../data/guns'
import { build as fit } from '../sim/loot'
import type { Thing } from '../sim/things'
import { buildLeg, buildShip, ENGINES, LEGS } from '../art/ship'
import { Signs } from '../art/signs'

/** The only file that draws the 3D world. Swap this module to change renderer. */
const CHUNKS = 8
/** Grass has no ink line of its own: the lines would hide it. */
const STONES = 1
/** What everything built or grown is made of. */
const stuff = inked()
/** The same, for groups of copies (see `pens` in surface.ts for why). */
const bulk = inked()
/** And of everything alive that the wind moves. */
const plants = grown()
/** For small things that move about in numbers: their colour stays with them. */
const loose = inked(); loose.defines = { ...loose.defines, LOOSE: '' }

interface Copy { m: THREE.Matrix4; d: number; ball?: THREE.Sphere; /** Its ball has to be worked out again. */ stale?: boolean }
/** Small things come and go with every few steps. Their records are used again instead of made anew. */
class Spares { private all: Copy[] = []; private n = 0; reset() { this.n = 0 } next(d: number) { const c = (this.all[this.n++] ??= { m: new THREE.Matrix4(), d: 0 }); c.d = d; c.stale = true; return c } get last() { return this.all[this.n - 1] } }
/** Many copies of a few shapes. Only those near the eye and in view are drawn, and only the nearest get an outline. */
class Flock {
  readonly mesh: THREE.InstancedMesh
  private line: THREE.InstancedMesh
  /** Plants are drawn twice: shape first, then colour. */
  private first: THREE.InstancedMesh | null = null; private bare = false
  private list: Copy[] = []; private lined = 0; private turn = -1
  /** How many are on screen, and how many when those only seen in the water are counted too, and then those that only throw a shadow into it. */
  private shown = 0; private wet = 0; private all = 0
  constructor(geo: THREE.BufferGeometry, private most: number, shadow = true) {
    const { wood, flat } = geo.userData as { wood?: number; flat?: THREE.Material }, alive = wood !== undefined // see Kit.done
    if (flat) this.bare = true
    this.mesh = ink(new THREE.InstancedMesh(geo, flat ?? (alive ? plants : bulk), most), shadow, alive ? outlineGrown : undefined)
    if (alive) { this.mesh.customDepthMaterial = grownShade; this.mesh.renderOrder = 1; const f = (this.first = new THREE.InstancedMesh(geo, grownFirst, 0)); f.instanceMatrix = this.mesh.instanceMatrix; f.renderOrder = 0.5; f.frustumCulled = false; this.mesh.add(f) }
    if (alive) { // leaves get no outline, only what they grow on
       const l = this.mesh.children[0] as THREE.InstancedMesh, g = (l.geometry = new THREE.BufferGeometry()); for (const [n, a] of Object.entries(geo.attributes)) g.setAttribute(n, a); g.setIndex(geo.getIndex()); g.boundingSphere = geo.boundingSphere; g.setDrawRange(0, wood); this.bare = !wood }
    if (flat) { this.mesh.renderOrder = 1; this.mesh.castShadow = false }
    this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0
    this.line = this.mesh.children[0] as THREE.InstancedMesh
    // One list serves every picture: those on screen come first, so each picture only needs to know where to stop.
    for (const o of this.first ? [this.mesh, this.first] : [this.mesh]) o.onBeforeRender = (_r, _s, cam) => { o.count = cam.layers.isEnabled(1) ? this.shown : this.wet }
    this.mesh.onBeforeShadow = () => { this.mesh.count = this.all }
  }
  get size() { return this.list.length }
  /** `list` has the nearest first. */
  show(list: Copy[], lined: number) {
    this.list = list.length > this.most ? list.slice(0, this.most) : list; this.lined = lined; this.turn = -1
    const b = this.mesh.geometry.boundingSphere!
    for (const c of this.list) if (!c.ball || c.stale) { c.ball = (c.ball ?? new THREE.Sphere()).copy(b).applyMatrix4(c.m); c.stale = false }
    this.mesh.visible = this.list.length > 0
  }
  cull(sight: Sight) {
    if (this.turn === sight.turn || !this.mesh.visible && !this.list.length) return
    this.turn = sight.turn
    const wet: Copy[] = [], rest: Copy[] = [], { mesh } = this; let n = 0, k = 0
    for (const c of this.list) { const s = sight.sees(c.ball!); if (s === 3) { mesh.setMatrixAt(n++, c.m); if (c.d < this.lined) k = n } else if (s) (s === 2 ? wet : rest).push(c) }
    this.shown = n; for (const c of wet) mesh.setMatrixAt(n++, c.m)
    this.wet = n; for (const c of rest) mesh.setMatrixAt(n++, c.m)
    this.all = mesh.count = n; this.line.count = k; this.line.visible = k > 0 && !this.bare
    mesh.instanceMatrix.clearUpdateRanges(); if (n) { mesh.instanceMatrix.addUpdateRange(0, n * 16); mesh.instanceMatrix.needsUpdate = true }
  }
}

interface Chunk { f: number; x: number; y: number; dir: V3; wet: boolean; mesh: THREE.Mesh | null; near: number; ball: THREE.Sphere | null; top: number }
class PlanetView {
  readonly root = new THREE.Group()
  private near = new THREE.Group()
  private chunks: Chunk[] = []
  private land: THREE.Material
  private far: THREE.Mesh
  private halo: THREE.Mesh
  private index: number
  constructor(readonly planet: Planet) {
    this.index = planet.def.biome
    this.root.position.copy(planet.center)
    const look = { sea: planet.def.radius + planet.def.sea, water: planet.def.colors.sea, rock: planet.def.colors.rock, ice: !!planet.def.colors.ice && planet.def.rule !== 'static' }, land = ground(look)
    this.land = land
    const size = GRID / CHUNKS
    for (let f = 0; f < 6; f++) for (let cy = 0; cy < CHUNKS; cy++) for (let cx = 0; cx < CHUNKS; cx++) this.chunks.push({ f, x: cx * size, y: cy * size, dir: planet.gridDir(f, (cx + 0.5) * size, (cy + 0.5) * size, v3()), wet: false, mesh: null, near: 0, ball: null, top: 0 })
    this.far = new THREE.Mesh(letGo(this.patch([0, 1, 2, 3, 4, 5], 0, 0, GRID, 4)), ground({ ...look, far: true }))
    this.halo = new THREE.Mesh(new THREE.SphereGeometry(planet.def.radius * 1.09, 48, 32), new THREE.MeshBasicMaterial({ color: planet.def.colors.sky, transparent: true, opacity: 0.22, side: THREE.BackSide, depthWrite: false, fog: false }))
    this.root.add(this.near, this.far, this.halo)
  }

  private wet(geo: THREE.BufferGeometry) { const p = geo.getAttribute('position'), a = v3(), sea = this.planet.def.radius + this.planet.def.sea + 0.05; for (let i = 0; i < p.count; i++) if (a.fromBufferAttribute(p, i).length() < sea) return true; return false }
  /** Is any water on screen? */
  seesWater(view: THREE.Frustum) { return this.near.visible && this.chunks.some((c) => c.wet && c.mesh?.visible && view.intersectsObject(c.mesh)) }

  private built = false; private todo: (() => void)[] = []
  /** Ground is made when it comes near and thrown away when it is far behind, so only the part of the planet round you takes up memory. Returns true when nothing in sight is missing. */
  private missing: Chunk[] = []
  private printGround(eye: V3, dir: V3, cos: number, low: boolean) {
    const sea = this.planet.def.radius + this.planet.def.sea
    let most = 4
    for (const c of this.chunks) c.near = c.dir.dot(dir)
    const missing = this.missing; missing.length = 0; for (const c of this.chunks) if (!c.mesh && c.near > cos) missing.push(c)
    if (missing.length > 1) missing.sort((a, b) => b.near - a.near)
    if (low && missing[0]?.near > 0.955) most = 999 // you stand on it, or nearly
    for (let i = 0; i < most && i < missing.length; i++) {
      const c = missing[i]
      const geo = this.patch([c.f], c.x, c.y, GRID / CHUNKS, 1); c.wet = this.wet(geo); c.ball = geo.boundingSphere!.clone(); { const p = geo.getAttribute('position'), a = v3(); for (let i = 0; i < p.count; i++) c.top = Math.max(c.top, a.fromBufferAttribute(p, i).length()) }
      c.mesh = new THREE.Mesh(letGo(geo), this.land); c.mesh.receiveShadow = true; this.near.add(c.mesh)
    }
    const gone = Math.cos(Math.min(3.1, Math.acos(clamp(cos, -1, 1)) + 0.35))
    for (const c of this.chunks) if (c.mesh) { if (c.near < gone) { this.near.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null } else c.mesh.visible = c.near > cos && !sunk(eye, c.ball!.center, c.ball!.radius, sea, c.top) }
    return missing.length <= most
  }

  private mix = new THREE.Color()
  /** Colour of the ground at a height, where it is `level` (1 is flat). */
  private tint(h: number, level: number, out: THREE.Color) {
    const { def } = this.planet, c = def.colors, m = this.mix, k = (h - def.sea) / (def.bumps * 1.5)
    if (h <= def.sea + 0.05) return out.set(c.low)
    return out.set(c.low).lerp(m.set(c.mid), smooth(0.1, 0.45, k)).lerp(m.set(c.high), smooth(0.6, 0.95, k)).lerp(m.set(c.rock), smooth(0.9, 0.78, level) || (level < 0.78 ? 1 : 0))
  }
  private stood = v3(1e9, 0, 0); private around = new THREE.Color()
  /** The average colour of the ground a few steps round a place: what it throws back when the sun is on it. */
  underfoot(l: V3) {
    if (l.distanceTo(this.stood) > 3) {
      this.stood.copy(l); const n = v3(), d = v3(), side = v3(l.y, l.z, -l.x).cross(l).normalize(), up = l.clone().normalize(), one = new THREE.Color(), { def } = this.planet; this.around.setRGB(0, 0, 0)
      for (let i = 0; i < 6; i++) { d.copy(l).addScaledVector(side.applyAxisAngle(up, 1.047), i % 2 ? 9 : 4).normalize(); const h = this.planet.ground(d, n) - def.radius; if (h <= def.sea + 0.05) one.set(def.colors.sea); else this.tint(h, n.dot(d), one); this.around.add(one) }
      this.around.multiplyScalar(1 / 6)
    }
    return this.around
  }

  /** Part of the ground mesh. Uses the same vertices, and splits quads the same way, as Planet.ground(). */
  private patch(faces: number[], i0: number, j0: number, size: number, stride: number) {
    const { planet } = this, pos: number[] = [], col: number[] = [], idx: number[] = []
    const p = v3(), n = v3(), color = new THREE.Color()
    for (const f of faces) {
      const base = pos.length / 3, w = size / stride + 1
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
        planet.vertex(f, i0 + i * stride, j0 + j * stride, p)
        pos.push(p.x, p.y, p.z)
        const h = p.length() - planet.def.radius, up = p.clone().normalize()
        planet.ground(up, n)
        this.tint(h, n.dot(up), color); if (h > planet.def.sea + 0.4) { let road = 9; planet.track.find(up.clone().multiplyScalar(planet.def.radius), 9, (_w, d) => { road = Math.min(road, d) }); color.lerp(this.mix.set(planet.def.biome ? 0x5c3c44 : 0x77694a), 0.6 * smooth(0.3, 0.75, green(up)) * smooth(0.74, 0.9, n.dot(up)) * smooth(3, 8, road)) }
        const g = 0.95 + 0.1 * Math.abs(Math.sin((i0 + i) * 12.98 + (j0 + j) * 78.23 + f))
        col.push(color.r * g, color.g * g, color.b * g)
      }
      for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) {
        const a = base + j * w + i
        idx.push(a, a + 1, a + w + 1, a, a + w + 1, a + w)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); 
    geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere()
    const n4 = new Int8Array((pos.length / 3) * 4), c4 = new Uint8Array(n4.length).fill(255), nn = geo.getAttribute('normal')
    for (let i = 0; i < nn.count; i++) { n4.set([nn.getX(i) * 127, nn.getY(i) * 127, nn.getZ(i) * 127], i * 4); for (let k = 0; k < 3; k++) c4[i * 4 + k] = Math.min(255, col[i * 3 + k] * 255 + 0.5) }
    geo.setAttribute('normal', new THREE.BufferAttribute(n4, 4, true)); geo.setAttribute('color', new THREE.BufferAttribute(c4, 4, true))
    return geo
  }

  private camps: THREE.Mesh[] = []
  /** Camps are light from far off. The full model is made while you walk towards it, a little every frame, and thrown away when you are far gone. */
  private houses: { mesh: THREE.Mesh; far: THREE.BufferGeometry; near: THREE.BufferGeometry | null; trims: { kind: number; m: THREE.Matrix4; at: V3 }[]; make: () => ReturnType<PlanetView['quarter']>; work: ReturnType<PlanetView['quarter']> | null }[] = []
  private *quarter(site: Site, i: number, mine: Prop[], mid: V3) {
    const k = new Kit(this.planet.def.seed + site.id + i), signs = new Signs(), at = (p: Prop) => new THREE.Matrix4().compose(p.pos.clone().sub(mid), p.quat, v3(1, 1, 1)); k.marks = []
    for (const p of mine) { const m = at(p); k.frame(m, () => build(k, p, signs.frame(m))); yield }
    for (const p of mine) { const m = at(p); if (styled(p)) continue; k.frame(m, () => dress(k, p)); k.frame(m, () => trim(k, p)); yield }
    const geo = yield* k.slowly(), off = new THREE.Matrix4().makeTranslation(mid)
    return { geo, signs, trims: k.marks.map((o) => { const at = lay(o, off); return { kind: TRIM.indexOf(o.kind as 'bolt'), m: o.m, at } }) }
  }
  private settle(l: V3) {
    const until = performance.now() + 2.5
    for (const h of this.houses) {
      const b = h.far.boundingSphere!, d = (v3().addVectors(h.mesh.position, b.center).distanceTo(l) - b.radius) / near.zoom, full = FULL * (0.5 + 0.5 * this.detail)
      if (d < full * 2.2 && !h.near) {
        h.work ??= h.make()
        // Right in front of you there is no time to lose: then all of it is made at once.
        while (h.work && (d < full * 0.6 || performance.now() < until)) { const r = h.work.next(); if (r.done) { h.near = letGo(r.value.geo); h.trims = r.value.trims; h.work = null; this.bolted = false } }
      } else if (d > full * 3.2) { h.work = null; if (h.near) { h.near.dispose(); h.near = null; h.trims = [] } }
      const geo = h.near && d < full * (h.mesh.geometry === h.near ? 1.12 : 1) ? h.near : h.far
      if (h.mesh.geometry !== geo) { h.mesh.geometry = geo; (h.mesh.children[0] as THREE.Mesh).geometry = geo }
    }
  }
  /** Forget the full models, here or all at once. */
  private leave() { for (const h of this.houses) { h.work = null; if (!h.near) continue; h.mesh.geometry = (h.mesh.children[0] as THREE.Mesh).geometry = h.far; h.near.dispose(); h.near = null; h.trims = [] } }
  private bolted = true
  /** Every place people built is a few meshes, each with one for its signs. */
  private camp(site: Site) {
    const { planet } = this; {
      const mid = site.dir.clone().multiplyScalar(site.height + planet.def.radius), east = v3(1, 0.3, 0.2).cross(site.dir).normalize(), north = v3().crossVectors(site.dir, east)
      const props = planet.props.filter((p) => built(p.kind) && p.pos.distanceTo(mid) < site.radius + 12), part = (p: Prop) => (p.pos.dot(east) > 0 ? 1 : 0) + (p.pos.dot(north) > 0 ? 2 : 0)
      // In quarters, so the part behind you is left out.
      for (let i = 0; i < 4; i++) {
        const mine = props.filter((p) => part(p) === i); if (!mine.length) continue
        const make = () => this.quarter(site, i, mine, mid), all = (w: ReturnType<typeof make>) => { for (;;) { const r = w.next(); if (r.done) return r.value } }
        Kit.far = true; let far!: ReturnType<typeof all>; try { far = all(make()) } finally { Kit.far = false }
        const mesh = ink(new THREE.Mesh(far.geo, stuff)); mesh.add(far.signs.done()); mesh.position.copy(mid); this.houses.push({ mesh, far: far.geo, near: null, trims: [], make, work: null }); this.near.add(mesh); this.camps.push(mesh)
      }
    }
  }

  /** Small parts on everything people built, and broken stone round the rocks: one shape each, drawn many times. */
  private bits: Flock[] = []; private scree = new Map<Prop, { kind: number; m: THREE.Matrix4; at: V3 }[]>()
  private chips(p: Prop) {
    const old = this.scree.get(p); if (old) return old
    const { planet } = this, out: { kind: number; m: THREE.Matrix4; at: V3 }[] = [], [many, wide] = rubble(p), r = makeRng('chips' + Math.round(p.pos.x * 10) + Math.round(p.pos.y * 10)), up = p.pos.clone().normalize(), e = anyTangent(up), n = v3()
    for (let i = 0; i < many; i++) {
      const s = 0.6 + r() ** 2 * 1.6, a = r() * 6.28, at = p.pos.clone().addScaledVector(v3().copy(e).applyAxisAngle(up, a), wide * (0.9 + r() * 0.5) + r() * 0.5).normalize(); const h = planet.ground(at, n); if (h < planet.def.radius + planet.def.sea) continue
      at.multiplyScalar(h); out.push({ kind: TRIM.indexOf('chip'), at, m: new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), r() * 6.28)), v3(s, s * (0.7 + r() * 0.5), s)) })
    }
    this.scree.set(p, out); return out
  }
  /** Shows what is near enough to be more than a dot. How far that is follows the graphics level. */
  private bolt(l: V3) {
    this.chipped.reset()
    const lists: Copy[][] = TRIM.map(() => []), far = TRIM.map((t) => this.fine * (t === 'bolt' ? 15 : t === 'shell' ? 9 : t === 'block' || t === 'chip' || t === 'shingle' ? 38 : 30)), s = v3()
    const see = (o: { kind: number; m: THREE.Matrix4; at: V3 }) => { const d = o.at.distanceTo(l), edge = far[o.kind]; if (d < edge) { const c = this.chipped.next(d); c.m.copy(o.m); if (d > edge - 4) c.m.scale(s.setScalar(Math.max(0.05, smooth(edge, edge - 4, d)))); lists[o.kind].push(c) } }
    for (const h of this.houses) for (const o of h.trims) see(o)
    for (const p of this.planet.props) if (rubble(p)[0] && p.pos.distanceTo(l) < 34 * this.fine + Math.max(p.half.x, p.half.z)) for (const o of this.chips(p)) see(o)
    this.bits.forEach((b, i) => b.show(lists[i].sort((x, y) => x.d - y.d), TRIM[i] === 'bolt' || TRIM[i] === 'shell' ? 0 : 14))
  }

  private fauna: Fauna | null = null
  /** Animals, once there is ground to stand on. */
  live(eye: V3, time: number, dt: number) { if (!this.near.visible || this.lush < 0.5 && !this.fauna) return; if (!this.fauna) { this.fauna = new Fauna(this.planet, loose); this.near.add(this.fauna.root) } this.fauna.update(eye, time, dt) }
  /** Where somebody has lit a fire. */
  readonly fires: V3[] = []
  /** Signs of life in a camp that belong to no building: a fire with logs round it, and lamps strung from roof to roof. */
  private life(site: Site) {
    const { planet } = this, tall = planet.props.filter((p) => (p.kind === 'hut' || p.kind === 'tower') && p.pos.distanceTo(site.dir.clone().multiplyScalar(planet.def.radius + site.height)) < site.radius + 4), mid = site.dir.clone().multiplyScalar(planet.def.radius + site.height), k = new Kit('life-' + site.id)
    if (tall.length < 2) return
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4, r = 3 + i * 0.5, { pos, up } = planet.onSite(site, Math.cos(a) * r, Math.sin(a) * r); if (planet.props.some((p) => p.pos.distanceTo(pos) < Math.max(p.half.x, p.half.z) + 3)) continue
      k.frame(new THREE.Matrix4().compose(pos.clone().sub(mid), frame(up, anyTangent(up)), v3(1, 1, 1)), () => hearth(k)); this.fires.push(pos.clone().addScaledVector(up, 0.25)); break
    }
    const top = (p: Prop, side: number) => v3(p.half.x * side, p.half.y + (p.kind === 'hut' ? 0.9 : 0.4), p.half.z * 0.9).applyQuaternion(p.quat).add(p.pos)
    for (let i = 0; i < tall.length - 1 && i < 3; i++) {
      const a = top(tall[i], 0.8), b = top(tall[i + 1], -0.8), up = a.clone().normalize(), far = a.distanceTo(b); if (far > 42) continue
      const at = (t: number) => a.clone().lerp(b, t).addScaledVector(up, -4 * t * (1 - t) * far * 0.045).sub(mid), n = Math.round(far / 1.5)
      k.paint(0x1d1a1e, { rough: 0.9 }).tube(Array.from({ length: 9 }, (_, j) => { const q = at(j / 8); return [q.x, q.y, q.z] as [number, number, number] }), 0.018, 3)
      for (let j = 1; j < n; j++) { const q = at(j / n).addScaledVector(up, -0.12); k.paint([0xffc860, 0xff7a4a, 0x7fe0d0][j % 3], { glow: 1.1 }).ball(0.07, 0.09, 0.07, { at: [q.x, q.y, q.z], detail: 0 }) }
    }
    if (!k.size) return
    const mesh = ink(new THREE.Mesh(k.done(), stuff)); mesh.position.copy(mid); this.near.add(mesh); this.camps.push(mesh)
  }

  private wild: { near: Flock; far: Flock | null; /** Flat pictures, for further off still. */ flat: Flock | null; all: { m: THREE.Matrix4; at: V3; d: number }[]; /** Seen this far off, drawn in full this near, and inked this near. */ reach: number; full: number; lined: number }[] = []
  private litter: { near: Flock; far: Flock }[] = []
  private seen = v3(1e9, 0, 0); private trod = v3(1e9, 0, 0)
  /** Every shape twice: in full, and light for further off. */
  private pair(make: () => THREE.BufferGeometry[]): [THREE.BufferGeometry, THREE.BufferGeometry][] { const a = make(); Kit.far = true; try { const b = make(); return a.map((g, i) => [g, b[i]]) } finally { Kit.far = false } }
  /** Everything the planet put between the places people built. */
  private pictures: StandIns | null = null
  private wilds() {
    const { planet, index } = this, c = planet.def.colors
    const add = (geos: [THREE.BufferGeometry, THREE.BufferGeometry], list: Prop[], place: (p: Prop) => [V3, V3], reach: number, full: number, lined: number, row = -1) => {
      if (!list.length) return
      for (const g of geos) fades(g, reach, lined)
      const all = list.map((p) => { const [at, size] = place(p); return { m: new THREE.Matrix4().compose(at, p.quat, size), at, d: 0 } }), most = Math.min(all.length, 150), near = new Flock(geos[0], most), far = new Flock(geos[1], most)
      let flat: Flock | null = null
      if (row >= 0 && painter) {
        this.pictures ??= new StandIns(3); flat = new Flock(this.pictures.take(painter, geos[1], row, reach), Math.min(all.length, 300), false); this.near.add(flat.mesh)
        for (const g of geos) g.setAttribute('aSwaps', new THREE.InstancedBufferAttribute(new Float32Array([1]), 1, false, 1e6))
      }
      this.wild.push({ near, far, flat, all, reach, full, lined }); this.near.add(near.mesh, far.mesh)
    }
    const some = (kind: Prop['kind'], n = 1, i = 0) => planet.props.filter((p) => p.kind === kind && Math.floor(p.tint * 997) % n === i), low = (p: Prop, y: number) => p.pos.clone().addScaledVector(v3(0, 1, 0).applyQuaternion(p.quat), y), one = v3(1, 1, 1)
    const sets = (make: () => THREE.BufferGeometry[], kind: Prop['kind'], place: (p: Prop) => [V3, V3], reach: number, full: number, lined = reach, row = -1) => this.pair(make).forEach((g, i, l) => add(g, some(kind, l.length, i), place, reach, full, lined, row < 0 ? row : row + i))
    sets(() => [buildMesa(c, 0), buildMesa(c, 1)], 'mesa', (p) => [p.pos, p.half], 420, 75)
    sets(() => [buildArch(c)], 'arch', (p) => [p.pos, v3(p.half.x, p.half.y, p.half.z * 2)], 420, 70)
    sets(() => buildBoulders(c), 'rock', (p) => [p.pos, v3(p.half.x, p.half.x, p.half.x)], 170, 24, 110)
    sets(() => buildTrees(c, index), 'tree', (p) => { const h = p.half.y * 2; return [low(p, -p.half.y + 0.2), v3(h * 1.05, h, h * 1.05)] }, 300, 30, 16, 0)
    sets(() => [buildStack(c, index)], 'stack', (p) => [p.pos, p.half], 300, 60)
    sets(() => [buildDead(index)], 'dead', (p) => { const h = p.half.y * 1.7; return [low(p, -p.half.y + 0.2), v3(h, h, h)] }, 180, 30, 16, 2)
    sets(() => [buildLog(c, index)], 'log', (p) => [p.pos, v3(p.half.x, 1, 1)], 70, 22)
    sets(() => [buildPole()], 'pole', (p) => [p.pos, one], 220, 25)
    sets(() => [buildHulk(c)], 'hulk', (p) => [p.pos, one], 150, 35)
    sets(() => [buildBones()], 'bones', (p) => [low(p, -p.half.y), one], 160, 32)
    sets(() => buildJunk(c), 'junk', (p) => [low(p, -p.half.y + 0.4), one], 62, 18, 40)
    this.litter = this.pair(() => buildPlants(c, index)).map(([a, b]) => ({ near: new Flock(a, 110, false), far: new Flock(b, 420, false) }))
    this.litter.forEach((l, i) => { this.near.add(l.near.mesh, l.far.mesh); if (PLANTS[i] !== 'reed' && PLANTS[i] !== 'shrub') for (const o of [l.near.mesh, l.far.mesh]) o.traverse((q) => q.layers.set(1)) }) // too small to matter in a reflection
    this.bits = buildTrim(c.rock).map((g, i) => { const f = new Flock(g, TRIM[i] === 'bolt' ? 900 : 260, TRIM[i] !== 'bolt' && TRIM[i] !== 'shell'); f.mesh.layers.set(1); this.near.add(f.mesh); return f })
    for (const p of planet.props) if (p.kind === 'tree' || p.kind === 'dead') this.shade.add(p.pos, p.half.y)
    this.lanes()
  }

  /** Dirt roads, with the wires over them. In pieces, so what is behind you is left out. */
  private lanes() {
    const { planet } = this, c = planet.def.colors, earth = new THREE.Color(c.mid).lerp(new THREE.Color(c.rock), 0.35).getHex()
    for (const { path, poles } of planet.roads) {
      const rows = path.flatMap((d, i) => {
        const n = path[i + 1], e = flatten((n ?? d).clone().sub(n ? d : path[i - 1]), d).normalize()
        return (n ? [0, 0.5] : [0]).map((t) => { const m = n ? d.clone().lerp(n, t).normalize() : d, k = Math.min(1, (i + t) / 2, (path.length - 1 - i - t) / 2), wob = Math.sin((i + t) * 1.3) * 0.25; return [-2.1 - wob, -1.25, -0.62, 0.62, 1.25, 2.1 - wob].map((x, j) => { const q = step(m, e, x, 0, planet.def.radius), edge = j === 0 || j === 5; return q.multiplyScalar(planet.ground(q) + (edge ? -0.06 : 0.07 * k - 0.05 * (1 - k))) }) })
      })
      for (let s = 0; s < rows.length - 1; s += 20) {
        const part = rows.slice(s, s + 21), mid = part[part.length >> 1][2].clone(), k = new Kit(`road-${s}`), put = (q: V3) => q.clone().sub(mid)
        k.paint(earth, { skin: 'sand', rough: 0.95 }).strip(part.map((r) => r.map(put)), mid.clone().multiplyScalar(-0.05), [1, 0.72, 0.95, 0.72, 1])
        const mesh = new THREE.Mesh(letGo(k.done()), stuff); mesh.receiveShadow = true; mesh.position.copy(mid); this.near.add(mesh); this.camps.push(mesh)
      }
      for (let i = 0; i < poles.length - 1; i += 2) {
        const mid = poles[i].clone(), k = new Kit('wire').paint(0x1d1a1e, { rough: 0.9 })
        for (let j = i; j < Math.min(i + 2, poles.length - 1); j++) {
          const a = planet.props.find((p) => p.pos === poles[j])!, b = planet.props.find((p) => p.pos === poles[j + 1])!; if (a.pos.distanceTo(b.pos) > 45) continue
          for (const w of WIRES) { const p = v3(...w).applyQuaternion(a.quat).add(a.pos), q = v3(...w).applyQuaternion(b.quat).add(b.pos), up = p.clone().normalize(); k.tube([0, 0.17, 0.34, 0.5, 0.66, 0.83, 1].map((t) => { const o = p.clone().lerp(q, t).addScaledVector(up, -4 * t * (1 - t) * 0.75).sub(mid); return [o.x, o.y, o.z] as [number, number, number] }), 0.022, 3) }
        }
        if (!k.size) continue
        const mesh = new THREE.Mesh(letGo(k.done()), stuff); mesh.position.copy(mid); this.near.add(mesh); this.camps.push(mesh)
      }
    }
  }

  /** How thick the small plants grow, 0 to 1. */
  lush = 1
  /** How far off things are still drawn in full and inked, 1 is as far as it goes. */
  detail = 1
  private swap = 80; private swapped = 0
  /** How far off small things are drawn, 1 is as far as it goes. */
  small = 1
  /** How far off small parts are still drawn, 1 is as far as it goes. */
  fine = 1
  /** How much there is to see, by graphics level: 0 low, 1 medium, 2 high. Takes effect at once. */
  rich(level: number) { this.small = [0.75, 0.9, 1][level]; this.swap = [68, 74, 82][level]; this.detail = [0.4, 0.65, 1][level]; this.lush = [0.35, 0.7, 1][level]; this.fine = [0.35, 0.65, 1][level]; this.seen.set(1e9, 0, 0); this.trod.set(1e9, 0, 0) }
  private shade = new Near<number>(10)
  private beds = new Map<number, { q: THREE.Quaternion; at: V3; size: number; kind: number; need: number }[]>()
  /**
   * What grows in one square of ground. Where things grow is decided by the place itself: height over the water, slope, shade,
   * and patches that are lush or bare. `need` is how lush the settings must be for it to show.
   */
  private bed(f: number, i: number, j: number) {
    const key = (f * GRID + j) * GRID + i, old = this.beds.get(key); if (old) return old
    const { planet } = this, { def } = planet, R = def.radius, out: { q: THREE.Quaternion; at: V3; size: number; kind: number; need: number }[] = [], r = makeRng(key + this.index * 7e6), dir = v3(), n = v3(), a = planet.gridDir(f, i, j, v3()), ex = planet.gridDir(f, i + 1, j, v3()).sub(a), ey = planet.gridDir(f, i, j + 1, v3()).sub(a)
    if (this.beds.size > 2600) this.beds.clear()
    const site = planet.sites.find((s) => s.dir.distanceTo(a) * R < s.radius + 6), thick = green(a)
    for (let k = 0; k < 13; k++) {
      const x = r(), y = r(), roll = r(), pick = r(), big = r(), yaw = r() * 6.28, need = r()
      dir.copy(a).addScaledVector(ex, x).addScaledVector(ey, y).normalize()
      const h = planet.ground(dir, n), wet = h - R - def.sea, level = n.dot(dir); if (wet < 0.12 || level < 0.72) continue
      const at = dir.clone().multiplyScalar(h); let trunk = 99; this.shade.find(at, 9, (high, d) => { trunk = Math.min(trunk, Math.hypot(d, 0) - high * 0.7) })
      const flat = dir.clone().multiplyScalar(R); let road = 9; planet.track.find(flat, 9, (_w, d) => { road = Math.min(road, d) })
      const shore = smooth(2.2, 0.3, wet), shady = trunk < 4 ? 1 : 0
      if (road < 2.5 || roll > 0.17 + smooth(0.15, 0.7, thick) * 0.85 + shore * 0.4 + shady * 0.45 + (road < 5 ? 0.15 : 0)) continue
      let kind: Plant = pick < 0.5 ? 'tuft' : pick < 0.68 ? 'tall' : pick < 0.8 ? 'stones' : pick < 0.87 ? 'flower' : pick < 0.92 ? 'shrub' : pick < 0.96 ? 'bush' : 'twigs'
      if (shore > 0.5) kind = pick < 0.62 ? 'reed' : pick < 0.8 ? 'stones' : 'tuft'; else if (shady) kind = pick < 0.34 ? 'tuft' : pick < 0.56 ? 'shrub' : pick < 0.74 ? 'flower' : pick < 0.9 ? 'twigs' : 'tall'; else if (thick < 0.3) kind = pick < 0.5 ? 'stones' : pick < 0.8 ? 'tuft' : 'twigs'; else if (level < 0.86) kind = pick < 0.7 ? 'stones' : 'tuft'
      if (site) { const edge = site.dir.distanceTo(dir) * R / site.radius; if (edge < 0.95 && (site.kind === 'pad' ? edge < 0.5 : pick > 0.5 || kind === 'shrub' || kind === 'reed' || planet.props.some((p) => !p.soft && p.pos.distanceTo(at) < p.half.x + 1.6))) continue; if (edge < 0.95 && kind === 'tall') kind = 'tuft' }
      const s = (0.6 + big * 0.6) * (kind === 'shrub' ? 1 + big * 0.25 : 1)
      const put = (at: V3, size: number, turn: number, need: number) => out.push({ q: new THREE.Quaternion().setFromUnitVectors(Y, n.clone().lerp(dir, 0.5).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(Y, turn)), at, size, kind: PLANTS.indexOf(kind), need })
      put(at, s, yaw, need)
      // Nothing that spreads by seed stands alone.
      if (kind === 'tuft' || kind === 'tall' || kind === 'flower' || kind === 'reed') for (let m = 0, c = 1 + Math.floor(big * 3); m < c; m++) { const t = r() * 6.28, d = 0.35 + r() * 0.75, q = at.clone().addScaledVector(ex, Math.cos(t) * d * R / 4.9).addScaledVector(ey, Math.sin(t) * d * R / 4.9).normalize(); put(q.multiplyScalar(planet.ground(q)), s * (0.5 + r() * 0.4), t, 0.25 + r() * 0.75) }
    }
    this.beds.set(key, out); return out
  }
  private sprouts = new Spares(); private chipped = new Spares()
  private grow(l: V3) {
    this.sprouts.reset()
    const { planet } = this, up = l.clone().normalize(), near: Copy[][] = PLANTS.map(() => []), far: Copy[][] = PLANTS.map(() => []), size = v3(), close = 8 + this.lush * 8, edge = 40 + this.lush * 16, N = Math.ceil(edge / 4.9)
    for (let f = 0; f < 6; f++) {
      const c = planet.cell(f, up); if (!c) continue
      for (let j = Math.max(0, c[1] - N); j < Math.min(GRID, c[1] + N + 1); j++) for (let i = Math.max(0, c[0] - N); i < Math.min(GRID, c[0] + N + 1); i++) for (const o of this.bed(f, i, j)) {
        if (o.need > this.lush) continue
        const d = o.at.distanceTo(l); if (d > edge) continue
        ;(d < close ? near : far)[o.kind].push(this.sprouts.next(d)); this.sprouts.last.m.compose(o.at, o.q, size.setScalar(o.size * smooth(edge, edge - 9, d)))
      }
    }
    const sort = (a: Copy[]) => a.sort((x, y) => x.d - y.d)
    this.litter.forEach((l, i) => { l.near.show(sort(near[i]), i === STONES ? close : 0); l.far.show(sort(far[i]), 0) })
    this.bolt(l)
  }

  cull(sight: Sight) { if (this.near.visible) { for (const w of this.wild) { w.near.cull(sight); w.far?.cull(sight); w.flat?.cull(sight) } for (const l of this.litter) { l.near.cull(sight); l.far.cull(sight) } for (const b of this.bits) b.cull(sight); this.dim(sight) } }
  private turn = -1
  /** Camps whose shadow falls out of sight are left out of the shadow picture. */
  private dim(sight: Sight) { if (this.turn === sight.turn) return; this.turn = sight.turn; for (const m of this.camps) { m.userData.casts ??= m.castShadow; if (m.userData.casts) { const b = m.geometry.boundingSphere!; BALL.set(b.center, b.radius); BALL.center.add(m.position); m.castShadow = sight.shades(BALL) } } }

  /** Free everything that was made for this planet alone. */
  dispose() { this.leave(); this.pictures?.dispose(); this.fauna?.dispose(); this.root.removeFromParent(); this.root.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) { o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose() } }) }

  update(cam: V3) {
    const l = v3().subVectors(cam, this.root.position), r = l.length(), close = r < this.planet.def.radius + 900
    const haze = smooth(260, 600, r - this.planet.def.radius); this.halo.visible = haze > 0; (this.halo.material as THREE.MeshBasicMaterial).opacity = 0.22 * haze // takes over from the glow of the sky
    if (!close) { this.near.visible = false; this.far.visible = true; this.leave(); return }
    if (!this.built) { this.built = true; this.todo = [...this.planet.sites.map((s) => () => { this.camp(s); this.life(s) }), () => this.wilds()] }
    do this.todo.shift()?.(); while (this.todo.length && r < this.planet.def.radius + 90)
    // Hide ground beyond the horizon.
    const R = this.planet.def.radius, edge = Math.acos(clamp((R - 30) / r, -1, 1)) + 0.55
    l.divideScalar(r)
    // Coming in from space, a few pieces a frame are plenty. Standing on it, all of it is needed now.
    const ready = this.printGround(v3().copy(l).multiplyScalar(r), l, Math.cos(Math.min(Math.PI, edge)), r < R + 90) && !this.todo.length
    if (ready) { this.near.visible = true; this.far.visible = false }
    l.multiplyScalar(r)
    // From high up a flat tree would show that it is flat, so the real ones reach further the higher you are. A scope brings them closer.
    const swap = this.swap * near.zoom + Math.max(0, r - R - 25) * 8; surf.uSwap.value.set(swap, swap * 1.15)
    if (l.distanceTo(this.seen) > 10 || Math.abs(swap - this.swapped) > 10) {
      this.swapped = swap
      this.seen.copy(l)
      const more = Math.max(0, r - R) * 3, sort = (a: Copy[]) => a.sort((x, y) => x.d - y.d)
      for (const w of this.wild) { const near: Copy[] = [], far: Copy[] = [], flat: Copy[] = []; for (const o of w.all) { o.d = o.at.distanceTo(l); if (w.flat && o.d > swap - 11 && o.d < w.reach * (w.reach < SMALL ? this.small : 1) + more + 10) flat.push(o); if (w.flat && o.d > swap * 1.15 + 11) continue; if (o.d < w.full * this.detail) near.push(o); else if (o.d < w.reach * (w.reach < SMALL ? this.small : 1) + more + 10) far.push(o) } w.near.show(sort(near), w.lined); w.far?.show(sort(far), w.lined * this.detail + 10); w.flat?.show(sort(flat), 0) }
    }
    surf.uFar.value.set(Math.max(0, r - R) * 3, this.detail, LINED * near.zoom, this.small)
    this.settle(l); if (!this.bolted) { this.bolted = true; if (this.bits.length) this.bolt(l) }
    for (const m of this.camps) { const b = m.geometry.boundingSphere!; const at = v3().addVectors(m.position, b.center); m.visible = !sunk(l, at, b.radius, R + this.planet.def.sea); const pen = m.children.find((x) => x.name === 'line'); if (pen) pen.visible = at.distanceTo(l) - b.radius < LINED * near.zoom }
    const low = r - R < 70 && this.lush > 0
    for (const { near, far } of this.litter) { near.mesh.visible = low && near.size > 0; far.mesh.visible = low && far.size > 0 }
    for (const b of this.bits) b.mesh.visible = low && b.size > 0
    if (low && l.distanceTo(this.trod) > 4) { this.trod.copy(l); this.grow(l) }
  }
}

const BALL = new THREE.Sphere()
/** Takes the pictures of far trees. Without one (in tests) trees stay whole. */
let painter: THREE.WebGLRenderer | null = null
/** The people of one planet as seen from far off. Those of the next planet are only made once you are on your way there. */
const folkOf = (d: PlanetDef) => d.folk ?? d.biome
const crowd = (biome: number) => [0, 1, 2].flatMap((k) => [0, 1, 2].map((w) => () => void bodyOf(k, biome, w)))
/** Within this distance camps are shown in full. */
const FULL = 60
const STOLEN: Partial<Record<GunId, number>> = { carbine: 0, scatter: 1, rail: 2 }
/** Where the ground is under a point, and which way it faces. */
const landOn = (p: Planet): Ground => (at, n) => { at.normalize(); at.multiplyScalar(p.ground(at, n)) }
/** One thing standing in the world. */
class ThingView {
  readonly root = new THREE.Group()
  private mesh: THREE.Object3D; private who: PersonView | null = null
  private state: string
  constructor(readonly t: Thing, private center: V3, private land: Ground) {
    this.state = this.key; this.mesh = this.make(); this.root.add(this.mesh)
    this.root.position.copy(t.pos).add(center); this.root.quaternion.copy(frame(t.up, t.facing))
  }
  private get key() { return `${this.t.look}|${this.t.spent}` }
  private make(): THREE.Object3D {
    const { t } = this
    if (t.look === 'memory') return new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), new THREE.MeshBasicMaterial({ color: 0x9fd8ff }))
    if (t.gun) { // lies on its side in the light of its own importance
      const g = new THREE.Group(), p = buildGun(fit(t.gun).look!), tilt = new THREE.Group(), c = RARITIES[t.gun.rarity].color, high = 0.9 + t.gun.rarity * 0.9
      for (const [geo, at, i] of [[p.frame, [0, 0, 0], 0], [p.slide, p.slideAt, 1], [p.mag, p.magAt, 2], [p.stock, [0, 0, 0], 3]] as const) { if (!geo) continue; const m = ink(new THREE.Mesh(geo, stuff)); fitOut(m, p.marks[i]); m.position.set(at[0], at[1], at[2]); tilt.add(m) }
      tilt.scale.setScalar(p.long ? 1.7 : 2.4); tilt.rotation.z = 0.5; tilt.position.y = 0.55; tilt.position.z = p.long ? 0.3 : 0.1
      const beam = new THREE.Mesh(BEAM, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.scale.set(0.05 + t.gun.rarity * 0.015, high, 0.05 + t.gun.rarity * 0.015); beam.position.y = high / 2
      g.add(tilt, beam); return g
    }
    if (t.look.startsWith('person:')) {
      this.who = new PersonView(t.look.slice(7), this.land); return this.who.mesh
    }
    return ink(new THREE.Mesh(shape('thing-' + this.key, () => buildThing(t.look, !t.spent)), stuff))
  }
  update(eye: V3, time: number, dt: number, saying: string, dust: (at: V3, up: V3) => void, fire: (at: V3) => void) {
    const { t } = this
    this.root.visible = !t.gone && t.look !== 'nothing'
    if (this.state !== this.key) { this.state = this.key; this.root.remove(this.mesh); this.mesh = this.make(); this.root.add(this.mesh) }
    if (t.gun) this.mesh.children[0].rotation.y = time * 0.9
    if (t.look === 'floater') { this.mesh.position.y = 1.6 + ((t.pos.x * 3) % 1) + Math.sin(time * 0.5 + t.pos.z) * 0.7; this.mesh.rotation.set(time * 0.13, time * 0.2 + t.pos.x, 0.3) }
    if (t.look === 'turret') this.root.quaternion.copy(frame(t.up, t.facing))
    if (t.look === 'drill') { this.mesh.position.set(0, 0, 0); if (!t.verb) this.mesh.position.x = Math.sin(time * 60) * 0.02 }
    if (t.look === 'panel' && !t.spent) fire(this.root.position.clone().addScaledVector(t.up, 1.35))
    if (t.look === 'memory') { this.mesh.position.y = 1.3 + Math.sin(time * 1.6) * 0.12; this.mesh.rotation.y = time; if (Math.random() < 0.4) dust(this.root.position.clone().addScaledVector(t.up, 0.6 + Math.random() * 1.4), t.up) }
    if (this.who) {
      if (!t.id.startsWith('crew-')) { this.root.position.lerp(t.pos.clone().add(this.center), 0.35); this.root.quaternion.slerp(frame(t.up, t.facing), 0.15) }
      if (this.root.visible) this.who.update(this.root, v3().subVectors(this.root.position, this.center), t.up, eye, time, dt, saying === t.look.slice(7))
    }
  }
}
const POOL = (() => { const s = new THREE.Shape(); for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI * 2, r = 1 + Math.sin(a * 3 + 1) * 0.09 + Math.sin(a * 5) * 0.06; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r) } return new THREE.ShapeGeometry(s, 1).rotateX(-Math.PI / 2) })()
/** The printed lake is wide enough that it has to follow the curve of the planet, or its rim would hang in the air. */
const LAKE_R = 12.4, LAKE = (() => { const g = new THREE.RingGeometry(0, LAKE_R, 40, 6).rotateX(-Math.PI / 2), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setY(i, -(p.getX(i) ** 2 + p.getZ(i) ** 2) / 1200); g.computeVertexNormals(); return g })()
const BEAM = new THREE.CylinderGeometry(1, 1.5, 1, 10, 1, true)

/** Puts the small parts of a gun on it: one draw for all the screws, one for all the slots, and so on. */
export function fitOut(on: THREE.Object3D, marks: Mark[]) {
  TINY.forEach((t, i) => {
    const mine = marks.filter((o) => o.kind === t); if (!mine.length) return
    const o = new THREE.InstancedMesh(tinies()[i], bulk, mine.length); mine.forEach((q, j) => o.setMatrixAt(j, q.m)); o.computeBoundingSphere(); o.receiveShadow = true; o.name = 'tiny'; on.add(o)
  })
}
function shipModel() {
  const g = new THREE.Group(), marks: Mark[] = [], skin = inked({}, {}, true), body = ink(new THREE.Mesh(buildShip(marks), skin), true, outlineWhole), signs = new Signs(), bolts = new THREE.InstancedMesh(buildTrim(0)[0], skin, marks.length)
  marks.forEach((o, i) => bolts.setMatrixAt(i, o.m)); bolts.computeBoundingSphere(); bolts.layers.set(1); bolts.receiveShadow = true
  signs.put('ship', [0, 0.66, 3.65], 1.2).put('total', [0, 0.32, 3.65], 0.66, [0, 0, 0.05])
  for (const s of [-1, 1]) signs.put('ship', [s * 1.01, 0.02, -2.72], 1.15, [0, s * 1.696, 0])
  body.add(signs.done(), bolts); g.add(body)
  // Far away nobody can tell one sheet from the next.
  Kit.far = true; const far = ink(new THREE.Mesh(buildShip(), skin), true, outlineWhole); Kit.far = false; far.visible = false; g.add(far)
  const legs = LEGS.map((l, i) => { const m = ink(new THREE.Mesh(buildLeg(i), skin), true, outlineWhole); m.position.set(...l.at); g.add(m); return m })
  // Fire: a pale core in a blue sleeve, both fading out towards the end.
  const jet = (r: number, c: number) => { const o = new THREE.CylinderGeometry(0.02, r, 1, 14, 5, true), y = o.getAttribute('position'), col = new THREE.Color(), a = new Float32Array(y.count * 3); for (let i = 0; i < y.count; i++) col.set(c).multiplyScalar((0.5 - y.getY(i)) ** 1.4).toArray(a, i * 3); o.setAttribute('color', new THREE.BufferAttribute(a, 3)); return new THREE.Mesh(o, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })) }
  const flames = ENGINES.map(([x, y]) => { const f = jet(0.5, 0x2f8cff), hot = jet(0.3, 0xd8f4ff); hot.scale.y = 0.6; hot.position.y = -0.2; f.add(hot); f.rotation.x = Math.PI / 2; f.position.set(x, y, 4); g.add(f); return f })
  return { g, body, far, legs, flames, bolts, up: 0 }
}


export class View {
  readonly renderer: THREE.WebGLRenderer
  readonly camera = new THREE.PerspectiveCamera(80, 1, 0.08, 14000)
  shakeScale = 1
  /** Lower the resolution by itself when frames are slow. */
  adaptive = true
  private roof = 1
  baseFov = 80
  private wide = 80
  /** The front page looks through its own lens, with no hands in the picture. Zero in play. */
  posed = 0
  private scene = new THREE.Scene()
  private planets: PlanetView[]
  private worlds = new Worlds((look) => ground({ ...look, far: true }), letGo)
  private grunts = new Map<Grunt, FoeView>()
  private ship = shipModel()
  private hemi = new THREE.HemisphereLight(0xffffff, 0x8a7d72, 0.25)
  private sun = new THREE.DirectionalLight(0xffe2b8, 3.4)
  private stars: THREE.Points
  private gun = new THREE.Group()
  private arms: Record<string, { g: THREE.Group; parts: GunParts | null; slide?: THREE.Mesh; mag?: THREE.Mesh; stock?: THREE.Mesh }> = {}
  private left: THREE.Mesh
  /** What you took, in your other hand. */
  private off = new THREE.Group(); private offWhat: Loot | null = null
  private rope: THREE.Mesh; private claw: THREE.Mesh
  private lasers: THREE.Mesh[] = []
  private fling = new Map<Thrown, THREE.Mesh>()
  private tug: { from: V3; t: number; mesh: THREE.Mesh } | null = null
  private raise = 0; private lean = 0; private rush = 0
  private muzzle: THREE.Mesh
  private scraps = new Scraps(BIT)
  private up = v3(0, 1, 0)
  private weight = { yaw: new Spring(150, 15), pitch: new Spring(150, 15), rise: new Spring(95, 11), side: new Spring(70, 11) }; private faced = v3(0, 0, -1); private pitched = 0; private slope = 0
  private shake = 0; private kick = 0; private flash = 0; private dip = 0; private bob = 0; private blend = 1
  private from = { pos: v3(), quat: new THREE.Quaternion() }
  private scale = 1; private slow = 0; private quick = 0
  private sky: Sky; private time = 0
  /** Only its colour counts. How thick the air is, is decided in air.ts. */
  private fog = new THREE.Fog(0)
  private post: Post
  private dust = new Particles()
  private smoke = 0; private trail = 0
  private mirror: Mirror
  private frustum = new THREE.Frustum(); private sight = new Sight()
  readonly fx: Fx = { ...PRESETS.high }
  readonly sunDir = v3(0.62, 0.5, 0.72).normalize()

  constructor(private game: Game, canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' })
    painter = this.renderer; this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.planets = game.bodies.map((b) => new PlanetView(b.planet)); crowd(folkOf(this.planets[game.body].planet.def)).forEach((f) => f())
    this.scene.fog = this.fog
    this.sun.castShadow = true
    const phone = matchMedia('(pointer: coarse)').matches
    Object.assign(this.sun.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH, near: NEAR, far: FAR })
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05
    this.sky = new Sky(this.renderer, this.sunDir)
    this.scene.add(this.sky.mesh, this.sky.tops, ...this.planets.map((p) => p.root), this.hemi, this.sun, this.sun.target, this.ship.g, this.camera)

    const rng = makeRng('stars'), pts: number[] = []
    for (let i = 0; i < 1800; i++) { const d = v3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize().multiplyScalar(9000); pts.push(d.x, d.y, d.z) }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }))
    this.stars.frustumCulled = false
    this.scene.add(this.stars, this.scraps.mesh, this.worlds.root)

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
    if (this.fx.particles && Math.random() < 0.05 * this.fx.particles) this.dust.add(at.clone().add(this.any(0.2 * size)), up.clone().multiplyScalar(3).add(this.any(1.3)), { color: 0xff8a2a, size: 0.045, to: 0.015, life: 1.6 + Math.random() * 1.6, glow: 1, power: 3, fall: -0.5 }, up) // embers
    if (Math.random() < 0.25) this.dust.add(at.clone().add(this.any(0.2)).addScaledVector(up, 0.4), up.clone().multiplyScalar(1.9).add(this.any(0.3)), { color: 0x3a3230, size: 0.3 * size, to: 1.3 * size, life: 1.8 })
  }
  private lastArm: Held = issue('pistol')
  private arm(h: Held) {
    const sort = h.def.look ? undefined : STOLEN[h.id as GunId], key = sort === undefined ? JSON.stringify(h.def.look) : `stolen-${sort}-${folkOf(this.game.phys.planet.def)}`
    if (!this.arms[key]) {
      const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, at: readonly number[]) => { const o = ink(new THREE.Mesh(geo, stuff), false); o.receiveShadow = true; o.position.set(at[0], at[1], at[2]); g.add(o); return o }
      if (sort !== undefined) { add(arm(sort, folkOf(this.game.phys.planet.def)), [0, 0.065, -0.1]); this.arms[key] = { g, parts: null } } else {
        const parts = buildGun(h.def.look!), frame = add(parts.frame, [0, 0, 0]), slide = add(parts.slide, parts.slideAt), mag = add(parts.mag, parts.magAt), stock = parts.stock && add(parts.stock, [0, 0, 0])
        for (const [i, o] of [frame, slide, mag, stock].entries()) if (o) fitOut(o, parts.marks[i])
        this.arms[key] = { g, parts, slide, mag, stock }
      }
      g.traverse((o) => o.layers.set(1)); this.gun.add(g)
    }
    for (const k in this.arms) this.arms[k].g.visible = k === key
    return this.arms[key]
  }
  /** A picture of a gun on its side, for the gun screen. */
  gunPicture(look: GunLook): string {
    const W = 768, H = 320, r = this.renderer, s = new THREE.Scene(), g = new THREE.Group(), p = buildGun(look), sun = new THREE.DirectionalLight(0xffe2b8, 5.5), back = new THREE.DirectionalLight(0x9fc4d8, 2.4)
    for (const [i, [geo, at]] of ([[p.frame, [0, 0, 0]], [p.slide, p.slideAt], [p.mag, p.magAt], [p.stock, [0, 0, 0]]] as const).entries()) { if (!geo) continue; const m = ink(new THREE.Mesh(geo, stuff), false); fitOut(m, p.marks[i]); m.position.set(at[0], at[1], at[2]); g.add(m) }
    g.traverse((o) => o.layers.enable(0)); s.add(g, sun, back, new THREE.HemisphereLight(0xfff0dc, 0x6b5a48, 2.6)); sun.position.set(3, 4, -2); back.position.set(1, 1, 4); s.environment = this.scene.environment; s.environmentIntensity = this.scene.environmentIntensity
    const box = new THREE.Box3().setFromObject(g), mid = box.getCenter(v3()), size = box.getSize(v3()), cam = new THREE.PerspectiveCamera(14, W / H, 0.05, 50), t = Math.tan((7 * Math.PI) / 180)
    cam.position.set(Math.max(size.y / 2, (size.z / 2) * (H / W)) * 1.08 / t + size.x / 2, 0, 0).add(mid); cam.position.y += size.y * 0.5; cam.lookAt(mid)
    const to = new THREE.WebGLRenderTarget(W, H), was = r.getRenderTarget(), ground = r.getClearColor(new THREE.Color()), clear = r.getClearAlpha(), px = new Uint8Array(W * H * 4)
    r.setRenderTarget(to); r.setClearColor(0, 0); r.clear(); r.render(s, cam); r.readRenderTargetPixels(to, 0, 0, W, H, px); r.setRenderTarget(was); r.setClearColor(ground, clear)
    to.dispose(); sun.dispose(); back.dispose(); for (const geo of [p.frame, p.slide, p.mag, p.stock]) geo?.dispose(); g.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose() })
    const full = document.createElement('canvas'), c = document.createElement('canvas'); full.width = W; full.height = H; c.width = W / 2; c.height = H / 2
    const q = full.getContext('2d')!, im = q.createImageData(W, H)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4; for (let k = 0; k < 3; k++) im.data[b + k] = 255 * Math.pow(px[a + k] / 255, 1 / 2.2); im.data[b + 3] = px[a + 3] }
    q.putImageData(im, 0, 0); c.getContext('2d')!.drawImage(full, 0, 0, W / 2, H / 2); return c.toDataURL()
  }
  private lootMesh(l: Loot, crew: number) {
    return ink(new THREE.Mesh(l.what === 'door' ? door(crew) : l.what === 'plate' ? plate(crew) : arm(STOLEN[l.gun!.id as GunId] ?? 0, crew), stuff))
  }
  /** Stretch a box between two points. */
  private span(m: THREE.Mesh, a: V3, b: V3, w: number) { m.visible = true; m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(w, w, a.distanceTo(b)); m.lookAt(b) }

  /** Steps below the usual level to start at, after the phone closed the page for using too much memory. */
  careful = 0
  private phone = false; private level = 2; private auto = true
  /** 0 picks a level by itself and steps down when frames are slow. 1 to 3 are low, medium and high. `tweak` is for measuring one effect (scripts/visuals.mjs). */
  quality(choice: number, tweak: Partial<Fx> = {}) {
    this.auto = choice === 0
    this.level = choice ? choice - 1 : Math.max(0, (this.phone ? 1 : 2) - this.careful)
    this.scale = this.phone ? 1 : 0.85; this.roof = 1; this.slow = this.quick = 0
    this.setFx({ ...PRESETS[LEVELS[this.level]], ...tweak }); this.resize()
  }

  /** Takes the colour picture off a target again: three.js insists on one, but only the depth is read. */
  private depthOnly(t: THREE.WebGLRenderTarget) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext, color = (this.renderer.properties.get(t.texture) as { __webglTexture?: WebGLTexture }).__webglTexture; if (!color) return
    this.renderer.setRenderTarget(t); const to = (x: WebGLTexture | null) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0)
    to(null); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) gl.deleteTexture(color); else to(color)
    this.renderer.setRenderTarget(null)
  }
  setFx(change: Partial<Fx>) {
    const fx = Object.assign(this.fx, change)
    surf.uGrain.value = fx.noise; surf.uNoise.value = fx.drawn; surf.uNormal.value = fx.normals; surf.uRough.value = fx.rough; surf.uHollow.value = fx.ao ? 1 : 0; surf.uThin.value = fx.sss; surf.uToon.value = fx.toon; for (const p of pens) p.visible = fx.ink > 0
    near.at = [6, 9, 16][fx.parts]
    for (const p of this.planets) p.rich(fx.parts)
    this.sky.clouds = fx.sky
    // Over 2, the edge gets softer with distance (see shadow.ts). The lowest level has one even softness.
    const map = [1024, 1536, 2560][fx.shadows], shadow = this.sun.shadow
    shadow.radius = [2, 3, 3][fx.shadows]
    if (shadow.mapSize.x !== map) {
      shadow.mapSize.setScalar(map); shadow.map?.depthTexture?.dispose(); shadow.map?.dispose()
      // three.js would add a full-colour picture that nobody looks at, and twice the depth that is needed.
      const t = (shadow.map = new THREE.WebGLRenderTarget(map, map, { format: THREE.RedFormat })), d = (t.depthTexture = new THREE.DepthTexture(map, map, THREE.UnsignedShortType)); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; this.renderer.initRenderTarget(t); this.depthOnly(t); shadow.camera.updateProjectionMatrix()
    }
    this.dust.density = fx.particles
    this.mirror.part = [0, 0.25, 0.35, 0.5][fx.mirror]; this.mirror.resize()
    this.post.set(fx)
  }

  private any = (speed: number) => v3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random()))
  /** Glowing sparks, with solid scraps among them when `scraps` is set. */
  private burst(at: V3, color: number, n: number, speed: number, size: number, scraps = 0) {
    for (let i = 0; i < n; i++) this.dust.add(at, this.any(speed * 1.4), { color, size: size * (1.2 + Math.random() * 1.6), life: 0.3 + Math.random() * 0.4, glow: 1, power: 3, fall: 12 }, this.up)
    for (let i = 0; i < scraps; i++) this.scraps.toss(at, color, size * (0.5 + Math.random()), this.any(speed), 0.3 + Math.random() * 0.35)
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
        this.scraps.streak(from, e.to, gun.through ? 0.09 : gun.pellets > 1 ? 0.014 : 0.025, e.element ? ELEMENTS[e.element].color : 0xfff0b8, gun.through ? 0.16 : 0.06)
        if (e.solid) { this.burst(e.to, 0xffc070, 5, 5, 0.05, 3); this.cloud(e.to, 4, 2, 0.3, 0xcdb89a, 0.7) }
        if (!e.first || this.game.player.glass) break // smoke at the muzzle would fill the glass
        this.dust.add(from, d.multiplyScalar(2 / len), { color: 0xffb040, size: 0.5, to: 0.15, life: 0.07, glow: 1, power: 2.5 })
        this.cloud(from, 1, 0.5, 0.1, 0xd8d4cc, 0.5, 0.18)
        break
      }
      case 'hit': { const g = this.game.grunts[this.game.body].find((x) => x.id === e.id), v = g && this.grunts.get(g); if (v instanceof GruntView) v.struck(e.at, e.dir, e.kill ? 1.4 : e.damage / 40) } this.shake += e.kill ? 0.5 : e.crit ? 0.32 : 0.14; this.burst(e.at, e.crit ? 0xffe14a : 0xff5a3c, e.kill ? 22 : e.crit ? 11 : 6, e.kill ? 9 : 6, e.kill ? 0.13 : 0.08, e.kill ? 9 : 2); if (e.weak) this.burst(e.at, 0xcfd8dc, 5, 6, 0.06, 2); if (e.kill) this.cloud(e.at, 8, 3, 0.7, 0x8a3b30, 0.8, 0.45); break
      case 'blocked': this.burst(e.at, 0xfff0b0, 7, 8, 0.05); this.shake += 0.08; break
      case 'moved': {
        const p = this.game.player, at = this.feet(), back = p.vel.clone().normalize().negate()
        if (e.how === 'jump2') { this.cloud(at, 7, 2.5, 0.3, 0xf2ead8, 0.5, 0.6); this.dip = -0.4 }
        if (e.how === 'dash') { this.rush = 1; this.shake += 0.25; for (let i = 0; i < 14; i++) this.dust.add(at.clone().addScaledVector(this.up, 0.2 + Math.random() * 1.3).add(this.any(0.4)), back.clone().multiplyScalar(-6), { color: 0xfff3d0, size: 0.16, to: 0.02, life: 0.28, glow: 1, power: 1.4 }) }
        if (e.how === 'slide') { this.rush = 0.6; this.cloud(at, 8, 3, 0.4) }
        if (e.how === 'hook') { this.rush = 0.8; this.shake += 0.2; this.burst(p.hook!.clone().add(this.game.center), 0xffe9a0, 9, 6, 0.06, 3) }
        break
      }
      case 'grab': { const crew = folkOf(this.game.phys.planet.def), l = this.game.player.loot!, mesh = this.lootMesh(l, crew); this.scene.add(mesh); if (this.tug) this.scene.remove(this.tug.mesh); this.tug = { from: e.at.clone(), t: 0, mesh }; this.shake += 0.6; this.burst(e.at, 0xffd23a, 14, 8, 0.09, 6); break }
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
      case 'cash': for (let i = 0; i < Math.min(7, 2 + e.n / 6); i++) this.scraps.toss(e.at, 0xf0b838, 0.07, this.any(2.4).addScaledVector(this.up, 3), 0.6, 0.26); break
      case 'drop': this.burst(e.at.clone().addScaledVector(this.up, 0.6), RARITIES[e.rarity].color, 8 + e.rarity * 10, 4 + e.rarity * 2, 0.07); if (e.rarity === 4) this.shake += 0.6; break
      case 'throw': this.kick = 1.3; this.shake += 0.25; break
      case 'slam': this.shake += 1; this.burst(e.at, 0xffb040, 26, 11, 0.12, 12); this.cloud(e.at, 9, 4, 0.8); break
      case 'down': this.shake += 1.3; break
      case 'up': this.rush = 1; this.shake += 0.6; break
      case 'arrive': for (let i = 0; i < 34; i++) this.dust.add(e.at.clone().addScaledVector(this.up, Math.random() * 14), v3().copy(this.up).multiplyScalar(-9 - Math.random() * 6), { color: 0xff8a3a, size: 0.5, to: 0.1, life: 0.5 + Math.random() * 0.4, glow: 1, power: 1.6 }); this.cloud(e.at, 6, 3, 0.6, undefined, 1.1); break
      case 'enemyShot': { if (!e.first) break; let who: FoeView | null = null, near = 9; for (const v of this.grunts.values()) { const d = v.root.position.distanceTo(e.at); if (d < near) { near = d; who = v } } if (who) who.kick = 1 } this.dust.add(e.at, v3(), { color: 0xffa030, size: e.kind === 'longshot' && e.armed ? 2.6 : 1.3, to: 0.4, life: 0.12, glow: 1, power: 3 }); break
      case 'spark': this.burst(e.at, 0xff9a3a, 6, 5, 0.06); this.cloud(e.at, 2, 1.5, 0.25, 0xcdb89a, 0.6); break
      case 'hurt': this.shake += e.shield ? 0.35 : 0.65; break
      case 'land': this.dip = Math.min(1, e.speed / 14); this.weight.rise.v -= Math.min(0.9, e.speed * 0.07); this.cloud(this.feet(), Math.min(10, 2 + e.speed * 0.6), 2.2, 0.35); break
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
  private wind = v3(); private sunny = new THREE.Color(); private shady = new THREE.Color(); private gust = 0
  /** Thin veils of dust that the wind drags over the ground in gusts, never right in front of you. */
  private veil(dt: number) {
    const g = this.game, { planet } = g.phys; this.gust += dt * this.fx.particles * 2.2 * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.time * 0.5)) * (1 + Math.sin(this.time * 0.17)))
    for (; this.gust > 1; this.gust--) {
      const eye = v3().subVectors(this.camera.position, g.center), ahead = v3(0, 0, -1).applyQuaternion(this.camera.quaternion); ahead.addScaledVector(this.up, -ahead.dot(this.up)).normalize().applyAxisAngle(this.up, (Math.random() - 0.5) * 2.2)
      const d = eye.addScaledVector(ahead, 11 + Math.random() * 42).addScaledVector(this.wind, -3).normalize(), h = planet.ground(d); if (h < planet.def.radius + planet.def.sea + 0.1) continue
      this.dust.add(d.clone().multiplyScalar(h + 0.6).add(g.center), v3().copy(this.wind).multiplyScalar(1.2), { color: this.mote.set(planet.def.colors.high).lerp(WHITE, 0.25).getHex(), size: 3, to: 8 + Math.random() * 4, life: 4.5 + Math.random() * 2.5, alpha: 0.4, glow: -1 })
    }
  }
  /** Smoke from the huts and light from the engines. */
  private scenery(burn: number, dt: number, alt: number) {
    const g = this.game, { planet } = g.phys
    this.smoke += dt * this.fx.particles; if (alt < 40) this.veil(dt)
    if (this.smoke > 0.5) {
      this.smoke = 0
      if (alt < 300) for (const p of planet.props) if (p.kind === 'hut' && p.pos.distanceToSquared(v3().subVectors(this.camera.position, g.center)) < 250 ** 2) {
        const up = p.pos.clone().normalize(), top = v3(p.half.x * 0.5, p.half.y + 0.4, 0).applyQuaternion(p.quat).add(p.pos).add(g.center)
        this.dust.add(top, up.clone().multiplyScalar(2.6).add(this.any(0.4)), { color: 0x9a938c, size: 0.6, to: 5, life: 6 + Math.random() * 3, alpha: 0.5, fall: -0.35 }, up)
      }
    }
    if (alt < 90 && this.fx.particles) for (const f of this.planets[g.body]?.fires ?? []) { const at = f.clone().add(g.center); if (at.distanceToSquared(this.camera.position) < 70 ** 2) this.flame(at, f.clone().normalize(), 1) }
    this.trail += dt
    if (burn > 0 && this.trail > 1 / 60) {
      this.trail = 0
      for (const f of this.ship.flames) this.dust.add(f.getWorldPosition(v3()), v3().copy(g.ship.vel).multiplyScalar(0.55).add(this.any(1.2)), { color: 0x59c8ff, size: 1.3, to: 0.2, life: 0.35, glow: 1, power: 1.2, alpha: 0.6 })
      if (alt < 14) this.cloud(this.ship.g.position.clone().addScaledVector(this.up, -Math.max(0.5, alt - 1)), 1, 7, 1.2, undefined, 1.2, 0.4)
    }
  }

  private chores: (() => void)[] = []; private prepared: Planet | null = null; private idle = 0
  private stand = new Map<Thing, ThingView>()
  /** Draw whatever planets are printed now. */
  sync() {
    this.game.bodies.forEach((b, i) => {
      const old = this.planets[i]
      if (old.planet === b.planet) return
      old.dispose()
      const p = (this.planets[i] = new PlanetView(b.planet)); p.rich(this.fx.parts); this.scene.add(p.root)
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
    cam.rotateZ(this.lean - this.slope * 0.35)
    const zoom = foot && !me.dead && !this.posed ? me.zoom : 1, s = (this.shake * this.shakeScale * 0.022) / zoom
    near.zoom = zoom
    cam.rotateX((Math.random() - 0.5) * s); cam.rotateY((Math.random() - 0.5) * s); cam.rotateZ((Math.random() - 0.5) * s * 1.6)
    const boost = g.aboard ? smooth(80, SHIP.cruiseHigh * SHIP.boost, g.ship.vel.length()) * 22 : 0
    // Tall screens need a taller view, or you would be looking through a slot.
    const tall = (2 * Math.atan(Math.tan(0.5) / cam.aspect) * 180) / Math.PI
    const fov = Math.min(112, Math.max(this.baseFov, Math.min(98, tall)) + boost * (cam.aspect < 1 ? 0.6 : 1) + (foot ? this.rush * 9 + (me.hook ? 6 : 0) + (me.sliding ? 4 : 0) : 0))
    if (this.posed) { cam.fov = this.posed; cam.updateProjectionMatrix() } else {
      this.wide = lerp(this.wide, fov, damp(foot ? 14 : 6, dt)); const lens = (2 * Math.atan(Math.tan((this.wide * Math.PI) / 360) / zoom) * 180) / Math.PI
      if (Math.abs(cam.fov - lens) > 0.02) { cam.fov = lens; cam.updateProjectionMatrix() }
    }
    const clip = g.aboard && this.blend >= 1 ? 0.8 : 0.08
    if (cam.near !== clip) { cam.near = clip; cam.updateProjectionMatrix() }

    // Sky, fog and light follow where you are.
    const local = v3().subVectors(cam.position, g.center), alt = local.length() - g.phys.planet.def.radius, up = local.normalize()
    this.up.copy(up)
    // On foot the sun never sinks below about 14 degrees for whoever is looking: far places have a long evening, but there is no dark half to stumble round.
    const sd = v3().copy(this.sunDir), low = smooth(620, 60, alt)
    if (sd.dot(up) < LOWEST && low > 0) { const h = lerp(sd.dot(up), LOWEST, low); sd.addScaledVector(up, -sd.dot(up)); if (sd.lengthSq() < 1e-4) sd.set(up.y, up.z, -up.x).cross(up); sd.setLength(Math.sqrt(1 - h * h)).addScaledVector(up, h) }
    this.time += dt
    const out = this.sky.update(this.scene, g.phys.planet, v3().subVectors(cam.position, g.center), up, sd, alt, this.time, g.rules.dark * (1 - smooth(200, 700, alt)), g.edge ? 0.86 : 0, this.fx.haze), dusk = this.sky.dusk
    { // With the effects off: one white-ish sun and an even light from all round. The baked sky light only belongs to the full look.
      const k = g.rules.dark, plain = !this.fx.haze; this.sun.intensity = (plain ? 3 : 3.4) * (1 - k * 0.86); if (plain) this.sun.color.set(0xfff1d6).lerp(MOON, k); else sunlight(dusk, this.sun.color).lerp(MOON, k)
      this.hemi.intensity = plain ? 2.7 * (1 - k * 0.7) : 0.45 + k * 0.12 + out * 0.9; if (plain) this.scene.environmentIntensity = 0
    }
    { // light thrown back by the ground
      const el = Math.max(0, sd.dot(up)), b = surf.uBounce.value, here = this.planets.find((p) => p.planet === g.phys.planet)!
      b.copy(here.underfoot(v3().subVectors(cam.position, g.center))).multiply(this.sun.color).multiplyScalar(this.fx.bounce * (this.sun.intensity / Math.PI) * Math.max(0.3, el) * 2.6 * smooth(260, 30, alt)); surf.uUp.value.copy(up); { const c = here.planet.def.colors; surf.uSkyLow.value.set(c.sky); surf.uSkyUp.value.set(c.deep ?? c.sky); if (!c.deep) surf.uSkyUp.value.multiplyScalar(0.6) } surf.uBand.value = Math.min(0.2, el * 0.62)
    }
    this.fog.color.copy(this.sky.haze)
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
    this.worlds.update(g.distant, cam.position)

    this.ship.bolts.visible = at.ship.distanceToSquared(cam.position) < [7, 12, 20][this.fx.parts] ** 2
    this.ship.g.position.copy(at.ship); this.ship.g.quaternion.copy(at.shipQ); this.ship.g.rotateZ(g.ship.bank)
    const burn = g.ship.state === 'parked' ? 0 : 0.6 + g.ship.speed / 70
    for (const f of this.ship.flames) { f.visible = burn > 0; f.scale.set(1, Math.min(6, burn) * (0.85 + Math.random() * 0.3), 1); f.position.z = ENGINES[0][2] - 0.9 + f.scale.y / 2 }
    { const s = this.ship, away = at.ship.distanceToSquared(cam.position) > 50 ** 2; s.body.visible = !away; s.far.visible = away; s.up = Math.max(0, Math.min(1, s.up + (g.ship.state === 'flying' ? dt : -dt) / 0.9)); const k = smooth(0, 1, s.up); LEGS.forEach((l, i) => { s.legs[i].rotation.set(l.fold[0] * k, l.fold[1] * k, l.fold[2] * k); s.legs[i].position.y = l.at[1] + k * 0.2 }) }

    this.scenery(burn, dt, alt)
    for (const [t, v] of this.stand) if (!g.things.includes(t)) { this.scene.remove(v.root); this.stand.delete(t) }
    for (const t of g.things) {
      let v = this.stand.get(t)
      if (!v) { v = new ThingView(t, g.bodies[t.body].planet.center, landOn(g.bodies[t.body].planet)); this.stand.set(t, v); this.scene.add(v.root) }
      if (t.body === g.body) v.update(cam.position, this.time, dt, g.talk.now?.who ?? '', (at, u) => this.dust.add(at, this.any(0.2), { color: 0x9fd8ff, size: 0.12, to: 0.02, life: 1.4, glow: 1, power: 1.4, fall: -0.4 }, u), (at) => this.flame(at, t.up))
    }
    // Close-up bodies are made ahead, one every few frames, while nobody is shooting.
    if (this.prepared !== g.phys.planet) { this.prepared = g.phys.planet; const b = folkOf(g.phys.planet.def); this.chores = [...crowd(b), ...chores(b)] }
    if (this.chores.length && ++this.idle % 9 === 0 && !g.grunts[g.body].some((e) => e.awake && e.alive)) this.chores.shift()!()
    const seen = cam.position.clone().sub(g.center); this.planets[g.body]?.live(seen, this.time, dt); const crew = folkOf(g.phys.planet.def), live = new Set(g.grunts[g.body])
    // From here on it is known what is in view, so nobody has to move properly where nobody looks.
    cam.updateMatrixWorld()
    const here = this.planets.find((p) => p.planet === g.phys.planet)!, level = g.phys.planet.def.radius + g.phys.planet.def.sea
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    const eye = v3().subVectors(cam.position, g.center), { shine, plane } = this.waterline(here, eye, up, level, alt)
    this.sight.aim(cam, g.center, shine > 0 && this.mirror.part ? plane : null, this.sun.castShadow ? { at: v3().subVectors(aim, g.center), dir: sd, reach: REACH * 1.42 } : null)
    for (const [k, v] of this.grunts) if (!live.has(k)) { this.scene.remove(v.root); v.dispose?.(); this.grunts.delete(k) }
    for (const e of live) {
      let v = this.grunts.get(e)
      if (!v) { v = e instanceof Assessor ? new BossView() : SORT[e.kind] === undefined ? new OtherView(e.kind, crew) : new GruntView(e.kind, crew, landOn(g.phys.planet), e.id, (q, away) => g.phys.nearest(q, away)); this.grunts.set(e, v); this.scene.add(v.root) }
      const p = at.grunt(e), wait = e.alive && !this.sight.sees(BALL.set(p, v instanceof GruntView ? 3 : 12)); v.owed = (v.owed ?? 0) + dt
      if (wait && v.owed < 0.1) { v.root.visible = false; continue }
      if (e.alive && v.root.visible && v.owed < 0.03 && p.distanceTo(seen) > 60 * near.zoom) continue // a figure that small moves thirty times a second at most
      v.update(e, g.center, p, v.owed, seen); v.owed = 0; if (wait) v.root.visible = false
    }
    this.scraps.begin(cam.position, up, dt)
    g.bullets.forEach((b, i) => {
      const long = b.kind === 'longshot' && b.damage > 20, p = SPOT.copy(at.bullet(i)).add(g.center); this.scraps.bullet(p, b.vel, SIZE.set(long ? 0.09 : 0.13, long ? 0.09 : 0.13, long ? 5 : b.kind === 'rusher' ? 0.35 : 0.75), HOT)
      if (dt > 0) this.dust.add(p, NONE, { color: 0xff7a1a, size: 0.5, to: 0.1, life: 0.13, glow: 1, power: 1.6 })
    })
    this.scraps.done()

    this.warnings(g, up); this.flung(g, dt); this.flying(g, dt); this.omens(g, dt); this.laws(g, dt, up); this.heavens(g, dt)

    // The gun in your hand.
    const p = g.player, held = p.empty ? this.lastArm : p.held, d = held.def, a = this.arm(held), long = !a.parts || a.parts.long, loot = p.loot && !p.stolen ? p.loot : null
    this.gun.visible = !this.posed && !g.aboard && !p.dead && !p.empty && this.blend > 0.6 && !p.glass
    this.bob += moving * dt * (p.sliding ? 0 : 1.05); this.raise += ((p.raising > 0 ? 1 : 0) - this.raise) * damp(18, dt)
    const r = p.reloading > 0 ? Math.sin((1 - p.reloading / d.reload) * Math.PI) : 0, sway = p.grounded && !p.sliding ? clamp(moving / 10, 0, 1) : 0.1, k = Math.min(1.8, this.kick)
    this.gun.position.set((long ? 0.12 : 0.135) * clamp(cam.aspect, 0.6, 1) + Math.sin(this.bob) * 0.009 * sway, (long ? -0.15 : -0.135) + Math.abs(Math.cos(this.bob)) * 0.01 * sway - r * 0.05 - this.dip * 0.045 - this.raise * 0.2, (long ? -0.33 : -0.37) + k * 0.055)
    if (long && cam.aspect < 1) { this.gun.position.x += 0.012; this.gun.position.y -= 0.035; this.gun.position.z -= 0.09 }
    if (!a.parts) this.gun.position.z -= 0.1
    this.gun.rotation.set(k * (long ? 0.12 : 0.26) + r * 0.45 - this.raise * 0.7, 0.04 + r * 0.3, r * -0.35 + (p.sliding ? 0.22 : 0))
    if (dt > 0) { // hands and gun have weight: late into a turn, pressed down on the way up, floating at the top, and down hard on landing
      const up0 = p.up, yaw = Math.atan2(v3().crossVectors(this.faced, p.facing).dot(up0), this.faced.dot(p.facing)), w = this.weight, on = this.gun.visible && Math.abs(yaw) < 0.6, rise = p.grounded ? 0 : p.vel.dot(up0)
      w.yaw.tick(dt, on ? clamp(yaw / dt, -5, 5) * 0.014 : 0); w.pitch.tick(dt, on ? clamp((p.pitch - this.pitched) / dt, -4, 4) * 0.014 : 0); w.rise.tick(dt, clamp(rise * -0.0055, -0.045, 0.05)); w.side.tick(dt, clamp(v3().crossVectors(p.facing, up0).dot(p.vel), -9, 9) * (p.grounded ? -0.006 : -0.01))
      this.faced.copy(p.facing); this.pitched = p.pitch
      // Sliding, the whole picture tilts with the slope under you.
      let slope = 0; if (p.sliding) { const n = v3(); g.phys.planet.ground(up0, n); slope = clamp(n.dot(v3().crossVectors(p.facing, up0)), -0.35, 0.35) }
      this.slope += (slope - this.slope) * damp(8, dt)
    }
    { const w = this.weight; this.gun.position.x += w.yaw.x * 0.35; this.gun.position.y += w.rise.x - w.pitch.x * 0.3; this.gun.rotation.x -= w.pitch.x + w.rise.x * 1.1; this.gun.rotation.y -= w.yaw.x; this.gun.rotation.z += w.side.x + w.yaw.x * 0.7 - this.slope * 0.6 }
    if (p.sight > 0) { // up to the eye: the sights meet the middle of the screen, and the hands go quiet
      const q = p.sight * p.sight * (3 - 2 * p.sight), ring = d.look?.sight === 1, high = !a.parts ? 0.15 : d.look!.type === 'launcher' ? 0.128 : a.parts.long ? (d.scoped ? 0.101 : ring ? 0.095 : 0.0885) : d.scoped ? 0.1 : ring ? 0.0935 : 0.077
      const to = this.gun.position, turn = this.gun.rotation
      to.set(lerp(to.x, this.weight.yaw.x * 0.06, q), lerp(to.y, -high - k * 0.004, q), lerp(to.z, (long ? -0.3 : -0.36) - (cam.aspect < 1 ? 0.14 : 0) + k * 0.045, q)); turn.set(lerp(turn.x, k * 0.02, q), lerp(turn.y, 0, q), lerp(turn.z, this.weight.side.x * 0.3, q))
    }
    const swap = p.reloading > 0 ? smooth(0.1, 0.4, 1 - p.reloading / d.reload) * smooth(0.92, 0.62, 1 - p.reloading / d.reload) : 0
    if (a.parts) {
      const [sx, sy, sz] = a.parts.slideAt, [mx, my, mz] = a.parts.magAt, shot = d.look?.type === 'shotgun', cycle = shot ? Math.sin(clamp((1 / d.rate - Math.max(0, p.cooldown)) * d.rate * 1.6 - 0.35, 0, 1) * Math.PI) * 0.075 : k * 0.04
      a.slide!.position.set(sx, sy, sz + cycle)
      // Seen from behind nobody can tell how long a stock is, but at full length it would fill the view.
      if (a.stock) { const s = 1 - 0.62 * smooth(0, 1, p.sight); a.stock.scale.z = s; a.stock.position.z = 0.048 * (1 - s) }
      a.mag!.position.set(mx - swap * 0.02, my - swap * 0.17, mz + swap * 0.05)
      this.muzzle.position.set(...a.parts.muzzle)
    } else this.muzzle.position.set(0, 0.075, held.id === 'rail' ? -1 : -0.55)
    // The other hand steadies the gun, fetches the magazine, or holds what you took.
    const [lx, ly, lz] = a.parts?.left ?? [0.004, 0.02, -0.24]
    this.left.visible = !loot && !p.load
    this.left.position.set(lx - swap * 0.03, ly - swap * 0.19, lz + swap * 0.05); this.left.rotation.set(0, 0, swap * 0.25)
    if (p.load && !this.box) { this.box = ink(new THREE.Mesh(shape('thing-safe|true', () => buildThing('safe', true)), stuff), false); this.box.traverse((o) => o.layers.set(1)); this.box.scale.setScalar(0.42); cam.add(this.box) }
    if (this.box) { this.box.visible = !!p.load && !g.aboard; this.box.position.set(-0.4 * clamp(cam.aspect, 0.55, 1.2) + Math.sin(this.bob) * 0.02 * sway, -0.5 + Math.abs(Math.cos(this.bob)) * 0.03 * sway, -0.72); this.box.rotation.set(0.1, 0.5, 0.12) }
    if (loot !== this.offWhat) { this.offWhat = loot; this.off.clear(); if (loot) { const m = this.lootMesh(loot, folkOf(g.phys.planet.def)); m.traverse((o) => o.layers.set(1)); this.off.add(m) } }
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
    this.wind.crossVectors(up, this.sunDir).normalize().multiplyScalar(0.9); surf.uWind.value.copy(this.wind)
    this.sunny.copy(this.sun.color).multiplyScalar(this.sun.intensity / 3.4); this.shady.copy(this.hemi.color).multiplyScalar(0.28 + 0.34 * smooth(0, 0.5, up.dot(this.sunDir)))
    this.dust.update(this.time, cam, surf.uScreen.value.y, this.wind, this.mote.set(g.phys.planet.def.colors.high).multiplyScalar(1.1), 1 - out, this.sunDir, this.sunny, this.shady)
    here.cull(this.sight)
    // People and things behind the curve of the planet.
    for (const o of [...this.grunts.values(), ...[...this.stand.values()].filter((v) => v.t.body === g.body)]) if (o.root.visible && sunk(eye, v3().subVectors(o.root.position, g.center), 12, level)) o.root.visible = false
    this.mirror.draw(cam, v3().copy(g.center).addScaledVector(plane.up, plane.level), plane.up, shine)
    this.sky.draw(cam)
    this.post.render(g.aboard ? 20 : 1.2, sd, 1 - out, dt, this.fx.rays && this.sun.castShadow ? this.sun : null, this.sunny)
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
      if (!m) { m = this.lootMesh(t.loot, folkOf(g.phys.planet.def)); this.fling.set(t, m); this.scene.add(m) }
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
  private poolMat = puddle()
  private hotMat = new THREE.MeshBasicMaterial({ color: 0xbfeaff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  /** Water that lies on top of the ground: a stormy planet's puddles, and the lake that was printed as a claim. */
  private puddles(g: Game): { at: V3; r: number; hot: boolean }[] {
    const planet = g.phys.planet, made = planet.def.sites.filter((s) => s.kind === 'claim-lake').map((s) => { const d = planet.site(s.id).dir; return { at: d.clone().multiplyScalar(planet.ground(d) + 0.08), r: LAKE_R, hot: false } })
    return g.rules.id === 'static' ? [...g.rules.puddles, ...made] : made
  }
  /** The flat piece of water to draw the mirrored world for, in planet coordinates. There is one picture a frame, so a puddle at your feet goes before the lake behind it. */
  private waterline(here: PlanetView, eye: V3, up: V3, level: number, alt: number) {
    const lake = here.seesWater(this.frustum), fade = smooth(260, 120, alt); let pool: V3 | null = null, near = lake ? 14 : 60
    for (const p of this.puddles(this.game)) { const d = p.at.distanceTo(eye) - p.r; if (d < near && this.frustum.intersectsSphere(BALL.set(v3().copy(p.at).add(this.game.center), p.r))) { near = d; pool = p.at } }
    if (pool) return { shine: fade, plane: { up: pool.clone().normalize(), level: pool.length() + 0.07 } }
    // The planet curves, so the water is laid flat where you look, not where you stand. Otherwise the far shore sinks out of its own reflection.
    const way = this.camera.getWorldDirection(v3()), down = -way.dot(up), ahead = way.addScaledVector(up, down), high = Math.max(0.5, eye.length() - level)
    const out = ahead.lengthSq() > 1e-4 ? Math.min(60, high / (Math.max(0, down) + 0.07)) : 0
    return { shine: lake ? fade : 0, plane: { up: out ? ahead.normalize().multiplyScalar(out / level).add(up).normalize() : up.clone(), level } }
  }
  /** What a planet's rule looks like: puddles, pylons drawing drops of light round themselves, lamps, dust in low gravity, the edge of a deleted world. */
  private laws(g: Game, dt: number, up: V3) {
    const id = g.rules.id, eye = this.camera.position, tick = dt > 0
    const wet = this.puddles(g)
    wet.forEach((p, i) => {
      const m = (this.pools[i] ??= (() => { const m = new THREE.Mesh(POOL, this.poolMat); m.receiveShadow = true; this.scene.add(m); return m })()), n = p.at.clone().normalize()
      m.visible = true; m.material = p.hot && Math.sin(this.time * 50 + i) > -0.4 ? this.hotMat : this.poolMat; m.position.copy(p.at).add(g.center).addScaledVector(n, 0.07); m.quaternion.setFromUnitVectors(v3(0, 1, 0), n); m.geometry = p.r === LAKE_R ? LAKE : POOL; if (p.r === LAKE_R) m.scale.setScalar(1); else m.scale.set(p.r, 1, p.r)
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
    this.camera.updateMatrixWorld(); const { center, def } = g.bodies[g.job].planet, see = this.camera.matrixWorldInverse, c = e.at.clone().add(center).applyMatrix4(see), m = center.clone().applyMatrix4(see); u.set(c.x, c.y, c.z, e.r); surf.uDoomed.value.set(m.x, m.y, m.z, def.radius + 150)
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
      this.level--; this.slow = 0; this.scale = 0.85; this.setFx(PRESETS[LEVELS[this.level]]); this.resize()
    } else if (this.slow > 1.5 && this.scale > 0.55) { this.roof = Math.max(0.55, this.scale * 0.93); this.scale *= 0.85; this.slow = 0; this.resize() }
    // Never back up to where it was too slow: a picture that keeps changing its mind is worse than a soft one.
    if (this.quick > 6 && this.scale < this.roof - 0.02) { this.scale = Math.min(this.roof, this.scale * 1.12); this.quick = 0; this.resize() }
  }
  resize() {
    const w = innerWidth, h = innerHeight
    // The screen gets its own pixels. The world is drawn at whatever the machine can manage, and fitted to them (see post.ts):
    // fewer on a phone, more than there are on an ordinary monitor, where that is the best cure for jagged lines.
    const most = this.phone ? 1.5 : clamp(devicePixelRatio, 1.5, 2), part = Math.min(most, Math.sqrt((this.phone ? 2.4e6 : 5e6) / (w * h))) * this.scale
    this.renderer.setPixelRatio(Math.max(Math.min(devicePixelRatio, 2), 1)); if (this.careful) this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    this.renderer.setSize(w, h, false); const pw = Math.max(2, Math.round(w * part)), ph = Math.max(2, Math.round(h * part)); this.post.resize(pw, ph); this.mirror.resize(pw, ph)
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix()
  }
  /** Global point to screen fractions. z > 0 means behind you. */
  toScreen(p: V3) {
    const c = p.clone().applyMatrix4(this.camera.matrixWorldInverse), behind = c.z > 0
    c.applyMatrix4(this.camera.projectionMatrix)
    return { x: c.x / 2 + 0.5, y: 0.5 - c.y / 2, behind }
  }
}
/** Sine of the lowest the sun gets on foot. */
const LOWEST = 0.24
const RING = new THREE.RingGeometry(0.93, 1, 40).rotateX(-Math.PI / 2)
const PEBBLE = new THREE.IcosahedronGeometry(1, 1)
const BIT = new THREE.BoxGeometry(1, 1, 1), WHITE = new THREE.Color(0xffffff), HOT = new THREE.Color(0xff7a1a), NONE = v3(), SPOT = v3(), SIZE = v3(), MOON = new THREE.Color(0x8fb4ff)
