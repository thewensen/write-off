// Renders the sound of each game event without speakers and prints its peak, loudness, start and length. Usage: node scripts/sound.mjs
import { createServer } from 'vite'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const require = createRequire(import.meta.url), { chromium } = require(execSync('npm root -g').toString().trim() + '/playwright')
const server = await createServer({ server: { port: 4190 }, logLevel: 'error' }); await server.listen()
const browser = await chromium.launch(); let bad = 0
try {
  const page = await browser.newPage(); page.on('pageerror', (e) => { bad++; console.log('ERROR', e.message) }); page.on('console', (m) => { if (m.text().startsWith('No sound')) { bad++; console.log(m.text()) } })
  await page.goto('http://localhost:4190/tools/sounds/blank.html')
  const rows = await page.evaluate(async () => {
    const { Sound } = await import('/src/ui/sound.ts'), rows = [], SR = 48000
    const foes = ['longshot', 'rusher', 'doorman', 'clerk', 'notary', 'bailiff', 'skitter', 'burrower', 'grunt']
    const list = [
      ...['pistol', 'rifle', 'shotgun', 'rail', 'launcher'].map((gun) => [{ type: 'shot', first: true }, 0, gun]), ...foes.map((kind) => [{ type: 'windup', kind, armed: true }, 10]), ...['longshot', 'rusher', 'grunt'].map((kind) => [{ type: 'enemyShot', kind, armed: true, first: true }, 15]),
      [{ type: 'hit' }, 15], [{ type: 'hit', crit: true, kill: true }, 15], [{ type: 'boom', size: 2 }, 12], [{ type: 'boom', size: 6 }, 12], [{ type: 'boom', size: 6 }, 80], [{ type: 'maul', size: 4, kind: 'burrower' }, 4], [{ type: 'drop', rarity: 4 }, 5],
      ...['storm', 'phone', 'edge', 'alarm', 'night'].map((what) => [{ type: 'omen', what }, 0]), ...['jump', 'jump2', 'slide', 'dash', 'hook', 'hookMiss'].map((how) => [{ type: 'moved', how }, 0]),
      [{ type: 'hurt', shield: true }, 0], [{ type: 'hurt' }, 0], [{ type: 'land', speed: 12 }, 0], [{ type: 'line', who: 'fp', text: 'hello' }, 0], [{ type: 'style', styles: ['air'] }, 0], [{ type: 'bolt', mine: true }, 0], [{ type: 'bolt' }, 90], [{ type: 'skyHit', kill: true }, 200],
      ...['blocked', 'zap', 'aimed', 'hull', 'charged', 'meteor', 'marked', 'cash', 'took', 'mended', 'grab', 'grabMiss', 'throw', 'slam', 'spent', 'swap', 'down', 'up', 'arrive', 'wave', 'settled', 'over', 'died', 'respawn', 'spark', 'reload', 'reloaded', 'step', 'memory', 'used', 'board', 'exit', 'takeoff', 'touchdown', 'bump', 'noSpot', 'goal'].map((type) => [{ type }, 0]),
      ['hum', 0],
    ]
    for (const [e, d, gun] of list) {
      let c; window.AudioContext = function () { return (c = new OfflineAudioContext(1, SR * 3, SR)) }
      const s = new Sound(); s.start(); for (let i = 0; i < 300 && !s.engine; i++) await new Promise((r) => setTimeout(r, 5))
      if (gun) s.gun = gun
      if (e === 'hum') s.hum(0.8); else s.react(e, d, 0)
      const x = (await c.startRendering()).getChannelData(0); let peak = 0, loud = 0, on = -1, off = 0
      for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]))
      for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > peak * 0.05) { if (on < 0) on = i; off = i }
      for (let i = 0; i + 2400 < x.length; i += 2400) { let q = 0; for (let k = 0; k < 2400; k++) q += x[i + k] ** 2; loud = Math.max(loud, q / 2400) }
      rows.push([e === 'hum' ? 'hum' : [e.type, gun ?? e.kind ?? e.what ?? e.how ?? '', e.size ?? '', d ? d + 'm' : ''].filter(Boolean).join(' '), peak, 10 * Math.log10(loud + 1e-9), on / SR * 1000, off / SR * 1000, s.zero * 1000])
    }
    return rows
  })
  for (const [n, p, l, on, off, zero] of rows) { const wrong = !(p > 0.01 && p < 1.2 && on >= 0); if (wrong) bad++; console.log(wrong ? 'FAIL' : 'ok  ', n.padEnd(26), `peak ${p.toFixed(2)}  loudest ${l.toFixed(0).padStart(4)} dB  ${on.toFixed(0).padStart(4)} to ${off.toFixed(0).padStart(4)} ms`, rows[0] && n === rows[0][0] ? `(file starts at ${zero.toFixed(1)} ms)` : '') }
} finally { await browser.close(); await server.close() }
process.exit(bad ? 1 : 0)
