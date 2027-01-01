// Pictures of aiming with each kind of sight, at phone, sideways phone and desktop size. Usage: npm run build && node scripts/aim.mjs [size,size]
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const require = createRequire(import.meta.url), { chromium } = require(execSync('npm root -g').toString().trim() + '/playwright')
const only = process.argv[2] ?? ''; mkdirSync('shots/aim', { recursive: true })
const html = readFileSync('dist/index.html'), server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = []
const SIZES = { desk: [1100, 620, false], phone: [390, 760, true], side: [750, 342, true] }
const GUNS = { pistol: ['pistol', 0, 0], pistolRing: ['pistol', 0, 1], rifle: ['rifle', 0, 0], ring: ['rifle', 0, 1], shotgun: ['shotgun', 0, 0], launcher: ['launcher', 0, 0], sniper: ['rifle', 2, 0] }
try {
  for (const [name, [width, height, touch]] of Object.entries(SIZES).filter(([n]) => !only || only.split(',').includes(n))) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.stack.slice(0, 400)))
    await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 90000 })
    await page[touch ? 'tap' : 'click']('#arena'); await page.waitForTimeout(500)
    await page.evaluate(() => {
      const g = writeOff.game, p = g.player; g.arena.rest = 1e9; g.autoFire = false; g.talk.hush(); const e = g.spawn('x', { site: 'camp' }, ['longshot'], {})[0]; g.grunts[0] = [e]; e.think = () => []
      for (let a = 0; a < 6.3; a += 0.1) { const d = e.pos.clone().addScaledVector(p.up.clone().cross(e.up).normalize().applyAxisAngle(e.up, a), 38).normalize(); p.place(d.multiplyScalar(g.phys.planet.ground(d))); if (g.phys.sees(p.eye(), e.chest())) break }
      window.at = () => { const to = e.head().sub(p.eye()).normalize(); p.facing.copy(to).addScaledVector(p.up, -to.dot(p.up)).normalize(); p.pitch = Math.asin(to.dot(p.up)) }; at()
    })
    const aim = async () => { if (touch) await page.tap('[data-b=aim]'); else await page.keyboard.press('v') }
    for (const [n, [type, barrel, sight]] of Object.entries(GUNS)) {
      if (touch && n !== 'rifle' && n !== 'sniper') continue
      await page.evaluate(([type, barrel, sight]) => { const g = writeOff.game, p = g.player; g.take({ ...writeOff.roll('a', 1, { type, maker: 1, rarity: 1 }), barrel, sight, grip: 0, mag: 0 }); p.raising = 0; at() }, [type, barrel, sight])
      if (n === 'sniper' || n === 'rifle') { await page.waitForTimeout(500); await page.screenshot({ path: `shots/aim/${name}-${n}-hip.png` }) }
      await aim(); await page.waitForTimeout(1200); await page.evaluate(() => at()); await page.waitForTimeout(300)
      console.log(name, n, await page.evaluate(() => ({ sight: writeOff.game.player.sight, zoom: writeOff.game.player.zoom, fov: writeOff.view.camera.fov.toFixed(1), glass: !document.getElementById('scope').hidden })))
      await page.screenshot({ path: `shots/aim/${name}-${n}.png` }); await aim(); await page.waitForTimeout(300)
    }
    if (!touch) for (const id of ['scatter', 'carbine', 'rail']) { // stolen guns
      await page.evaluate((id) => { const p = writeOff.game.player; p.loot = { what: 'gun', gun: { id, def: writeOff.GUNS[id], ammo: 99 }, left: 9, spent: false }; at() }, id)
      await aim(); await page.waitForTimeout(1000); await page.screenshot({ path: `shots/aim/${name}-${id}.png` }); await aim(); await page.waitForTimeout(300)
    }
    if (!touch) { // the right button holds
      await page.mouse.move(500, 300); await page.mouse.down({ button: 'right' }); await page.waitForTimeout(500); const on = await page.evaluate(() => writeOff.game.player.sight); await page.mouse.up({ button: 'right' }); await page.waitForTimeout(500); console.log('right button', on, await page.evaluate(() => writeOff.game.player.sight))
    }
    await ctx.close()
  }
} finally { await browser.close(); server.close() }
console.log(errors.length ? [...new Set(errors)] : 'no errors'); process.exitCode = errors.length ? 1 : 0
