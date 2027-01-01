// While a planet is being deleted, and after: is your ship still drawn, is the next planet, and is the deleted one gone?
// Usage: npm run build && node scripts/edge.mjs [label]. Counts the pixels each thing adds to the picture.
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright'), label = process.argv[2] ?? 'now'
mkdirSync('shots', { recursive: true })
const html = readFileSync('dist/index.html'), server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = []
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 800)) })
  await page.goto(`http://localhost:${server.address().port}/`)
  await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 60000 })
  await page.evaluate(() => {
    const { game: g, view, v3, manual } = writeOff; manual(); document.getElementById('menu').hidden = true; view.adaptive = false; view.quality(1)
    const Q = g.ship.quat.constructor, M = view.camera.matrix.constructor, gl = view.renderer.getContext()
    // Over planet `b`, `high` metres up, tilted by `tilt`, with what is left of planet 0 as a ball of `r` metres round the pad. null: nothing is being deleted.
    window.look = (b, high, tilt, r) => {
      const p = g.bodies[b].planet, up = p.site('pad').dir.clone(), t = v3(1, 0.3, 0.2); t.addScaledVector(up, -t.dot(up)).normalize().addScaledVector(up, tilt)
      const pad = g.bodies[0].planet.site('pad'), pos = up.clone().multiplyScalar(p.ground(up) + high), q = new Q().setFromRotationMatrix(new M().lookAt(pos, pos.clone().add(t), up)); pos.add(p.center)
      g.body = b; g.job = 0; g.aboard = true; g.ship.state = 'flying'; g.ship.speed = 120; g.ship.pos.copy(v3(0, -3.4, -13).applyQuaternion(q).add(pos))
      g.edge = r === null ? null : { at: pad.dir.clone().multiplyScalar(p.def.radius), r }
      const draw = (dt) => view.draw(pos, q, { ship: g.ship.pos, shipQ: q, grunt: (e) => e.pos, bullet: () => v3() }, dt, 0)
      const grab = () => { draw(0); const a = new Uint8Array(640 * 360 * 4); gl.readPixels(0, 0, 640, 360, gl.RGBA, gl.UNSIGNED_BYTE, a); return a }
      const adds = (o) => { const was = o.visible, a = grab(), up = o.parent; up.remove(o); const b = grab(); up.add(o); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++; return n }
      for (let i = 0; i < 20; i++) draw(0.05)
      const flames = view.ship.flames; flames.forEach((f) => f.removeFromParent())
      const out = { hull: adds(view.ship.g.children[0]), ground0: adds(view.planets[0].root), ground1: adds(view.planets[1].root) }
      flames.forEach((f) => view.ship.g.add(f)); draw(0); out.png = view.renderer.domElement.toDataURL('image/png'); return out
    }
  })
  const all = { 'normal, 60 m': [0, 60, -0.3, null], 'deleting, 60 m': [0, 60, -0.3, 30], 'deleted, 200 m': [0, 200, 0.3, 0], 'deleted, 200 m, looking back': [0, 200, -0.9, 0], 'deleted, over the next planet': [1, 80, -0.3, 0], 'after, over the next planet': [1, 80, -0.3, null] }, got = {}
  for (const [n, a] of Object.entries(all)) { const { png, ...o } = await page.evaluate((a) => look(...a), a); got[n] = o; writeFileSync(`shots/edge-${label}-${n.replace(/\W+/g, '-')}.png`, Buffer.from(png.split(',')[1], 'base64')) }
  console.table(got)
  const bad = []; for (const [n, o] of Object.entries(got)) if (o.hull < got['normal, 60 m'].hull * 0.5) bad.push(`no ship: ${n}`)
  if (got['deleted, over the next planet'].ground1 < got['after, over the next planet'].ground1 * 0.8) bad.push('the next planet is missing')
  if (got['deleted, 200 m, looking back'].ground0 > 2500) bad.push('the deleted planet is still there')
  console.log(bad.length ? bad : 'all drawn', 'errors:', errors); if (bad.length || errors.length) process.exitCode = 1
} finally { await browser.close(); server.close() }
