// Pictures of the ship from every side a player sees: parked, taking off and in flight.
// Usage: npm run build && node scripts/ship.mjs [label] [level] [spot,spot]. Pictures: shots/ship-<label>-<spot>.jpg
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright'), [label = 'now', level = '3', only = ''] = process.argv.slice(2)
mkdirSync('shots', { recursive: true })
const html = readFileSync('dist/index.html'), server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } })
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 600)) })
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 90000 })
  await page.evaluate((level) => { const { game: g, view, manual } = writeOff; manual(); document.getElementById('menu').hidden = true; view.adaptive = false; view.quality(level); view.gun.removeFromParent(); g.grunts[0] = []; g.things = g.things.filter((t) => !t.id.startsWith('title-')) }, +level)
  // Where the camera is, seen from the ship: right, up, back. Then where it looks, and how high the ship is.
  const spots = { front: [[-5, 0.4, -7.5], [0, 0, -0.3], 0], side: [[9.5, 0.3, 0.2], [0, 0, 0.2], 0], back: [[4.6, 0.5, 8], [0, 0.1, 0.8], 0], near: [[3.3, 0.3, 4.9], [0.4, 0.2, 2], 0], nose: [[-2.4, 0.5, -4.6], [0, 0.3, -1.6], 0], above: [[-6, 6, -6], [0, 0, 0], 0], rise: [[6, -5, 8], [0, 0, 0], 14], fly: [[0, 3.4, 13], [0, 3.4, 0], 60], far: [[30, 1, 40], [0, 1, 0], 0] }
  for (const [n, [from, to, high]] of Object.entries(spots)) {
    if (only && !only.split(',').includes(n)) continue
    const data = await page.evaluate(([from, to, high]) => {
      const { game: g, view, v3 } = writeOff, s = g.ship, Q = s.quat.constructor, M = view.camera.matrix.constructor, up = v3().subVectors(s.pos, g.center).normalize(), at = s.pos.clone().addScaledVector(up, high), w = (p) => v3(...p).applyQuaternion(s.quat).add(at).sub(g.center)
      s.state = high ? 'flying' : 'parked'; s.speed = high > 20 ? 50 : 0; g.aboard = high > 20; view.ship.up = high ? 1 : 0
      const pos = w(from), q = new Q().setFromRotationMatrix(new M().lookAt(pos, w(to), up)), pose = { ship: at, shipQ: s.quat, grunt: (e) => e.pos, bullet: () => v3() }
      for (let i = 0; i < 3; i++) view.draw(pos, q, pose, 0.05, 0); const d = view.renderer.domElement.toDataURL('image/jpeg', 0.9); s.state = 'parked'; g.aboard = false; s.speed = 0; return d
    }, [from, to, high])
    writeFileSync(`shots/ship-${label}-${n}.jpg`, Buffer.from(data.split(',')[1], 'base64'))
  }
  console.log(await page.evaluate(() => { const s = writeOff.view.ship, n = (m) => m.geometry.index.count / 3; return { body: n(s.body), far: n(s.far), legs: s.legs.map(n), bolts: s.bolts.count, each: n(s.bolts) } }), 'triangles, each but the bolts drawn again for the outline', errors.length ? errors : 'no errors')
} finally { await browser.close(); server.close() }
