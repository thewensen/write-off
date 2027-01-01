// Plays the built page with simulated thumbs at iPhone size, in both orientations. Usage: npm run build && node scripts/touch.mjs
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const require = createRequire(import.meta.url)
const { chromium } = require(execSync('npm root -g').toString().trim() + '/playwright')
mkdirSync('shots', { recursive: true })
const html = readFileSync('dist/index.html')
const server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(4189)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
let bad = 0
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) bad++ }
async function run(name, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })
  const page = await ctx.newPage(), errors = []
  // iOS WebKit says pointerType "mouse" on the click that follows a tap. Imitate that.
  await page.addInitScript(() => { const d = Object.getOwnPropertyDescriptor(PointerEvent.prototype, 'pointerType'); Object.defineProperty(PointerEvent.prototype, 'pointerType', { get() { return this.type === 'click' ? 'mouse' : d.get.call(this) } }) })
  // This checks thumbs, and the cloud machine draws in software: with BLIND=1 the world is not drawn, only the buttons and words.
  if (process.env.BLIND) await page.addInitScript(() => { for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[f] = () => {}; localStorage.setItem('write-off/settings', JSON.stringify({ gfx: '1' })) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://localhost:4189/')
  await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 60000 })
  await page.screenshot({ path: `shots/${name}-menu.png` })
  await page.tap('#play')
  // The story opens: use the panel, then tap an answer.
  await page.waitForFunction(() => writeOff.game.story.mission && document.getElementById('printing').hidden)
  await page.evaluate(() => { const g = writeOff.game, t = g.things.find((x) => x.id === 'panel'); g.player.place(t.pos.clone().addScaledVector(g.player.facing, -1.8), g.player.facing) }); await page.waitForTimeout(300)
  check(`${name}: use button names the thing`, (await page.textContent('[data-b=use]')) === 'Pull it out')
  await page.tap('[data-b=use]')
  await page.waitForFunction(() => { writeOff.game.talk.skip(); return document.querySelector('#picks button') }, null, { timeout: 8000 }); await page.screenshot({ path: `shots/${name}-talk.png` })
  await page.tap('#picks button'); await page.waitForTimeout(200); check(`${name}: tapping an answer answers`, await page.evaluate(() => writeOff.game.talk.mood.fp === 1))
  await page.evaluate(() => { const g = writeOff.game; g.arena.start(); g.arena.leave(); g.story.mission = null; g.talk.hush(); g.things.length = 0; g.shipOpen = true; g.job = 0; g.spawn('x', { site: 'camp' }, ['rusher'], {}) })
  await page.evaluate(() => { const g = writeOff.game; g.arena.start(); const guns = g.player.guns; g.arena.leave(); g.player.guns = guns; g.reset(); g.spawn('x', { site: 'camp' }, ['rusher'], {}) })
  const cdp = await ctx.newCDPSession(page), pts = new Map()
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts].map(([id, [x, y]]) => ({ id, x, y })) })
  const down = async (id, x, y) => { pts.set(id, [x, y]); await send('touchStart') }
  const move = async (id, x, y) => { pts.set(id, [x, y]); await send('touchMove') }
  const up = async (id) => { pts.delete(id); await send(pts.size ? 'touchMove' : 'touchEnd'); if (pts.size) await send('touchEnd') }
  const s = () => page.evaluate(() => { const g = writeOff.game, p = g.player; return { pos: p.pos.toArray(), f: p.facing.toArray(), v: p.vel.length(), ammo: p.held.ammo, down: p.down, slide: p.sliding, slot: p.slot, loot: p.loot?.what ?? '', rel: p.reloading, up: p.pos.length(), aboard: g.aboard, ship: g.ship.state, speed: g.ship.speed, use: document.querySelector('[data-b=use]').textContent } })
  const mid = (b) => page.evaluate((b) => { const r = document.querySelector(`[data-b=${b}]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, b)
  const wait = (t) => page.waitForTimeout(t)
  const a = await s()
  check(`${name}: buttons show after Play`, await page.isVisible('[data-b=jump]'))
  if (!(await page.isVisible('[data-b=jump]'))) return ctx.close()
  // Auto shoot is on from the start: no fire button, and its corner turns you without shooting.
  const flip = async () => { await page.evaluate(() => document.getElementById('auto').click()); await wait(200) }
  check(`${name}: auto shoot hides Fire`, !(await page.isVisible('[data-b=fire]')))
  await page.screenshot({ path: `shots/${name}-auto.png` })
  await flip(); check(`${name}: Fire is back without auto shoot`, await page.isVisible('[data-b=fire]'))
  const [cx, cy] = await mid('fire'); await flip()
  await page.evaluate(() => { writeOff.game.grunts[0] = [] })
  const l0 = await s(); await down(5, cx, cy); await wait(100); await move(5, cx - 60, cy); await wait(300); const l1 = await s(); await up(5)
  check(`${name}: its corner looks around`, l0.f.some((x, i) => Math.abs(x - l1.f[i]) > 0.05))
  check(`${name}: and does not shoot`, l1.ammo === l0.ammo)
  await page.evaluate(() => writeOff.game.spawn('x', { site: 'camp' }, ['rusher'], {})); await flip()
  // Three thumbs' worth at once: run, hold fire, drag the fire button to turn.
  await down(1, 80, height - 90); await move(1, 80, height - 150); await wait(500)
  const run1 = await s(); check(`${name}: stick sprints`, run1.v > 8, run1.v.toFixed(1) + ' m/s')
  const [fx, fy] = await mid('fire')
  await down(2, fx, fy); await wait(200); await move(2, fx - 60, fy); await wait(500)
  const b = await s()
  check(`${name}: fires while moving`, b.ammo < a.ammo || b.rel > 0, `ammo ${b.ammo}`)
  check(`${name}: dragging the fire button turns`, a.f.some((x, i) => Math.abs(x - b.f[i]) > 0.05))
  await page.screenshot({ path: `shots/${name}-play.png` })
  pts.clear(); await send('touchEnd'); await wait(400)
  const c = await s(); check(`${name}: letting go stops`, c.v < 0.5)
  await page.tap('[data-b=reload]'); await wait(120); check(`${name}: reload`, (await s()).rel > 0)
  const h = (await s()).up; await page.tap('[data-b=jump]'); await wait(180); check(`${name}: jump`, (await s()).up > h + 0.2)
  // Auto shoot: put an enemy on the crosshair and touch nothing.
  const auto = (on) => page.evaluate(async (on) => {
    const { game: g } = writeOff, p = g.player, e = g.grunts[0][0], box = document.getElementById('auto')
    if (box.checked !== on) box.click()
    g.grunts[0] = [e]; p.reloading = 0; p.held.ammo = 12
    const aim = () => { const to = e.chest().sub(p.eye()).normalize(); p.facing.copy(to).addScaledVector(p.up, -to.dot(p.up)).normalize(); p.pitch = Math.asin(to.dot(p.up)) }
    const side = p.facing.clone().set(1, 0, 0).cross(e.up).normalize()
    for (let a = 0; a < 6.3; a += 0.2) { const d = e.pos.clone().addScaledVector(side.clone().applyAxisAngle(e.up, a), 9).normalize(); p.place(d.multiplyScalar(g.phys.planet.ground(d))); if (g.phys.sees(p.eye(), e.chest())) break }
    for (let i = 0; i < 12; i++) { p.heal(); p.heal(); e.health = 90; aim(); const was = p.held.ammo; await new Promise((r) => setTimeout(r, 60)); if (p.held.ammo < was) return true }
    return false
  }, on)
  check(`${name}: auto shoot off stays quiet`, !(await auto(false)))
  check(`${name}: auto shoot fires by itself`, await auto(true))
  // The arena: every move has a button.
  await page.tap('[data-b=pause]'); await page.tap('#arena'); await wait(400)
  check(`${name}: arena starts`, await page.evaluate(() => writeOff.game.arena.on))
  await page.evaluate(() => { writeOff.game.arena.rest = 1e9 }); await wait(300)
  // A flick of the stick slides; running and turning about does not.
  const still = async () => { await page.waitForFunction(() => { const p = writeOff.game.player; return !p.sliding && p.slideRest <= 0 && p.grounded }, null, { timeout: 8000 }) }
  const slid = () => page.evaluate(() => { const was = window.slides ?? 0; return was })
  await page.evaluate(() => { window.slides = 0; const p = writeOff.game.player, m = p.move.bind(p); p.move = (...a) => { const d = m(...a); if (d.includes('slide') || d.includes('dash')) window.slides++; return d } })
  await page.evaluate(() => { const p = writeOff.game.player; window.home = [p.pos.clone(), p.facing.clone()] })
  await down(6, 80, height - 90); await move(6, 80, height - 115); await move(6, 80, height - 145); await up(6); await wait(150); check(`${name}: a flick slides`, (await slid()) === 1); await still()
  await down(6, 120, height - 90); await wait(300); await move(6, 172, height - 90); await wait(300); await move(6, 68, height - 90); await wait(300); check(`${name}: running and turning back does not`, (await slid()) === 1)
  await move(6, 45, height - 90); await move(6, 14, height - 90); await wait(150); check(`${name}: a flick while running slides`, (await slid()) === 2); await up(6); await still()
  // Dragging across Jump looks and does not jump.
  const [ux, uy] = await mid('jump'), l2 = await s(); await down(7, ux, uy); await move(7, ux - 30, uy); await move(7, ux - 90, uy); await wait(200); const l3 = await s(); await up(7)
  check(`${name}: a drag across Jump only looks`, l2.f.some((x, i) => Math.abs(x - l3.f[i]) > 0.1) && Math.abs(l3.up - l2.up) < 0.15)
  await page.evaluate(() => writeOff.game.player.place(...window.home)); await wait(500)
  check(`${name}: nothing to steal, no button`, !(await page.isVisible('[data-b=grab]')))
  await page.tap('[data-b=swap]'); await wait(90); check(`${name}: changes gun`, (await s()).slot === 1)
  const grab = await page.evaluate(async () => {
    const { game: g } = writeOff, p = g.player, e = g.spawn('x', { site: 'camp' }, ['rusher'], { awake: true })[0]; g.grunts[0] = [e]; e.think = () => []; e.most = 2000; e.health = 999
    for (let a = 0; a < 6.3; a += 0.3) { const d = p.pos.clone().addScaledVector(p.facing.clone().applyAxisAngle(p.up, a), 7).normalize(); e.pos.copy(d.multiplyScalar(g.phys.planet.ground(d))); if (g.phys.sees(p.eye(), e.chest())) break }
    const to = e.chest().sub(p.eye()).normalize(); p.facing.copy(to).addScaledVector(p.up, -to.dot(p.up)).normalize(); p.pitch = Math.asin(to.dot(p.up)); await new Promise((r) => setTimeout(r, 150)); const b = document.querySelector('[data-b=grab]'); return b.hidden ? 'hidden' : b.className })
  check(`${name}: Take lights up`, grab.includes('ready'), grab)
  await page.tap('[data-b=grab]'); await wait(250); check(`${name}: takes the gun`, (await s()).loot === 'gun', (await s()).loot)
  await page.screenshot({ path: `shots/${name}-arena.png` })
  await page.tap('[data-b=grab]'); await wait(150); check(`${name}: throws it`, (await s()).loot === '')
  await page.evaluate(() => { const { game: g } = writeOff, p = g.player; g.grunts[0] = []; const t = g.phys.planet.props.filter((x) => x.kind === 'tower').sort((a, b) => a.pos.distanceTo(g.phys.planet.onSite(g.arena.site, 0, 0).pos) - b.pos.distanceTo(g.phys.planet.onSite(g.arena.site, 0, 0).pos))[0], c = g.phys.planet.onSite(g.arena.site, 0, 0).pos, d = t.pos.clone().addScaledVector(t.pos.clone().sub(c).normalize(), 14).normalize(); p.place(d.multiplyScalar(g.phys.planet.ground(d))); const to = t.pos.clone().addScaledVector(p.up, 5).sub(p.eye()).normalize(); p.facing.copy(to).addScaledVector(p.up, -to.dot(p.up)).normalize(); p.pitch = Math.asin(to.dot(p.up)) })
  await wait(700); check(`${name}: Hook shows near a tower`, await page.isVisible('[data-b=hook]')); await page.screenshot({ path: `shots/${name}-hook.png` }); await page.tap('[data-b=hook]'); await wait(80); check(`${name}: hooks`, await page.evaluate(() => writeOff.game.player.hookRest > 0))
  await page.evaluate(() => { writeOff.game.player.heal(); writeOff.game.hurtPlayer(999, writeOff.game.ship.pos); writeOff.game.player.down = 0.1 }); await wait(500)
  check(`${name}: Again appears`, (await s()).use === 'Again'); await page.tap('[data-b=use]'); await wait(200)
  check(`${name}: starts again`, await page.evaluate(() => !writeOff.game.arena.over))
  await page.tap('[data-b=pause]'); await page.tap('#arena'); await wait(300); check(`${name}: leaves the arena`, await page.evaluate(() => !writeOff.game.arena.on)); await wait(900)
  check(`${name}: the story picks up where it was`, await page.evaluate(() => writeOff.game.story.mission?.id === 'declared-dead'))
  await page.evaluate(() => { const g = writeOff.game; g.story.mission = null; g.talk.hush(); g.shipOpen = true; g.things.length = 0 })
  await page.evaluate(() => writeOff.game.take(writeOff.roll('t', 1))); await page.tap('[data-b=bag]'); await wait(200); check(`${name}: Bag opens the guns`, await page.isVisible('#guns')); await page.tap('#gunsBack'); await wait(200); check(`${name}: and back`, !(await page.isVisible('#guns')) && await page.evaluate(() => writeOff.controls.playing))
  // Ship: stand next to it and use the buttons a player would.
  await page.evaluate(() => { const { game: g } = writeOff; g.grunts[0] = []; g.player.place(g.ship.pos.clone().sub(g.center).addScaledVector(g.ship.ahead(), 6)) })
  await wait(300); check(`${name}: Board appears`, (await s()).use === 'Board')
  await page.tap('[data-b=use]'); await wait(700); check(`${name}: boards`, (await s()).aboard)
  const [jx, jy] = await mid('dash')
  await down(3, jx, jy); await page.waitForFunction(() => writeOff.game.ship.state === 'flying', null, { timeout: 9000 }).catch(() => {}); await up(3)
  check(`${name}: takes off`, (await s()).ship === 'flying', (await s()).ship)
  await down(4, 80, height - 90); await move(4, 80, height - 140); await wait(1200)
  check(`${name}: stick flies`, (await s()).speed > 15, (await s()).speed.toFixed(0) + ' m/s')
  await page.screenshot({ path: `shots/${name}-fly.png` })
  await up(4); await page.tap('[data-b=use]'); for (let i = 0; i < 24 && (await s()).ship !== 'parked'; i++) await wait(500)
  check(`${name}: lands`, (await s()).ship === 'parked', (await s()).ship)
  await page.tap('[data-b=use]'); await wait(300); check(`${name}: gets out`, !(await s()).aboard)
  await page.tap('[data-b=pause]'); await wait(200); check(`${name}: pauses`, await page.isVisible('#menu'))
  // Moving and resizing the buttons, kept for next time.
  await page.tap('#toSettings'); await page.tap('#toArrange'); await wait(150)
  const [mx, my] = await mid('jump'); await down(8, mx, my); await move(8, mx - 60, my - 20); await up(8); await page.tap('#larger'); await page.tap('#larger'); const [nx, ny] = await mid('jump')
  check(`${name}: a button moves`, Math.abs(nx - mx + 60) < 2 && Math.abs(ny - my + 20) < 2, `${nx - mx} ${ny - my}`)
  await page.screenshot({ path: `shots/${name}-arrange.png` })
  await down(8, nx, ny); await move(8, width + 200, height + 200); await up(8)
  check(`${name}: but not off the screen`, await page.evaluate(() => { const r = document.querySelector('[data-b=jump]').getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight && Math.round(r.width) === 101 }))
  await page.tap('#arrangeDone'); check(`${name}: and it is remembered`, await page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem('write-off/settings')).spots)[innerWidth > innerHeight ? 'side' : 'up'].jump.s === 1.2) && await page.isVisible('#settings'))
  await page.tap('#settings .back'); await page.tap('#play'); await wait(200); await page.screenshot({ path: `shots/${name}-moved.png` })
  const off = await page.evaluate(() => [...document.querySelectorAll('#touch button,#goal,#life')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) }).map((e) => e.id || e.dataset.b))
  check(`${name}: nothing off screen`, !off.length, off.join())
  check(`${name}: no errors`, !errors.length, errors.join())
  await ctx.close()
}
try { await Promise.all([run('portrait', 390, 700), run('landscape', 750, 340)]) } finally { await browser.close(); server.close() }
process.exitCode = bad ? 1 : 0
