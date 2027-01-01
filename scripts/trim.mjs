// Close pictures of the small instanced parts, with and without them, and what they cost.
// Usage: npm run build && node scripts/trim.mjs [label] [level]. Pictures: shots/trim-<label>-<place>.jpg, without on the left.
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright'), [label = 'now', level = '3'] = process.argv.slice(2)
mkdirSync('shots', { recursive: true })
const html = readFileSync('dist/index.html'), server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = []
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } })
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 600)) })
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 60000 })
  const got = await page.evaluate((level) => {
    const { game: g, view, v3, manual } = writeOff; manual(); document.getElementById('menu').hidden = true; view.adaptive = false; view.quality(level); view.gun.removeFromParent(); g.grunts[0] = []
    const pl = g.bodies[0].planet, Q = g.ship.quat.constructor, M = view.camera.matrix.constructor, P = view.planets[0], out = {}
    const shoot = (name, look, from) => {
      const up = from.clone().normalize(), pos = up.clone().multiplyScalar(pl.ground(up) + 1.7), q = new Q().setFromRotationMatrix(new M().lookAt(pos, look, up)), pose = { ship: g.ship.pos, shipQ: g.ship.quat, grunt: (e) => e.pos, bullet: () => v3() }
      const snap = () => { view.draw(pos, q, pose, 0, 0); return view.renderer.domElement.toDataURL('image/jpeg', 0.92) }
      for (let i = 0; i < 6; i++) view.draw(pos, q, pose, 0.05, 0)
      const small = [...P.bits.map((b) => b.mesh), view.ship.bolts], hide = (off) => small.forEach((m) => (off ? (m.was = m.parent, m.removeFromParent()) : m.was.add(m)))
      const withIt = snap(), n = P.bits.map((b) => b.mesh.count), tris = P.bits.reduce((s, b) => s + b.mesh.count * b.mesh.geometry.index.count / 3, 0); hide(true); const without = snap(); hide(false)
      out[name] = { withIt, without, n, tris, calls: small.filter((m) => m.visible).length, all: P.trims.length }
    }
    const first = (kind, ok = () => true) => pl.props.find((p) => p.kind === kind && ok(p)), side = (p, x, y, z) => v3(x, y, z).applyQuaternion(p.quat).add(p.pos)
    const hut = first('hut'), tower = first('tower'), wall = first('wall', (p) => p.half.y < 2), rock = first('rock', (p) => p.half.x > 1.2), pad = first('pad'), box = first('crate', (p) => p.tint > 0.55)
    shoot('hut', side(hut, hut.half.x * 0.2, -0.3, hut.half.z), side(hut, hut.half.x * 0.9, 0, hut.half.z + 5.5)); shoot('side', side(hut, -hut.half.x, 0, 0), side(hut, -hut.half.x - 5, 0, 4)); shoot('back', side(hut, 0, 0, -hut.half.z), side(hut, 2, 0, -hut.half.z - 6)); shoot('tower', side(tower, 0, -tower.half.y * 0.4, 0), side(tower, tower.half.x + 4.5, 0, 3)); if (wall) shoot('wall', wall.pos, side(wall, 1, 0, -4.5))
    shoot('rock', rock.pos, side(rock, rock.half.x + 4, 0, 3)); shoot('ship', g.ship.pos.clone().sub(g.center), g.ship.pos.clone().sub(g.center).add(v3(3.4, 0.5, 6).applyQuaternion(g.ship.quat))); if (box) shoot('crate', box.pos, side(box, 2.5, 0, box.half.z + 3)); return out
  }, +level)
  for (const [n, o] of Object.entries(got)) { console.log(n.padEnd(6), 'parts shown:', o.n.join(' '), '|', Math.round(o.tris), 'triangles,', o.calls, 'calls, of', o.all, 'on the planet'); for (const k of ['without', 'withIt']) writeFileSync(`shots/trim-${label}-${n}-${k}.jpg`, Buffer.from(o[k].split(',')[1], 'base64')) }
  console.log('errors', errors)
} finally { await browser.close(); server.close() }
