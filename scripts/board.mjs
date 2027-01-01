// Opens a save made between two contracts, flies off and lands: is the board beside the ship? Usage: node scripts/board.mjs
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright')
const html = readFileSync('dist/index.html'), server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = []
try {
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => localStorage.setItem('write-off/save', JSON.stringify({ v: 2, mission: 'between', step: 0, guns: [], pack: [], cash: 90, level: 6, mood: { fp: 0, od: 0, dez: 0 }, flags: [], heard: [], kills: 9, contracts: 2, last: {}, salt: 'a' })))
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 60000 })
  await page.click('#toSettings'); await page.selectOption('#gfx', '2'); await page.click('#settings .back'); await page.evaluate(() => writeOff.manual()); await page.click('#play')
  const say = (w) => page.evaluate((w) => `${w}: ${document.getElementById('goal').innerText.replace(/\n/g, ' / ')} | marker ${document.getElementById('way').hidden ? 'none' : document.getElementById('way').textContent}`, w).then(console.log)
  await page.evaluate(() => { for (let i = 0; i < 6; i++) writeOff.frame(0.016) }); await say('continued')
  await page.evaluate(() => {
    const { game: g, bot, frame } = writeOff, still = () => ({ ...writeOff.controls.take(), x: 0, z: 0 }), to = g.bodies[0].planet.site('pad').dir.clone(); to.x += 0.3; to.normalize()
    g.aboard = true; g.tick({ ...still(), up: true }); for (let i = 0; i < 300; i++) { g.tick({ ...still(), up: true }) } frame(0.016)
    window.fly = () => { for (let i = 0; i < 14400 && g.ship.state !== 'parked'; i++) { g.events.length = 0; g.tick(bot.flyTo(0, to)) } g.tick(still()); g.tick({ ...still(), interact: true }); const b = g.things.find((t) => t.id === 'crew-board'), p = b.pos.clone().addScaledVector(b.facing, 4.5); p.normalize().multiplyScalar(g.phys.planet.ground(p)); g.player.place(p, b.pos.clone().sub(p)); g.talk.hush(); frame(0.034, still); writeOff.view.blend = 1; frame(0.034, still) }
  }); await say('in the air')
  await page.evaluate(() => window.fly()); await say('landed'); console.log(await page.evaluate(() => { const { game: g, view } = writeOff, b = g.things.find((t) => t.id === 'crew-board'); return JSON.stringify({ aboard: g.aboard, dead: g.player.dead, body: g.body, job: g.job, near: b.pos.distanceTo(g.player.pos), ship: g.ship.state, shipToBoard: b.pos.clone().add(g.center).distanceTo(g.ship.pos), cam: view.camera.position.distanceTo(b.pos.clone().add(g.center)) }) })); await page.screenshot({ path: 'shots/board.png' })
} finally { await browser.close(); server.close(); console.log('errors:', errors) }
