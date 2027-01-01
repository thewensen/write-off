// Plays the built page in a real browser, inside a sandboxed frame with a strict policy like the one it is hosted in.
// Usage: npm run build && npm run trip
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const require = createRequire(import.meta.url)
let chromium
try { ({ chromium } = require('playwright')) } catch { ({ chromium } = require(execSync('npm root -g').toString().trim() + '/playwright')) }
mkdirSync('shots', { recursive: true })
const page0 = readFileSync('dist/index.html')
const csp = "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'self'"
const server = createServer((q, r) => {
  if (q.url === '/game') { r.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': csp }); r.end(page0) }
  else { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<body style="margin:0"><iframe src="/game" sandbox="allow-scripts allow-pointer-lock" style="border:0;width:100vw;height:100vh">') }
}).listen(4188)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
try {
  await page.goto('http://localhost:4188/')
  const f = page.frames()[1]
  await f.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 60000 })
  const shot = (n) => page.screenshot({ path: `shots/${n}.png` })
  await shot('0-menu')
  // Lowest graphics: this checks the game, and software drawing cannot keep up with the full effects.
  await f.click('#toSettings'); await f.selectOption('#gfx', '1'); await f.click('#settings .back')
  await f.click('#play'); await page.waitForTimeout(1500)
  console.log('mouse capture in a sandboxed frame:', await f.evaluate(() => writeOff.controls.capture))
  // Real keys and mouse first.
  const at = () => f.evaluate(() => ({ p: writeOff.game.player.pos.toArray(), pitch: writeOff.game.player.pitch, f: writeOff.game.player.facing.toArray(), ammo: writeOff.game.player.held.ammo }))
  const a = await at()
  await page.keyboard.down('w'); await page.mouse.move(600, 300); await page.mouse.down(); await page.waitForTimeout(1500); await page.mouse.up(); await page.keyboard.up('w')
  const b = await at()
  console.log('real input: moved', Math.hypot(...a.p.map((x, i) => x - b.p[i])).toFixed(1), 'm, shots', a.ammo - b.ammo, ', turned', a.f.some((x, i) => Math.abs(x - b.f[i]) > 0.01))
  await shot('1-start')
  await f.evaluate(() => writeOff.manual())
  const drive = (stop, max = 400) => f.evaluate(([stop, max]) => {
    const { game: g, bot, v3, frame } = writeOff, done = new Function('g', 'return ' + stop)
    const step = () => bot.play()
    const t = g.time
    const gl = writeOff.view.renderer.getContext(), px = new Uint8Array(4)
    // Reading a pixel waits for the drawing to finish, so frames cannot pile up.
    while (!done(g) && g.time - t < max) { frame(0.1, step); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) }
    return `${g.time.toFixed(0)}s ${g.story.mission?.id} step ${g.story.n} kills ${g.kills}`
  }, [stop, max])
  const leg = async (name, stop) => { console.log(name, await drive(stop)); await shot(name) }
  await leg('2-looters', 'g.kills >= 1')
  await leg('3-camp', 'g.story.n >= 5')
  await leg('4-aboard', 'g.aboard')
  await leg('5-climbing', 'g.story.n >= 9')
  await leg('6-next', 'g.story.mission?.id !== "declared-dead"')
  // Smoothness: draw at 144 frames a second while running, and look at how evenly the picture moves.
  console.log('jitter', await f.evaluate(() => {
    const { game: g, bot, frame, v3 } = writeOff
    g.story.mission = g.next = null; g.reset(); g.body = 0; g.aboard = false
    const to = g.player.pos.clone().add(v3(300, 40, -300)); let a = null, d = null, worst = 0, sum = 0, n = 0
    for (let k = 0; k < 260; k++) {
      const p = frame(1 / 144, () => { const i = bot.walkTo(to); i.sprint = true; return i }).clone()
      if (a) { const e = p.clone().sub(a); if (d && k > 100) { const j = e.clone().sub(d).length(); worst = Math.max(worst, j); sum += j; n++ } d = e }
      a = p
    }
    return `mean ${(sum / n * 1000).toFixed(1)} mm, worst ${(worst * 1000).toFixed(1)} mm between frames, moving ${(d.length() * 1000).toFixed(0)} mm a frame`
  }))
  const r = await f.evaluate(() => ({ calls: writeOff.view.renderer.info.render.calls, tris: writeOff.view.renderer.info.render.triangles }))
  console.log(r, 'errors:', errors)
  if (errors.length) process.exitCode = 1
} finally { await browser.close(); server.close() }
