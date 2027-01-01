import { PLAYER, REPO } from '../data/tuning'
import { ARENA_WORDS, STYLE } from '../data/arena'
import type { Who } from '../sim/talk'
import { WORDS } from '../data/words'
import { clamp, v3, type V3 } from '../core/math'
import type { Game, GameEvent } from '../sim/game'
import { CHARGE, ELEMENTS, MAKERS, RAMP, RARITIES } from '../data/guns'
import { card } from './guns'
import { gunIcon } from './icons'
import { Assessor } from '../sim/boss'
import { RULES } from '../data/rules'
import type { View } from '../render/view'

const NAMES: Record<Who, string> = { fp: 'Fine Print', od: 'Odalys', dez: 'Dez', pell: 'Lucian Pell', you: 'You', gang: 'Somebody', tape: 'Recording' }
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

export class Hud {
  private mark = 0; private hurt = 0; private from: V3 | null = null; private flash = ''; private flashT = 0
  private nums: { el: HTMLElement; at: V3; t: number; id: number; sum: number }[] = []
  private feed: { el: HTMLElement; t: number }[] = []
  private banner = 0; private memory = 0
  /** Set by the touch layer: tap an answer. */
  onAnswer: (i: number) => void = () => {}
  private cache = new Map<string, string>()
  constructor(private g: Game, private view: View) {}

  private text(id: string, s: string) { if (this.cache.get(id) !== s) { this.cache.set(id, s); $(id).textContent = s } }
  private two(id: string, big: string, small: string) {
    const s = big + '|' + small
    if (this.cache.get(id) === s) return
    this.cache.set(id, s); const sm = document.createElement('small'); sm.textContent = small; $(id).replaceChildren(big, sm)
  }
  private width(id: string, k: number) { const w = `${Math.round(Math.min(1, Math.max(0, k)) * 1000) / 10}%`; if (this.cache.get(id + '%') !== w) { this.cache.set(id + '%', w); $(id).style.width = w; const lag = document.getElementById(id + 'Lag'); if (lag) lag.style.width = w } }
  /** Shots left, how many it holds, and the name of the gun. */
  private ammo(big: string, of: string, name: string, few = false) {
    const s = `${big}|${of}|${name}|${few}`
    if (this.cache.get('ammo') === s) return
    this.cache.set('ammo', s); const o = document.createElement('span'), n = document.createElement('small'); o.className = 'of'; o.textContent = of; n.textContent = name
    $('ammo').replaceChildren(big, o, n); $('ammo').classList.toggle('few', few)
  }
  /** The guns you carry, the one in your hand lit up. */
  private slots() {
    const p = this.g.player, key = (document.body.classList.contains('touch') ? 't' : '') + (p.empty ? '' : p.guns.map((h, i) => `${h.def.look?.type ?? 'pistol'}${h.made?.rarity ?? 0}${i === p.slot && !p.stolen ? '*' : ''}`).join())
    if (this.cache.get('slots') === key) return
    this.cache.set('slots', key)
    $('slots').innerHTML = p.empty || (p.guns.length < 2 && !document.body.classList.contains('touch')) ? '' : p.guns.map((h, i) => `<span class="cut${i === p.slot && !p.stolen ? ' on' : ''}" style="--q:${RARITIES[h.made?.rarity ?? 0].css}">${gunIcon(h.def.look?.type ?? 'pistol')}</span>`).join('')
  }
  say(s: string, t = 2.2) { this.flash = s; this.flashT = t }

  react(e: GameEvent) {
    if (e.type === 'hit') {
      this.mark = e.kill ? 1.5 : 1
      $('mark').style.setProperty('filter', e.kill ? 'hue-rotate(0) drop-shadow(0 0 3px red)' : 'none')
      for (const b of $('mark').children) (b as HTMLElement).style.background = e.kill ? '#ff5a3c' : e.crit ? '#ffe14a' : '#fff'
      // Pellets that land together are one number.
      const near = this.nums.find((n) => n.id === e.id && n.t < 0.05), el = near?.el ?? document.createElement('div'), sum = (near?.sum ?? 0) + e.damage
      el.style.color = e.element && !e.crit ? ELEMENTS[e.element].css : ''; el.className = e.crit ? 'num crit' : e.weak ? 'num weak' : 'num'; el.textContent = e.crit ? `${sum}!` : e.weak ? `${sum} plate` : `${sum}`
      if (near) near.sum = sum; else { $('hud').append(el); this.nums.push({ el, at: e.at.clone(), t: 0, id: e.id, sum }) }
    }
    if (e.type === 'blocked' && !this.nums.some((n) => n.id === -1 && n.t < 0.3)) { const el = document.createElement('div'); el.className = 'num weak'; el.textContent = 'blocked'; $('hud').append(el); this.nums.push({ el, at: e.at.clone(), t: 0, id: -1, sum: 0 }) }
    if (e.type === 'wave') this.shout(ARENA_WORDS.wave(e.n))
    if (e.type === 'settled') this.shout(ARENA_WORDS.clear, 1.8)
    if (e.type === 'up') this.shout('Back on the books', 1.4)
    if (e.type === 'style') {
      const el = document.createElement('div'), b = document.createElement('b'); b.textContent = `+${e.points}`; el.append(b, ' ', e.styles.map((k) => STYLE[k]).join(', '))
      $('feed').prepend(el); this.feed.push({ el, t: 0 })
    }
    if (e.type === 'hurt') { this.hurt = e.shield ? 0.45 : 0.9; this.from = e.from.clone() }
    if (e.type === 'took') this.say(`${e.gun.name}. ${MAKERS[e.gun.maker].does}`, 3)
    if (e.type === 'sold') this.say(`Backpack full. Sold one for ${e.n} coins.`)
    if (e.type === 'returned') this.say('They get it back.')
    if (e.type === 'omen') this.shout({ storm: 'Storm. Get out of the water', night: 'Night is coming', alarm: 'Alarm', phone: 'A telephone is ringing', edge: 'The planet is being deleted' }[e.what], 2.2)
    if (e.type === 'hull') this.hurt = 0.5
    if (e.type === 'noSpot') this.say('Nowhere flat to land here. Try a bit further on.')
    if (e.type === 'memory') { this.memory = 5.5; $('memory').textContent = e.text; $('memory').hidden = false }
  }

  /** Big words in the middle of the screen, for a moment. */
  shout(t: string, time = 2) { this.banner = time; $('banner').textContent = t; $('banner').hidden = false }

  private wayPoint(): { at: V3; name: string } | null {
    const { g } = this
    if (g.arena.on) { // point at the last ones, so nobody has to go looking
      const left = g.grunts[0].filter((e) => e.real)
      if (g.arena.over || g.arena.left > 2 || !left.length) return null
      const e = left.sort((a, b) => a.pos.distanceTo(g.player.pos) - b.pos.distanceTo(g.player.pos))[0]
      return { at: e.head().addScaledVector(e.up, 0.7).add(g.center), name: e.def.name }
    }
    const at = g.story.marker(), d = at && !g.aboard ? at.clone().sub(g.center).distanceTo(g.player.pos) : 99
    return at && d > 3.5 ? { at, name: '' } : null
  }

  /** Through a scope: how close, how far, and whether the line is on somebody. */
  private glass() {
    const { g } = this, p = g.player, eye = p.eye(), aim = p.aim(), on = g.onFoe(eye, aim), wall = g.phys.ray(eye, aim, 400)
    const d = Math.min(wall, ...g.foes.map((e) => g.meets(eye, aim, e).d)), seen = on && d < wall + 0.1
    $('scope').style.opacity = String(clamp(p.sight * 6 - 3, 0, 1)); $('scope').classList.toggle('on', seen)
    this.text('scopeZoom', `${(p.gun.zoom ?? 1).toFixed(1).replace('.0', '')}x`); this.text('scopeFar', d < 400 ? `${Math.round(d)} m` : 'No claim')
  }

  /** Everything about the moves: what is ready, what you hold, and how long you have left on the floor. */
  private fight(dt: number) {
    const { g } = this, p = g.player, on = !g.aboard && p.dead <= 0
    $('moves').hidden = !on || p.glass
    this.text('m-grab', p.load ? 'Put it down' : p.loot ? `${p.loot.spent ? 'Throw it' : 'Throw'}` : p.repoRest > 0 ? `Repossess ${Math.ceil(p.repoRest)}` : 'Repossess')
    this.text('m-hook', p.hookRest > 0 ? `Grapple ${Math.ceil(p.hookRest)}` : 'Grapple')
    $('m-grab').classList.toggle('wait', !p.loot && p.repoRest > 0); $('m-hook').hidden = !!p.load; $('m-hook').classList.toggle('wait', p.hookRest > 0)
    const l = p.loot, bar = $('loot'); bar.hidden = !l || !on
    if (l) { this.text('lootName', l.spent ? `${WORDS.throwIt} (${Math.ceil(l.left)})` : { gun: 'Their gun', door: 'Their door: stops what comes from the front', plate: 'Their plate: extra shield' }[l.what]); $('lootBar').style.width = `${(l.left / (l.spent ? REPO.spare : REPO.hold)) * 100}%` }
    const down = $('down'); down.hidden = p.down <= 0
    if (p.down > 0) { this.text('downNum', String(Math.ceil(p.down))); $('downBar').style.width = `${(p.down / PLAYER.down) * 100}%` }
    // A bracket round whoever the tether would take from.
    const t = on && !l && p.repoRest <= 0 ? g.grabTarget() ?? g.grabTarget(true) : null, box = $('take')
    box.hidden = !t
    if (t) { const s = this.view.toScreen(g.holdOf(t).add(g.center)); box.style.left = `${s.x * 100}%`; box.style.top = `${s.y * 100}%`; const ok = g.loose(t); box.classList.toggle('tight', !ok); this.text('takeWord', ok ? `Take ${t.has}` : 'Weaken first') }
    if ((this.banner -= dt) <= 0) $('banner').hidden = true
    $('banner').style.opacity = String(clamp(this.banner * 3, 0, 1))
    this.feed = this.feed.filter((f) => { f.t += dt; f.el.style.opacity = String(clamp((2.6 - f.t) * 2, 0, 1)); if (f.t > 2.6) f.el.remove(); return f.t <= 2.6 })
  }

  /** Somebody with a name has a bar of their own. */
  private boss() {
    const { g } = this, b = g.foes.filter((e) => e.named && e.awake).sort((x, y) => y.most - x.most)[0]; $('boss').hidden = !b || g.aboard
    if (!b) return
    const big = b instanceof Assessor; this.text('bossName', b.named + (big ? [': armor on. Take it off', ': stay alive', ': finish it'][b.phase - 1] : '')); this.width('bossBar', b.health / b.most); $('bossLag').style.width = $('bossBar').style.width; this.text('bossPlates', big && b.plates ? `Plates ${b.plates}` : big && b.phase === 2 ? `${Math.ceil(b.storm)} s` : '')
  }
  private seen: unknown; private seenOld: unknown; private coins = -1
  /** The gun at your feet, your money, and the ring round the crosshair for guns that charge or lose their temper. */
  private loot(_dt: number) {
    const { g } = this, p = g.player, t = g.nearThing(), gun = t?.gun, old = p.guns.length < 3 ? undefined : p.guns[p.slot]?.made
    $('card').hidden = !gun || g.talk.asking !== null
    if (gun && (gun !== this.seen || old !== this.seenOld)) { this.seen = gun; this.seenOld = old; $('card').innerHTML = card(gun, old ?? p.held.made, true) }
    if (g.cash !== this.coins) { this.coins = g.cash; $('cash').textContent = `${g.cash}`; $('cash').setAttribute('aria-label', `${g.cash} coins`) }
    $('cash').hidden = g.aboard || p.empty || g.arena.on && !p.gun.price
    const d = p.gun, on = !g.aboard && !p.dead && ((d.charge && g.guns.charge > 0) || (d.ramp && g.guns.heat > 0.25)), ring = $('ring'); ring.hidden = !on
    if (!on) return
    const c = g.guns.charge, k = d.charge ? c / CHARGE.most : g.guns.heat / RAMP.burst, good = c >= CHARGE.from && c <= CHARGE.to
    ring.style.setProperty('--p', `${k * 100}%`); ring.style.setProperty('--c', d.charge ? (good ? '#ffd23a' : '#fff') : k > 0.8 ? '#ff4a2a' : '#ff9a3a')
    ring.style.setProperty('--at', `${(CHARGE.from / CHARGE.most) * 360}deg`); (ring.firstElementChild as HTMLElement).hidden = !d.charge
  }

  private shown: unknown = null
  /** Who is talking, what they say, and what you can answer. */
  private speech(dt: number) {
    const { talk } = this.g, l = talk.now, box = $('talk')
    box.hidden = !l || !this.subtitles && !l.pick
    if (l && l !== this.shown) {
      this.shown = l
      box.dataset.who = l.who; $('who').textContent = NAMES[l.who]; $('words').textContent = l.pick ? WORDS.reply : l.text
      $('picks').replaceChildren(...(l.pick ?? []).map((c, i) => { const b = document.createElement('button'), n = document.createElement('kbd'); n.className = 'keys'; n.textContent = String(i + 1); b.append(n, ' ', c.say); b.onclick = () => this.onAnswer(i); b.ontouchstart = (e) => { e.preventDefault(); e.stopPropagation(); this.onAnswer(i) }; return b }))
    }
    if ((this.memory -= dt) <= 0) $('memory').hidden = true
    else $('memory').style.opacity = String(clamp(Math.min(this.memory * 1.2, (5.5 - this.memory) * 2.5), 0, 1))
  }
  subtitles = true
  /** Clicking or tapping the box moves the talking on. */
  readonly skips = ['click', 'touchstart'].forEach((k) => $('talk').addEventListener(k, () => this.g.talk.skip(), { passive: true }))

  /** Where the target marker may stand: never on the crosshair, nor under a thumb. */
  private clear(x: number, y: number): [number, number] {
    const W = innerWidth, H = innerHeight, touch = document.body.classList.contains('touch')
    if (touch && W > H) { if (y > H - 250 && x > W - 290) x = W - 290; if (y > H - 190 && x < 190) x = 190 }
    const dx = x - W / 2, dy = y + 10 - H / 2
    return Math.abs(dx) < 46 && Math.abs(dy) < 52 ? [x, H / 2 - 62] : [x, y]
  }

  private names: HTMLElement[] = []
  /** In space: what every planet in view is called, how far it is, and whether its work is done. */
  private planets() {
    const { g, view } = this, s = g.ship, high = g.aboard && s.state === 'flying' && g.phys.planet.altitude(v3().subVectors(s.pos, g.center)) > 300 && !g.sky.busy, goal = g.story.marker()
    let n = 0
    if (high) for (const w of g.worlds) {
      const at = v3(...w.def.center), far = at.distanceTo(s.pos) - w.def.radius, job = !!goal && goal.distanceTo(at) < w.def.radius * 1.3; if (far > 9000 || job) continue
      const q = view.toScreen(at.addScaledVector(s.up(), w.def.radius * 1.12)); if (q.behind || q.x < 0.06 || q.x > 0.94 || q.y < 0.1 || q.y > 0.86) continue
      const el = (this.names[n] ??= (() => { const e = document.createElement('div'); e.className = 'world out'; $('hud').append(e); return e })()); n++
      const say = `${w.def.name}|${far > 1000 ? (far / 1000).toFixed(1) + ' km' : Math.round(far) + ' m'}${g.done.has(w.n) ? ', job done' : ''}`
      if (el.dataset.say !== say) { el.dataset.say = say; const sm = document.createElement('small'); sm.textContent = say.split('|')[1]; el.replaceChildren(w.def.name, sm) }
      el.hidden = false; el.style.left = `${q.x * 100}%`; el.style.top = `${q.y * 100}%`; el.style.opacity = String(clamp(1.3 - far / 9000, 0.45, 1))
    }
    for (let i = n; i < this.names.length; i++) this.names[i].hidden = true
  }

  draw(dt: number) {
    const { g, view } = this, p = g.player
    this.planets()
    // Waypoint, pinned to the edge of the screen when it is out of view.
    const w = this.wayPoint(), way = $('way')
    way.hidden = !w
    if (w) {
      const s = view.toScreen(w.at)
      let x = s.x - 0.5, y = s.y - 0.5
      if (s.behind) { x = -x; y = Math.abs(y) + 0.5 }
      const k = Math.max(Math.abs(x) / Math.max(0.2, 0.5 - 95 / innerWidth), Math.abs(y) / (y > 0 ? 0.26 : 0.38), 1)
      const [X, Y] = this.clear((x / k + 0.5) * innerWidth, (y / k + 0.5) * innerHeight)
      way.style.left = `${X}px`; way.style.top = `${Y}px`
      if (p.sight > 0.5 && !s.behind && Math.hypot(x * innerWidth, y * innerHeight) < (p.glass ? 0.47 : 0.14) * Math.min(innerWidth, innerHeight)) way.hidden = true // never over what you aim at
      const d = w.at.distanceTo(view.camera.position)
      this.text('way', `${w.name ? w.name + '  ' : ''}${d > 1500 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'}`)
    }
    if (g.arena.on) this.two('goal', `${g.arena.score}`, `${g.arena.n ? ARENA_WORDS.wave(g.arena.n) + `, ${g.arena.left} left` : ARENA_WORDS.start}${g.arena.best ? `  ${ARENA_WORDS.best} ${g.arena.best}` : ''}`)
    else this.two('goal', g.story.text, g.phys.planet.def.name)
    $('goal').classList.toggle('none', !g.arena.on && !g.story.text)

    $('cross').hidden = g.aboard || p.dead > 0 || p.empty
    const glass = p.glass && !g.aboard && !p.dead
    $('scope').hidden = !glass; $('cross').classList.toggle('dot', p.sight > 0.5); if (glass) { $('cross').hidden = true; this.glass() }
    const gap = 5 + (p.spread * 0.8 + p.bloom * 0.2) * 620, c = $('cross').children as HTMLCollectionOf<HTMLElement>
    c[0].style.left = `${-gap - 9}px`; c[1].style.left = `${gap}px`; c[2].style.top = `${-gap - 9}px`; c[3].style.top = `${gap}px`
    this.mark = Math.max(0, this.mark - dt * 5)
    $('mark').style.opacity = String(Math.min(1, this.mark * 1.5)); $('mark').style.transform = `scale(${1 + this.mark * 0.3})`
    this.hurt = Math.max(0, this.hurt - dt * 1.6)
    $('hurt').style.opacity = String(Math.max(this.hurt * 0.8, p.health < 22 && !g.aboard ? (p.down > 0 ? 0.8 : 0.4) : 0))
    const from = $('from')
    from.style.opacity = String(Math.min(1, this.hurt * 1.6))
    if (this.from && this.hurt > 0) {
      const d = v3().subVectors(this.from, g.center).sub(p.pos), r = v3().crossVectors(p.facing, p.up)
      from.style.transform = `rotate(${Math.atan2(d.dot(r), d.dot(p.facing))}rad)`
    }
    const hull = g.aboard && (g.sky.busy || g.sky.hull < 99)
    $('life').hidden = g.aboard && !hull; $('ammo').hidden = $('slots').hidden = g.aboard; this.slots()
    const sh = g.aboard ? g.sky.hull : p.shield, hp = Math.max(0, p.health)
    this.width('shield', g.aboard ? sh / 100 : sh / PLAYER.shield); this.width('health', hp / PLAYER.health); $('healthRow').hidden = g.aboard
    this.text('shieldNum', String(Math.ceil(sh))); this.text('healthNum', String(Math.ceil(hp))); $('healthRow').classList.toggle('low', hp < 30); $('shieldRow').classList.toggle('low', g.aboard && sh < 30)
    // The sight in space sits where a shot would meet them.
    const foe = g.aboard ? g.sky.skiffs.map((k) => ({ k, s: view.toScreen(k.pos), d: k.pos.distanceTo(g.ship.pos) })).sort((a, b) => a.d - b.d) : [], sight = $('sight'); sight.hidden = !g.aboard || !g.sky.busy
    if (!sight.hidden) { const s = view.toScreen(g.ship.pos.clone().addScaledVector(g.ship.ahead(), 300)); sight.style.left = `${s.x * 100}%`; sight.style.top = `${s.y * 100}%`; sight.classList.toggle('on', !!g.sky.target()) }
    for (let i = 0; i < 3; i++) { const b = $('skiff' + i), f = foe[i]; b.hidden = !f; if (!f) continue; let x = f.s.x - 0.5, y = f.s.y - 0.5; if (f.s.behind) { x = -x; y = -y } const k = Math.max(Math.abs(x) / 0.44, Math.abs(y) / 0.4, f.s.behind ? 1.0001 : 1); if (f.s.behind) { const l = Math.max(Math.abs(x) / 0.44, Math.abs(y) / 0.4) || 1; x /= l; y /= l } else { x /= k; y /= k } b.style.left = `${(x + 0.5) * 100}%`; b.style.top = `${(y + 0.5) * 100}%`; this.text('skiff' + i, `${Math.round(f.d)}`); b.style.setProperty('--h', `${(f.k.health / f.k.most) * 100}%`) }
    const R = g.rules.id && !g.aboard ? RULES[g.rules.id] : null; $('rule').hidden = !R
    if (R) { const st = g.rules, say = R.id === 'static' ? (st.live ? 'Storm: keep out of the water' : st.warning ? 'Storm coming' : `Storm in ${Math.ceil(st.storm)}`) : R.id === 'day' ? (st.dark > 0.5 ? 'Night: stay by a lamp' : `Night in ${Math.max(0, Math.ceil(178 - st.clock))}`) : R.id === 'loud' ? (st.din > 0.55 ? 'Too loud' : st.din > 0.25 ? 'Getting loud' : 'Quiet') : R.id === 'light' ? 'Shoot down to go up' : R.id === 'magnet' ? 'Follow the dots' : 'Rob the dead'; this.text('rule', `${R.name}: ${say}`); $('rule').classList.toggle('bad', (R.id === 'static' && (st.live || st.warning)) || (R.id === 'loud' && st.din > 0.55) || (R.id === 'day' && st.dark > 0.5)) }
    if (p.empty) this.ammo('', '', '')
    else if (p.stolen) this.ammo(`${p.held.ammo}`, 'left', p.gun.name)
    else if (p.reloading > 0) this.ammo('…', '', 'Reloading')
    else if (p.gun.price) this.ammo(`${g.cash}`, '', `coins, ${p.gun.price} a shot. ${p.gun.name}`, g.cash < p.gun.price * 5)
    else this.ammo(`${p.held.ammo}`, `/${p.gun.mag}`, p.gun.name, p.held.ammo <= p.gun.mag * 0.25)
    this.fight(dt)
    $('dead').hidden = p.dead <= 0 || g.arena.over
    const over = $('over'); over.hidden = !g.arena.over
    if (g.arena.over) this.two('overText', ARENA_WORDS.over, `${g.arena.score} points, ${ARENA_WORDS.wave(g.arena.n).toLowerCase()}, ${Math.round(g.arena.time)} seconds. ${g.arena.score >= g.arena.best ? 'That is your best so far.' : `Your best is ${g.arena.best}.`} ${WORDS.again}`)

    const s = g.ship, fly = $('fly')
    fly.hidden = !g.aboard
    if (g.aboard) {
      const alt = g.phys.planet.altitude(v3().subVectors(s.pos, g.center))
      this.two('fly', `${Math.round(s.vel.length())} m/s   ${Math.round(Math.max(0, alt - 1.5))} m up`, s.state === 'parked' ? WORDS.parked : s.state === 'landing' ? 'Landing' : s.canLand(g.phys) ? WORDS.canLand : WORDS.flying)
    }
    this.speech(dt); this.loot(dt); this.boss()
    this.flashT -= dt
    const near = g.nearThing()
    const tip = near?.gun && !WORDS.use ? '' : this.flashT > 0 && !near?.gun ? this.flash : near && WORDS.use ? `${WORDS.use}  ${near.verb}` : near ? '' : g.nearShip() && !p.dead ? WORDS.near : ''
    $('tip').hidden = !tip || (p.glass && !near && !g.aboard); this.text('tip', tip)

    this.nums = this.nums.filter((n) => {
      n.t += dt
      if (n.t > 0.7) { n.el.remove(); return false }
      const q = view.toScreen(n.at)
      n.el.style.left = `${q.x * 100}%`; n.el.style.top = `calc(${q.y * 100}% - ${20 + n.t * 60}px)`; n.el.style.opacity = String(q.behind ? 0 : 1 - Math.max(0, n.t - 0.35) * 2.8)
      return true
    })
  }
}
