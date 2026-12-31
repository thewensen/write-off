// What the game keeps in memory, on a page the size of an iPhone 14: everything sent to the graphics card, counted as it is sent, and the script heap.
// Usage: npm run build && node scripts/memory.mjs [level 0-3] [list]
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const require = createRequire(import.meta.url), { chromium, devices } = require(execSync('npm root -g').toString().trim() + '/playwright')
const [level = '0', list = ''] = process.argv.slice(2), html = readFileSync('dist/index.html')
const server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'] })
try {
  const page = await (await browser.newContext({ ...devices['iPhone 14'] })).newPage(), errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('ReadPixels')) errors.push(m.text().slice(0, 400)) })
  await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype, size = new Map(), bound = {}, G = WebGL2RenderingContext, peak = { now: 0, most: 0 }
    window.gpu = { size, peak }
    const set = (o, kind, key, n, what) => { if (!o) return; let e = size.get(o); if (!e) size.set(o, (e = { kind, parts: new Map(), what })); const old = e.parts.get(key) ?? 0; e.parts.set(key, n); e.what = what ?? e.what; peak.now += n - old; peak.most = Math.max(peak.most, peak.now) }
    const drop = (o) => { const e = size.get(o); if (e) for (const n of e.parts.values()) peak.now -= n; size.delete(o) }
    const wrap = (name, f) => { const was = P[name]; P[name] = function (...a) { const r = was.apply(this, a); f.call(this, a, r); return r } }
    const BYTES = { [G.RGBA8]: 4, [G.SRGB8_ALPHA8]: 4, [G.RGBA16F]: 8, [G.RGBA32F]: 16, [G.R11F_G11F_B10F]: 4, [G.RGB565]: 2, [G.RGBA]: 4, [G.R8]: 1, [G.RG8]: 2, [G.DEPTH_COMPONENT24]: 4, [G.DEPTH_COMPONENT32F]: 4, [G.DEPTH_COMPONENT16]: 2, [G.DEPTH24_STENCIL8]: 4, [G.R16F]: 2, [G.RG16F]: 4 }, NAME = Object.fromEntries(Object.keys(G).filter((k) => typeof G[k] === 'number').map((k) => [G[k], k]))
    const per = (f) => BYTES[f] ?? (console.warn('unknown format ' + NAME[f]), 4)
    let unit = 0
    wrap('activeTexture', ([u]) => { unit = u }); wrap('bindTexture', ([t, o]) => { bound[t + ':' + unit] = o }); wrap('bindBuffer', ([t, o]) => { bound[t] = o }); wrap('bindRenderbuffer', ([, o]) => { bound.rb = o }); wrap('bindVertexArray', () => { })
    const tex = (t) => bound[(t >= G.TEXTURE_CUBE_MAP_POSITIVE_X && t <= G.TEXTURE_CUBE_MAP_NEGATIVE_Z ? G.TEXTURE_CUBE_MAP : t) + ':' + unit]
    wrap('bufferData', ([t, d]) => set(this_(t), 'buffers', 0, typeof d === 'number' ? d : d.byteLength)); function this_(t) { return bound[t] }
    wrap('texStorage2D', ([t, l, f, w, h]) => { let n = 0; for (let i = 0; i < l; i++) n += Math.max(1, w >> i) * Math.max(1, h >> i) * per(f); set(tex(t), 'textures', 0, n * (t === G.TEXTURE_CUBE_MAP ? 6 : 1), `${w}x${h} ${NAME[f]} mips ${l}`) })
    wrap('texStorage3D', ([t, l, f, w, h, d]) => { let n = 0; for (let i = 0; i < l; i++) n += Math.max(1, w >> i) * Math.max(1, h >> i) * d * per(f); set(tex(t), 'textures', 0, n, `${w}x${h}x${d} ${NAME[f]} mips ${l}`) })
    wrap('texImage2D', (a) => { const [t, l, f] = a; if (a.length === 9) set(tex(t), 'textures', t + ':' + l, a[3] * a[4] * per(f), l ? undefined : `${a[3]}x${a[4]} ${NAME[f]}${t === G.TEXTURE_2D ? '' : ' cube'}`) })
    wrap('renderbufferStorage', ([, f, w, h]) => set(bound.rb, 'renderbuffers', 0, w * h * per(f), `${w}x${h} ${NAME[f]}`)); wrap('renderbufferStorageMultisample', ([, s, f, w, h]) => set(bound.rb, 'renderbuffers', 0, w * h * per(f) * Math.max(1, s), `${w}x${h} x${s} ${NAME[f]}`))
    wrap('deleteTexture', ([o]) => drop(o)); wrap('deleteBuffer', ([o]) => drop(o)); wrap('deleteRenderbuffer', ([o]) => drop(o))
  })
  const t = Date.now(); await page.goto(`http://localhost:${server.address().port}/`); await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 90000 }); const ready = Date.now() - t
  const out = await page.evaluate(({ level }) => {
    const { game: g, view, v3, manual } = writeOff; manual(); view.adaptive = false; view.quality(level)
    const pose = { ship: g.ship.pos, shipQ: g.ship.quat, grunt: (e) => e.pos, bullet: () => v3() }
    const planet = g.bodies[0].planet, camp = planet.site('camp'), pad = planet.site('pad'), to = camp.dir.clone().sub(pad.dir), M = view.camera.matrix.constructor, Q = g.ship.quat.constructor
    for (const k of [-0.12, 0.6]) { const up = pad.dir.clone().addScaledVector(to, k).normalize(), pos = up.clone().multiplyScalar(planet.ground(up) + 1.7), f = to.clone().addScaledVector(up, -to.dot(up)).normalize(); for (let i = 0; i < 2; i++) view.draw(pos, new Q().setFromRotationMatrix(new M().lookAt(pos, pos.clone().add(f), up)), pose, 0.05, 0) }
    const info = view.renderer.info; info.autoReset = false; info.reset(); { const up = pad.dir.clone(), pos = up.clone().multiplyScalar(planet.ground(up) + 1.7); view.draw(pos, new Q().setFromRotationMatrix(new M().lookAt(pos, pos.clone().add(to), up)), pose, 0.05, 0) }
    gc(); gc()
    const sum = {}, rows = []; for (const e of gpu.size.values()) { let n = 0; for (const x of e.parts.values()) n += x; sum[e.kind] = (sum[e.kind] ?? 0) + n; if (e.kind !== 'buffers') rows.push([n, `${e.kind} ${e.what}`]) }
    const m = performance.memory
    return { sum, rows: rows.sort((a, b) => b[0] - a[0]), heap: m.usedJSHeapSize, peak: gpu.peak.most, calls: info.render.calls, tris: info.render.triangles, count: info.memory }
  }, { level: +level })
  const cdp = await page.context().newCDPSession(page), mb = (n) => (n / 1048576).toFixed(1).padStart(7) + ' MB', use = await cdp.send('Runtime.getHeapUsage')
  console.log(`ready in ${ready} ms, ${out.calls} draw calls, ${out.tris} triangles`)
  let all = 0; for (const [k, n] of Object.entries(out.sum)) { all += n; console.log(mb(n), k) } console.log(mb(all), 'graphics memory in all, at most', mb(out.peak).trim())
  console.log(mb(use.usedSize), 'script objects'); console.log(mb(use.backingStorageSize ?? out.heap - use.usedSize), 'arrays kept by scripts')
  if (list) for (const [n, w] of out.rows.slice(0, 24)) console.log(mb(n), w)
  if (errors.length) console.log(errors.slice(0, 5))
} finally { await browser.close(); server.close() }
