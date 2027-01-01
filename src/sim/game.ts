import { Quaternion } from 'three'
import { flatten, v3, type V3 } from '../core/math'
import { makeRng, range } from '../core/rng'
import { PLANETS, SLOTS_AT, type PlanetDef } from '../data/planets'
import { BARKS } from '../data/barks'
import { AIM, ASSIST, FOE, PAUSE, PLAYER, REPO, SHIP, SQUAD, type FoeId } from '../data/tuning'
import type { Style } from '../data/arena'
import { PlanetPhysics } from '../world/physics'
import { Planet } from '../world/planet'
import { Arena } from './arena'
import { Burrower, Skitter, makeFoe } from './foes'
import { Assessor } from './boss'
import { coverSpots, type Grunt, type Shot, type Target } from './grunt'
import { PRESSES, noInput, type Input } from './input'
import { Player, carry, issue, type Loot, type Moved } from './player'
import { Rules } from './rules'
import { Ship } from './ship'
import { Space } from './space'
import type { Hand, Not } from './dealer'
import { CHART, chart, worldOf, type World } from './chart'
import { between, contract, crowd, teach } from './jobs'
import { BURN, DROPS, ELEMENTS, type Element, type Luck } from '../data/guns'
import { Gunplay } from './gunplay'
import { power, roll, worth, type Recipe, type Want } from './loot'
import { Story, type Mission, type Spot } from './story'
import { L, Talk, pick, type Who } from './talk'
import { JOBS } from '../data/deal'
import { RULES } from '../data/rules'
import type { Thing } from './things'
import { Squad } from './squad'
import { chatter } from './chatter'

export const TICK = 1 / 60
export interface Bullet { pos: V3; vel: V3; life: number; damage: number; kind: FoeId; from: Grunt | null }
/** Something you threw. */
export interface Thrown { pos: V3; vel: V3; life: number; loot: Loot }
/** Things that happened this tick, for the picture and the sound to react to. Positions are global. */
export type GameEvent =
  | { type: 'shot'; from: V3; to: V3; solid: boolean; first: boolean; bounced?: boolean; element?: Element }
  | { type: 'boom'; at: V3; size: number; element?: Element } | { type: 'meteor'; at: V3 } | { type: 'charged' } | { type: 'marked'; at: V3 } | { type: 'returned'; at: V3 }
  | { type: 'cash'; at: V3; n: number } | { type: 'drop'; at: V3; rarity: number } | { type: 'took'; gun: Recipe } | { type: 'sold'; n: number } | { type: 'mended'; gun: Recipe } | { type: 'bench' }
  | { type: 'hit'; at: V3; damage: number; crit: boolean; kill: boolean; id: number; weak: boolean; element?: Element; /** Which way it was going. */ dir: V3 }
  | { type: 'blocked'; at: V3 }
  | { type: 'enemyShot'; at: V3; kind: FoeId; armed: boolean; first: boolean } | { type: 'windup'; at: V3; kind: FoeId; armed: boolean }
  | { type: 'hurt'; from: V3; shield: boolean } | { type: 'died' } | { type: 'respawn' }
  | { type: 'down' } | { type: 'up' }
  | { type: 'spark'; at: V3 } | { type: 'dry' } | { type: 'reload' } | { type: 'reloaded' } | { type: 'swap' }
  | { type: 'moved'; how: Moved } | { type: 'land'; speed: number } | { type: 'step' }
  | { type: 'maul'; at: V3; size: number; kind: FoeId }
  | { type: 'grab'; at: V3; id: number; what: Loot['what'] } | { type: 'grabMiss' } | { type: 'throw' } | { type: 'slam'; at: V3 } | { type: 'spent' }
  | { type: 'arrive'; at: V3 } | { type: 'wave'; n: number } | { type: 'settled' } | { type: 'over'; best: boolean } | { type: 'style'; styles: Style[]; points: number }
  | { type: 'omen'; what: 'storm' | 'night' | 'alarm' | 'phone' | 'edge' }
  | { type: 'bolt'; at: V3; mine: boolean } | { type: 'skyHit'; at: V3; kill: boolean } | { type: 'aimed'; at: V3 } | { type: 'hull'; left: number } | { type: 'zap'; at: V3; size: number }
  | { type: 'board' } | { type: 'exit' } | { type: 'touchdown' } | { type: 'takeoff' } | { type: 'noSpot' } | { type: 'bump' }
  | { type: 'goal' } | { type: 'line'; who: Who; text: string } | { type: 'used'; look: string; at: V3 } | { type: 'memory'; text: string }

/** The whole simulation. No rendering, no browser: tests run it as it is. */
export class Game {
  readonly bodies: PlanetPhysics[]
  readonly player = new Player()
  readonly ship = new Ship()
  readonly grunts: Grunt[][]
  readonly arena: Arena
  bullets: Bullet[] = []
  thrown: Thrown[] = []
  events: GameEvent[] = []
  body = 0
  aboard = false
  time = 0
  pause = 0
  /** The slot of the planet the current job is on. */
  job = 0
  /** Which planets are printed where, by id. */
  things: Thing[] = []
  readonly talk = new Talk(this, BARKS)
  readonly story = new Story(this)
  /** A mission waiting for its planet to be printed. When `patient` is set, somebody else calls begin(). */
  next: { mission: Mission; from: number; /** You are already playing, so stay where you are. */ on?: boolean } | null = null
  /** A planet to print before its mission starts, and where it was printed. When `patient` is set, somebody else calls prepare(). */
  soon: PlanetDef | null = null
  private ready: { slot: number; def: PlanetDef } | null = null
  /** The mission that is starting follows straight on from the one before. */
  carried = false
  patient = false
  /** Can the ship be used yet? */
  shipOpen = true
  crew = new Set<Who>(['fp', 'pell'])
  kills = 0
  /** Aim help, on for touch screens only. */
  assist = false
  /** Shoot by itself while an enemy is on the crosshair. Touch screens only. */
  autoFire = false
  readonly guns = new Gunplay(this)
  /** What is different about this planet. */
  readonly rules = new Rules(this)
  /** Money. Lowball guns shoot it. */
  cash = 40
  /** How far along you are. Enemies and new guns grow with it. */
  level = 1
  /** Guns you own but do not carry. */
  pack: Recipe[] = []
  /** Your full health. */
  get most() { return PLAYER.health }
  private stride = 0
  private late = noInput()
  /** Who this pull of the trigger has hit, and who has paid for it. */
  readonly shotBy = new Set<Grunt>(); readonly paid = new Set<Grunt>()

  readonly sky = new Space(this)
  /** For jobs: how far along it is, and seconds until the next people turn up. */
  work = 0; chase = 0; jam = 0
  /** Contracts finished, and what the last one was, so that the next one differs. */
  contracts = 0; last: Not = {}
  /** Nothing is going on: pick something at the board. */
  choose() { this.job = this.body; this.story.start(between) }
  /** Three contracts to pick from. */
  offer() {
    if (this.next) return
    // Work on three of the planets you can see from here: the nearest ones that differ from each other and from the last job.
    const here = this.phys.planet, left = this.worlds.filter((w) => w.hand && !this.done.has(w.n) && w.def.id !== here.def.id), far = (w: World) => here.center.distanceTo(v3(...w.def.center))
    const hands: Hand[] = [], odd = (h: Hand) => [this.last, ...hands.map((x) => ({ job: x.job, rule: x.rule, claim: x.claim.id }))].reduce((n, x) => n + (x.job === h.job ? 3 : 0) + (x.rule === h.rule ? 2 : 0) + (x.claim === h.claim.id ? 2 : 0), 0)
    for (let i = 0; i < 3; i++) hands.push(left.filter((w) => !hands.includes(w.hand!)).sort((a, b) => odd(a.hand!) - odd(b.hand!) || far(a) - far(b))[0].hand!)
    this.talk.play([pick(...hands.map((h) => ({ say: `${JOBS[h.job].name} · ${RULES[h.rule].name} · ${h.planet.name}`, act: () => { this.next = { mission: contract(h), from: 0 } }, then: [L('fp', JOBS[h.job].ask), L('fp', RULES[h.rule].law)] })))], true)
  }
  /** Planets whose contract is finished, and the ones whose hidden chest you have opened. */
  done = new Set<number>(); found = new Set<string>()
  /** Every planet there is to fly to now. The story has its own way of showing planets, so this is for the time after it. */
  get worlds(): World[] { const m = this.story.mission?.id; return !this.arena.on && (m === 'between' || m?.startsWith('deal|')) ? chart(this.salt, this.done) : [] }
  /** The one you are at, if it is one of those. */
  get world() { const d = this.phys.planet.def; return this.worlds.find((w) => w.def.id === d.id) ?? null }
  /** Those that are not built in full right now. One that would stand inside a planet of the story waits until that is gone. */
  get distant() { return this.worlds.filter((w) => this.bodies.every((b) => b.planet.def.id !== w.def.id && b.planet.center.distanceTo(v3(...w.def.center)) > 1600)) }
  private coming: { planet: Planet; wait: number } | null = null
  /** Build a planet in full when you come near it, and let go of the one you left. Half of the work now and half a moment later, so that neither is felt. */
  private approach() {
    const c = this.coming
    if (c) {
      if (--c.wait > 0) return
      this.coming = null; if (!this.distant.some((w) => w.def.id === c.planet.def.id)) return
      const slot = this.slotFor(); this.install(slot, c.planet); this.settleIn(slot); return
    }
    if (this.ship.state !== 'flying' || this.next || Math.round(this.time * 60) % 10) return
    const w = this.distant.find((w) => this.ship.pos.distanceTo(v3(...w.def.center)) < w.def.radius + CHART.build)
    if (w) this.coming = { planet: new Planet(w.def), wait: 8 }
  }
  /** Which of the two may go: never the one you have a job on, otherwise the one further away. */
  private slotFor() {
    if (this.story.mission?.id !== 'between') return 1 - this.job
    const far = (b: number) => this.ship.pos.distanceTo(this.bodies[b].planet.center), slot = far(0) > far(1) ? 0 : 1
    if (this.job === slot) this.job = 1 - slot
    return slot
  }
  private install(slot: number, planet: Planet) {
    this.bodies[slot].free(); this.bodies[slot] = new PlanetPhysics(planet); this.grunts[slot] = []; this.things = this.things.filter((t) => t.body !== slot)
    if (this.body === slot) { this.bullets = []; this.thrown = []; this.guns.clear() }
    this.body = this.nearestBody(this.aboard ? this.ship.pos : v3().addVectors(this.player.pos, this.center))
  }
  /** Whoever lives on a planet when you come by without a contract for it. */
  private settleIn(slot: number) {
    const { def } = this.bodies[slot].planet, h = worldOf(def.seed)?.hand, was = this.job
    if (!h) { this.populate(slot); for (const g of this.grunts[slot]) this.toughen(g); return }
    this.job = slot
    teach(this, h); this.spawn('local-job', { site: 'job', x: 0, z: h.job === 'heist' ? -4 : 0 }, crowd(h, 6), { spread: 18 }); this.spawn('local-claim', { site: 'claim', x: 0, z: 3 }, crowd(h, 3)); this.spawn('local-side', { site: 'side', x: 0, z: 4 }, crowd(h, 2))
    if (!this.found.has(def.id)) this.chest('find-' + def.id, { site: 'side', x: 3, z: 5 }, 1, 'chest', { use: (g) => { g.found.add(def.id) } })
    this.job = was
  }
  /** Different for every player, so that no two people get the same list. */
  salt = 'a'
  /** Somebody by the ship has something to say. */
  chat(w: Who) { this.talk.bark('chat', { to: w }) }
  /** The edge of what is left, while a planet is being deleted. Planet-local. */
  edge: { at: V3; r: number } | null = null
  private bite = 0
  /** Have the ship brought to flat ground near a spot. */
  bringShip(near: V3) {
    const phys = this.bodies[this.job]; phys.dock(null)
    const at = this.ship.findSpot(phys, near) ?? near
    this.ship.park(phys, at, v3(near.y, near.z, -near.x))
    // Whoever stood there is now next to it, not shut inside.
    const p = this.player
    if (!this.aboard && this.body === this.job && v3().addVectors(p.pos, this.center).distanceTo(this.ship.pos) < 5.5) { const pitch = p.pitch; p.place(this.beside(), p.facing); p.pitch = pitch }
  }
  /** Put down what you carry. */
  putDown() {
    const p = this.player, id = p.load; if (!id) return
    p.load = ''; this.thing(id, id, () => p.pos.clone().addScaledVector(p.facing, 1.3), {}); const t = this.things.find((x) => x.id === id)!
    t.gone = false; t.spent = false; t.pos.copy(p.pos).addScaledVector(p.facing, 1.3); t.up.copy(t.pos).normalize(); t.pos.copy(t.up).multiplyScalar(this.phys.planet.ground(t.up)); this.events.push({ type: 'throw' })
  }

  constructor() {
    this.bodies = PLANETS.map((d) => new PlanetPhysics(new Planet(d)))
    this.grunts = this.bodies.map(() => [])
    this.bodies.forEach((_, b) => this.populate(b))
    this.arena = new Arena(this)
    this.reset()
  }

  /** Ship and player at the first landing pad. */
  reset() {
    const p = this.bodies[0].planet, pad = p.site('pad'), camp = p.site('camp')
    const toCamp = flatten(camp.dir.clone().sub(pad.dir), pad.dir).normalize()
    this.ship.park(this.bodies[0], pad.dir.clone().multiplyScalar(p.def.radius), toCamp)
    const start = pad.dir.clone().multiplyScalar(p.def.radius).addScaledVector(toCamp, 13).normalize()
    this.player.place(start.multiplyScalar(p.ground(start)), toCamp)
  }

  get phys() { return this.bodies[this.body] }
  get center() { return this.phys.planet.center }

  populate(b: number) {
    const phys = this.bodies[b], camp = phys.planet.site('camp'), rng = makeRng(phys.planet.def.seed + 'grunts')
    const covers = coverSpots(phys, camp.dir.clone().multiplyScalar(phys.planet.def.radius + camp.height), camp.radius)
    this.grunts[b] = []
    for (let i = 0; this.grunts[b].length < camp.grunts && i < 200; i++) {
      const a = rng() * 6.28, r = range(rng, 3, camp.radius * 0.7), { pos, up } = phys.planet.onSite(camp, Math.cos(a) * r, Math.sin(a) * r)
      if (phys.nearest(pos.clone().addScaledVector(up, 0.9)) < 0.8 || this.grunts[b].some((g) => g.pos.distanceTo(pos) < 5)) continue
      this.grunts[b].push(makeFoe(b * 100 + i, CAMP[this.grunts[b].length % CAMP.length], pos, covers, makeRng(phys.planet.def.seed + i)))
    }
  }

  /** Build a planet in full in one of the two slots. The one that was there is let go. */
  print(slot: number, def: PlanetDef) {
    const old = this.bodies[slot]
    if (old.planet.def.id === def.id && old.planet.def.seed === def.seed) { this.grunts[slot] = []; return }
    // It may be there already, in the other place. Then the two change places.
    const o = 1 - slot, other = this.bodies[o].planet.def
    if (def.fixed && other.fixed && other.id === def.id && other.seed === def.seed) {
      this.bodies.reverse(); this.grunts.reverse(); for (const t of this.things) t.body = 1 - t.body
      this.body = 1 - this.body; this.job = 1 - this.job; this.grunts[slot] = []; return
    }
    old.free()
    this.bodies[slot] = new PlanetPhysics(new Planet({ ...def, center: def.fixed ? def.center : SLOTS_AT[slot] }))
    this.grunts[slot] = []; this.things = this.things.filter((t) => t.body !== slot)
  }
  /** Print the next planet while you are still near the one you left. Once you can reach it, it must not change any more. */
  prepare() {
    const def = this.soon
    if (!def) return
    this.soon = null; const slot = 1 - this.job
    this.print(slot, def); this.ready = { slot, def }
  }
  /** Is the next mission's planet there already? */
  get printed() { return !!this.next?.on && this.ready?.def === this.next.mission.planet }
  /** Get the next mission's planet printed and start it. */
  begin() {
    const n = this.next
    if (!n) return
    this.coming = null
    const at = n.mission.home === undefined && n.mission.planet.fixed ? this.bodies.findIndex((b) => b.planet.def.id === n.mission.planet.id) : -1 // you have been near it just now
    if (at >= 0) { this.grunts[at] = []; this.things = this.things.filter((t) => t.body !== at) }
    const early = this.printed ? this.ready!.slot : at >= 0 ? at : null
    this.next = this.soon = this.ready = null; this.edge = null; this.player.load = ''; this.carried = !!n.on
    const slot = early ?? n.mission.home ?? 1 - this.body
    if (early === null) this.print(slot, n.mission.planet)
    this.job = slot; this.rules.start()
    this.story.start(n.mission, n.from)
  }

  dice = makeRng('dice')
  /** What is true right now, for picking a fitting line. */
  facts(): Record<string, string | number | boolean> {
    const p = this.player, done = [...this.talk.flags].filter((f) => f.startsWith('done-'))
    return { chapter: done.length, after: done.at(-1)?.slice(5) ?? '', contracts: this.contracts, mission: this.story.mission?.id ?? '', step: this.story.n, planet: this.phys.planet.def.id, rule: this.phys.planet.def.rule ?? '', gun: p.gun.look?.type ?? 'stolen', low: p.health < 25, down: p.down > 0, aboard: this.aboard, air: !p.grounded, kills: this.kills, fighting: this.fighting, fp: this.talk.mood.fp, od: this.talk.mood.od, dez: this.talk.mood.dez }
  }
  /** Pell only starts calling once you have his ship. */
  with(w: Who) { return w === 'pell' ? this.talk.flags.has('done-total-loss') : this.crew.has(w) }
  /** How rare the last gun you took was. */
  got = 0
  get fighting() { return this.grunts[this.body].some((g) => g.real && g.awake && g.pos.distanceTo(this.player.pos) < 60) }

  // For missions
  group(name: string) { return this.grunts[this.job].filter((g) => g.group === name) }
  private ids = 5000
  nextId() { return this.ids++ }
  /** Enemies keep up with you. */
  toughen(g: Grunt) { g.grow(power(this.level)); g.hits = 1 + Math.min(0.6, (this.level - 1) * 0.035) }
  spot(s: Spot) { return this.story.place(s)! }
  /** Put a group of enemies round a spot. A plus sign means a plate. `drop` makes them arrive with a warning. */
  spawn(group: string, s: Spot, kinds: string[], o: { spread?: number; awake?: boolean; drop?: boolean } = {}) {
    const b = this.job, phys = this.bodies[b], mid = this.spot(s), up = mid.clone().normalize(), side = v3().crossVectors(up, v3(up.y, up.z, -up.x)).normalize(), rng = makeRng(phys.planet.def.seed + group)
    const covers = coverSpots(phys, mid, 40), spread = o.spread ?? 12, made: Grunt[] = []
    for (const kind of kinds) for (let i = 0; i < 80; i++) {
      const d = mid.clone().addScaledVector(side.clone().applyAxisAngle(up, rng() * 6.28), Math.sqrt(rng()) * spread * (1 + i / 40)).normalize(), pos = d.clone().multiplyScalar(phys.planet.ground(d))
      if (phys.nearest(pos.clone().addScaledVector(d, 0.9)) < 0.8 || made.some((g) => g.pos.distanceTo(pos) < 2.2)) continue
      const g = makeFoe(this.ids++, kind.replace('+', '') as FoeId, pos, covers, makeRng(this.ids))
      g.group = group; if (kind.endsWith('+')) g.plate = true; g.awake = !!o.awake; g.camp = !o.awake; this.toughen(g)
      if (o.drop) { g.arrive = 0.8 + made.length * 0.25; if (b === this.body) this.events.push({ type: 'arrive', at: pos.clone().add(phys.planet.center) }) }
      made.push(g); this.grunts[b].push(g); break
    }
    return made
  }
  thing(id: string, look: string, s: Spot, o: Partial<Thing> & { turn?: number } = {}): Thing {
    const old = this.things.find((t) => t.id === id && t.body === this.job)
    if (old) return old
    const pos = this.spot(s).clone(), up = pos.clone().normalize(), phys = this.bodies[this.job]
    // Stand on whatever is there.
    const from = o.data === 'roof' ? 16 : 3, drop = phys.rayProps(pos.clone().addScaledVector(up, from), up.clone().negate(), from + 0.2)
    if (drop < from && drop > 0) pos.addScaledVector(up, from - drop)
    const site = typeof s === 'object' ? phys.planet.site(s.site) : null
    const facing = flatten((site ? v3(0, 0, -1).applyQuaternion(site.quat) : v3(up.y, up.z, -up.x)), up).normalize().applyAxisAngle(up, o.turn ?? 0)
    const t: Thing = { id, look, body: this.job, pos, up, facing, verb: '', spent: false, gone: false, reach: 2.6, high: 1, age: 0, ...o }
    this.things.push(t)
    return t
  }
  /** What the use button would act on. */
  nearThing(): Thing | null {
    const p = this.player, eye = p.eye(), aim = p.aim()
    if (this.aboard || p.dead > 0 || p.down > 0) return null
    let best: Thing | null = null, score = Infinity
    for (const t of this.things) {
      if (t.body !== this.body || t.gone || t.spent || !t.verb || t.auto) continue
      const d = t.pos.distanceTo(p.pos)
      if (d > t.reach || (t.gun && this.fighting && d > 1.7)) continue
      const s = d + aim.angleTo(t.pos.clone().addScaledVector(t.up, t.high).sub(eye)) * 2
      if (s < score && s < t.reach + 2.4) { score = s; best = t }
    }
    return best
  }
  useThing(t: Thing) {
    this.story.used.add(t.id)
    this.events.push({ type: 'used', look: t.look, at: t.pos.clone().addScaledVector(t.up, t.high).add(this.bodies[t.body].planet.center) })
    t.use?.(this, t)
  }

  /** The planet whose surface is closest. */
  private nearestBody(p: V3) {
    let best = 0, d = Infinity
    this.bodies.forEach((b, i) => { const x = p.distanceTo(b.planet.center) - b.planet.def.radius; if (x < d) { d = x; best = i } })
    return best
  }

  look(yaw: number, pitch: number) {
    if (this.aboard) this.ship.look(yaw, pitch)
    else if (!this.player.dead) this.player.look(yaw, pitch)
  }

  nearShip() { return this.shipOpen && !this.aboard && v3().addVectors(this.player.pos, this.center).distanceTo(this.ship.pos) < SHIP.board }

  tick(inp: Input) {
    const dt = TICK
    if (!this.patient) { this.prepare(); this.begin() }
    if (this.talk.asking && inp.swap > 0) { this.talk.answer(inp.swap - 1); inp = { ...inp, swap: 0 } }
    // A key pressed during a hit pause still counts when time moves again.
    const l = this.late
    inp = { ...inp, swap: inp.swap || l.swap }
    for (const k of PRESSES) inp[k] ||= l[k]
    if (this.pause > 0) { this.pause -= dt; this.late = inp; return }
    this.late = noInput()
    this.time += dt
    this.ship.dock(this.bodies, this.nearestBody(this.ship.pos))
    const p = this.player
    if (p.dead > 0) { if (this.arena.on) p.dead = 1; else if ((p.dead -= dt) <= 0) this.respawn() }
    else if (this.aboard) { this.fly(inp, dt); this.approach() }
    else this.onFoot(inp, dt)
    this.sky.tick(inp, dt)
    this.enemies(dt)
    this.moveBullets(dt)
    if (this.edge && !this.aboard && this.body === this.job && (this.bite -= dt) < 0 && p.pos.distanceTo(this.edge.at) > this.edge.r) { this.bite = 0.4; this.hurtPlayer(9, p.pos.clone().add(p.pos).sub(this.edge.at).add(this.center)) }
    if (this.edge) for (const g of this.foes) if (!(g instanceof Assessor) && g.pos.distanceTo(this.edge.at) > this.edge.r + 1) { g.health = 0; g.waits = 0; g.gone = 9 }
    this.moveThrown(dt)
    this.guns.tick(dt)
    this.rules.tick(dt)
    if (this.arena.on) this.arena.tick(inp, dt)
    else this.story.tick(dt)
    this.talk.tick(dt)
    chatter(this)
  }

  private onFoot(inp: Input, dt: number) {
    const p = this.player, live = p.loot && !p.loot.spent
    p.timers(dt)
    if (live && p.loot?.spent) this.events.push({ type: 'spent' })
    if (p.down > 0 && (p.down -= dt) <= 0) { this.putDown(); p.down = 0; p.sight = 0; p.dead = PLAYER.respawn; p.loot = null; this.events.push({ type: 'died' }); return }
    p.raiseSight(inp.aim, dt)
    if (this.autoFire && !inp.fire && this.settled(dt)) inp.fire = this.guns.auto()
    for (const how of p.move(inp, this.phys, this.phys.planet.def.gravity, dt)) this.events.push({ type: 'moved', how })
    if (p.landed > 3) this.events.push({ type: 'land', speed: p.landed })
    if (p.grounded && !p.sliding && !p.down) {
      this.stride += flatten(p.vel.clone(), p.up).length() * dt
      if (this.stride > 2.5) { this.stride = 0; this.events.push({ type: 'step' }) }
    }
    for (const t of this.things) if (t.body === this.body && !t.gone) { t.age += dt; if (t.gun && t.age > DROPS.keep && t.pos.distanceTo(p.pos) > 12) { t.gone = true; this.cash += Math.round(worth(t.gun) / 2); continue } if (t.auto && !t.spent && t.pos.distanceTo(p.pos) < t.reach) { t.spent = true; this.useThing(t) } }
    const thing = inp.interact ? this.nearThing() : null
    if (thing) this.useThing(thing)
    else if (inp.interact && this.nearShip() && !p.down) {
      this.aboard = true; p.reloading = 0; p.sight = 0; p.loot = null
      this.events.push({ type: 'board' })
      return
    }
    if (inp.swap && !p.stolen) {
      const to = inp.swap < 0 ? (p.slot + 1) % p.guns.length : inp.swap - 1
      if (to !== p.slot && to < p.guns.length) { p.slot = to; p.reloading = 0; p.raising = p.gun.swap ?? 0.22; p.bloom = 0; this.guns.charge = this.guns.heat = 0; this.events.push({ type: 'swap' }) }
    }
    if (inp.grab) this.grab()
    this.guns.trigger(inp, dt)
  }

  /** How far a gun is worth firing without being told to. */
  private get reach() { return Math.min(this.player.glass ? AIM.reach : ASSIST.range, this.player.gun.fade[1] * 1.05) }
  get foes() { return this.grunts[this.body].filter((g) => g.real) }

  /** The enemy nearest the crosshair, if it is close to it and in view. */
  assistTarget(): V3 | null {
    if (!this.assist || this.aboard || this.player.dead > 0) return null
    const eye = this.player.eye(), aim = this.player.aim(), far = this.reach
    let best: V3 | null = null, off = ASSIST.cone / this.player.zoom
    for (const g of this.foes) {
      const to = g.chest().sub(eye), d = to.length()
      if (d > far || g.blocks(to.clone().divideScalar(d))) continue
      const a = aim.angleTo(to)
      if (a < off && this.phys.sees(eye, g.chest())) { off = a; best = this.rules.magnets.length ? this.rules.aimFor(eye, g.chest()) : to.divideScalar(d) }
    }
    return best
  }

  /** Every way of hurting an enemy ends here. */
  damage(g: Grunt, n: number, dir: V3, at: V3, crit = false, how?: Style, el?: Element, quiet = false) {
    if (!g.real) return
    if (!g.awake && !quiet) n *= SURPRISE // it was not expecting you
    const E = el && ELEMENTS[el], big = g instanceof Assessor, plated = big ? g.phase === 1 : g.plate && !crit && !how
    n *= (plated && !big ? Math.min(1, FOE.plate * (E?.armor ?? 1)) : 1) * (g.mood === 'scramble' ? FOE.scrambleHurt : 1)
    if (g.plate && !big && el === 'corrode' && (g.tough -= n / 90) <= 0) { g.plates--; g.tough = 1 }
    if (g.shield > 0) { // somebody is vouching for it
      const s = Math.min(g.shield, n * (E?.shield ?? 1)); g.shield -= s
      this.events.push({ type: 'blocked', at }); n -= s / (E?.shield ?? 1)
      if (n < 1) return
    }
    if (E) n *= E.flesh
    if (el === 'burn' && !quiet) { g.burning = BURN.time; g.burn = Math.max(g.burn * 0.6, (n * BURN.part) / BURN.time) }
    n = Math.max(1, Math.round(n))
    g.hurt(n); if (big) n = Math.max(1, Math.round(n * g.part()))
    const push = this.shotBy.has(g) ? 0.5 : 1.6
    this.shotBy.add(g)
    g.vel.addScaledVector(dir, g.alive ? push : 7)
    const kill = !g.alive
    if (!quiet) this.pause = Math.max(this.pause, kill ? PAUSE.kill : how === 'thrown' ? PAUSE.slam : crit ? PAUSE.crit : PAUSE.hit)
    this.events.push({ type: 'hit', at, damage: n, crit, kill, id: g.id, weak: plated, element: el, dir })
    if (!kill) return
    const p = this.player, styles: Style[] = how ? [how] : p.stolen ? ['stolen'] : []
    this.kills++; this.rules.died(g)
    const made = p.held.made; if (made && !how) { made.kills++; const w = this.phys.planet.def.name; if (!made.worlds.includes(w)) made.worlds.push(w) }
    if (!g.risen) this.reward(g)
    if (crit) styles.push('head')
    if (p.hook) styles.push('hook'); else if (p.sliding) styles.push('slide'); else if (!p.grounded) styles.push('air')
    if (g.pos.distanceTo(p.pos) < 3.2 && !how) styles.push('close')
    if (p.down > 0) { styles.push('down'); p.down = 0; p.health = PLAYER.health * PLAYER.standHealth; p.sinceHurt = 99; this.events.push({ type: 'up' }) }
    else p.health = Math.min(PLAYER.health, p.health + PLAYER.killHeal)
    this.arena.scored(styles)
    this.grunts[this.body].forEach((o) => (o.awake = true))
  }

  dropDice = makeRng('drops')
  /** What somebody leaves behind. */
  private reward(g: Grunt) {
    if (this.arena.on) return
    const at = g.pos.clone().add(this.center), rng = this.dropDice
    this.earn(Math.round(range(rng, DROPS.cash[0], DROPS.cash[1]) * power(this.level) * (g.named ? 6 : 1)), at)
    if (g.named) this.drop(g.pos, { luck: 'named' })
    else if (rng() < DROPS.gun) this.drop(g.pos, {})
  }
  earn(n: number, at: V3) { this.cash += n; this.events.push({ type: 'cash', at, n }) }
  private rolls = 0
  /** Lay a gun on the ground. */
  drop(pos: V3, want: Want & { gun?: Recipe }, seed = `${this.phys.planet.def.seed}-${this.kills}-${this.rolls++}`) {
    const job = this.job; this.job = this.body // it lies where you are, which need not be where the work is
    const gun = want.gun ?? roll(seed, Math.max(1, this.level + (this.dropDice() < 0.3 ? 1 : 0)), want), t = this.thing('drop-' + seed, 'gun', () => pos, { verb: 'Take', reach: 2.4, high: 0.5, gun, turn: this.dropDice() * 6, use: (g, t) => { t.gone = true; g.take(gun) } })
    this.job = job; this.events.push({ type: 'drop', at: t.pos.clone().add(this.center), rarity: gun.rarity })
    return t
  }
  /** Pick a gun up: into an empty hand if you have one, or in place of the one you hold. */
  take(gun: Recipe) { this.got = gun.rarity;
    const p = this.player
    if (p.guns.length < 3) { p.guns.push(carry(gun)); p.slot = p.guns.length - 1 } else { const old = p.guns[p.slot].made!; p.guns[p.slot] = carry(gun); this.stash(old) }
    p.reloading = 0; p.raising = 0.3; this.guns.charge = this.guns.heat = 0
    this.events.push({ type: 'took', gun })
  }
  /** Into the backpack. When it is full, the least useful one is sold. */
  stash(gun: Recipe) {
    this.pack.push(gun)
    if (this.pack.length > DROPS.pack) { const w = [...this.pack].sort((a, b) => worth(a) + a.kills * 3 - worth(b) - b.kills * 3)[0]; this.sell(this.pack.indexOf(w)) }
  }
  sell(i: number) { const [g] = this.pack.splice(i, 1); if (g) { this.cash += worth(g); this.events.push({ type: 'sold', n: worth(g) }) } }
  /** Swap a carried gun for one in the backpack. */
  equip(i: number, slot: number) {
    const p = this.player, [n] = this.pack.splice(i, 1)
    if (!n) return
    const old = p.guns[slot]?.made; if (slot < p.guns.length) p.guns[slot] = carry(n); else p.guns.push(carry(n))
    if (old) this.pack.splice(i, 0, old)
    p.reloading = 0
  }
  get cratePrice() { return Math.round(DROPS.crate * power(this.level)) }
  /** Odalys sells what she cannot be bothered to open. */
  buyCrate() { if (this.cash < this.cratePrice) return; this.cash -= this.cratePrice; this.stash(roll(`crate-${this.kills}-${this.rolls++}-${this.cash}`, this.level + 1, { luck: 'chest' })) }
  /** A box with guns in it. */
  chest(id: string, s: Spot, n = 1, luck: Luck = 'chest', o: Partial<Thing> & { turn?: number } = {}) {
    return this.thing(id, 'chest', s, { verb: 'Open', ...o, use: (g, t) => { t.spent = true; g.earn(Math.round(20 * power(g.level)), t.pos.clone().add(g.bodies[t.body].planet.center)); for (let i = 0; i < n; i++) g.drop(t.pos.clone().addScaledVector(t.facing, 1.3).addScaledVector(v3().crossVectors(t.facing, t.up), (i - (n - 1) / 2) * 1.2), { luck }, `${t.id}-${g.phys.planet.def.seed}-${i}`); o.use?.(g, t) } })
  }

  /** Where a line meets an enemy, and whether it is the head. */
  meets(eye: V3, dir: V3, g: Grunt) {
    let h = Infinity, b = Infinity
    for (const x of g.balls()) { const n = raySphere(eye, dir, x.c, x.r); if (x.crit) h = Math.min(h, n); else b = Math.min(b, n) }
    return { d: Math.min(h, b), crit: h <= b + 0.12 && h < Infinity }
  }

  /** Would it let go? Doors and plates always come off. A gun is held tight until its owner is hurt, staggered or looking elsewhere. */
  loose(g: Grunt) { return g.has !== 'gun' || !g.alive || !g.awake || g.stagger > 0 || g.health < g.most * REPO.loose }

  /** Who the tether would take from right now. `tight` also counts those who still hold on too well. */
  grabTarget(tight = false): Grunt | null {
    const p = this.player, eye = p.eye(), aim = p.aim()
    let best: Grunt | null = null, off = REPO.cone
    for (const g of [...this.foes, ...this.bodiesDown()]) {
      if (!g.has || (!tight && !this.loose(g))) continue
      const body = this.holdOf(g), to = body.clone().sub(eye), a = aim.angleTo(to), d = to.length()
      if (d <= (g instanceof Assessor ? REPO.bossRange : REPO.range) && a < off + (g.alive ? 0.35 : 0.8) / Math.max(1, d) && this.phys.sees(eye, body)) { best = g; off = a }
    }
    return best
  }

  /** The dead who would get up again if you left them their things. */
  bodiesDown() { return this.grunts[this.body].filter((g) => !g.alive && g.waits > 0) }
  /** Where you take hold of somebody. */
  holdOf(g: Grunt) { return g.alive ? g instanceof Assessor ? g.pos.clone().addScaledVector(g.up, 1.7) : g.chest() : g.pos.clone().addScaledVector(g.up, 0.45) }

  /** Repossess: take what they are using. Pressed again, throw it. */
  private grab() {
    const p = this.player
    if (p.load) { this.putDown(); return }
    if (p.loot) {
      const dir = p.aim(), eye = p.eye()
      // Throws are generous: the nearest person to the crosshair is what you meant.
      let to: V3 | null = null, off = 0.24
      for (const g of this.foes) { const t = g.chest().sub(eye), a = dir.angleTo(t), d = t.length(); if (a < off && d < 40 && this.phys.sees(eye, g.chest())) { off = a; to = t.addScaledVector(p.up, d * 0.012).normalize() } }
      this.thrown.push({ pos: eye.addScaledVector(dir, 0.5), vel: (to ?? dir).clone().multiplyScalar(REPO.throwSpeed), life: 2.5, loot: p.loot })
      p.loot = null; p.raising = 0.25
      this.events.push({ type: 'throw' })
      return
    }
    const g = p.repoRest > 0 ? null : this.grabTarget()
    if (!g) { this.events.push({ type: 'grabMiss' }); return }
    const quick = !g.alive || g instanceof Assessor, what = g.rob()!, at = this.holdOf(g).add(this.center)
    g.waits = 0; p.repoRest = quick ? REPO.quick : REPO.rest[what]; p.reloading = 0; p.raising = 0.12
    const gun = what === 'gun' ? issue(g.def.gun) : undefined; if (gun) gun.ammo = REPO.shots[g.def.gun] ?? gun.ammo
    p.loot = { what, gun, left: REPO.hold, spent: false, quick }
    if (what === 'plate') p.shield = Math.max(p.shield, Math.min(PLAYER.shield + REPO.plateShield, p.shield + REPO.plateShield))
    g.vel.addScaledVector(p.aim(), -4)
    this.pause = Math.max(this.pause, PAUSE.grab)
    this.events.push({ type: 'grab', at, id: g.id, what })
  }

  private moveThrown(dt: number) {
    this.thrown = this.thrown.filter((t) => {
      const len = t.vel.length() * dt, dir = t.vel.clone().normalize()
      let d = this.phys.ray(t.pos, dir, len), foe: Grunt | null = null
      for (const g of this.foes) { const x = Math.min(raySphere(t.pos, dir, g.chest(), 0.75), raySphere(t.pos, dir, g.head(), 0.5)); if (x < Math.min(d, len)) { d = x; foe = g } }
      if (d <= len) {
        const at = t.pos.clone().addScaledVector(dir, d), k = t.loot.what === 'gun' ? 1 : 1.25
        this.events.push({ type: 'slam', at: at.clone().add(this.center) })
        this.shotBy.clear()
        // It goes through a door like a door.
        if (foe?.door) { foe.rob(); this.damage(foe, REPO.throwDamage * 0.4 * k, dir, at.clone().add(this.center), false, 'thrown') } else if (foe) this.damage(foe, REPO.throwDamage * k, dir, at.clone().add(this.center), false, 'thrown')
        for (const g of this.foes) if (g !== foe && g.chest().distanceTo(at) < REPO.blast) this.damage(g, REPO.throwDamage * 0.4 * k, g.chest().sub(at).normalize(), g.chest().add(this.center), false, 'thrown')
        this.pause = Math.max(this.pause, foe ? PAUSE.slam : 0)
        return false
      }
      t.pos.addScaledVector(dir, len); t.vel.addScaledVector(this.player.up, -9 * dt)
      return (t.life -= dt) > 0
    })
  }

  private steady = 0
  /** When to shoot for you. Through a scope: only what the crosshair really touches, a head at once, a body after a moment. */
  private settled(dt: number) {
    const p = this.player
    if (!p.gun.scoped || p.sight <= 0) { this.steady = 0; return this.onCrosshair() }
    if (p.sight < 1) return false
    const eye = p.eye(), aim = p.aim()
    if (!this.onFoe(eye, aim) || !this.onCrosshair()) { this.steady = 0; return false }
    this.steady += dt
    if (p.gun.charge) return true // the charge is wait enough
    return this.steady >= AIM.settle || this.foes.some((g) => this.meets(eye, aim, g).crit)
  }

  /** An enemy is under the crosshair, or near enough for aim help to land the shot, with nothing in the way. */
  onCrosshair() {
    const eye = this.player.eye(), aim = this.player.aim(), far = this.reach
    if (this.assistTarget()) return true
    if (this.rules.magnets.length) return this.onFoe(eye, aim) // round a corner counts as well
    return this.foes.some((g) => g.pos.distanceTo(eye) < far && (this.player.gun.through || !g.blocks(aim)) && this.onFoe(eye, aim, [g]) && this.phys.sees(eye, g.chest()))
  }

  onFoe(eye: V3, dir: V3, among = this.foes) {
    if (!this.rules.magnets.length) return among.some((g) => this.meets(eye, dir, g).d < Infinity)
    for (const s of this.rules.path(eye, dir, this.reach)) { if (among.some((g) => this.meets(s.from, s.dir, g).d <= s.len)) return true; if (this.phys.ray(s.from, s.dir, s.len) < s.len) return false }
    return false
  }

  private enemies(dt: number) {
    const p = this.player, phys = this.phys, gravity = phys.planet.def.gravity
    const pos = this.aboard ? v3().subVectors(this.ship.pos, this.center) : p.pos
    const target = { pos, eye: this.aboard ? pos.clone() : p.eye(), vel: p.vel, alive: !p.dead && !this.aboard, down: p.down > 0, facing: p.facing, ask: (g: Grunt, time: number) => this.squad.ask(g, time, pos, p.facing) }
    const all = this.grunts[this.body]
    // Stand about and more of them dare to shoot. Moving is what keeps you safe.
    this.idle = p.vel.length() > 2 || this.aboard ? 0 : this.idle + dt
    this.squad.tick(dt, all); this.squad.extra = ((this.arena.on ? this.arena.n >= 6 : this.level >= 6) ? 1 : 0) + (this.idle > SQUAD.idle ? 2 : 0)
    if (this.noise && (this.noise.loud -= dt * 0.22) <= 0) this.noise = null
    for (const g of all) {
      if (!g.alive) { g.gone += dt; continue }
      if (g.pos.distanceTo(pos) > 260) continue // too far to matter
      if (g.burning > 0) { g.burning -= dt; g.ember += dt; if (g.ember > 0.5) { g.ember = 0; this.shotBy.add(g); this.damage(g, g.burn * 0.5, g.up, g.chest().add(this.center), false, undefined, 'burn', true); if (!g.alive) continue } }
      if (g.arrive > 0) { g.arrive -= dt; continue }
      if (g instanceof Burrower) g.noise = this.noise
      if (g instanceof Skitter) g.shy = this.lamps
      const w = g.windup, shots = g.think(phys, gravity, this.aimOf(g, target, all), all, dt)
      if (w <= 0 && g.windup > 0) this.events.push({ type: 'windup', at: g.head().add(this.center), kind: g.kind, armed: g.armed })
      shots.forEach((s, i) => {
        if (s.melee) { this.maul(g, s); return }
        const at = g.head().addScaledVector(g.up, -0.25).addScaledVector(s.dir, 0.7)
        this.bullets.push({ pos: at, vel: s.dir.multiplyScalar(s.speed), life: 3, damage: s.damage * g.hits, kind: g.kind, from: g })
        if (i === 0) this.hear(g.pos, 0.6); this.events.push({ type: 'enemyShot', at: at.clone().add(this.center), kind: g.kind, armed: g.armed, first: i === 0 })
      })
      if (g.awake && g.team !== 'beast') for (const o of all) if (!o.awake && o.team === g.team && o.pos.distanceTo(g.pos) < 14) o.awake = true
    }
  }

  /** Who may attack right now. */
  readonly squad = new Squad(); private idle = 0
  /** The loudest thing lately. Burrowers come to it. */
  noise: { pos: V3; loud: number } | null = null
  /** Something made a noise. Louder and newer wins. */
  hear(pos: V3, loud: number) { if (!this.noise || loud >= this.noise.loud) this.noise = { pos: pos.clone(), loud } }
  /** Lit places that skitters stay out of. */
  lamps: { at: V3; r: number }[] = []

  /** Who an enemy is fighting. Beasts take whoever is nearest; everybody else ignores you for a beast at their feet. */
  private aimOf(g: Grunt, you: Target, all: Grunt[]): Target {
    if (g.team !== 'beast' && !this.beasts) return you
    let best: Grunt | null = null, d = g.team === 'beast' ? (you.alive ? you.pos.distanceTo(g.pos) : 60) : 11
    for (const o of all) { if (o.team === g.team || !o.real || (o.team !== 'beast' && g.team !== 'beast')) continue; const n = o.pos.distanceTo(g.pos); if (n < d) { d = n; best = o } }
    if (best) g.awake = true
    return best ? { pos: best.pos, eye: best.chest(), vel: best.vel, alive: true, down: false } : you
  }
  private get beasts() { return this.grunts[this.body].some((g) => g.team === 'beast' && g.real) }
  /** Teeth and feet. */
  private maul(g: Grunt, s: Shot) {
    const p = this.player, r = s.melee!, at = s.at ?? g.pos
    this.events.push({ type: 'maul', at: at.clone().add(this.center), size: r, kind: g.kind })
    if (!this.aboard && p.pos.distanceTo(at) < r && !(s.jumpable && p.pos.length() - this.phys.planet.ground(p.up) > 0.7) && p.dashing <= 0) { this.hurtPlayer(s.damage * g.hits, g.chest().add(this.center)); if (r > 3) p.vel.addScaledVector(p.up, 6) }
    this.shotBy.clear()
    for (const o of this.foes) if (o !== g && o.team !== g.team && o.pos.distanceTo(at) < r) this.damage(o, s.mauls ?? s.damage * 1.6, o.pos.clone().sub(at).addScaledVector(o.up, 1).normalize(), o.chest().add(this.center), false, 'lured')
  }

  private moveBullets(dt: number) {
    const p = this.player
    this.bullets = this.bullets.filter((b) => {
      const len = b.vel.length() * dt, dir = b.vel.clone().normalize(); this.rules.bend(b.pos, dir, len); b.vel.copy(dir).multiplyScalar(len / dt)
      if (!this.aboard && !p.dead) {
        const c = p.pos.clone().addScaledVector(p.up, p.eyeH * 0.58), half = p.eyeH * 0.28
        const d = Math.min(raySphere(b.pos, dir, c.clone().addScaledVector(p.up, half), 0.42), raySphere(b.pos, dir, c.addScaledVector(p.up, -half), 0.42))
        if (d < len) {
          // A dash goes straight past bullets, and a stolen door stops what comes from the front.
          if (p.dashing > 0) return true
          if (p.loot?.what === 'door' && !p.loot.spent && -dir.dot(p.facing) > 0.35) { this.events.push({ type: 'blocked', at: b.pos.clone().add(this.center) }); return false }
          this.hurtPlayer(b.damage, b.pos.clone().sub(b.vel).add(this.center))
          return false
        }
      }
      if (b.from && this.beasts) for (const o of this.foes) if (o.team !== b.from.team && (o.team === 'beast' || b.from.team === 'beast') && this.meets(b.pos, dir, o).d < len) { this.damage(o, b.damage * 2, dir, b.pos.clone().add(this.center), false, 'lured'); return false }
      const wall = this.phys.ray(b.pos, dir, len)
      if (wall < Infinity) { this.events.push({ type: 'spark', at: b.pos.clone().addScaledVector(dir, wall).add(this.center) }); return false }
      b.pos.addScaledVector(dir, len)
      return (b.life -= dt) > 0
    })
  }

  /** `own` marks what you did to yourself: that never finishes you. */
  hurtPlayer(n: number, from: V3, own = false) {
    const p = this.player
    if (p.dead > 0 || p.down > 0) return
    if (own) n = Math.min(n, Math.max(0, p.shield + p.health - 5))
    n *= Math.max(0.45, 1 - this.mercy * 0.14)
    const shield = p.shield > 0
    this.events.push({ type: 'hurt', from, shield })
    if (p.hurt(n)) { p.health = 0; p.down = PLAYER.down; p.hook = null; p.sliding = false; p.dashing = 0; this.events.push({ type: 'down' }) }
    else if (p.hook && p.shield <= 0) { p.hook = null; this.events.push({ type: 'moved', how: 'unhook' }) } // shot off the rope
  }

  private fly(inp: Input, dt: number) {
    const s = this.ship, was = s.state, bump = s.bump
    if (inp.interact) {
      if (s.state === 'parked') return this.exit()
      if (s.canLand(this.phys) && !s.land(this.phys)) this.events.push({ type: 'noSpot' })
    }
    s.step(inp, this.phys, this.bodies, dt)
    if (was === 'parked' && s.state === 'rising') { this.things = this.things.filter((t) => !t.id.startsWith('crew-')) }
    if (was === 'parked' && s.state === 'rising') this.events.push({ type: 'takeoff' })
    if (was === 'landing' && s.state === 'parked') this.events.push({ type: 'touchdown' })
    if (s.bump > bump) this.events.push({ type: 'bump' })
    const b = this.nearestBody(s.pos)
    if (b !== this.body) { this.body = b; this.bullets = []; this.guns.clear() }
  }

  /** Free ground next to the parked ship. */
  private beside(): V3 {
    const planet = this.phys.planet, local = v3().subVectors(this.ship.pos, planet.center), up = local.clone().normalize()
    const ahead = flatten(this.ship.ahead(), up).normalize()
    let best = v3(), clear = -1
    for (const a of [1.57, -1.57, 2.4, -2.4, 0.6, -0.6, 3.14, 0]) {
      const d = local.clone().addScaledVector(ahead.clone().applyAxisAngle(up, a), 5.6).normalize()
      const at = d.clone().multiplyScalar(planet.ground(d)), room = Math.min(3, this.phys.nearest(at.clone().addScaledVector(d, 1.4)))
      if (room > clear + 0.5) { clear = room; best = at }
    }
    return best
  }

  private exit() {
    this.player.place(this.beside(), this.ship.ahead())
    this.aboard = false
    this.events.push({ type: 'exit' })
  }

  /** Deaths on the current step. Every one of them makes the next hits a little softer. */
  mercy = 0
  private respawn() {
    const p = this.player, safe = this.story.safe
    if (!this.arena.on) this.mercy++
    p.heal(); this.bullets = []; this.thrown = []; this.guns.clear()
    // Without a ship, or far from it, you wake up at the last place that was safe.
    if (safe && this.body === this.job && (!this.shipOpen || this.ship.pos.distanceTo(safe.clone().add(this.center)) > 260)) p.place(safe, p.facing)
    else this.exit()
    this.grunts[this.body].forEach((g) => { g.awake = false })
    this.events.push({ type: 'respawn' })
  }

  /** Camera for the current state: global position and rotation. */
  camera(pos: V3, quat: Quaternion) {
    if (this.aboard) {
      quat.copy(this.ship.quat)
      pos.set(0, 3.4, 13).applyQuaternion(quat).add(this.ship.pos)
      const local = v3().subVectors(pos, this.center), alt = this.phys.planet.altitude(local)
      if (alt < 1) pos.addScaledVector(local.normalize(), 1 - alt)
    } else { this.player.eye(pos).add(this.center); this.player.view(quat) }
  }
}

/** Hurting somebody who has not noticed you. */
const SURPRISE = 2.2
/** Who lives in a camp, in order of arrival. */
const CAMP: FoeId[] = ['rusher', 'longshot', 'doorman', 'rusher', 'rusher']

export function raySphere(o: V3, d: V3, c: V3, r: number): number {
  const m = v3().subVectors(o, c), b = m.dot(d), q = m.lengthSq() - r * r
  if (q > 0 && b > 0) return Infinity
  const disc = b * b - q
  return disc < 0 ? Infinity : Math.max(0, -b - Math.sqrt(disc))
}
