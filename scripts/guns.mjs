// Guns in the hand, without the rest of the screen in the way. Usage: npm run build && node scripts/guns.mjs [label] [level] [phone]. Makes one sheet of pictures: shots/guns-<label>.jpg
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright'), [label = 'now', level = '3', phone] = process.argv.slice(2)
mkdirSync('shots', { recursive: true })
const html = readFileSync('dist/index.html'), server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = [], [W, H] = phone ? [390, 760] : [640, 400]
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } })
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 600)) })
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 60000 })
  const { url, log } = await page.evaluate(([level, W, H]) => {
    const { game: g, view, v3, manual } = writeOff; manual(); document.getElementById('menu').hidden = true; view.adaptive = false; view.quality(level); g.grunts[0] = []; g.things.length = 0; g.aboard = false; g.ship.state = 'landed'
    const p = g.player, pl = g.bodies[0].planet, Q = g.ship.quat.constructor, M = view.camera.matrix.constructor, log = [], sheet = document.createElement('canvas'), cx = sheet.getContext('2d'); sheet.width = W * 4; sheet.height = H * 4
    const site = pl.site('pad'), up = site.dir.clone().add(v3(0.03, 0.05, 0.02)).normalize(), pos = up.clone().multiplyScalar(pl.ground(up) + 1.7), to = v3(1, 0.3, 0.2).cross(up).normalize(), q = new Q().setFromRotationMatrix(new M().lookAt(pos, pos.clone().add(to), up))
    const pose = { ship: g.ship.pos, shipQ: g.ship.quat, grunt: (e) => e.pos, bullet: () => v3() }, types = ['pistol', 'shotgun', 'rifle', 'launcher']
    for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
      const maker = row < 2 ? 0 : row === 2 ? i + 1 : 5 - i, kind = row === 3 ? 3 - i : i
      g.take({ ...writeOff.roll('a', 1, { type: types[kind], maker, rarity: 1 }), barrel: row === 2 ? i % 3 : 0, sight: row === 3 ? i % 3 : 0, grip: row > 1 ? i % 3 : 0, mag: 0 }); p.raising = 0; p.reloading = 0; p.sight = row === 1 ? 1 : 0; view.camera.fov = 80
      for (let n = 0; n < 8; n++) view.draw(pos, q, pose, 0.05, 0)
      view.draw(pos, q, pose, 0, 0); cx.drawImage(view.renderer.domElement, i * W, row * H, W, H)
      let tris = 0, calls = 0; view.gun.traverseVisible((o) => { if (o.geometry?.index) { calls++; tris += o.geometry.index.count / 3 * (o.isInstancedMesh ? o.count : 1) } }); log.push(`${types[kind]} ${maker}: ${Math.round(tris)} triangles, ${calls} calls`)
    }
    return { url: sheet.toDataURL('image/jpeg', 0.92), log }
  }, [+level, W, H])
  writeFileSync(`shots/guns-${label}.jpg`, Buffer.from(url.split(',')[1], 'base64')); console.log(log.join('\n')); console.log('errors', errors)
} finally { await browser.close(); server.close() }
