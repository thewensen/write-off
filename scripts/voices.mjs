// Plays scenes in the built page and checks that voices are fetched when needed, sound, move the mouth, wait during a pause and can be turned off. Usage: node scripts/voices.mjs [phone]
import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const { chromium } = createRequire(import.meta.url)(execSync('npm root -g').toString().trim() + '/playwright')
const phone = process.argv[2] === 'phone', asked = [], errors = []; let bad = 0
const server = createServer((q, r) => { const f = 'dist' + (q.url === '/' ? '/index.html' : q.url); if (q.url.includes('voices/')) asked.push(q.url); if (!existsSync(f)) { r.writeHead(404); return r.end() } r.writeHead(200, { 'content-type': f.endsWith('mp3') ? 'audio/mpeg' : 'text/html' }); r.end(readFileSync(f)) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'FAIL', what, more) }
try {
  const ctx = await browser.newContext(phone ? { viewport: { width: 750, height: 340 }, hasTouch: true, isMobile: true } : { viewport: { width: 640, height: 360 } }), page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 60000 })
  await page.click('#toSettings'); await page.selectOption('#gfx', '1'); await page.click('#settings .back'); await page.evaluate(() => writeOff.manual())
  ok('nothing fetched before the game starts', asked.length === 0)
  if (phone) await page.tap('#play'); else await page.click('#play')
  /** Runs in real time, one frame per 50 ms, and notes how loud the voice was. */
  const run = (secs, lines) => page.evaluate(async ([secs, lines]) => {
    const { game: g, frame, voice, bot } = writeOff, seen = []; if (lines) g.talk.play(lines, true)
    const t0 = performance.now(); let last = t0
    while (performance.now() - t0 < secs * 1000) { const n = performance.now(); frame(Math.min(0.1, (n - last) / 1000), () => ({ ...bot.play(), fire: false, x: 0, z: 0, jump: false })); last = n; seen.push([(n - t0) / 1000, g.talk.now?.text ?? '', voice.level, g.talk.long]); await new Promise((r) => setTimeout(r, 30)) }
    return seen
  }, [secs, lines])
  const L = [{ who: 'od', text: 'That one had it coming since breakfast.' }, { who: 'od', text: 'That was a perfectly good barrel!' }]
  let s = await run(phone ? 16 : 9, L)
  for (const l of L) { const m = s.filter((x) => x[1] === l.text), loud = m.filter((x) => x[2] > 0.05); ok('heard: ' + l.text, loud.length > 2, `loud ${loud.length}/${m.length} frames, first after ${(loud[0]?.[0] - m[0]?.[0]).toFixed(2)} s, top ${Math.max(...m.map((x) => x[2])).toFixed(2)}`) }
  ok('mouth is free again after', s.at(-1)[1] === '' ? s.at(-1)[2] === -1 : true)
  ok('only what is said is fetched', new Set(asked).size <= 12, `${new Set(asked).size} files`)
  s = await run(3, [{ who: 'od', text: 'These words have no recording.' }]); ok('no recording: the words still show', s.some((x) => x[1].startsWith('These')) && s.filter((x) => x[1].startsWith('These')).every((x) => x[2] === -1))
  await page.evaluate(() => { const v = document.getElementById('voices'); v.value = 0; v.dispatchEvent(new Event('input')) })
  s = await run(3, [L[0]]); ok('voices off: silence', s.every((x) => x[2] === -1))
  ok('no errors', !errors.length, errors.join(' | '))
} finally { await browser.close(); server.close() }
process.exit(bad ? 1 : 0)
