// Pictures of single models. Usage: node scripts/models.mjs name:turn:zoom:tilt:height ...   (needs no build)
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createServer } from 'vite'
const require = createRequire(import.meta.url), { chromium } = require(execSync('npm root -g').toString().trim() + '/playwright')
mkdirSync('shots', { recursive: true })
const v = await createServer({ server: { port: 4191 }, logLevel: 'error' }); await v.listen()
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } }); p.on('pageerror', (e) => console.log(e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 800)))
  await p.goto('http://localhost:4191/tools/art.html' + (process.env.Q ? '?' + process.env.Q : '')); await p.waitForFunction(() => window.show)
  for (const a of process.argv.slice(2)) { const [n, t = 0.6, z = 1, h = 0.35, y = 0] = a.split(':'); console.log(a, await p.evaluate(([n, t, z, h, y]) => show(n, +t, +z, +h, +y), [n, t, z, h, y]), 'triangles'); await p.screenshot({ path: `shots/model-${a.replaceAll(':', '_')}.png` }) }
} finally { await b.close(); await v.close() }
