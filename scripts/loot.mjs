// Pictures of guns in the hand, on the ground, and the gun screens. Usage: node scripts/loot.mjs [phone] [tall]
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright')
const phone = process.argv[2] === 'phone', tall = process.argv[3] === 'tall'
const html = readFileSync('dist/index.html'), server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = []
try {
  const ctx = await browser.newContext(phone ? { viewport: tall ? { width: 390, height: 700 } : { width: 750, height: 340 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 960, height: 540 } }), page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 60000 })
  await page.click('#toSettings'); await page.selectOption('#gfx', '2'); await page.click('#settings .back'); await page.evaluate(() => writeOff.manual()); if (phone) await page.tap('#play'); else await page.click('#play')
  const tag = phone ? (tall ? 'tall' : 'phone') : 'desk'
  await page.evaluate(() => {
    const { game: g, frame, roll, ACT1 } = writeOff, idle = () => ({ ...writeOff.controls.take(), x: 0, z: 0 })
    g.next = { mission: ACT1[0], from: 5 }; for (let i = 0; i < 5; i++) frame(0.016); g.talk.hush(); g.story.mission = null; g.things.length = 0
    g.player.guns.length = 0; g.take(roll('one', 2, { maker: 4, type: 'rifle', rarity: 2 })); g.take(roll('two', 1, { maker: 1, type: 'shotgun', rarity: 1 })); g.take(roll('three', 1, { maker: 3, type: 'pistol', rarity: 0 })); g.player.slot = 0
    const p = g.player, r = p.facing.clone().cross(p.up)
    ;[['a', { rarity: 0 }], ['b', { rarity: 1 }], ['c', { rarity: 3 }], ['d', { legend: 'nature' }]].forEach(([s, w], i) => g.drop(p.pos.clone().addScaledVector(p.facing, i === 3 ? 1.9 : 5).addScaledVector(r, i === 3 ? 0.1 : (i - 1) * 2.4), w, s))
    g.look(0, -0.28); g.guns.charge = 1; for (let i = 0; i < 30; i++) frame(0.017, idle); g.guns.charge = 1; frame(0.001, idle)
  })
  await page.screenshot({ path: `shots/loot-${tag}-1.png` })
  await page.evaluate(() => { const { game: g, frame, roll } = writeOff; for (let i = 0; i < 7; i++) g.stash(roll('p' + i, 1 + i % 3, { luck: 'chest' })); g.events.push({ type: 'bench' }); frame(0.017, () => ({ ...writeOff.controls.take(), x: 0, z: 0 })) }); await page.waitForTimeout(150)
  if (phone) await page.tap('#gunsPack button'); else await page.click('#gunsPack button')
  await page.screenshot({ path: `shots/loot-${tag}-2.png` })
} finally { await browser.close(); server.close(); console.log('errors:', errors) }
