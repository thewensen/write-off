// Lets the bot fight in the arena on the built page and takes a picture of each kind of moment. Usage: npm run build && node scripts/arena.mjs [phone]
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const require = createRequire(import.meta.url), { chromium } = require(execSync('npm root -g').toString().trim() + '/playwright')
mkdirSync('shots', { recursive: true })
const phone = process.argv[2] === 'phone', html = readFileSync('dist/index.html')
const server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const errors = []
try {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 620 } }), page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 600)) })
  await page.goto(`http://localhost:${server.address().port}/`)
  await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 60000 })
  await page.click('#toSettings'); await page.selectOption('#gfx', process.argv[3] ?? '1'); await page.click('#settings .back'); await page.evaluate(() => { writeOff.view.adaptive = false; writeOff.manual() })
  await page[phone ? 'tap' : 'click']('#arena')
  const moments = { laser: 'g.grunts[0].some((e) => e.laser && e.real) && g.time > 4', door: "g.player.loot?.what === 'door' && g.player.loot.left < 5.6", gun: 'g.player.stolen && g.player.loot.left < 5.6', slide: 'g.player.sliding', doorman: "g.grunts[0].some((e) => e.door && e.real && e.pos.distanceTo(g.player.pos) < 9 && g.player.aim().angleTo(e.chest().sub(g.player.eye())) < 0.3)", down: 'g.player.down > 0 && g.player.down < 5.5' }
  for (const [name, test] of Object.entries(moments)) {
    const t = await page.evaluate((test) => {
      const { game: g, bot, frame } = writeOff, done = new Function('g', 'return ' + test), px = new Uint8Array(4), gl = writeOff.view.renderer.getContext(), t = g.time
      while (!done(g) && g.time - t < 70 && !g.arena.over) { if (test.includes('down')) g.hurtPlayer(6, g.ship.pos); g.events.length = 0; g.tick(bot.fight()) }
      for (let i = 0; i < 4; i++) { frame(1 / 60, () => bot.fight()); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) }
      return done(g) + ' ' + g.time.toFixed(1)
    }, test)
    console.log(name, t); await page.screenshot({ path: `shots/arena-${phone ? 'phone-' : ''}${name}.png` })
  }
  console.log('errors', errors)
} finally { await browser.close(); server.close() }
