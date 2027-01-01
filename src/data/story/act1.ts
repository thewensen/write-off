import { flatten, v3, type V3 } from '../../core/math'
import type { Game } from '../../sim/game'
import { camp, gadgets } from '../../sim/jobs'
import { roll } from '../../sim/loot'
import type { Mission, Spot } from '../../sim/story'
import { L, pick } from '../../sim/talk'
import type { Thing } from '../../sim/things'
import { Assessor } from '../../sim/boss'
import type { PlanetDef } from '../planets'
import { PALETTES } from '../deal'
import { RULES } from '../rules'
import { WORDS } from '../words'

const at = (site: string, x = 0, z = 0): Spot => ({ site, x, z })
const say = (g: Game, ...l: Parameters<Game['talk']['play']>[0]) => g.talk.play(l)
const cut = (g: Game, ...l: Parameters<Game['talk']['play']>[0]) => g.talk.play(l, true)
const left = (g: Game, group: string) => g.group(group).filter((e) => e.alive || e.waits > 0).length
const local = (g: Game) => v3().subVectors(g.ship.pos, g.bodies[g.job].planet.center)
const find = (g: Game, id: string) => g.things.find((t) => t.id === id)
const guard = (g: Game, group: string, s: Spot, kinds: string[], o = {}) => { if (!g.group(group).length) g.spawn(group, s, kinds, o) }
const face = (g: Game, t: Thing, to: V3 = g.player.pos) => { t.facing.copy(flatten(to.clone().sub(t.pos), t.up).normalize()); return t }
/** Somebody stands here now, wherever they were before. */
function stand(g: Game, who: 'od' | 'dez', s: Spot, o: Partial<Thing> = {}) {
  g.things = g.things.filter((t) => t.id !== who)
  return face(g, g.thing(who, 'person:' + who, s, { high: 1.5, reach: 3.4, ...o }))
}
type Def = Omit<PlanetDef, 'center' | 'radius' | 'biome' | 'colors' | 'gravity'> & { look: number; gravity?: number }
const world = ({ look, ...d }: Def): PlanetDef => ({ center: [0, 0, 0], radius: 600, biome: PALETTES[look].biome, colors: PALETTES[look].colors, gravity: d.rule ? RULES[d.rule as 'light'].gravity : 17, ...d })

/** Puts you in the right place when a mission starts or is picked up again. */
function settle(g: Game, m: Mission, from: number, landed: number, ship: Spot = at('pad')) {
  g.shipOpen = true
  if (from < landed) { // on the way there
    if (g.carried) return // wherever you are, in the air or already down, you stay there
    if (!g.aboard) { g.aboard = true; const pad = g.phys.planet.sites[0].dir, up = pad.clone().addScaledVector(v3(pad.y, pad.z, -pad.x), 0.35).normalize(); g.ship.pos.copy(up).multiplyScalar(g.phys.planet.def.radius + 420).add(g.center); g.ship.state = 'flying'; g.ship.speed = 60 }
    return
  }
  g.body = g.job; g.aboard = false; g.rules.start(); g.edge = null
  const s = g.spot(ship); g.ship.park(g.phys, s, v3(s.y, s.z, -s.x))
  const c = m.steps[from].check, p = c && c !== 'ship' ? g.story.place(c)! : local(g).addScaledVector(g.ship.ahead(), 8), to = m.steps[from].at
  p.normalize(); p.multiplyScalar(g.phys.planet.ground(p)); const f = to ? g.story.place(to) : null
  g.player.place(p, (f ?? g.spot(at('pad'))).clone().sub(p)); g.player.heal()
}
const local2 = (g: Game) => v3().subVectors(g.ship.pos, g.center)

// ------------------------------------------------------------------ 2
export const totalLoss: Mission = {
  id: 'total-loss', name: 'Total Loss',
  planet: world({ id: 'liftoff', name: 'Liftoff No. 9', seed: 'liftoff-9', rule: 'light', look: 4, pad: [0.5, 0.3, 0.8], bumps: 30, sea: -9, sites: [
    { id: 'pad', kind: 'pad', name: 'Landing pad', distance: 0, angle: 0, radius: 26 }, { id: 'shop', kind: 'workshop', name: 'Odalys’s workshop', distance: 120, angle: 0.9, radius: 30, face: 'pad' },
    { id: 'claim', kind: 'claim-train', name: 'The platform', distance: 230, angle: 0.35, radius: 26, face: 'shop' }, { id: 'yard', kind: 'impound', name: 'Company impound', distance: 340, angle: 0.75, radius: 38, face: 'claim' },
  ], posts: [{ site: 'claim', x: 14, z: 10, w: 3.2, h: 9 }, { site: 'yard', x: -26, z: -4, w: 3.4, h: 11 }] }),
  setup(g, from) {
    g.level = Math.max(g.level, 2); settle(g, totalLoss, from, 1, from >= 9 ? at('yard', 0, 8) : at('pad')); g.shipOpen = from < 1 || from >= 10
    for (const [i, s] of [at('pad', 12, -9), at('pad', -9, -14), at('shop', 12, 9), at('claim', -9, 4), at('yard', 16, 6)].entries()) g.thing('float-' + i, 'floater', s, {})
    if (from > 4) g.crew.add('od')
    g.chest('roof-1', at('claim', 14, 10), 1, 'chest', { data: 'roof' }); g.chest('roof-2', at('yard', -26, -4), 1, 'prize', { data: 'roof' })
  },
  steps: [
    { text: 'Fly to Liftoff No. 9', at: at('pad'), ship: 'land', check: 'ship', start(g) { g.sky.plan('quiet') } },
    {
      text: 'Get out', ship: 'out', check: at('pad', 0, 13),
      end(g) { g.shipOpen = false; say(g, L('fp', 'Bad news. Company vehicle 7 has been recalled for safety. It has recalled itself.'), L('fp', RULES.light.seen), L('od', 'If that is somebody landing, I am the building with people shooting at it.')) },
    },
    { text: 'Get to the workshop', at: at('shop'), reach: 34, check: at('pad', 0, -14), start(g) { guard(g, 'visitors', at('shop', 0, -9), ['rusher', 'rusher', 'longshot'], { spread: 6 }) } },
    {
      text: (g) => `Help the mechanic (${left(g, 'visitors')} left)`, kill: 'visitors', at: at('shop'), check: at('shop', 0, -28),
      start(g) { guard(g, 'visitors', at('shop', 0, -9), ['rusher', 'rusher', 'longshot'], { spread: 6 }); for (const e of g.group('visitors')) e.awake = true; stand(g, 'od', at('shop', 0, 2)); say(g, L('od', 'Shoot at the ground, and you go up. Shoot at them, and they do.')) },
    },
    {
      text: 'Meet the mechanic', use: 'od', check: at('shop', 0, -8),
      start(g) {
        const od = stand(g, 'od', at('shop', 0, -2)); od.verb = 'Talk'
        od.use = (g, t) => {
          t.verb = ''; face(g, t); g.crew.add('od')
          cut(g, L('od', '...'), L('od', '...You have got oil on your face.'), L('od', 'No. My mistake. It is just your face.'),
            L('fp', 'She stopped for four seconds. I counted. I do not know why I am mentioning it.'),
            pick({ say: 'Do I know you?', then: [L('od', 'Nobody knows me. I am legally dead. Sit down before you fall over.')], mood: { od: 1 } }, { say: 'Are you all right?', then: [L('od', 'I am sixty-one and I live in half a shed. I am wonderful.')], mood: { od: 1 } }, { say: 'You owe me a ship.', then: [L('od', 'Straight to business. Good. I had begun to worry you were nice.')] }),
            L('od', 'You are dressed like a crash. There is a jacket on the bench. Put it on.'))
        }
      },
    },
    {
      text: 'Put on the jacket', use: 'jacket',
      start(g) {
        stand(g, 'od', at('shop', 0, -2)); g.thing('jacket', 'jacket', at('shop', 4.2, -1.6), { verb: 'Put it on', high: 1, reach: 3.2, use: (g, t) => {
          t.gone = true; g.player.shield = 50; g.talk.flags.add('jacket')
          cut(g, L('fp', 'It fits. The sleeves are exact. There is a letter J sewn inside the collar.'), L('od', 'I cut it for somebody. They do not need it today.'),
            pick({ say: 'Who is J?', then: [L('od', 'A letter. Between I and K.')] }, { say: 'It is warm. Thank you.', then: [L('od', 'It should be. I lined it twice. It gets cold, waiting for things.')], mood: { od: 1 } }),
            L('od', 'Now. My ship is called the Act of God. The company has it in a yard, wearing clamps.'), L('od', 'You are good at shooting. I am good at ships. You can see where this goes.'))
        } })
      },
    },
    {
      text: 'Go to the old platform', at: at('claim'), reach: 30, check: at('shop', 0, -12),
      start(g) {
        stand(g, 'od', at('shop', 0, -2)); guard(g, 'claim', at('claim', -5, 0), ['rusher', 'doorman', 'longshot'], { spread: 9 })
        g.thing('tape-train', 'tape', at('claim', 7, 8), { verb: 'Play the tape', use: (g, t) => { t.spent = true; cut(g, L('tape', 'I was late for the train. That is why I am here to make this claim.'), L('tape', 'Everybody else was on time.'), L('fp', 'It leaves at 8:14. It has nowhere to go, so it does not.')) } })
      },
      end(g) { say(g, L('fp', RULES.light.used)) },
    },
    { text: (g) => `Clear the platform (${left(g, 'claim')} left)`, kill: 'claim', at: at('claim'), check: at('claim', 0, -24), start(g) { guard(g, 'claim', at('claim', -5, 0), ['rusher', 'doorman', 'longshot'], { spread: 9 }) }, end(g) { g.talk.flags.add('souvenir-train'); say(g, L('od', 'I used to take that train. It was late every single day. I would pay good money for late.')) } },
    { text: 'Reach the impound', at: at('yard'), reach: 40, start(g) { guard(g, 'yard', at('yard', 0, -8), ['rusher', 'longshot', 'doorman+', 'rusher', 'rusher'], { spread: 14 }); g.bringShip(g.spot(at('yard', 0, 8))) } },
    { text: (g) => `Clear the impound (${left(g, 'yard')} left)`, kill: 'yard', at: at('yard'), check: at('yard', 0, -34), start(g) { g.rules.wise = true; guard(g, 'yard', at('yard', 0, -8), ['rusher', 'longshot', 'doorman+', 'rusher', 'rusher'], { spread: 14 }); say(g, L('fp', RULES.light.twist), L('od', 'There she is. Please do not scratch her. That is my job.')) } },
    {
      text: (g) => `Release the clamps (${g.work} of 3)`, done: (g) => g.work >= 3, at: (g) => g.things.find((t) => t.id.startsWith('clamp') && !t.spent)?.pos ?? null, check: at('yard', 0, -6),
      start(g) { g.work = 0; g.chase = 1; g.shipOpen = false; for (const [i, [x, z]] of [[-7.4, -3], [7.4, -3], [0, 20.5]].entries()) g.thing('clamp-' + i, 'panel', at('yard', x, z), { verb: 'Release', use: (g, t) => { t.spent = true; g.work++; g.spawn('late', at('yard', 0, -26), g.work < 3 ? ['rusher', 'longshot'] : ['doorman', 'rusher'], { awake: true, drop: true, spread: 9 }); if (g.work === 1) cut(g, L('fp', 'One. I must ask you to sign for each one. I have signed for you.')) } }) },
    },
    { text: (g) => `See off the owners (${left(g, 'late')} left)`, kill: 'late', at: at('yard') },
    {
      text: 'Talk to Odalys', use: 'od', check: at('yard', 0, -4),
      start(g) {
        g.crew.add('od'); const od = stand(g, 'od', at('yard', -5, 1)); od.verb = 'Talk'
        od.use = (g, t) => { t.verb = ''; face(g, t); const gun = roll('odalys-gift', 3, { type: 'rifle', maker: 4, rarity: 2 }); gun.name = 'Junie’s Patience'; gun.repairs = 0; g.take(gun)
          cut(g, L('od', 'You brought her back. Nobody brings anything back.'), L('od', 'Take this rifle. A Hark. Hold it, wait, let go. It is a gun for patient people.'), L('fp', 'It is called Junie’s Patience. I was told not to ask, so I am only reading it aloud.'),
            L('od', 'There are six seats aboard. I set six places at supper. Do not make a thing of it.'),
            pick({ say: 'Which seat is mine?', then: [L('od', '...The one by the window. It has been free for a while.')], mood: { od: 2 } }, { say: 'There are three of us.', then: [L('od', 'I can count. I set six.')] })) }
      },
    },
    { text: () => `${WORDS.board[0].toUpperCase()}${WORDS.board.slice(1)} the Act of God`, at: 'ship', ship: 'board', start(g) { g.shipOpen = true }, end(g) { find(g, 'od')!.gone = true; g.level++ } },
    { text: () => WORDS.takeOff, ship: 'fly', end(g) { say(g, L('pell', 'Good evening. This is Lucian Pell, Adjuster General. I believe you are sitting in one of my clerical errors.'), L('pell', 'Please do not worry. These things are always put right. I do it myself.'), L('od', 'Turn him off.'), L('fp', 'I am unable to hang up on a superior. I can turn the volume down. I have done so.')) } },
    { text: 'Get above the clouds', done: (g) => g.aboard && g.phys.planet.altitude(local2(g)) > 150 },
    { text: 'Listen', hear: true, prints: true },
  ],
}

// ------------------------------------------------------------------ 3
/** The way Dez runs, one place after another. */
const RUN: [string, number, number][] = [['pad', 14, -20], ['horns', -4, -20], ['horns', 6, 14], ['market', -13, -8], ['market', 0, 10], ['store', 9, -14], ['store', 0, -8]]
function dash(g: Game, to: number, dt: number) {
  const d = find(g, 'dez'); if (!d || g.work >= to) return
  const [s, x, z] = RUN[Math.min(g.work + 1, RUN.length - 1)], goal = g.spot(at(s, x, z)), far = d.pos.distanceTo(g.player.pos), way = flatten(goal.clone().sub(d.pos), d.up), n = way.length()
  if (n < 1.5) { g.work++; return }
  d.facing.copy(way.normalize()); const v = far > 62 ? 0 : far > 34 ? 6.5 : 10.4
  d.pos.addScaledVector(d.facing, v * dt).normalize(); d.up.copy(d.pos); d.pos.multiplyScalar(g.phys.planet.ground(d.up)); d.data = v
}
export const noPaperwork: Mission = {
  id: 'no-paperwork', name: 'A Kid With No Paperwork',
  planet: world({ id: 'hush', name: 'Quiet Please No. 3', seed: 'hush-3', rule: 'loud', look: 6, pad: [-0.4, 0.5, -0.7], bumps: 24, sea: -10, sites: [
    { id: 'pad', kind: 'pad', name: 'Landing pad', distance: 0, angle: 0, radius: 26 }, { id: 'horns', kind: 'mark-relay', name: 'Relay mast', distance: 125, angle: 2.2, radius: 28, face: 'pad' },
    { id: 'market', kind: 'mark-market', name: 'Night market', distance: 255, angle: 2.5, radius: 28, face: 'horns' }, { id: 'store', kind: 'claim-shop', name: 'Pol’s shop', distance: 375, angle: 2.2, radius: 34, face: 'market' },
  ] }),
  setup(g, from) {
    g.level = Math.max(g.level, 3); settle(g, noPaperwork, from, 1, from >= 9 ? at('store', 0, -34) : at('pad')); g.crew.add('od'); if (from >= 8) g.crew.add('dez')
    for (const [i, s] of [at('horns', 12, 6), at('market', -16, 3), at('store', 13, 6)].entries()) g.thing('horn-' + i, 'bait', s, { verb: 'Switch on', high: 0.8, use: (_g, t) => { t.data = true; t.verb = '' } })
  },
  steps: [
    { text: 'Fly to Quiet Please No. 3', at: at('pad'), ship: 'land', check: 'ship', start(g) { g.sky.plan('skiffs'); say(g, L('od', 'We land somewhere quiet, I tighten everything, and then we talk about supper.')) } },
    {
      text: 'Get out', ship: 'out', check: at('pad', 0, 13), end(g) {
        const m = local(g); g.things = g.things.filter((t) => t.id !== 'od'); camp(g); const b = find(g, 'crew-board'); if (b) b.gone = true
        g.shipOpen = false; void m
        say(g, L('od', 'Bring your guns to my bench. I can put new life into an old one. It keeps its name.'), L('od', 'People throw things out too early.'), L('fp', RULES.loud.law))
      },
    },
    {
      text: 'See Odalys at her bench', at: (g) => find(g, 'crew-bench')?.pos ?? null, reach: 4.5,
      start(g) { if (!find(g, 'crew-bench')) { camp(g); const b = find(g, 'crew-board'); if (b) b.gone = true } g.shipOpen = false },
      end(g) {
        stand(g, 'dez', at('pad', 5, -5)); g.work = 0
        cut(g, L('od', 'Hm, hm, hm, hm. Hm, hm.'), L('fp', 'Four notes up, two down. I have heard that before. You have too. I watched your face.'), L('od', 'Old song. Hand me the... who is that? WHO IS THAT?'), L('dez', 'Nobody! Officially!'), L('fp', 'The drive core has left the ship. It is travelling at ten metres a second.'))
      },
    },
    { text: 'Catch the thief', done: (g) => g.work >= 1, at: (g) => find(g, 'dez')?.pos ?? null, tick: (g, dt) => dash(g, 1, dt) },
    {
      text: 'Follow the thief past the mast', done: (g) => g.work >= 2 && g.player.pos.distanceTo(g.spot(at('horns'))) < 34, at: (g) => find(g, 'dez')?.pos ?? null, check: at('pad', 4, -16),
      start(g) { g.work = Math.max(g.work, 1); if (!find(g, 'dez')) stand(g, 'dez', at('horns', -4, -40)); g.shipOpen = false; guard(g, 'mast', at('horns', 2, 4), ['rusher', 'longshot', 'rusher', 'doorman'], { spread: 9 }); say(g, L('dez', 'Fastest thief on three planets! Ask anyone! Do not ask anyone!')) }, tick: (g, dt) => dash(g, 2, dt),
      end(g) { const h = find(g, 'horn-0'); if (h) { h.data = true; h.verb = '' } g.spawn('wild', at('horns', 14, 14), ['burrower'], { awake: true }); say(g, L('dez', 'Is this yours? It is very loud. Sorry! Not sorry!'), L('fp', RULES.loud.used)) },
    },
    { text: (g) => `Get past the mast (${left(g, 'mast')} left)`, kill: 'mast', at: at('horns'), check: at('horns', 0, -24), start(g) { g.work = Math.max(g.work, 2); g.shipOpen = false; if (!find(g, 'dez')) stand(g, 'dez', at('horns', 6, 20)); guard(g, 'mast', at('horns', 2, 4), ['rusher', 'longshot', 'rusher', 'doorman'], { spread: 9 }) }, tick: (g, dt) => dash(g, 3, dt) },
    {
      text: 'Keep after the thief', done: (g) => g.work >= 5 && g.player.pos.distanceTo(g.spot(at('store'))) < 42, at: (g) => find(g, 'dez')?.pos ?? null, check: at('horns', 0, 14),
      start(g) { g.work = Math.max(g.work, 3); if (!find(g, 'dez')) stand(g, 'dez', at('market', -13, -8)); g.rules.most = 2; guard(g, 'market', at('market', 0, 0), ['rusher', 'longshot', 'rusher'], { spread: 10 }); say(g, L('dez', 'You are still coming? Most people give up at the mast. I respect that.'), L('dez', 'I need this core! There is a ship I could fly! I can fly anything! I think!')) }, tick: (g, dt) => dash(g, 6, dt),
      end(g) { say(g, L('dez', 'Okay. So. There are more of them in here than I planned for.')) },
    },
    {
      text: (g) => `Fight beside the thief (${left(g, 'office')} left)`, kill: 'office', at: at('store'), check: at('store', 0, -32),
      start(g) {
        g.rules.most = 2; g.rules.wise = true; const d = stand(g, 'dez', at('store', -3, -7)); d.ally = 11; d.data = undefined
        guard(g, 'office', at('store', 0, 6), ['clerk', 'clerk', 'notary', 'longshot', 'clerk', 'bailiff'], { spread: 13, awake: true })
        say(g, L('fp', 'These are company people. The one with the blue ropes is a Notary. It protects the rest.'), L('fp', 'Start there.'), L('dez', 'Truce! Truce until they are gone! Then I run again!'))
      },
      tick: gadgets,
      end(g) { say(g, L('dez', 'Did you SEE that? I got eleven of them!'), L('fp', 'There were six.')) },
    },
    {
      text: 'Talk to the thief', use: 'dez', check: at('store', 0, -20),
      start(g) {
        const d = stand(g, 'dez', at('store', -3, -7)); d.verb = 'Talk'; g.crew.add('dez')
        d.use = (g, t) => { t.verb = ''; face(g, t); g.talk.flags.add('souvenir-shop')
          cut(g, L('dez', 'Fine. Take it. It is only a drive core. I only carried it for a kilometre.'),
            pick({ say: 'What is your name?', then: [L('dez', 'Dez. Just Dez. There is no form with the rest of it on.')], mood: { dez: 1 } }, { say: 'Can you really fly?', then: [L('dez', 'I have flown four ships. Two of them landed.')], mood: { dez: 1 } }, { say: 'You nearly got us killed.', then: [L('dez', 'Nearly! That is the important word there!')] }),
            L('dez', 'I was born after the Write-Off. No record. Nobody wrote me down. So, officially, you were robbed by nobody.'), L('fp', 'I cannot log a person who does not exist. I made a note in the margin. It says "Dez".'), L('dez', '...In pen?'), L('fp', 'In pen.'),
            L('od', 'If you can fly, you can stay. Supper is at seven. Wash your hands.'), L('dez', 'Can you bring me a thing from every planet? Any thing. So there is proof we were there.')) }
      },
    },
    { text: 'Hear them out', hear: true, end(g) { g.bringShip(g.spot(at('store', 0, -34))); cut(g, L('dez', 'Watch this. I can call her from here. Ship! Come!'), L('fp', 'I did that. I am letting them have it.')) } },
    { text: () => `Go to the ship and ${WORDS.board}`, at: 'ship', ship: 'board', check: at('store', 0, -20), start(g) { g.shipOpen = true }, end(g) { for (const id of ['od', 'dez']) { const t = find(g, id); if (t) t.gone = true } g.level++ } },
    { text: () => WORDS.takeOff, ship: 'fly' },
    { text: 'Get above the clouds', done: (g) => g.aboard && g.phys.planet.altitude(local2(g)) > 150, end(g) { say(g, L('od', 'We have a ship. We have a pilot. I would like to ask for one stop.'), L('od', 'The Engine printed my town. I saw it on the list.'), L('od', 'I just want to see if they got the kitchen right.'), pick({ say: 'Of course.', then: [L('od', 'It will take ten minutes. I only want to look.')], mood: { od: 1 } }, { say: 'Are you sure?', then: [L('od', 'No. Set the course.')], mood: { od: 1 } })) } },
    { text: 'Listen', hear: true, prints: true },
  ],
}

// ------------------------------------------------------------------ 4
const TOWN: PlanetDef = world({ id: 'marrow', name: 'Marrow Hill No. 1', seed: 'marrow-1', rule: 'echo', look: 2, pad: [0.1, -0.6, 0.8], bumps: 20, sea: -10, sites: [
  { id: 'pad', kind: 'pad', name: 'The bus stop', distance: 0, angle: 0, radius: 26 }, { id: 'street', kind: 'town', name: 'Long Street', distance: 105, angle: 5.2, radius: 34, face: 'pad' },
  { id: 'home', kind: 'kitchen', name: 'The last house', distance: 190, angle: 5.35, radius: 24, face: 'street' }, { id: 'hill', kind: 'claim-swing', name: 'The swings', distance: 235, angle: 4.8, radius: 24, face: 'home' },
] })
export const dinnerForSix: Mission = {
  id: 'dinner-for-six', name: 'Dinner for Six', planet: TOWN,
  setup(g, from) {
    g.level = Math.max(g.level, 4); g.crew.add('od'); g.crew.add('dez'); settle(g, dinnerForSix, from, 1)
    g.thing('table', 'table', at('home', 0.4, 0.6), { high: 0.9, reach: 3.2 })
    if (from < 6) {
      g.thing('photo', 'clue', at('street', -14, 6), { verb: 'Look at the photograph', use: (g, t) => { t.spent = true; cut(g, L('fp', 'A family. Six people. The Engine has printed five faces clearly. The sixth has moved.')) } })
      g.thing('radio', 'tape', at('street', 14, -9), { verb: 'Switch on the radio', use: (g, t) => { t.spent = true; g.events.push({ type: 'memory', text: 'The same tune. Four notes up, two down.' }); say(g, L('fp', 'This station has been playing one song for nine years. Nobody here has complained.')) } })
      g.thing('swings', 'clue', at('hill', 0, 0), { verb: 'Look at the swing', use: (g, t) => { t.spent = true; cut(g, L('fp', 'One of the seats is worn through. The person who sat here was about your height.')) } })
    }
  },
  steps: [
    { text: 'Fly to Marrow Hill', at: at('pad'), ship: 'land', check: 'ship', start(g) { g.sky.plan('quiet') }, end(g) { say(g, L('dez', 'It has a bus stop. The pad is a bus stop.')) } },
    { text: 'Get out', ship: 'out', check: at('pad', 0, 13), end(g) { stand(g, 'od', at('pad', -6, -18)); say(g, L('od', 'It smells right. How did they know what it smelled like?'), L('fp', 'You wrote it on the form. You wrote eleven pages.')) } },
    { text: 'Walk into town with Odalys', at: at('street'), reach: 24, start(g) { if (!find(g, 'od')) stand(g, 'od', at('pad', -6, -18)); say(g, L('fp', 'I detect nobody. I mean that exactly. It is not empty. There is simply nobody in it.')) }, tick: (g, dt) => stroll(g, at('street', 2, -4), dt) },
    {
      text: 'Look around the street', at: at('street', 0, 12), reach: 9, check: at('street', 0, -20), start(g) { if (!find(g, 'od')) stand(g, 'od', at('street', 2, -8)); say(g, L('od', 'That is the baker. That is the man who hated the baker. Same hedge.'), L('od', 'I had a boy at that window who threw peas. He was forty.')) }, tick: (g, dt) => stroll(g, at('street', 2, 14), dt),
      end(g) { say(g, L('od', 'Ours is the last one. The blue one. Go on ahead. I need a minute with this hedge.')) },
    },
    {
      text: 'Go into the last house', at: at('home', 0, -2), reach: 5, check: at('street', 0, 18), start(g) { if (!find(g, 'od')) stand(g, 'od', at('street', 2, 14)) },
      end(g) { g.events.push({ type: 'memory', text: 'You know this room. You know where the cups are.' }); say(g, L('fp', 'A blue kitchen. Six chairs. The toaster is on. It is burning the toast.'), L('fp', 'You have told me about this room. You have never been here.'), L('fp', 'I have both facts. I cannot make them fit.')) },
    },
    { text: 'Listen', hear: true, end(g) { stand(g, 'od', at('home', 2, -2.6)) } },
    {
      text: 'Sit down at the table', use: 'table', check: at('home', 0, -6),
      start(g) {
        if (!find(g, 'od')) stand(g, 'od', at('home', 2, -2.6)); const t = find(g, 'table')!; t.verb = 'Sit down'; say(g, L('od', 'They got it right. Even the chip on the door. Those marks are how tall she was, each spring.'))
        t.use = (g, t) => { t.verb = ''; const od = find(g, 'od'); if (od) face(g, od)
          cut(g, L('od', 'Six. My husband there. His mother. The twins. Me, nearest the stove.'), L('od', 'And Junie by the window. She hummed when she ate. It drove everybody mad.'),
            pick({ say: 'What happened to her?', then: [L('od', 'I was at work. That is all that happened to me. I was at work.')], mood: { od: 2 } }, { say: 'Say nothing.', then: [L('od', '...Thank you. People always say something.')], mood: { od: 2 } }),
            L('od', 'I filed a claim for her. Eleven pages. You are only meant to use one.'), L('od', 'They sent back the town. I suppose I should be grateful for the town.')) }
      },
    },
    { text: 'Stay a moment', hear: true },
    {
      text: 'Answer the telephone', use: 'phone', check: at('home', 0, -6),
      start(g) { const t = g.thing('phone', 'phone', at('home', -4.6, 3.2), { verb: 'Answer', high: 1 }); g.events.push({ type: 'omen', what: 'phone' })
        t.use = (g, t) => { t.verb = ''
          cut(g, L('pell', 'Mrs Crane. I hoped it would be you. Is the light still good in there, in the mornings?'), L('od', 'Who is this?'), L('pell', 'Somebody who filled in the same form. I had a daughter too. I used fourteen pages.'), L('pell', 'I walked through your town last week. It is very fine work. It is not right, though. Is it?'), L('od', '...No. It is not right.'), L('pell', 'The nearly is the cruel part. I would not leave you alone with a nearly.'), L('pell', 'I am going to take it away now. You will want to be on your ship.'), L('pell', 'I have allowed four minutes. Take the mug, if you like.')) }
      },
    },
    { text: 'Listen', hear: true },
    {
      text: (g) => (g.edge ? `Get to the ship. The edge is ${Math.max(0, Math.round(g.edge.r - g.player.pos.distanceTo(g.edge.at)))} m behind you` : 'Get to the ship'), at: 'ship', ship: 'board', check: at('home', 0, -6),
      start(g) {
        const od = find(g, 'od'); if (od) od.gone = true
        g.edge = { at: local(g), r: g.player.pos.distanceTo(local(g)) + 95 }; g.chase = 6; g.work = 0; g.talk.flags.add('mug')
        g.events.push({ type: 'omen', what: 'edge' }); say(g, L('dez', 'The hill is gone. The hill is GONE. Run!'), L('od', 'I have the mug. Go. I am in front of you, go!'))
      },
      tick(g, dt) {
        const e = g.edge!, d = g.player.pos.distanceTo(e.at); e.r = Math.max(13, e.r - dt * (e.r - d > 90 ? 6.2 : g.fighting ? 1.5 : 3.2))
        if ((g.chase -= dt) < 0 && g.work < 3 && d > 60) { g.chase = 13; const k = g.work++; const ahead = g.player.pos.clone().lerp(e.at, 0.3 + 0.05 * k); g.spawn('crew', () => ahead, [['clerk', 'longshot'], ['clerk', 'clerk', 'rusher'], ['bailiff', 'clerk']][k], { awake: true, drop: true, spread: 7 }); if (k === 0) say(g, L('fp', 'These are the people who tidy up. They are early.')) }
      },
    },
    { text: () => `${WORDS.takeOff}, now`, ship: 'fly' },
    { text: 'Get clear', done: (g) => g.aboard && g.phys.planet.altitude(local2(g)) > 130, end(g) { g.edge!.r = 0; g.level++ } },
    { text: 'Stay with them', last: 3.5 },
    {
      text: 'Listen', hear: true, prints: true,
      start(g) { say(g, L('od', '...'), L('dez', 'I did not get a souvenir. I am sorry. I did not think of it.'), L('od', 'I have the mug. Put it on your shelf. Put it at the front.'),
        pick({ say: 'We will stop him.', then: [L('od', 'You will eat something first. Then we will stop him.')], mood: { od: 1 } }, { say: 'I am sorry, Odalys.', then: [L('od', 'I know you are. I can hear it. You sound just...'), L('od', 'Never mind what you sound like.')], mood: { od: 2 } }),
        L('fp', 'I approved that form. The first time, I mean. Eleven pages. I stamped the top one.'), L('fp', 'I only process. I have always said that. I notice I have not said it for a while.')) },
      end(g) { g.edge = null },
    },
  ],
}
/** Odalys walks with you, and stops when you do. */
function stroll(g: Game, to: Spot, dt: number) {
  const t = find(g, 'od'); if (!t) return
  const goal = g.spot(to), way = flatten(goal.clone().sub(t.pos), t.up), far = way.length(), you = t.pos.distanceTo(g.player.pos); if (far < 1.5) { face(g, t); t.data = 0; return }
  const v = you > 26 ? 0 : 4.6; t.data = v; if (!v) { face(g, t); return }
  t.facing.copy(way.normalize()); t.pos.addScaledVector(t.facing, v * dt).normalize(); t.up.copy(t.pos); t.pos.multiplyScalar(g.phys.planet.ground(t.up))
}

// ------------------------------------------------------------------ 5
const boss = (g: Game) => g.group('boss')[0] as Assessor | undefined
export const actOfGod: Mission = {
  id: 'act-of-god', name: 'Act of God',
  planet: world({ id: 'excess', name: 'Excess No. 1', seed: 'excess-1', rule: 'static', look: 3, pad: [-0.7, 0.2, 0.6], bumps: 26, sea: -12, sites: [
    { id: 'pad', kind: 'pad', name: 'Landing pad', distance: 0, angle: 0, radius: 26 }, { id: 'pass', kind: 'mark-toll', name: 'Toll gate', distance: 120, angle: 1.2, radius: 28, face: 'pad' }, { id: 'ring', kind: 'ring', name: 'The assessment', distance: 250, angle: 1.4, radius: 44, face: 'pass' },
  ], pools: [{ site: 'pad', x: 12, z: -14, r: 3.6 }, { site: 'pass', x: -5, z: 8, r: 4.6 }, { site: 'pass', x: 9, z: -4, r: 4 }, { site: 'ring', x: 0, z: 9, r: 4.4 }, { site: 'ring', x: -10, z: -10, r: 4.6 }, { site: 'ring', x: 13, z: 5, r: 4.4 }] }),
  setup(g, from) { g.level = Math.max(g.level, 5); g.crew.add('od'); g.crew.add('dez'); settle(g, actOfGod, from, 1); g.chest('kit', at('pass', 0, 14), 2, 'chest') },
  steps: [
    {
      text: 'Fly to Excess No. 1', at: at('pad'), ship: 'land', check: 'ship',
      start(g) { g.sky.plan('skiffs'); say(g, L('pell', 'I have been reading about you. There is very little to read. I found that interesting.'), L('pell', 'You travel in a ship I wrote off, with people I wrote off. You saved a mug.'), pick({ say: 'It was her mug.', then: [L('pell', 'Yes. That is what I would have said, once.')], mood: { pell: 1 } }, { say: 'You deleted a town.', then: [L('pell', 'I deleted a photograph of a town. I do understand that it feels the same.')] }),
        L('pell', 'I am sending an assessor. It is not personal. That is the whole point of an assessor.')) },
    },
    { text: 'Get out', ship: 'out', check: at('pad', 0, 13), end(g) { g.rules.storm = 10; g.shipOpen = false; say(g, L('od', 'It wants the ship. If it steps on her, we live here now. Keep it away from her.'), L('fp', RULES.static.law)) } },
    { text: 'Reach the toll gate', at: at('pass'), reach: 30, start(g) { g.shipOpen = false; guard(g, 'pass', at('pass', 0, 5), ['clerk', 'notary', 'clerk', 'longshot', 'clerk'], { spread: 10 }) } },
    { text: (g) => `Clear the toll gate (${left(g, 'pass')} left)`, kill: 'pass', at: at('pass'), check: at('pass', 0, -22), start(g) { g.shipOpen = false; guard(g, 'pass', at('pass', 0, 5), ['clerk', 'notary', 'clerk', 'longshot', 'clerk'], { spread: 10 }) }, end(g) { say(g, L('dez', 'I can see it from up here. It has a TIE. Why does it have a tie?')) } },
    { text: 'Go and be assessed', at: at('ring'), reach: 26, start(g) { say(g, L('fp', 'You may want to repair, reload and think of somebody you like. In any order.')) } },
    {
      text: 'Take its armor off with Repossess', at: at('ring'), check: at('ring', 0, -30), done: (g) => (boss(g)?.phase ?? 1) > 1,
      start(g) {
        g.edge = null; g.shipOpen = false; for (const e of [...g.group('boss'), ...g.group('aides')]) e.health = 0
        const s = g.grunts[g.job]; for (let i = s.length; i--;) if (s[i].group === 'boss') s.splice(i, 1)
        g.spawn('boss', at('ring', 0, 12), ['assessor'], { awake: true, drop: true, spread: 2 })
        say(g, L('fp', 'The Loss Assessor. Your bullets are being filed. Get close and take its plates. There are four.'), L('dez', 'Jump when it stamps! It worked for me! From a long way away!'))
      },
      tick(g) { const b = boss(g); if (b) { if (b.plates === 2 && g.work !== 22) { g.work = 22; say(g, L('od', 'Two off. Everything has bolts. Keep going.')) } } },
    },
    {
      text: (g) => `Stay alive. Keep moving (${Math.ceil(boss(g)?.storm ?? 0)} s)`, at: at('ring'), done: (g) => (boss(g)?.phase ?? 3) > 2,
      start(g) { g.chase = 5; g.work = 0; say(g, L('fp', 'It has lost its armor and its temper. Look for the circles. Do not be in them.')) },
      tick(g, dt) { if ((g.chase -= dt) < 0 && left(g, 'aides') < 4) { g.chase = 14; g.spawn('aides', at('ring', g.work++ % 2 ? 18 : -18, -6), ['clerk', 'clerk', 'rusher'], { awake: true, drop: true, spread: 6 }) } },
    },
    {
      text: (g) => `Finish it. The edge is ${Math.max(0, Math.round((g.edge?.r ?? 0) - g.player.pos.distanceTo(g.edge?.at ?? g.player.pos)))} m away`, at: at('ring'), done: (g) => !boss(g)?.alive,
      start(g) { for (const e of g.group('aides')) e.health = 0; g.edge = { at: g.spot(at('ring')).clone(), r: Math.max(62, g.player.pos.distanceTo(g.spot(at('ring'))) + 16) }; g.events.push({ type: 'omen', what: 'edge' }); say(g, L('pell', 'I am sorry. I am going to close the file now, with you in it.'), L('dez', 'I am coming in low! Kill it and I will be there! Do not wait for me!')) },
      tick(g, dt) { g.edge!.r = Math.max(22, g.edge!.r - dt * (g.edge!.r > 62 ? 1.6 : 0.6)) },
      end(g) { g.edge = null; for (const e of g.group('aides')) e.health = 0; g.drop(g.spot(at('ring', 0, 0)), { rarity: 4 }); g.shipOpen = true; g.bringShip(g.spot(at('ring', 0, -30))); say(g, L('od', 'It is down. Is everybody... say something. Everybody say something.'), L('dez', 'Something!')) },
    },
    { text: 'Take its gun, and go to the ship', at: 'ship', reach: 13, check: at('ring', 0, -20), start(g) { g.shipOpen = true; g.edge = null; if (local(g).distanceTo(g.spot(at('ring'))) > 60) g.bringShip(g.spot(at('ring', 0, -30))) }, end(g) { camp(g) } },
    {
      text: 'Listen', hear: true, check: 'ship',
      start(g) {
        if (!find(g, 'crew-od')) camp(g)
        cut(g, L('pell', 'Well. That has not happened before. I shall have to look at you properly.'),
          L('fp', 'I have something to disclose. The rules require it, because you asked once who you were.'), L('fp', 'There is a claim with your number on it.'), L('fp', 'You did not have an accident on this planet, or on any other.'), L('fp', 'You were not lost. You were requested.'),
          L('fp', 'Somebody filed the claim that you came from. That person is on this ship.'), pick({ say: 'Who?' }, { say: 'What does "came from" mean?', then: [L('fp', 'It means what it says. I chose the words with care. I am sorry about the words.')] }),
          L('fp', 'I am not allowed to say who. I checked eleven times. I would like that noted.'), L('dez', 'Well, it was not me. I cannot file anything. I do not exist.'), L('od', '...Supper is at seven.'))
      },
      end(g) { g.level++; g.talk.flags.add('act1') },
    },
  ],
  end(g) { g.choose() },
}
