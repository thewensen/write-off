// Pictures of the planets you can fly to: from space, and how people build on each. Usage: npm run build && node scripts/planets.mjs [how many] [gfx level]
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright'), many = +(process.argv[2] ?? 5), level = process.argv[3] ?? '3'
const html = readFileSync('dist/index.html'), server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0); mkdirSync('shots/planets', { recursive: true })
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errors = []
try {
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage(); page.setDefaultTimeout(180000)
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/voices|404/.test(m.text())) errors.push(m.text()) })
  await page.addInitScript(() => localStorage.setItem('write-off/save', JSON.stringify({ v: 2, mission: 'between', step: 0, guns: [], pack: [], cash: 90, level: 6, mood: { fp: 0, od: 0, dez: 0 }, flags: [], heard: [], kills: 9, contracts: 2, last: {}, salt: 'a', done: [2] })))
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled)
  await page.click('#toSettings'); await page.selectOption('#gfx', { index: Math.min(+level, await page.evaluate(() => document.getElementById('gfx').options.length - 1)) }); await page.click('#settings .back'); await page.evaluate(() => writeOff.manual()); await page.click('#play')
  await page.evaluate(() => { window.still = () => ({ ...writeOff.controls.take(), x: 0, z: 0, fire: false, interact: false }); for (let i = 0; i < 6; i++) writeOff.frame(0.016, still) })
  const shot = async (n) => writeFileSync(`shots/planets/${n}.jpg`, await page.screenshot({ type: 'jpeg', quality: 88 }))
  // From space, looking at where most of them are
  console.log(await page.evaluate(() => {
    const { game: g, frame, v3, view } = writeOff, s = g.ship; g.aboard = true; s.state = 'flying'; s.pos.copy(g.center).add(v3(0.1, 1, 0.2).normalize().multiplyScalar(1400)); let best = null, top = -1
    for (const w of g.worlds) { const d = v3(...w.def.center).sub(s.pos).normalize(), n = g.worlds.filter((o) => v3(...o.def.center).sub(s.pos).normalize().dot(d) > 0.8 && v3(...o.def.center).length() > 1).length; if (n > top) { top = n; best = d } }
    const q = new s.quat.constructor().setFromUnitVectors(v3(0, 0, -1), best); s.quat.copy(q); s.vel.set(0, 0, 0); s.speed = 0
    for (let i = 0; i < 14; i++) frame(0.016, still); return g.worlds.map((w) => `${w.n} ${w.def.name}, ${w.def.style}, ${w.hand?.outfit}`).join('\n')
  })); await shot('space')
  for (let n = 1; n <= many; n++) {
    console.log(n, await page.evaluate((n) => {
      const { game: g, frame, v3 } = writeOff, w = g.worlds.find((x) => x.n === n), s = g.ship, c = v3(...w.def.center), t0 = performance.now()
      g.aboard = true; s.state = 'flying'; s.vel.set(0, 0, 0); s.speed = 0; s.pos.copy(c).add(v3(...w.def.pad).normalize().multiplyScalar(1600)); for (let i = 0; i < 40 && g.phys.planet.def.id !== w.def.id; i++) { s.pos.copy(c).add(v3(...w.def.pad).normalize().multiplyScalar(1600)); frame(0.05, still) }
      const p = g.phys.planet, site = ['job', 'claim', 'side', 'first'].map((i) => p.site(i)).find((x) => /^camp|yard|office|street|tank|relay/.test(x.kind)) ?? p.site('job')
      s.state = 'parked'; s.pos.copy(p.onSite(p.site('pad'), 0, 0, 2).pos).add(g.center); g.aboard = false; g.tick(still()); const hut = p.props.find((q) => q.kind === 'hut'), front = hut && v3(5, 0, 15).applyQuaternion(hut.quat).add(hut.pos).normalize()
      const at = hut ? front.clone().multiplyScalar(p.ground(front)) : p.onSite(site, 4, 33).pos, to = hut ? hut.pos : p.onSite(site, -2, 0).pos; g.player.place(at, to.clone().sub(at)); g.player.pitch = 0.08; g.player.health = 999
      const foes = g.grunts[g.body].map((e) => e.kind).join(' '); for (const e of g.grunts[g.body]) { e.awake = false }
      window.hold = setInterval(() => {}, 1e6); const tick = g.tick.bind(g); g.tick = () => { g.time += 1 / 60 }; for (let i = 0; i < 26; i++) frame(0.03, still); delete g.tick
      return `${p.def.name}, ${p.def.style}, ${site.kind}: ${foes}, ${Math.round(performance.now() - t0)} ms`
    }, n)); await shot('world-' + n)
  }
} finally { await browser.close(); server.close(); console.log('errors:', errors) }
