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
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://localhost:4189/')
  await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 60000 })
  await page.screenshot({ path: `shots/${name}-menu.png` })
  await page.tap('#play')
  const cdp = await ctx.newCDPSession(page), pts = new Map()
  const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts].map(([id, [x, y]]) => ({ id, x, y })) })
  const down = async (id, x, y) => { pts.set(id, [x, y]); await send('touchStart') }
  const move = async (id, x, y) => { pts.set(id, [x, y]); await send('touchMove') }
  const up = async (id) => { pts.delete(id); await send(pts.size ? 'touchMove' : 'touchEnd'); if (pts.size) await send('touchEnd') }
  const s = () => page.evaluate(() => { const g = writeOff.game, p = g.player; return { pos: p.pos.toArray(), f: p.facing.toArray(), v: p.vel.length(), ammo: p.ammo, rel: p.reloading, up: p.pos.length(), aboard: g.aboard, ship: g.ship.state, speed: g.ship.speed, use: document.querySelector('[data-b=use]').textContent } })
  const mid = (b) => page.evaluate((b) => { const r = document.querySelector(`[data-b=${b}]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, b)
  const wait = (t) => page.waitForTimeout(t)
  const a = await s()
  check(`${name}: buttons show after Play`, await page.isVisible('[data-b=fire]'))
  if (!(await page.isVisible('[data-b=fire]'))) return ctx.close()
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
    g.grunts[0] = [e]; p.reloading = 0; p.ammo = 12
    const aim = () => { const to = e.chest().sub(p.eye()).normalize(); p.facing.copy(to).addScaledVector(p.up, -to.dot(p.up)).normalize(); p.pitch = Math.asin(to.dot(p.up)) }
    const side = p.facing.clone().set(1, 0, 0).cross(e.up).normalize()
    for (let a = 0; a < 6.3; a += 0.2) { const d = e.pos.clone().addScaledVector(side.clone().applyAxisAngle(e.up, a), 9).normalize(); p.place(d.multiplyScalar(g.phys.planet.ground(d))); if (g.phys.sees(p.eye(), e.chest())) break }
    for (let i = 0; i < 12; i++) { p.heal(); p.ammo = Math.min(p.ammo, 12); e.health = 90; aim(); const was = p.ammo; await new Promise((r) => setTimeout(r, 60)); if (p.ammo < was) return true }
    return false
  }, on)
  check(`${name}: auto shoot off stays quiet`, !(await auto(false)))
  check(`${name}: auto shoot fires by itself`, await auto(true))
  // Ship: stand next to it and use the buttons a player would.
  await page.evaluate(() => { const { game: g } = writeOff; g.grunts[0] = []; g.player.place(g.ship.pos.clone().sub(g.center).addScaledVector(g.ship.ahead(), 6)) })
  await wait(300); check(`${name}: Board appears`, (await s()).use === 'Board')
  await page.tap('[data-b=use]'); await wait(700); check(`${name}: boards`, (await s()).aboard)
  const [jx, jy] = await mid('reload')
  await down(3, jx, jy); await wait(2200); await up(3)
  check(`${name}: takes off`, (await s()).ship === 'flying', (await s()).ship)
  await down(4, 80, height - 90); await move(4, 80, height - 140); await wait(1200)
  check(`${name}: stick flies`, (await s()).speed > 15, (await s()).speed.toFixed(0) + ' m/s')
  await page.screenshot({ path: `shots/${name}-fly.png` })
  await up(4); await page.tap('[data-b=use]'); await wait(4200)
  check(`${name}: lands`, (await s()).ship === 'parked', (await s()).ship)
  await page.tap('[data-b=use]'); await wait(300); check(`${name}: gets out`, !(await s()).aboard)
  await page.tap('[data-b=pause]'); await wait(200); check(`${name}: pauses`, await page.isVisible('#menu'))
  const off = await page.evaluate(() => [...document.querySelectorAll('#touch button,#goal,#life')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) }).map((e) => e.id || e.dataset.b))
  check(`${name}: nothing off screen`, !off.length, off.join())
  check(`${name}: no errors`, !errors.length, errors.join())
  await ctx.close()
}
try { await Promise.all([run('portrait', 390, 700), run('landscape', 750, 340)]) } finally { await browser.close(); server.close() }
process.exitCode = bad ? 1 : 0
