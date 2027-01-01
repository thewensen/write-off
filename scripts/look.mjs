// Pictures of every screen of the interface at phone, sideways phone and desktop size. Usage: npm run build && node scripts/look.mjs [size,size] [screen,screen]
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const require = createRequire(import.meta.url), { chromium } = require(execSync('npm root -g').toString().trim() + '/playwright')
const [only = '', which = ''] = process.argv.slice(2), want = (n) => !which || which.split(',').includes(n)
mkdirSync('shots/look', { recursive: true })
const html = readFileSync('dist/index.html'), server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = []
const SIZES = { phone: [390, 760, true], side: [750, 342, true], desk: [1280, 720, false] }
await Promise.all(Object.entries(SIZES).filter(([n]) => !only || only.split(',').includes(n)).map(async ([name, [width, height, touch]]) => {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.stack.slice(0, 400)))
  const shot = async (n, wait = 500) => { if (want(n)) { await page.waitForTimeout(wait); await page.screenshot({ path: `shots/look/${name}-${n}.png` }) } }, run = (f) => page.evaluate(f)
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 90000 })
  await shot('home', 1500)
  await page.click('#toSettings'); await shot('settings'); await page.click('.sheet .back >> visible=true'); await page.click('#toControls'); await shot('controls'); await page.click('.sheet .back >> visible=true')
  await run(() => { document.getElementById('printing').hidden = false; document.getElementById('printName').textContent = 'Biscuit Lake No. 12' }); await shot('printing'); await run(() => { document.getElementById('printing').hidden = true })
  await page.click('#play'); await page.waitForFunction(() => writeOff.game.story.mission && document.getElementById('printing').hidden); await shot('talk', 1500)
  // A fight, with everything on show.
  await run(() => { const g = writeOff.game; g.talk.hush(); g.arena.start(); const guns = g.player.guns; g.arena.leave(); g.reset(); g.player.guns = guns; g.player.empty = false; g.cash = 340; g.player.shield = 62; g.player.health = 48; g.spawn('x', { site: 'camp' }, ['rusher', 'doorman', 'longshot'], {}); g.take(writeOff.roll('a', 3)); g.take(writeOff.roll('b', 4)) })
  await run(() => { const g = writeOff.game, e = g.grunts[g.body].at(-1); if (!e) return; e.think = () => []; const p = g.player; const to = e.pos.clone().sub(p.pos); for (const f of g.grunts[g.body]) { f.think = () => []; const d = p.pos.clone().addScaledVector(p.facing, 7 + Math.random() * 3).addScaledVector(p.facing.clone().cross(p.up), Math.random() * 6 - 3).normalize(); f.pos.copy(d.multiplyScalar(g.phys.planet.ground(d))); g.events.push({ type: 'hit', id: f.id, at: f.head().add(g.center), damage: 34, crit: f === e, kill: false, weak: false, dir: p.facing.clone() }) } g.events.push({ type: 'style', points: 75, styles: ['stolen'] }) })
  await shot('fight', 250)
  await run(() => { const g = writeOff.game; g.events.push({ type: 'wave', n: 3 }) }); await shot('banner', 300)
  await run(() => { const g = writeOff.game, p = g.player; g.grunts[g.body] = []; g.drop(p.pos.clone().addScaledVector(p.facing, 1.2), {}, 'zz') }); await shot('card', 900)
  await run(() => writeOff.controls.onBag()); await run(() => document.querySelector('#gunsPack button')?.click()); await shot('guns'); await page.click('#gunsBack')
  await run(() => { const g = writeOff.game; g.things = []; g.player.place(g.ship.pos.clone().sub(g.center).addScaledVector(g.ship.ahead(), 6)); g.aboard = true }); await shot('fly', 900); await run(() => { writeOff.game.aboard = false; writeOff.game.player.dead = 3 }); await shot('dead', 400); await run(() => { writeOff.game.player.dead = 0; writeOff.game.player.heal() })
  await run(() => { writeOff.controls.pause() }); await shot('paused')
  await ctx.close()
}))
await browser.close(); server.close(); console.log(errors.length ? [...new Set(errors)] : 'no errors')
