// Pictures of water on a dealt planet, seen from a road that crosses it. Usage: npm run build && node scripts/water.mjs <label> [levels, 1 to 3] [seed] [spot,spot: road, far, down, claim, pool]
// Planets are dealt in the page's own code, so the definition is made here by vite first.
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
import { createServer as vite } from 'vite'
const { chromium } = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright')
const [label = 'now', levels = '3', seed = 's8', spots = 'road'] = process.argv.slice(2)
const dev = await vite({ server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' }), { deal } = await dev.ssrLoadModule('/src/sim/dealer.ts'), def = deal(seed).planet; await dev.close()
mkdirSync('shots/water', { recursive: true })
const html = readFileSync('dist/index.html'), server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 540 } })
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('ReadPixels')) errors.push(m.text().slice(0, 900)) })
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 90000 })
  console.log(await page.evaluate((def) => {
    const { game: g, view, v3, manual } = writeOff; manual(); document.getElementById('menu').hidden = true; view.adaptive = false
    g.print(0, def); g.body = 0; g.things = []; g.grunts[0] = []
    const p = g.bodies[0].planet, R = p.def.radius, sea = R + p.def.sea, wet = (d) => p.ground(d) < sea + 0.05, Q = g.ship.quat.constructor, M = view.camera.matrix.constructor
    let best = null, top = -1e9
    for (const r of p.roads) for (let i = 2; i < r.path.length - 2; i++) for (const k of [1, -1]) {
      const d = r.path[i].clone().normalize(), t = r.path[i + k].clone().sub(r.path[i]).normalize(), s = d.clone().cross(t); let n = 0
      for (const a of [-20, -12, -6, 6, 12, 20]) for (const b of [4, 14, 26]) n += wet(d.clone().addScaledVector(s, a / R).addScaledVector(t, b / R).normalize())
      for (const q of p.def.sites) { const c = p.site(q.id).dir.clone().sub(d), m = c.length() * R; if (m < 110 && m > 30 && c.normalize().dot(t) > 0.8) n += 5 }
      if (n > top) { top = n; best = [d, t, s] }
    }
    const [d, t, s] = best, at = (h, tilt, turn = 0) => { const pos = d.clone().multiplyScalar(Math.max(p.ground(d), sea) + h), f = t.clone().applyAxisAngle(d, turn).addScaledVector(d, tilt); return { pos: pos.clone().add(p.center), quat: new Q().setFromRotationMatrix(new M().lookAt(pos, pos.clone().add(f), d)) } }
    // In front of a puddle or the printed lake, looking across it at whatever stands behind.
    const by = (c, r) => { const u = c.clone().normalize(), f = v3(u.y, u.z, -u.x).cross(u).normalize(), e = u.clone().addScaledVector(f, -(r + 2.5) / R).normalize(), pos = e.clone().multiplyScalar(p.ground(e) + 1.7); return { pos: pos.clone().add(p.center), quat: new Q().setFromRotationMatrix(new M().lookAt(pos, pos.clone().addScaledVector(f, 1).addScaledVector(u, -0.2), e)) } }
    const pond = p.def.pools.find((q) => q.site === 'job'), claim = p.site('claim'), pool = pond && g.rules.puddles?.find((q) => q.r === pond.r)
    const places = { road: at(1.7, -0.14, 0.22), far: at(1.7, -0.06, -0.5), down: at(1.7, -0.45, 0.6), claim: by(claim.dir.clone().multiplyScalar(p.ground(claim.dir)), 11), pool: pool && by(pool.at, pool.r) }
    window.shot = (n) => { const o = places[n], grab = { ship: g.ship.pos.clone(), shipQ: g.ship.quat.clone(), grunt: (e) => e.pos, bullet: () => v3() }, gl = view.renderer.getContext(), px = new Uint8Array(4); for (let i = 0; i < 12; i++) view.draw(o.pos, o.quat, grab, i < 9 ? 0.3 : 0.016, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const at = performance.now(); for (let i = 0; i < 2; i++) view.draw(o.pos, o.quat, grab, 0.016, 0); const url = document.getElementById('view').toDataURL('image/jpeg', 0.92); return { url, ms: Math.round((performance.now() - at) / 2) } }
    return `${p.def.name}, score ${top}`
  }, def))
  for (const l of levels.split(',')) for (const n of spots.split(',')) {
    const { url, ms } = await page.evaluate(([l, n]) => { writeOff.view.quality(+l); return shot(n) }, [l, n])
    writeFileSync(`shots/water/${label}-${n}-${l}.jpg`, Buffer.from(url.split(',')[1], 'base64')); console.log(label, n, 'level', l, ms, 'ms')
  }
} finally { await browser.close(); server.close(); console.log(errors.length ? [...new Set(errors)].slice(0, 4) : 'no errors') }
