import { Quaternion } from 'three'
import { flatten, v3 } from './core/math'
import { ASSIST, GUNS } from './data/tuning'
import { TOUCH_WORDS, WORDS } from './data/words'
import { ACT1 } from './data/missions'
import { contract } from './sim/jobs'
import { deal } from './sim/dealer'
import { load, save } from './sim/save'
import { View } from './render/view'
import { roll } from './sim/loot'
import { Bot } from './sim/bot'
import { Game, TICK } from './sim/game'
import type { Input } from './sim/input'
import { fillIcons, photographer } from './ui/icons'
import { ACTIONS, keyName, Keys } from './ui/keys'
import { Controls } from './ui/controls'
import { GunScreen } from './ui/guns'
import { Hud, $ } from './ui/hud'
import { Sound } from './ui/sound'
import { Voices } from './ui/voices'
import { voice } from './render/rig'
import { Title } from './ui/title'
import { initPhysics } from './world/physics'

async function boot() {
  const play = $<HTMLButtonElement>('play')
  fillIcons()
  await new Promise((r) => setTimeout(r, 30)) // let the menu paint first
  await document.fonts.load('40px Strike').catch(() => {}) // the signs in the world are painted with it
  await initPhysics()
  const game = new Game(), canvas = $<HTMLCanvasElement>('view')
  const view = new View(game, canvas), hud = new Hud(game, view), sound = new Sound(), voices = new Voices(sound, game.talk), controls = new Controls(canvas, $('touch'))
  photographer((l) => view.gunPicture(l))
  view.resize(); addEventListener('resize', () => view.resize())

  // Settings, remembered in this browser.
  const saved = (() => { try { return JSON.parse(localStorage.getItem('write-off/settings') ?? '{}') as Record<string, string> } catch { return {} } })()
  const store = () => { try { localStorage.setItem('write-off/settings', JSON.stringify(saved)) } catch { /* private window */ } }
  const setting = (id: string, use: (v: number) => void) => {
    const el = $<HTMLInputElement>(id)
    const fill = () => el.style.setProperty('--at', `${((+el.value - +el.min) / (+el.max - +el.min)) * 100}%`)
    if (saved[id]) el.value = saved[id]
    use(+el.value); fill()
    el.addEventListener('input', () => { fill(); use(+el.value); saved[id] = el.value; store() })
  }
  let aimSpeed = 1; setting('aimsens', (v) => (aimSpeed = v))
  setting('sens', (v) => (controls.sensitivity = v)); setting('fov', (v) => (view.baseFov = v)); setting('shake', (v) => (view.shakeScale = v)); setting('vol', (v) => sound.setVolume(v)); setting('voices', (v) => voices.setVolume(v))

  const subs = $<HTMLInputElement>('subs'); subs.checked = saved.subs !== 'off'; hud.subtitles = subs.checked
  subs.addEventListener('change', () => { hud.subtitles = subs.checked; saved.subs = subs.checked ? 'on' : 'off'; store() })

  // Graphics: one level, which decides every effect (render/fx.ts). Older builds also kept a switch for each effect; those are forgotten.
  const level = $<HTMLSelectElement>('gfx'); if ('fx' in saved) { delete saved.fx; store() }
  // iPhones close a page that uses too much memory and open it again without saying so. If it was playing when it vanished, start a level lower.
  const mark1 = (on: boolean) => { try { if (on) localStorage.setItem('write-off/alive', '1'); else localStorage.removeItem('write-off/alive') } catch { /* private window */ } }
  try { if (localStorage.getItem('write-off/alive')) { delete saved.gfx; saved.careful = String(Math.min(2, (+saved.careful || 0) + 1)); store(); $('note').hidden = false; $('note').textContent = 'The game closed by itself last time, so the graphics start a little lower. You can change that below.' } } catch { /* private window */ }
  mark1(false); view.careful = +saved.careful || 0
  addEventListener('pagehide', () => mark1(false)); document.addEventListener('visibilitychange', () => mark1(document.visibilityState === 'visible' && controls.playing))
  if (saved.gfx) level.value = saved.gfx
  view.quality(+level.value)
  level.addEventListener('input', () => { delete saved.careful; view.careful = 0; view.quality(+level.value); saved.gfx = level.value; store() })

  /** The big button: what it does, and where that puts you. */
  const label = (word: string, where = '') => { const s = document.createElement('small'); s.textContent = where; play.replaceChildren(word, ...(where ? [s] : [])) }
  const page = (name: string) => { $('menu').dataset.page = name; $('menu').scrollTop = 0 }
  $('toSettings').onclick = () => page('settings'); $('toControls').onclick = () => page('controls')
  for (const b of document.querySelectorAll<HTMLElement>('.back')) b.onclick = () => page('home')
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && !waiting && !$('menu').hidden) page('home') })
  play.disabled = false; try { if (localStorage.getItem('write-off/save')) label('Continue', saved.where); else label('Play') } catch { label('Play') } $('arena').hidden = false
  // Thumbs: move the buttons about, and make them larger or smaller.
  try { controls.touch.spots = JSON.parse(saved.spots ?? '{}') } catch { /* an old or broken note: the usual places */ }
  const arrange = (on: boolean) => { document.body.classList.toggle('arranging', on); $('arrange').hidden = !on; controls.touch.arrange(on, auto.checked); if (!on) { saved.spots = JSON.stringify(controls.touch.spots); store() } }
  $('toArrange').onclick = () => arrange(true); $('arrangeDone').onclick = () => arrange(false); $('arrangeUsual').onclick = () => controls.touch.usual()
  $('smaller').onclick = () => controls.touch.resize(-0.1); $('larger').onclick = () => controls.touch.resize(0.1)
  /** Is there something above you worth hooking? Looked up a few times a second: it costs up to 17 rays. */
  let hookAt = 0, hookYes = false
  const hookable = () => {
    const p = game.player, now = performance.now()
    if (game.aboard || p.load || p.dead > 0 || p.down > 0 || p.hookRest > 0) return false
    if (now - hookAt > 120) { hookAt = now; const to = p.findHook(game.phys); hookYes = !!to && to.sub(p.eye()).dot(p.up) > 1.5 }
    return hookYes
  }
  const auto = $<HTMLInputElement>('auto')
  auto.checked = saved.auto !== 'off'
  auto.addEventListener('change', () => {
    game.autoFire = controls.touching && auto.checked; saved.auto = auto.checked ? 'on' : 'off'
    try { localStorage.setItem('write-off/settings', JSON.stringify(saved)) } catch { /* private window */ }
  })
  /** How far away something is, and how far to the right, for its sound. */
  const side = v3(), to = v3()
  const heard = (at: typeof side | null): [number, number] => { if (!at) return [0, 0]; const d = to.copy(at).sub(view.camera.position).length(); return [d, d ? to.dot(side.set(1, 0, 0).applyQuaternion(view.camera.quaternion)) / d : 0] }
  const plain = { ...WORDS }; let keyWords = { ...WORDS }
  // Keys: press a button in the list, then the key you want.
  controls.map = new Keys(saved.keys)
  let waiting = ''
  const showKeys = () => {
    keyWords = controls.map.words(plain); if (!controls.touching) Object.assign(WORDS, keyWords)
    $('binds').replaceChildren(...ACTIONS.map(([a, name]) => { const l = document.createElement('label'), b = document.createElement('button'); b.className = 'plain'; b.textContent = waiting === a ? 'Press a key' : keyName(controls.map.key(a)); b.dataset.key = a; b.addEventListener('click', () => { waiting = a; showKeys() }); l.append(name, b); return l }))
    for (const el of document.querySelectorAll<HTMLElement>('[data-k]')) el.textContent = keyName(controls.map.key(el.dataset.k!))
  }
  addEventListener('keydown', (e) => { if (!waiting) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.code !== 'Escape') { controls.map.bind(waiting, e.code); saved.keys = controls.map.save(); store() } waiting = ''; showKeys() }, true)
  $('unbind').addEventListener('click', () => { controls.map.reset(); delete saved.keys; store(); waiting = ''; showKeys() })
  showKeys()
  const useTouch = (on: boolean) => {
    controls.touching = game.assist = on
    game.autoFire = on && auto.checked
    document.body.classList.toggle('touch', on)
    Object.assign(WORDS, on ? TOUCH_WORDS : keyWords)
  }
  // Any real touch turns the thumbs on. Never ask the click: iOS reports a tap's click as a mouse (WebKit bug).
  const phone = matchMedia('(pointer: coarse)').matches || matchMedia('(hover: none)').matches
  let touched = -1e9
  useTouch(phone)
  document.addEventListener('touchstart', () => { touched = performance.now(); if (!controls.touching) useTouch(true) }, { capture: true, passive: true })
  if (!document.documentElement.requestFullscreen) $('full').hidden = true
  // The story: where you were, or the beginning.
  game.patient = true
  const keep = () => { if (!game.arena.on) { try { localStorage.setItem('write-off/save', save(game)); saved.where = game.bodies[game.job].planet.def.name; store() } catch { /* private window */ } } }
  game.story.onSave = keep
  // The graphics card can forget everything. Nothing is lost but the picture: save, and offer to start again from here.
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); keep(); controls.pause(); mark1(false); saved.careful = String(Math.min(2, (+saved.careful || 0) + 1)); store(); $('menu').hidden = false; $('note').hidden = false; $('note').textContent = 'The graphics stopped. Your game is saved.'; label('Start again'); play.onclick = () => location.reload() })
  const stored = () => { try { return localStorage.getItem('write-off/save') } catch { return null } }
  const resume = () => { const s = stored(); if (!s || !load(game, s)) game.next = { mission: ACT1[0], from: 0 } }
  if (stored()) $('anew').hidden = false
  /** Printing a planet takes a moment, so say so before the page stops to think. */
  let printing = 0
  const print = () => {
    if (game.printed) { game.begin(); return false }
    const early = game.next ? null : game.soon
    if (!game.next && !early) { printing = 0; return false }
    if (!printing) { $('printing').hidden = false; $('printName').textContent = (early ?? game.next!.mission.planet).name }
    if (++printing < 4) return true
    if (early) game.prepare(); else game.begin()
    view.sync(); read(); mark(); $('printing').hidden = true; printing = 0; left = 0
    return true
  }
  hud.onAnswer = (i) => { answer = i + 1 }
  let answer = 0
  const go = (arena: boolean | null) => {
    if (arena) { game.next = null; game.arena.start() } else if (arena === false) { if (game.arena.on) game.arena.leave(); resume() }
    useTouch(phone || performance.now() - touched < 2000)
    sound.start(); $('menu').hidden = true; $('hud').hidden = false; $('bag').hidden = false; controls.play(); mark1(true)
    if (fresh) title.clear()
    fresh = false; $('arena').textContent = game.arena.on ? 'Leave arena' : 'Arena'
    if (arena !== null) { read(); mark() }
  }
  let fresh = true
  play.onclick = () => go(fresh ? false : null)
  $('arena').onclick = () => go(!game.arena.on)
  $('anew').onclick = () => { try { localStorage.removeItem('write-off/save') } catch { /* private window */ } go(false) }
  game.arena.best = +(saved.best ?? 0) || 0
  const guns = new GunScreen(game), openGuns = (bench = false) => { if (game.player.empty) return; controls.pause(); $('menu').hidden = true; guns.show(bench) }
  guns.onClose = () => { $('hud').hidden = false; go(null) }
  $('bag').onclick = () => openGuns(); controls.onBag = controls.touch.onBag = () => openGuns()
  $('full').onclick = () => { document.documentElement.requestFullscreen?.().catch(() => { $('note').hidden = false; $('note').textContent = 'This page is not allowed to go full screen here.' }) }
  controls.onPause = () => { mark1(false); $('menu').hidden = false; $('menu').dataset.state = 'paused'; page('home'); label('Carry on', game.arena.on ? 'Arena' : game.phys.planet.def.name); $('blurb').textContent = game.arena.on || !game.story.text ? 'Paused. The paperwork can wait.' : `Paused. Still to do: ${game.story.text[0].toLowerCase()}${game.story.text.slice(1)}.` }
  const toggleStats = () => { $('stats').hidden = !$('stats').hidden }
  addEventListener('keydown', (e) => { if (e.code === 'KeyP') toggleStats() })
  $('perf').onclick = toggleStats

  // Remember where things were last tick, so frames between ticks are smooth.
  const cur = { pos: v3(), quat: new Quaternion(), ship: v3(), shipQ: new Quaternion() }, old = { pos: v3(), quat: new Quaternion(), ship: v3(), shipQ: new Quaternion() }
  const was = new Map<object, ReturnType<typeof v3>>()
  const mark = () => {
    old.pos.copy(cur.pos); old.quat.copy(cur.quat); old.ship.copy(cur.ship); old.shipQ.copy(cur.shipQ)
    was.clear()
    for (const g of game.grunts[game.body]) was.set(g, g.pos.clone())
    for (const b of game.bullets) was.set(b, b.pos.clone())
  }
  const read = () => { game.camera(cur.pos, cur.quat); cur.ship.copy(game.ship.pos); cur.shipQ.copy(game.ship.quat) }
  read(); mark()

  const title = new Title(game)
  const stats = { frames: 0, time: 0, slow: 0, fps: 60, warned: false }
  const frame = (dt: number, bot?: () => Input) => {
    const look = controls.takeLook(dt)
    if ((controls.playing || bot) && !print()) {
      const near = game.aboard ? 1 : game.player.zoom, slow = (controls.touching && game.assistTarget() ? ASSIST.slow : 1) * (near > 1 ? aimSpeed / near : 1)
      if (!bot) game.look(look.yaw * slow, look.pitch * slow)
      left = Math.min(left + dt, 0.1)
      while (left >= TICK) {
        const aboard = game.aboard
        mark()
        const inp = bot ? bot() : controls.take(); if (answer) { inp.swap = answer; answer = 0 }
        game.tick(inp)
        read()
        if (aboard !== game.aboard || game.events.some((e) => e.type === 'respawn')) mark()
        left -= TICK
        sound.gun = game.player.held.id === 'rail' ? 'rail' : game.player.gun.look?.type ?? (game.player.held.id === 'scatter' ? 'shotgun' : 'rifle')
        for (const e of game.events) {
          const at = 'at' in e ? e.at : null
          if (e.type === 'over' && e.best) { saved.best = String(game.arena.best); store() }
          if (e.type === 'bench') setTimeout(() => openGuns(true))
          view.react(e); hud.react(e); sound.react(e, ...heard(at))
        }
        game.events.length = 0
      }
    }
    const a = game.pause > 0 ? 1 : left / TICK, pos = v3().lerpVectors(old.pos, cur.pos, a)
    // On foot the view turns with the mouse at once instead of waiting for a tick.
    const quat = game.aboard ? new Quaternion().slerpQuaternions(old.quat, cur.quat, a) : game.player.view()
    const shot = fresh && !bot && !manual ? title.shot(dt, view.camera.aspect) : null
    view.posed = shot?.fov ?? 0
    view.draw(shot?.pos ?? pos, shot?.quat ?? quat, {
      ship: v3().lerpVectors(old.ship, cur.ship, a), shipQ: new Quaternion().slerpQuaternions(old.shipQ, cur.shipQ, a),
      grunt: (g) => v3().lerpVectors(was.get(g) ?? g.pos, g.pos, a), bullet: (i) => { const b = game.bullets[i]; return v3().lerpVectors(was.get(b) ?? b.pos, b.pos, a) },
    }, dt, flatten(game.player.vel.clone(), game.player.up).length())
    view.posed = 0
    hud.draw(dt)
    if (game.aboard || game.player.dead > 0 || game.player.empty) controls.aimed = false
    if (controls.touching) {
      const p = game.player, over = game.arena.over, thing = game.nearThing()
      controls.touch.show({
        aim: controls.aimed, aboard: game.aboard, war: game.aboard && game.sky.busy, auto: game.autoFire, guns: !p.empty && p.guns.length > 1, use: over ? 'Again' : thing ? thing.verb : game.aboard ? (game.ship.state === 'parked' ? 'Get out' : game.ship.canLand(game.phys) ? 'Land' : '') : game.nearShip() && !p.dead && !p.down ? 'Board' : '',
        grab: p.load ? 'Drop' : p.loot ? 'Throw' : p.repoRest <= 0 && !game.aboard && !p.dead && game.grabTarget() ? 'Steal' : '', hook: p.hook ? 'Let go' : hookable() ? 'Hook' : '',
      })
    }
    voices.update(controls.playing || !!bot, (who) => game.things.some((t) => t.id === who && !t.gone && t.body === game.body && !game.aboard && t.pos.distanceTo(game.player.pos) < 14))
    sound.hum(controls.playing && game.aboard && game.ship.state !== 'parked' ? 0.15 + Math.min(0.85, game.ship.vel.length() / 420) : 0)
    if (controls.playing && controls.capture === 'no' && !stats.warned) { stats.warned = true; hud.say('Mouse capture is blocked here. Hold the mouse near an edge to keep turning.', 7) }
    return pos
  }

  let left = 0, last = performance.now(), manual = false
  const loop = (now: number) => {
    if (manual) return
    requestAnimationFrame(loop)
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)) // the first frame can be stamped before `last`
    last = now
    frame(dt)
    if (controls.playing) { stats.frames++; stats.time += dt; if (dt > 0.034) stats.slow++; stats.fps += (1 / Math.max(dt, 0.001) - stats.fps) * 0.05 }
    if (!$('stats').hidden) $('stats').textContent = `${stats.fps.toFixed(0)} fps now\n${(stats.frames / Math.max(stats.time, 0.01)).toFixed(0)} fps average\n${stats.slow} slow frames${controls.touching ? '' : `\nmouse captured: ${controls.locked ? 'yes' : 'no'}`}`
  }
  requestAnimationFrame(loop)

  // For automated runs: drive the real page frame by frame.
  Object.assign(window, { writeOff: { GUNS, game, voice, view, controls, ACT1, find, roll, stats, bot: new Bot(game), frame, manual: () => { manual = true }, v3 } })
}
/** For automated runs: a contract by rule and job, such as echo-raid. */
function find(name: string) { const [rule, job] = name.split('-'); for (let i = 0; i < 500; i++) { const h = deal('c' + i); if (h.rule === rule && (!job || h.job === job)) return contract(h) } return null }
boot().catch((e: Error) => { $('play').textContent = 'Could not start'; $('note').hidden = false; $('note').textContent = `The game could not start in this browser: ${e.message}` })
