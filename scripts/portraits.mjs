// Takes the talk portraits in the real game, with its real light. Usage: npm run build && node scripts/portraits.mjs [turn height]   Saves shots/face-*.png; tools/brand/faces.py cuts them to size.
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright')
mkdirSync('shots', { recursive: true })
const html = readFileSync('dist/index.html'), server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 480 } }); page.on('pageerror', (e) => console.log(e.message))
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 90000 })
  await page.evaluate(() => {
    const { game: g, view, v3, manual } = writeOff; manual(); document.getElementById('menu').hidden = true; view.adaptive = false; view.quality(3); g.grunts[g.body] = []
    const Q = g.ship.quat.constructor, M = view.camera.matrix.constructor
    window.take = (id, turn, high, far, fov, n = 9, side = 0) => {
      const t = g.things.find((x) => x.id === id), up = t.up, at = t.pos.clone().add(g.center).addScaledVector(up, high), out = t.facing.clone().applyAxisAngle(up, turn)
      at.addScaledVector(out.clone().cross(up), side)
      const from = at.clone().addScaledVector(out, far).addScaledVector(up, 0.02), q = new Q().setFromRotationMatrix(new M().lookAt(from, at, up))
      for (let i = 0; i < n; i++) { view.posed = fov; view.draw(from, q, { ship: g.ship.pos, shipQ: g.ship.quat, grunt: (e) => e.pos, bullet: (i) => g.bullets[i].pos }, 1 / 30, 0) }
    }
  })
  for (const [id, turn, high, far, fov] of [['title-od', -0.45, 1.4, 1.25, 25], ['title-dez', 0.4, 1.43, 1.25, 25]]) { await page.evaluate((a) => take(...a), [id, turn, high, far, fov]); await page.screenshot({ path: `shots/face-${id.slice(6)}.png` }) }
  await page.evaluate(() => { const { game: g, ACT1 } = writeOff; g.next = { mission: ACT1[0], from: 0 }; g.begin(); writeOff.view.sync() })
  await page.evaluate(() => take('panel', 0.35, 0.95, 4.2, 30, 12)); await page.screenshot({ path: 'shots/face-fp.png' })
} finally { await browser.close(); server.close() }
