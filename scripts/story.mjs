// Plays missions in the built page with the bot and takes pictures at chosen moments. Usage: node scripts/story.mjs [phone] [gfx=2] mission step[:seconds] ...
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright')
mkdirSync('shots', { recursive: true })
const args = process.argv.slice(2), phone = args[0] === 'phone' && args.shift(), gfx = args[0]?.startsWith('gfx=') ? args.shift().slice(4) : '2', [mission, ...stops] = args
const html = readFileSync('dist/index.html'), server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = []
try {
  await Promise.all(stops.map(async (stop) => {
    const [step, wait = '1', dx = '0', dy = '0'] = stop.split(':')
    const ctx = await browser.newContext(phone ? { viewport: { width: phone && args.tall ? 390 : 750, height: 340 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 960, height: 540 } }), page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    await page.goto(`http://localhost:${server.address().port}/`)
    await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 60000 })
    await page.click('#toSettings'); await page.selectOption('#gfx', gfx); await page.click('#settings .back'); await page.evaluate(() => writeOff.manual())
    if (phone) await page.tap('#play'); else await page.click('#play')
    const t = await page.evaluate(([mission, step, wait, dx, dy, pre]) => {
      const { game: g, bot, frame, ACT1 } = writeOff; g.crew.add('od'); g.crew.add('dez'); g.salt = 'x'
      g.next = { mission: ACT1.find((m) => m.id === mission) ?? writeOff.find(mission), from: +step }; for (let i = 0; i < 5; i++) frame(0.016)
      const n = +wait * 60, free = +wait < 0
      for (let i = 0; i < Math.abs(n); i++) { g.tick(free ? { ...bot.play(), x: 0, z: 0 } : bot.play()); if (i < Math.abs(n) - 25) g.events.length = 0 }
      if (pre) new Function('g', 'w', pre)(g, writeOff)
      g.look(-dx, -dy)
      for (let i = 0; i < 4; i++) frame(0.017, () => ({ ...bot.play(), fire: false, x: 0, z: 0, jump: false }))
      return `${g.story.n} ${g.story.text}`
    }, [mission, step, wait, dx, dy, process.env.PRE ?? ''])
    await page.screenshot({ path: `shots/${mission}-${step}${phone ? '-phone' : ''}${process.env.TAG ?? ''}.png` }); console.log(stop, t); await ctx.close()
  }))
} finally { await browser.close(); server.close(); console.log('errors:', errors); if (errors.length) process.exitCode = 1 }
