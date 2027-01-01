// Pictures of fixed spots plus the cost of a frame, to compare looks before and after a change.
// Usage: npm run build && node scripts/visuals.mjs <label> [spot,spot] [fx overrides as JSON]
// Software drawing here: the milliseconds only mean something next to another run on the same machine.
import { writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { execSync } from 'node:child_process'
const require = createRequire(import.meta.url)
const { chromium } = require(execSync('npm root -g').toString().trim() + '/playwright')
const [label = 'now', only = '', fx = ''] = process.argv.slice(2)
mkdirSync('shots/visuals', { recursive: true })
const html = readFileSync('dist/index.html')
const server = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(html) }).listen(0)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('ReadPixels')) errors.push(m.text().slice(0, 1500)) })
  await page.goto(`http://localhost:${server.address().port}/`)
  await page.waitForFunction(() => window.writeOff && !document.getElementById('play').disabled, null, { timeout: 60000 })
  await page.evaluate((fx) => {
    const { game: g, view, v3, manual } = writeOff
    manual(); document.getElementById('menu').hidden = true
    view.adaptive = false
    if (fx) { const o = JSON.parse(fx); view.quality(o.level ?? 3, o) } // for example '{"level":1}' or '{"ao":0}'
    const Q = g.ship.quat.constructor, M = view.camera.matrix.constructor, planet = (b) => g.bodies[b].planet
    const look = (from, to, up) => new Q().setFromRotationMatrix(new M().lookAt(from, to, up))
    // Stand on planet b in direction d, eye height h, facing tangent t, tilted up by `tilt`.
    const stand = (b, d, h, t, tilt = 0) => { const p = planet(b), up = d.clone().normalize(), pos = up.clone().multiplyScalar(p.ground(up) + h); const f = t.clone().addScaledVector(up, -t.dot(up)).normalize().addScaledVector(up, tilt); return { body: b, pos: pos.clone().add(p.center), quat: look(pos, pos.clone().add(f), up) } }
    const sun = () => v3(...(view.sunDir?.toArray() ?? [0.55, 0.65, 0.5]))
    const camp = planet(0).site('camp'), pad = planet(0).site('pad'), toCamp = camp.dir.clone().sub(pad.dir)
    const lake = (b) => { // Water in front, land underfoot, facing the far shore.
      const p = planet(b), wet = (d) => p.ground(d) < p.def.radius + p.def.sea + 0.05; let best = null, score = -1e9
      for (let i = 0; i < 3000; i++) {
        const d = v3(Math.sin(i * 12.9), Math.cos(i * 4.1) , Math.sin(i * 7.7 + 1)).normalize()
        if (wet(d) || p.ground(d) > p.def.radius + p.def.sea + 2 || d.dot(sun().normalize()) < 0.2) continue
        for (let a = 0; a < 6; a++) { const t = v3(Math.cos(a), 0.3, Math.sin(a)); t.addScaledVector(d, -t.dot(d)).normalize(); let n = 0; for (let k = 1; k <= 12; k++) n += (wet(d.clone().addScaledVector(t, k * 6 / 600).normalize()) ? 1 : 0) * (k < 9 ? 1 : -1.5); if (n > score) { score = n; best = [d, t] } }
      }
      return stand(b, best[0], 2.2, best[1], -0.1)
    }
    const near = (b, kind, from) => planet(b).props.filter((p) => p.kind === kind).sort((x, y) => x.pos.distanceTo(from) - y.pos.distanceTo(from))[0]
    const spots = {
      start: () => stand(0, pad.dir.clone().addScaledVector(toCamp, -0.12), 1.7, toCamp),
      camp: () => { // A grunt a few steps away with nothing in between, and the huts behind.
        for (const e of g.grunts[0]) for (let a = 0; a < 6.3; a += 0.4) { const d = e.pos.clone().normalize(), t = v3().subVectors(camp.dir, d).normalize().applyAxisAngle(d, a), s = stand(0, d.clone().addScaledVector(t, -4.5 / 600), 1.7, t); if (g.bodies[0].sees(s.pos, e.chest()) && g.bodies[0].ray(s.pos, t, 40) > 9) { e.facing.copy(t).negate(); s.grunt = true; return s } }
        return stand(0, camp.dir, 1.7, toCamp) },
      yard: () => { const s = stand(0, camp.dir.clone().addScaledVector(toCamp, -0.32), 1.7, toCamp); g.grunts[0].forEach((e, i) => { const f = v3(0, 0, -1).applyQuaternion(s.quat), r = v3(1, 0, 0).applyQuaternion(s.quat), up = s.pos.clone().normalize(), d = up.clone().multiplyScalar(600).addScaledVector(f, 5 + i * 2.4).addScaledVector(r, [-2.2, 0.4, 3.4, -5][i]).normalize(); e.pos.copy(d).multiplyScalar(planet(0).ground(d)); e.up.copy(d); e.facing.copy(f).negate(); e.vel.copy(f).multiplyScalar(i % 2 ? -3 : 0) }); return s },
      memorial: () => { const p = planet(0), m = p.site('far'), t = v3(1, 0.3, 0.2).cross(m.dir).normalize(); return stand(0, m.dir.clone().addScaledVector(t, -24 / 600), 1.7, t, 0.22) },
      rays: () => { // The sun half hidden behind a treetop.
        const tr = near(0, 'tree', pad.dir.clone().multiplyScalar(600)), d = tr.pos.clone().normalize(), s = sun(), e = Math.tan(Math.asin(s.dot(d))); s.addScaledVector(d, -s.dot(d)).normalize()
        return stand(0, d.clone().addScaledVector(s, -(tr.half.y * 2 + 0.5) / e / 600), 1.7, s, e * 0.7) },
      sun: () => { const tr = near(0, 'tree', pad.dir.clone().multiplyScalar(600)), d = tr.pos.clone().normalize(), s = sun(); s.addScaledVector(d, -s.dot(d)).normalize(); return stand(0, d.clone().addScaledVector(s, -7 / 600), 1.7, s, 0.3) },
      shade: () => { // The shadow of a lone tree on open ground, seen from the side.
        const p = planet(0), all = p.props.filter((x) => x.kind === 'tree'), tr = all.map((x) => [x, Math.min(...all.filter((y) => y !== x).map((y) => y.pos.distanceTo(x.pos)))]).filter(([x]) => { const e = x.pos.clone().normalize().dot(sun().normalize()); return e > 0.42 && e < 0.62 && !p.props.some((y) => y !== x && y.half.y > 0.7 && y.pos.distanceTo(x.pos) < 13) }).sort((a, b) => b[1] - a[1])[0][0]
        const d = tr.pos.clone().normalize(), s = sun(); s.addScaledVector(d, -s.dot(d)).normalize(); const side = s.clone().cross(d)
        return stand(0, d.clone().addScaledVector(s, -11 / 600).addScaledVector(side, 15 / 600), 3.4, side.negate().addScaledVector(s, 0.25), -0.22) },
      dusk: () => { // Low sun, over the tops of some trees
        const p = planet(0), tr = p.props.filter((x) => x.kind === 'tree').map((x) => x.pos.clone().normalize()).filter((d) => Math.abs(d.dot(sun().normalize())) < 0.2).sort((a, b) => p.ground(b) - p.ground(a))[0], s = sun(); s.addScaledVector(tr, -s.dot(tr)).normalize(); return stand(0, tr.clone().addScaledVector(s, -14 / 600), 1.7, s, 0.02) },
      dusk2: () => { const s = spots.dusk(), up = s.pos.clone().normalize(), t = v3(0, 0, -1).applyQuaternion(s.quat).negate(); return stand(0, up, 1.7, t.addScaledVector(up.clone().cross(t), 0.8), 0) },
      grove: () => { // Under the trees nearest to the camp
        const p = planet(0), at = camp.dir.clone().multiplyScalar(600), tr = p.props.filter((x) => x.kind === 'tree'), t = tr.map((x) => [x, tr.filter((y) => y.pos.distanceTo(x.pos) < 16).length * 6 - x.pos.distanceTo(at) * 0.12]).sort((a, b) => b[1] - a[1])[0][0].pos.clone().normalize(), f = toCamp.clone().addScaledVector(t, -toCamp.dot(t)).normalize(); return stand(0, t.clone().addScaledVector(f, -17 / 600), 1.7, f) },
      grove2: () => { // The same on the second planet
        const p = planet(1), at = p.site('pad').dir.clone().multiplyScalar(600), tr = p.props.filter((x) => x.kind === 'tree'), t = tr.map((x) => [x, tr.filter((y) => y.pos.distanceTo(x.pos) < 16).length * 6 - x.pos.distanceTo(at) * 0.12]).sort((a, b) => b[1] - a[1])[0][0].pos.clone().normalize(), f = v3(1, 0.3, 0.2).cross(t).normalize(); return stand(1, t.clone().addScaledVector(f, -13 / 600), 1.7, f, 0.05) },
      fern: () => { const p = planet(1), at = p.site('pad').dir.clone().multiplyScalar(600), d = p.props.filter((x) => x.kind === 'tree' && Math.floor(x.tint * 997) % 2 === 1).sort((x, y) => x.pos.distanceTo(at) - y.pos.distanceTo(at))[0].pos.clone().normalize(), f = v3(1, 0.3, 0.2).cross(d).normalize(); return stand(1, d.clone().addScaledVector(f, -11 / 600), 1.7, f, 0.16) },
      meadow: () => { // Low down in the thickest grass near the pad, with the sun to one side
        const pv = view.planets[0]; let best = null, top = -1; for (let i = 0; i < 260; i++) { const a = i * 2.4, r = 34 + (i % 65) * 1.6, d = pad.dir.clone().add(v3(Math.cos(a) * r / 600, 0, Math.sin(a) * r / 600)).normalize(), c = pv.planet.cell.length && [0, 1, 2, 3, 4, 5].map((f) => [f, pv.planet.cell(f, d)]).find((x) => x[1]), n = pv.bed(c[0], c[1][0], c[1][1]).filter((o) => o.kind < 4 && o.kind !== 1).length; if (n > top) { top = n; best = d } }
        const s = sun(); s.addScaledVector(best, -s.dot(best)).normalize().applyAxisAngle(best, 0.9); return stand(0, best.addScaledVector(s, -4 / 600), 1.5, s, -0.14) },
      road: () => { const r = planet(0).roads[1] ?? planet(0).roads[0], n = r.path.length >> 2; return stand(0, r.path[n], 1.7, r.path[n + 3].clone().sub(r.path[n]), -0.03) },
      mesa: () => { const m = near(0, 'mesa', pad.dir.clone().multiplyScalar(600)).pos.clone().normalize(), t = m.clone().sub(pad.dir); return stand(0, m.clone().addScaledVector(t.normalize(), -48 / 600), 1.7, t, 0.1) },
      wreck: () => { const m = near(0, 'hulk', pad.dir.clone().multiplyScalar(600)).pos.clone().normalize(), s = sun(); s.addScaledVector(m, -s.dot(m)).normalize(); return stand(0, m.clone().addScaledVector(s, 11 / 600), 1.7, s.negate(), -0.05) },
      bones: () => { const m = near(0, 'bones', pad.dir.clone().multiplyScalar(600)).pos.clone().normalize(), s = sun(); s.addScaledVector(m, -s.dot(m)).normalize(); return stand(0, m.clone().addScaledVector(s, 14 / 600), 1.7, s.negate(), 0) },
      valley: () => { // From a hilltop, down over low ground
        const p = planet(0); let best = null, top = -1e9; for (let i = 0; i < 1500; i++) { const d = v3(Math.sin(i * 12.9), Math.cos(i * 4.1), Math.sin(i * 7.7 + 1)).normalize(); if (d.dot(sun().normalize()) < 0.3) continue; const h = p.ground(d); for (let a = 0; a < 6; a++) { const t = v3(Math.cos(a), 0.3, Math.sin(a)); t.addScaledVector(d, -t.dot(d)).normalize(); let n = h * 1.5; for (const m of [40, 80, 120]) n -= p.ground(d.clone().addScaledVector(t, m / 600).normalize()) * 0.5; if (n > top) { top = n; best = [d, t] } } }
        return stand(0, best[0], 1.7, best[1], -0.12) },
      turn: () => ({ ...spots.yard(), spin: 0.09 }),
      face: () => { // Three grunts close by, the sun behind them and to one side.
        const d = pad.dir.clone().addScaledVector(toCamp, -0.32).normalize(), t = sun(); t.addScaledVector(d, -t.dot(d)).normalize().applyAxisAngle(d, 0.5); const s = stand(0, d, 1.65, t, -0.02), f = v3(0, 0, -1).applyQuaternion(s.quat), r = v3(1, 0, 0).applyQuaternion(s.quat)
        g.grunts[0].slice(0, 3).forEach((e, i) => { const a = d.clone().multiplyScalar(600).addScaledVector(f, 0.95).addScaledVector(r, (i - 1) * 0.62 - 0.1).normalize(); e.pos.copy(a).multiplyScalar(planet(0).ground(a)); e.up.copy(a); e.facing.copy(f).negate(); e.vel.set(0, 0, 0) }); return s },
      fire: () => { const f = view.planets[0].fires[0].clone(), d = f.clone().normalize(), t = sun(); t.addScaledVector(d, -t.dot(d)).normalize(); return stand(0, d.clone().addScaledVector(t, -4.2 / 600), 1.6, t, -0.12) },
      beams: () => { const s = spots.grove(), d = s.pos.clone().normalize(), t = sun(); t.addScaledVector(d, -t.dot(d)).normalize(); return stand(0, d, 1.7, t, 0.12) },
      p2: () => { const p = planet(1), tr = p.props.filter((x) => x.kind === 'tree'), t = tr.map((x) => [x, tr.filter((y) => y.pos.distanceTo(x.pos) < 25).length]).sort((a, b) => b[1] - a[1])[0][0].pos.clone().normalize(), f = v3(1, 0.2, 0.3).cross(t).normalize(); return stand(1, t.clone().addScaledVector(f, -42 / 600), 1.7, f, 0.05) }, lake: () => lake(0), lake2: () => lake(1),
      shore: () => { // A tree across the water.
        const p = planet(0), wet = (d) => p.ground(d) < p.def.radius + p.def.sea + 0.05; let best = null, score = 0
        for (const t of p.props.filter((x) => x.kind === 'tree')) { const d = t.pos.clone().normalize(); for (let a = 0; a < 6.3; a += 0.4) { const s = v3(1, 0.2, 0.3).cross(d).normalize().applyAxisAngle(d, a), at = d.clone().addScaledVector(s, 34 / 600).normalize(); if (p.ground(at) > p.ground(d) + 1) continue; let n = 0; for (let k = 4; k < 32; k += 2) n += wet(d.clone().addScaledVector(s, k / 600).normalize()) ? 1 : 0; if (n > score) { score = n; best = [at, s.negate()] } } }
        return stand(0, best[0], 1.9, best[1], -0.05)
      },
      ship: () => ({ fly: true, dash: 5, ...stand(0, camp.dir.clone().addScaledVector(toCamp, 1), 60, toCamp, -0.25) }),
      second: () => stand(1, planet(1).site('camp').dir.clone().addScaledVector(planet(1).site('pad').dir.clone().sub(planet(1).site('camp').dir), 0.35), 1.7, planet(1).site('camp').dir.clone().sub(planet(1).site('pad').dir)),
      // Leaving: climbing away from planet 2 at some height, then looking back down on it.
      ...Object.fromEntries([31, 133, 186, 255, 326, 526].flatMap((h) => [['up' + h, 0.75], ['back' + h, -0.9]].map(([n, tilt]) => [n, () => { const p = planet(1), up = sun().normalize().addScaledVector(v3(0.6, -0.4, 0.5), 1).normalize(), t = v3(1, 0.3, 0.2); return { fly: true, dash: 1, ...stand(1, up, h, t, tilt) } }]))),
      space: () => { const p = planet(0).center.clone().addScaledVector(v3(0.3, 0.5, 1).normalize(), 1900); return { body: 0, fly: true, pos: p, quat: look(p, v3(0, 200, 0), v3(0, 1, 0)) } },
    }
    const parked = { p: g.ship.pos.clone(), q: g.ship.quat.clone() }
    window.shoot = (name, turn = 0) => {
      const s = spots[name](), q = s.quat.clone(); g.body = s.body; g.aboard = !!s.fly
      if (turn) q.multiply(new Q().setFromAxisAngle(v3(0, 1, 0), turn))
      g.ship.state = s.fly ? 'flying' : 'parked'; g.ship.speed = s.fly ? 120 : 0
      const ship = s.fly ? v3(0, -3.4, -13).applyQuaternion(q).add(s.pos) : parked.p, draw = (n, dt = 1 / 60) => { for (let i = n - 1; i >= 0; i--) view.draw(s.pos.clone().add(v3(0, 0, (s.dash ?? 0) * i).applyQuaternion(q)), q.clone().multiply(new Q().setFromAxisAngle(v3(0, 1, 0), (s.spin ?? 0) * i)), { ship, shipQ: s.fly ? q : parked.q, grunt: (e) => e.pos, bullet: () => v3() }, dt, 0) }
      return { s, q, draw }
    }
    window.spotNames = Object.keys(spots)
  }, fx)
  if (label === 'cost') { // What each effect adds: draw with everything on, then without it.
    console.log(await page.evaluate(() => {
      const { view } = writeOff, gl = view.renderer.getContext(), px = new Uint8Array(4), out = {}
      const time = (n) => { const { draw } = shoot(n), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); draw(2); done(); let best = 1e9; for (let i = 0; i < 4; i++) { const t = performance.now(); draw(1); done(); best = Math.min(best, performance.now() - t) } return Math.round(best) }
      for (const l of [1, 2, 3]) { view.quality(l); out['level ' + l] = ['start', 'shore'].map(time) }
      const all = out['level 3']
      for (const k of Object.keys(view.fx)) { view.quality(3, { [k]: 0 }); out[k] = ['start', 'shore'].map((n, i) => all[i] - time(n)) }
      return out
    }))
    process.exit()
  }
  if (label === 'film') { // What moves: 30 frames from one spot, a fifteenth of a second apart, with a shot into the ground halfway.
    const shots = await page.evaluate((n) => { const { view } = writeOff, v = writeOff.v3, { s, q, draw } = shoot(n), out = []; draw(18, 0.25); for (let i = 0; i < 30; i++) { if (i === 12) view.burst(v(0.9, -0.5, -3).applyQuaternion(q).add(s.pos), 0xffc070, 16, 6, 0.05, 3); draw(2, 1 / 30); out.push(document.getElementById('view').toDataURL('image/jpeg', 0.9)) } return out }, only)
    shots.forEach((x, i) => writeFileSync(`shots/visuals/film-${String(i).padStart(2, '0')}.jpg`, Buffer.from(x.split(',')[1], 'base64'))); console.log(errors.length ? errors : 'no errors'); process.exit()
  }
  const names = only ? only.split(',') : await page.evaluate(() => spotNames), cost = {}
  for (const n of names) {
    cost[n] = await page.evaluate((n) => {
      const gl = writeOff.view.renderer.getContext(), px = new Uint8Array(4), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
      const { draw } = shoot(n); draw(6); done()
      const t = performance.now(); draw(5, 1 / 60); done(); return Math.round((performance.now() - t) / 5)
    }, n)
    // Draw and grab in the same task, or the canvas is already empty again.
    const png = await page.evaluate((n) => { const { view } = writeOff, { s, q, draw } = shoot(n); const long = ['second', 'start', 'fire', 'sun', 'yard'].includes(n); draw(long ? 26 : 4, long ? 0.2 : 0.1); if (n === 'fire') { const v = writeOff.v3; draw(24, 0.016); view.burst(v(0.9, 0.1, -3).applyQuaternion(q).add(s.pos), 0xffc070, 16, 6, 0.05, 3); draw(5, 0.016) } if (n === 'camp') { const e = writeOff.game.grunts[0].find((e) => e.pos.distanceTo(s.pos) < 8), v = writeOff.v3; if (e) { writeOff.view.react({ type: 'hit', dir: v(0, 0, -1).applyQuaternion(q), at: e.chest().add(writeOff.game.center), damage: 9, crit: false, kill: true, id: 0 }) } writeOff.view.react({ type: 'shot', from: s.pos, to: v(0, 0, -9).applyQuaternion(q).add(s.pos), solid: true }) } draw(4); return document.getElementById('view').toDataURL('image/jpeg', 0.9) }, n)
    writeFileSync(`shots/visuals/${label}-${n}.jpg`, Buffer.from(png.split(',')[1], 'base64'))
  }
  console.log(label, 'ms per frame', JSON.stringify(cost), errors.length ? errors.slice(0, 4) : 'no errors')
  if (errors.length) process.exitCode = 1
} finally { await browser.close(); server.close() }
