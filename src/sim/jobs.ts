import { flatten, frame, v3, type V3 } from '../core/math'
import { JOBS, type JobId } from '../data/deal'
import { PLANETS } from '../data/planets'
import { RULES } from '../data/rules'
import { WORDS } from '../data/words'
import type { Hand } from './dealer'
import type { Game } from './game'
import type { Grunt } from './grunt'
import type { Mission, Spot, Step } from './story'
import { L, pick, type Line } from './talk'
import type { Thing } from './things'

/** Who comes, for a fight of this size. Always at least two different jobs in one fight. */
export function crowd(side: 'gang' | 'company', size: number): string[] {
  const list = side === 'gang' ? ['rusher', 'longshot', 'rusher', 'doorman', 'rusher', 'longshot', 'doorman+', 'rusher+'] : ['clerk', 'longshot', 'clerk', 'notary', 'clerk', 'bailiff', 'clerk', 'clerk']
  return list.slice(0, size)
}
const at = (site: string, x = 0, z = 0): Spot => ({ site, x, z })
const say = (g: Game, ...l: Line[]) => g.talk.play(l)
const left = (g: Game, group: string) => g.group(group).filter((e) => e.alive || e.waits > 0).length

/** What a planet's rule puts in each place: something to see, something to use, something that has changed sides. */
function teach(g: Game, h: Hand) {
  const r = h.rule
  if (r === 'light') {
    for (const [i, s] of [at('pad', 11, -9), at('pad', -10, -13), at('first', -9, 12)].entries()) g.thing('float-' + i, 'floater', s, {})
    g.chest('roof', at('first', 17, 12), 1, 'chest', { data: 'roof' })
  }
  if (r === 'loud') for (const [i, s] of [at('first', 11, 13), at('claim', -15, 12), at('job', 15, 15)].entries()) g.thing('horn-' + i, 'bait', s, { verb: 'Switch on', high: 0.8, use: (_g, t) => { t.data = true; t.verb = '' } })
  if (r === 'day') for (const p of h.planet.posts!) { const on = p.site === 'pad' || p.site === 'first'; g.thing(`lamp-${p.site}-${p.x}`, 'lamp', at(p.site, p.x, p.z + 0.9), { verb: on ? '' : 'Light it', data: on || undefined, reach: 3, use: (_g, t) => { t.data = true; t.verb = '' } }) }
  if (r === 'magnet') for (const p of h.planet.posts!) g.thing(`pylon-${p.site}-${p.x}`, 'pylon', () => { const site = g.bodies[g.job].planet.site(p.site); return g.bodies[g.job].planet.onSite(site, p.x, p.z).pos }, { data: 'flat' })
}

/** Turns a hand from the dealer into steps. The same bones every time, and never the same two in a row. */
export function contract(h: Hand): Mission {
  const R = RULES[h.rule], J = JOBS[h.job], big = (g: Game) => Math.min(2, Math.floor(g.level / 4)), enemy = h.side === 'gang' ? 'Doorstep' : 'company'
  const guard = (g: Game, group: string, s: Spot, n: number, o = {}) => { if (!g.group(group).length) g.spawn(group, s, crowd(h.side, n), { spread: 12, ...o }) }
  const steps: Step[] = [
    { text: () => `Go to the ship and ${WORDS.board}`, at: 'ship', ship: 'board', check: 'ship' },
    { text: `Fly to ${h.planet.name}`, at: at('pad'), ship: 'land', start: (g) => { g.sky.plan(h.sky) } },
    { text: 'Get out', ship: 'out', check: at('pad', 0, 13), end(g) {
      g.rules.start()
      if (h.rule === 'day') g.rules.clock = 212
      if (h.rule === 'static') g.rules.storm = 7
      if (h.rule === 'loud') { const [e] = g.spawn('demo', at('pad', 4, -52), ['rusher'], { spread: 3 }); if (e) { g.hear(e.pos, 2); g.spawn('wild', at('pad', 10, -66), ['burrower'], { spread: 3, awake: true }) } }
      if (h.rule === 'echo') { const [e] = g.spawn('demo', at('pad', 3, -24), ['rusher'], { spread: 2 }); if (e) { e.health = 0; e.waits = 7; e.gone = 0.9 } }
      say(g, L('fp', R.law), L('fp', R.seen))
    } },
    {
      text: `Go to the ${h.planet.sites[1].name.toLowerCase()}`, at: at('first'), reach: 30,
      start(g) { guard(g, 'first', h.rule === 'static' ? at('first', -5, 14) : at('first', 0, 6), 3, h.rule === 'static' ? { spread: 4 } : {}); g.chest('side', at('side', 3, 5), 1); guard(g, 'side', at('side', 0, 4), 2 + big(g)) },
      end(g) { if (h.rule === 'static') g.rules.storm = Math.min(g.rules.storm, 9); say(g, L('fp', R.used)) },
    },
    { text: (g) => `Deal with the ${enemy} people (${left(g, 'first')} left)`, at: at('first'), kill: 'first', check: at('first', 0, -20), start(g) { guard(g, 'first', at('first', 0, 6), 3); g.chest('cache', at('first', 4, -8), 1) } },
    {
      text: `Go to ${h.planet.sites[2].name.replace(/^The/, 'the')}`, at: at('claim'), reach: 32,
      start(g) {
        guard(g, 'claim', at('claim', 0, 3), 4 + big(g))
        g.thing('tape', 'tape', at('claim', -7, -13), { verb: 'Play the tape', use: (g, t) => { t.spent = true; say(g, ...h.claim.tape.map((x) => L('tape', x)), L('fp', h.claim.remark)) } })
      },
      end(g) { g.rules.wise = true; g.rules.most = 2; say(g, L('fp', R.twist)) },
    },
    { text: (g) => `Clear the claim (${left(g, 'claim')} left)`, at: at('claim'), kill: 'claim', check: at('claim', 0, -24), start(g) { g.rules.wise = true; g.rules.most = 2; guard(g, 'claim', at('claim', 0, 3), 4 + big(g)) }, end(g) { g.talk.flags.add('souvenir-' + h.claim.id); say(g, L('fp', `Nobody is left to object. I have packed ${h.claim.souvenir}. For the shelf.`)) } },
    ...WORK[h.job](h, guard),
    {
      text: 'Go to the ship', at: 'ship', reach: 12, check: 'ship',
      start(g) { g.edge = null; g.player.load = ''; if (h.job !== 'foreclosure' && h.job !== 'heist') { g.bringShip(g.spot(at('job', 0, 46))); say(g, L('fp', 'That concludes the job. I have moved the ship closer. I did it from here, with my eyes shut.')) } camp(g) },
      end(g) { g.level++; g.earn(60 + 15 * g.level, g.player.pos.clone().add(g.center)); g.talk.flags.add('done-' + h.job) },
    },
  ]
  return { id: h.id, name: `${J.name}: ${h.planet.name}`, planet: h.planet, steps, setup: (g, from) => settle(g, h, from, steps), end: (g) => { g.last = { rule: h.rule, job: h.job, claim: h.claim.id }; g.contracts++; g.choose() } }
}

/** Put everything where it should be when a job starts, or is picked up again halfway. */
function settle(g: Game, h: Hand, from: number, steps: Step[]) {
  g.shipOpen = true; g.last = { rule: h.rule, job: h.job, claim: h.claim.id }
  teach(g, h)
  if (from < 2) return
  g.body = g.job; g.aboard = false; g.rules.start()
  const pad = g.spot(at('pad')); g.ship.park(g.phys, pad, g.spot(at('first')).clone().sub(pad))
  const c = steps[from].check, s = c === 'ship' ? null : g.story.place(c)
  if (c === 'ship') g.bringShip(g.spot(at('job', 0, 46)))
  const stand = s ?? v3().subVectors(g.ship.pos, g.center).addScaledVector(g.ship.ahead(), 6)
  g.player.place(stand.normalize().multiplyScalar(g.phys.planet.ground(stand)), g.spot(at('job')).clone().sub(stand)); g.player.heal()
}

type Guard = (g: Game, group: string, s: Spot, n: number, o?: object) => void
const big = (g: Game) => Math.min(2, Math.floor(g.level / 4))
const WORK: Record<JobId, (h: Hand, guard: Guard) => Step[]> = {
  raid: (h, guard) => [
    {
      text: 'Reach the camp', at: at('job'), reach: 44,
      start(g) {
        guard(g, 'job', at('job', 0, 0), 6 + big(g), { spread: 18 })
        g.thing('alarm', 'panel', at('job', 0, 24), { verb: 'Cut the alarm', use: (g, t) => { t.spent = true; g.earn(45 * g.level, t.pos.clone().add(g.center)); say(g, L('fp', 'The alarm is off. If they need help, they will have to feel it.')) } })
      },
      end(g) { say(g, L('fp', RULES[h.rule].test), L('fp', 'They have not seen you. There is an alarm at this end. Cut it, or do not.')) },
    },
    {
      text: (g) => `Clear the camp (${left(g, 'job')} left)`, at: at('job'), kill: 'job', check: at('job', 0, 42),
      start(g) { guard(g, 'job', at('job'), 6 + big(g), { spread: 18 }) },
      tick(g) {
        const a = g.things.find((t) => t.id === 'alarm')
        if (!a || a.spent || g.group('job').filter((e) => e.awake && e.alive).length < 2) return
        a.spent = true; g.events.push({ type: 'omen', what: 'alarm' }); g.spawn('job', at('job', 0, -26), crowd(h.side, 3), { awake: true, drop: true }); say(g, L('fp', 'That was the alarm. They have friends. The friends have doors.'))
      },
    },
    chest(2, 'job', 0, 6),
  ],
  heist: (h, guard) => [
    { text: 'Reach the claims office', at: at('job'), reach: 40, start(g) { guard(g, 'job', at('job', 0, -4), 4 + big(g)); g.thing('safe', 'safe', at('job', 2.5, 5), { high: 0.6 }) }, end(g) { say(g, L('fp', RULES[h.rule].test)) } },
    { text: (g) => `Clear the office (${left(g, 'job')} left)`, at: at('job'), kill: 'job', check: at('job', 0, -34), start(g) { guard(g, 'job', at('job', 0, -4), 4 + big(g)); g.thing('safe', 'safe', at('job', 2.5, 5), { high: 0.6 }) } },
    {
      text: 'Pick up the safe', use: 'safe',
      start(g) {
        const t = g.thing('safe', 'safe', at('job', 2.5, 5), { high: 0.6 }); t.verb = 'Lift'; t.data = true; t.gone = t.spent = false
        t.use = (g, t) => { t.gone = true; g.player.load = 'safe'; g.player.loot = null }
        g.bringShip(g.spot(at('job', 20, -105)))
        say(g, L('fp', 'The safe weighs as much as a person who has made up their mind.'), L('fp', WORDS.howDrop))
      },
    },
    {
      text: 'Carry the safe to the ship', at: 'ship', done: (g) => { const s = g.thing('safe', 'safe', at('job', 2.5, 5), { high: 0.6, data: true, verb: 'Lift' }), p = v3().subVectors(g.ship.pos, g.center); return (g.player.load === 'safe' ? g.player.pos : s.pos).distanceTo(p) < 8.5 },
      start(g) { g.chase = 2; g.work = 0 },
      tick(g, dt) { if (g.work < 5 && (g.chase -= dt) < 0 && left(g, 'chase') < 5) { g.work++; g.chase = 13; const p = g.player, back = flatten(p.pos.clone().sub(v3().subVectors(g.ship.pos, g.center)), p.up).normalize().multiplyScalar(24); g.spawn('chase', () => p.pos.clone().add(back), crowd(h.side, 2 + big(g)), { awake: true, drop: true, spread: 7 }) } },
      end(g) { g.player.load = ''; const s = g.things.find((t) => t.id === 'safe')!; s.gone = true; s.data = null; g.earn(160 * g.level, g.ship.pos); g.drop(v3().subVectors(g.ship.pos, g.center).addScaledVector(g.player.up, -1).addScaledVector(g.player.facing, -4), { luck: 'named' }); say(g, L('fp', 'It contained money, a gun and one photograph of a safe.')) },
    },
    { text: (g) => `Lose the people behind you (${left(g, 'chase')} left)`, kill: 'chase', at: 'ship' },
  ],
  hunt: (h, guard) => [
    {
      text: 'Look for a trace of them', at: at('job'), reach: 34,
      start(g) { guard(g, 'job', at('job', 0, 0), 2 + big(g)); say(g, L('fp', `The person we want is called ${h.wanted.name}.`), L('fp', h.wanted.about)) }, end(g) { say(g, L('fp', RULES[h.rule].test)) },
    },
    ...[[-12, -6, 'A coat, still warm. The pockets hold other people’s signatures.'], [10, 11, 'Boot prints. They go in a circle. They know somebody is following.'], [-4, 13, 'A cup of tea, hot. Two sugars. They were expecting company.']].map(([x, z, text], i): Step => ({
      text: `Read the signs (${i} of 3)`, use: 'clue-' + i, ...(i === 0 ? { check: at('job', 0, -30) } : {}),
      start(g) { g.thing('clue-' + i, 'clue', at('job', x as number, z as number), { verb: 'Look', high: 0.3, use: (g, t) => { t.spent = true; say(g, L('fp', text as string)) } }) },
    })),
    {
      text: `Repossess everything from ${h.wanted.name}`, kill: 'named', at: at('job'), check: at('job', 0, -26),
      start(g) {
        const [e] = g.spawn('named', at('job', 0, -34), [h.wanted.kind], { awake: true, drop: true, spread: 4 })
        if (e) { e.named = h.wanted.name; e.grow(h.wanted.kind === 'bailiff' ? 2 : 5) ; e.plates = Math.max(e.plates, 1) }
        g.spawn('friends', at('job', 0, -30), crowd(h.side, 2 + big(g)), { awake: true, drop: true })
        say(g, L('gang', `I am ${h.wanted.name}. You will have read about me. I hope they spelled it properly.`))
      },
      tick(g) { const e = g.group('named')[0]; if (e && e.alive && e.health < e.most * 0.5 && !g.group('more').length) g.spawn('more', at('job', 0, 20), crowd(h.side, 3), { awake: true, drop: true }) },
      end(g) { say(g, L('gang', h.wanted.last), L('fp', 'Their gun is on the ground. It has a reputation. Please take both.')) },
    },
  ],
  holdout: (h) => [
    { text: 'Reach the drill', at: at('job'), reach: 20, start(g) { g.thing('drill', 'drill', at('job', 0, 0), { high: 1.2 }) }, end(g) { say(g, L('fp', RULES[h.rule].test), L('fp', 'You have three things to put down, and six places to put them. Then start the drill.')) } },
    {
      text: (g) => `Prepare: ${3 - built(g)} left to place. Start the drill when ready`, use: 'drill', check: at('job', 0, -8),
      start(g) {
        const d = g.thing('drill', 'drill', at('job', 0, 0), { high: 1.2 }); d.verb = 'Start the drill'; d.data = 100
        for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.4; g.thing('spot-' + i, 'spot', at('job', Math.cos(a) * 11, Math.sin(a) * 11), { verb: 'Place something', high: 0.2, use: place }) }
      },
      end(g) { for (const t of g.things) if (t.look === 'spot') t.gone = true },
    },
    {
      text: (g) => `Protect the drill: ${Math.max(0, Math.ceil(75 - g.work))} s. Drill ${Math.round(g.things.find((t) => t.id === 'drill')!.data as number)}%`, at: at('job'), done: (g) => g.work >= 75,
      start(g) { g.work = 0; g.chase = 1.5; const d = g.things.find((t) => t.id === 'drill')!; d.verb = ''; d.data = 100; say(g, L('fp', 'It is drilling. It is also extremely loud. People are coming to complain.')) },
      tick(g, dt) {
        const d = g.things.find((t) => t.id === 'drill')!, close = g.foes.filter((e) => e.pos.distanceTo(d.pos) < 8 && e.team !== 'beast').length
        const hp = d.data as number
        if (d.verb) { g.jam += dt; if (d.spent || g.jam > 14) { d.spent = false; d.verb = ''; d.data = 60 } } else { g.work += dt; d.data = Math.min(100, hp - close * 3.2 * dt + (close ? 0 : 1.5 * dt)); if (hp <= 0) { d.data = 0; g.jam = 0; d.verb = 'Restart the drill'; d.spent = false; d.use = (_g, t) => { t.spent = true }; say(g, L('fp', 'The drill has stopped. Hit it until it remembers.')) } }
        if (h.rule === 'loud') g.hear(d.pos, 0.8)
        if ((g.chase -= dt) < 0 && left(g, 'waves') < 7) { g.chase = 15; const a = g.work * 1.7; g.spawn('waves', at('job', Math.cos(a) * 30, Math.sin(a) * 30), crowd(h.side, 3 + big(g) + (g.work > 40 ? 1 : 0)), { awake: true, drop: true, spread: 8 }) }
        gadgets(g, dt)
      },
      end(g) { say(g, L('fp', 'It found something. It is a deposit box. Somebody buried a bank.')) },
    },
    { text: (g) => `Deal with whoever is left (${left(g, 'waves')} left)`, kill: 'waves', at: at('job'), tick: gadgets },
    chest(2, 'job', 0, -5),
  ],
  foreclosure: (h) => [
    {
      text: 'Reach the street', at: at('job'), reach: 30, start(g) { for (const [i, [x, z]] of HOUSES.entries()) g.chest('loot-' + i, at('job', x, z), 1, 'chest', { use: (g) => { g.work++ } }) },
      end(g) { say(g, L('fp', 'This planet is being foreclosed. Deletion starts at the far side and arrives here in about ninety seconds.'), L('fp', 'You may take whatever you can carry. I will hold the door.')) },
    },
    {
      text: (g) => `Loot what you can, then board. Edge ${Math.max(0, Math.round(g.edge!.r - v3().subVectors(g.player.pos, g.edge!.at).length()))} m away. ${g.work} of 6 taken`, at: 'ship', ship: 'board', check: at('job', 0, -26),
      start(g) {
        for (const [i, [x, z]] of HOUSES.entries()) g.chest('loot-' + i, at('job', x, z), 1, 'chest', { use: (g) => { g.work++ } })
        g.work = 0; g.chase = 4; g.bringShip(g.spot(at('job', 0, -42))); g.edge = { at: v3().subVectors(g.ship.pos, g.bodies[g.job].planet.center), r: 170 }
      },
      tick(g, dt) { const e = g.edge!; e.r = Math.max(11, e.r - dt * (e.r > 60 ? 1.75 : 1.35)); if ((g.chase -= dt) < 0 && left(g, 'late') < 5) { g.chase = 17; g.spawn('late', at('job', 0, 4), crowd(h.side, 3), { awake: true, drop: true, spread: 16 }) } },
      end(g) { say(g, L('fp', `You took ${g.work} of 6. The rest is now a rounding error.`)) },
    },
    { text: () => `${WORDS.takeOff} before it is all gone`, ship: 'fly' },
    { text: 'Get clear', done: (g) => g.aboard && g.phys.planet.altitude(v3().subVectors(g.ship.pos, g.center)) > 110, end(g) { g.edge!.r = 0 } },
    { text: 'Land anywhere and look at what you took', at: at('claim'), ship: 'land', start(g) { g.edge = null; say(g, L('fp', 'They have stopped at the street. The budget ran out. You can land again.')) } },
    { text: 'Get out', ship: 'out' },
  ],
}
const HOUSES = [[-13, -8.5], [1, -11.5], [14, -7.5], [-12, 12.5], [3, 14.5], [-19, 3]]
const built = (g: Game) => g.things.filter((t) => t.id.startsWith('gear-')).length
/** A chest at the end of a job. */
function chest(n: number, site: string, x: number, z: number): Step { return { text: 'Open the chest', use: 'prize', start(g) { g.chest('prize', at(site, x, z), n, 'prize') } } }

/** Holdout: what goes on a marked spot. */
function place(g: Game, t: Thing) {
  if (built(g) >= 3) { g.talk.play([L('fp', 'That is all we brought. I did the packing. I regret the packing.')]); return }
  const put = (look: string) => () => {
    t.gone = true
    const phys = g.bodies[t.body], out = flatten(t.pos.clone().sub(g.things.find((x) => x.id === 'drill')!.pos), t.up).normalize()
    const n = g.thing('gear-' + t.id, look, () => t.pos.clone(), {}); n.facing.copy(out)
    if (look === 'barrier') phys.addBox(t.pos.clone().addScaledVector(t.up, 0.6), frame(t.up, out), v3(1.8, 0.7, 0.3))
  }
  g.talk.play([pick({ say: 'A barrier', act: put('barrier') }, { say: 'A mine', act: put('mine') }, { say: 'A turret', act: put('turret') })], true)
}
export function gadgets(g: Game, dt: number) {
  for (const t of g.things) {
    if (t.body !== g.body || t.gone) continue
    if (t.look === 'mine') { if (g.foes.some((e) => e.pos.distanceTo(t.pos) < 2.8 && e.kind !== 'clerk')) { t.gone = true; g.guns.boom(t.pos.clone().addScaledVector(t.up, 0.5), 5.5, 260 * Math.pow(1.1, g.level - 1)) } }
    if (t.look === 'turret' || t.ally) {
      const d = (t.data as { t: number } | undefined) ?? { t: 0 }; t.data = d
      if ((d.t -= dt) > 0) continue
      const eye = t.pos.clone().addScaledVector(t.up, 1.3), e = g.foes.filter((e) => e.pos.distanceTo(t.pos) < 24 && g.phys.sees(eye, e.chest())).sort((a: Grunt, b: Grunt) => a.pos.distanceTo(t.pos) - b.pos.distanceTo(t.pos))[0]
      if (!e) continue
      d.t = 0.28; const dir = e.chest().sub(eye); t.facing.copy(flatten(dir.clone(), t.up).normalize())
      g.events.push({ type: 'shot', from: eye.clone().add(g.center), to: e.chest().add(g.center), solid: false, first: false }); g.shotBy.add(e); g.damage(e, (t.ally ?? 7) * Math.pow(1.1, g.level - 1), dir.normalize(), e.chest().add(g.center), false, undefined, undefined, true)
    }
  }
}

/** Everybody gets out of the ship and puts their things down. */
export function camp(g: Game) {
  g.things = g.things.filter((t) => !t.id.startsWith('crew-'))
  const mid = v3().subVectors(g.ship.pos, g.center), up = mid.clone().normalize(), ahead = flatten(g.ship.ahead(), up).normalize(), side = v3().crossVectors(ahead, up)
  const spot = (x: number, z: number): Spot => () => { const d = mid.clone().addScaledVector(side, x).addScaledVector(ahead, z).normalize(); return d.multiplyScalar(g.phys.planet.ground(d)) }
  const face = (t: Thing, to: V3) => { t.facing.copy(flatten(to.clone().sub(t.pos), t.up).normalize()); return t }
  face(g.thing('crew-board', 'board', spot(-6, 2), { verb: 'Contracts', high: 1.4, reach: 3, use: (g) => g.offer() }), mid.clone().addScaledVector(side, -14))
  if (g.with('od')) { face(g.thing('crew-bench', 'bench', spot(-7.5, -4), { verb: 'Repair guns', high: 0.9, reach: 3, use: (g) => { g.events.push({ type: 'bench' }) } }), mid.clone().addScaledVector(side, -14)); face(g.thing('crew-od', 'person:od', spot(-8, -6.3), { verb: 'Talk', high: 1.5, use: (g) => g.chat('od') }), mid.clone().addScaledVector(side, -14)) }
  if (g.with('dez')) { face(g.thing('crew-shelf', 'shelf', spot(6.5, 1), { high: 1.2 }), mid.clone().addScaledVector(side, 14)); face(g.thing('crew-dez', 'person:dez', spot(6.4, -1.6), { verb: 'Talk', high: 1.4, use: (g) => g.chat('dez') }), mid.clone().addScaledVector(side, 14)) }
}

const posted = (g: Game) => g.things.find((t) => t.id === 'crew-board' && !t.gone)
/** Between two jobs: the crew is outside, and the board is full. */
export const between: Mission = {
  id: 'between', name: 'Between jobs', planet: PLANETS[0], home: 0,
  setup(g) { g.shipOpen = true; g.aboard = false; camp(g) },
  steps: [{
    text: (g) => (posted(g) ? 'Pick the next contract from the board' : 'Land anywhere. The contracts board goes up beside the ship'),
    use: 'crew-never', at: (g) => posted(g)?.pos ?? null, check: 'ship',
    // Taking off packs the camp away, so wherever the ship comes down next, on either planet, it is put up again.
    tick(g) { if (!posted(g) && g.ship.state === 'parked') { g.job = g.body; camp(g); g.story.safe = g.story.place('ship') } },
  }],
}
