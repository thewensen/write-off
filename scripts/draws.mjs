// What is really drawn while turning on the spot: draw calls and triangles for the picture, its shadows and the reflection.
// Usage: npm run build && node scripts/draws.mjs [level] [list]
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright')
const [level = '1', list] = process.argv.slice(2), html = readFileSync('dist/index.html')
const server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } }), errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 600)) })
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 90000 })
  const out = await page.evaluate((level) => {
    const { game: g, view, v3, manual } = writeOff; manual(); view.adaptive = false; view.quality(level)
    const pose = { ship: g.ship.pos, shipQ: g.ship.quat, grunt: (e) => e.pos, bullet: () => v3() }, M = view.camera.matrix.constructor, Q = g.ship.quat.constructor
    const planet = g.bodies[0].planet, pad = planet.site('pad'), camp = planet.site('camp'), to = camp.dir.clone().sub(pad.dir), r = view.renderer, real = r.renderBufferDirect, seen = new Map(); let on = false
    r.renderBufferDirect = function (cam, scene, geo, mat, o, group) {
      if (on && !o.isPoints && cam.type !== 'Camera' && geo.index) {
        const n = (geo.index.count / 3) * (o.isInstancedMesh ? o.count : 1), pass = cam === view.camera ? 'picture' : cam.isOrthographicCamera ? 'shadows' : 'reflection'
        const key = pass + (o.isInstancedMesh ? ' many' : o.isSkinnedMesh ? ' person' : ' single') + (o.name ? ' ' + o.name : '') + ' ' + geo.index.count / 3, e = seen.get(key) ?? { pass, calls: 0, tris: 0 }
        if (n) { e.calls++; e.tris += n } seen.set(key, e)
      }
      return real.apply(this, arguments)
    }
    const spots = { pad: pad.dir.clone().addScaledVector(to, -0.12), 'camp': camp.dir.clone().addScaledVector(to, -0.2), 'between': pad.dir.clone().addScaledVector(to, 0.5) }, res = {}, rows = {}
    for (const [name, d] of Object.entries(spots)) {
      const up = d.normalize(), pos = up.clone().multiplyScalar(planet.ground(up) + 1.7), f = to.clone().addScaledVector(up, -to.dot(up)).normalize(), N = 8; seen.clear()
      for (let i = 0; i <= N; i++) { const t = f.clone().applyAxisAngle(up, (i / N) * 6.283), q = new Q().setFromRotationMatrix(new M().lookAt(pos, pos.clone().add(t), up)); on = i > 0; view.draw(pos, q, pose, 0.05, 0) }
      const s = (res[name] = {}); for (const e of seen.values()) { const p = (s[e.pass] ??= { calls: 0, tris: 0 }); p.calls += e.calls / N; p.tris += e.tris / N }
      rows[name] = [...seen].map(([k, e]) => [Math.round(e.tris / N), +(e.calls / N).toFixed(1), k]).sort((a, b) => b[0] - a[0]).slice(0, 22)
    }
    return { res, rows }
  }, +level)
  for (const [n, s] of Object.entries(out.res)) { let t = 0, c = 0; for (const e of Object.values(s)) { t += e.tris; c += e.calls } console.log(n.padEnd(8), Object.entries(s).map(([k, e]) => `${k} ${Math.round(e.calls)} calls ${Math.round(e.tris / 1000)}k`).join(', '), `| all ${Math.round(c)} calls ${Math.round(t / 1000)}k triangles`); if (list) for (const r of out.rows[n]) console.log('   ', ...r) }
  console.log(errors.length ? errors.slice(0, 4) : 'no errors')
} finally { await browser.close(); server.close() }
