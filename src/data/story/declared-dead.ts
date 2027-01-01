import type { Game } from '../../sim/game'
import { issue } from '../../sim/player'
import { L, pick } from '../../sim/talk'
import type { Mission } from '../../sim/story'
import { v3 } from '../../core/math'
import { PLANETS } from '../planets'
import { WORDS } from '../words'

const remember = (g: Game, id: string, x: number, z: number, text: string, site = 'wreck') => {
  if (g.talk.flags.has('memory-' + id)) return
  g.thing('memory-' + id, 'memory', { site, x, z }, { auto: true, reach: 3.4, use: (g, t) => { g.talk.flags.add('memory-' + id); t.gone = true; g.events.push({ type: 'memory', text }) } })
}

/** You wake up. There is a form about it. */
export const declaredDead: Mission = {
  id: 'declared-dead', name: 'Declared Dead', planet: PLANETS[0], home: 0,
  intro: [
    L('fp', 'Good morning. I regret to inform you that you are dead.'),
    L('fp', 'It says so here. Form 88-D, stapled to your jacket. Please do not remove the staple.'),
    L('fp', 'I am in the control panel. It is the one on fire. Take your time.'),
  ],
  setup(g, from) {
    const p = g.bodies[0].planet, pad = p.site('pad'), camp = p.site('camp')
    g.shipOpen = false; g.crew = new Set(['fp']); g.body = 0; g.aboard = false
    g.ship.park(g.bodies[0], pad.dir.clone().multiplyScalar(p.def.radius), camp.dir.clone().sub(pad.dir))
    const at = g.spot({ site: 'wreck', x: 0, z: 4.5 })
    g.player.place(at, g.spot({ site: 'wreck', x: 0, z: -20 }).sub(at))
    g.player.heal(); g.player.slot = 0
    if (from < 2) g.player.guns = []
    g.thing('locker', 'locker', { site: 'wreck', x: -2.4, z: -9 }, { turn: 2.7, spent: from > 1 })
    g.thing('panel', 'panel', { site: 'wreck', x: 1.6, z: -2.2 }, { turn: 2.9, spent: from > 0 })
    remember(g, 'kitchen', -1.4, 0.4, 'A blue kitchen. Morning light on the tiles. The kettle is about to boil.')
    remember(g, 'chairs', 1.2, -13, 'Six chairs round one table. Somebody has counted them twice.')
    remember(g, 'toast', -9, -30, 'Burnt toast. Nobody minds. Somebody is laughing about it.')
    remember(g, 'tune', 3, 30, 'Someone humming in the next room. Four notes up, two down. You know how it ends.', 'camp')
    g.thing('tape-lake', 'tape', { site: 'camp', x: -6, z: -4 }, { verb: 'Play the tape', use: (g, t) => { t.spent = true; g.talk.play([
      L('tape', 'Claim 12. I lost a lake. My father taught me to row on it. The dog came too.'),
      L('tape', 'You ask for a description. It was a lake. It was the size of a summer.'),
      L('fp', 'The Engine printed forty lakes. It named every one of them after the dog.'),
    ]) } })
  },
  steps: [
    {
      text: 'Find the voice in the control panel', use: 'panel', check: { site: 'wreck', x: 0, z: 4.5 },
      start(g) { const t = g.things.find((x) => x.id === 'panel')!; t.verb = 'Pull it out'; t.use = (g, t) => {
        t.spent = true
        g.talk.play([
          L('fp', 'Thank you. I am Fine Print, a claims assistant. I cannot lie. I can leave things out.'),
          pick(
            { say: 'Who am I?', then: [L('fp', 'The form says "illegible". I would not take it personally.')], mood: { fp: 1 } },
            { say: 'I am standing right here.', then: [L('fp', 'Many people say that. There is a form for it. It takes nine years.')] },
            { say: 'What killed me?', then: [L('fp', 'Cause of death: administrative. It is more common than you would think.')] },
          ),
          L('fp', 'This whole region was declared a total loss. Everyone in it is legally dead. Nobody is coming.'),
          L('fp', 'There is a locker outside. I am told it contains safety equipment.'),
        ], true)
      } },
    },
    {
      text: 'Open the safety locker', use: 'locker',
      start(g) { const t = g.things.find((x) => x.id === 'locker')!; t.verb = 'Open'; t.use = (g, t) => {
        t.spent = true; g.player.guns = [issue('pistol')]; g.player.slot = 0; g.player.raising = 0.5
        g.talk.play([L('fp', 'One pistol, Standard Issue. The safety equipment is whoever is standing behind it.')], true)
      } },
    },
    {
      text: (g) => `Object to the looting (${g.group('looters').filter((e) => e.alive).length} left)`, kill: 'looters', check: { site: 'wreck', x: 0, z: 0 },
      start(g) {
        if (!g.player.guns.length) g.player.guns = [issue('pistol')]
        g.spawn('looters', { site: 'wreck', x: 0, z: -30 }, ['rusher', 'rusher'], { awake: true, drop: true, spread: 7 })
        g.talk.play([L('fp', 'Those people are here to loot your estate. As the deceased, you may object.')])
      },
    },
    {
      text: 'Follow the smoke to the claims camp', at: { site: 'camp', x: 0, z: 0 }, reach: 46,
      start(g) {
        g.spawn('camp', { site: 'camp' }, ['rusher', 'doorman', 'longshot', 'rusher'], { spread: 16 })
        g.talk.play([L('fp', 'Well argued. They came from a camp. It has a landing pad, and on the pad, a vehicle.'), L('fp', 'It belongs to the company. You worked for nobody, so I see no conflict.')])
      },
    },
    {
      text: (g) => `Clear the camp (${g.group('camp').filter((e) => e.alive).length} left)`, at: { site: 'camp' }, kill: 'camp', check: { site: 'camp', x: 0, z: 40 },
      start(g) {
        if (!g.group('camp').length) g.spawn('camp', { site: 'camp' }, ['rusher', 'doorman', 'longshot', 'rusher'], { spread: 16 })
        g.talk.play([L('fp', 'One of them is hiding behind a door. It was never his door. You may repossess it.'), L('fp', `${WORDS.howGrab} The one with the red light is aiming at you. Do not stand still.`)])
      },
    },
    {
      text: 'Open the crate they were guarding', use: 'crate', check: { site: 'camp', x: 0, z: 14 },
      start(g) {
        g.thing('crate', 'chest', { site: 'camp', x: 6, z: 2 }, { verb: 'Open', turn: 0.6, use: (g, t) => {
          t.spent = true
          if (g.player.guns.length < 2) g.player.guns.push(issue('shotgun'))
          g.player.slot = 1; g.player.raising = 0.4
          g.talk.play([L('fp', 'A shotgun called Exit Interview. It is for ending conversations at close range.'), L('fp', `${WORDS.howSwap} I have noted that you now own two things.`)], true)
        } })
        g.talk.play([L('fp', 'The camp is empty. Their belongings are now unclaimed. You may see where I am going.')])
      },
    },
    { text: () => `Reach the landing pad and ${WORDS.board}`, at: 'ship', ship: 'board', check: { site: 'camp', x: 0, z: 14 }, start(g) { g.shipOpen = true }, end(g) { g.talk.play([L('fp', 'Company vehicle 7. Previous driver: deceased. Current driver: also deceased.')]) } },
    { text: () => WORDS.takeOff, ship: 'fly' },
    {
      text: 'Get above the clouds', done: (g) => g.aboard && g.phys.planet.altitude(v3().subVectors(g.ship.pos, g.center)) > 150,
      end(g) { g.talk.play([
        L('fp', 'I am receiving a distress call. It is quite rude.'),
        L('od', 'This is Odalys Crane. I have a wrench, half a ship, and visitors. Somebody bring a gun.'),
        pick(
          { say: 'We are coming.', then: [L('od', 'Then stop talking about it.')], mood: { od: 1 } },
          { say: 'What is in it for us?', then: [L('od', 'The other half of the ship.')] },
        ),
        L('fp', 'The Engine has just finished printing her location. The ink may still be wet.'),
      ]) },
    },
    { text: 'Listen', hear: true, prints: true },
  ],
}
