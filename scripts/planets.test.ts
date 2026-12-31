// Plays many dealt contracts from start to finish. Run: SEED0=0 COUNT=50 npx vitest run --dir scripts planets
import { beforeAll, expect, test } from 'vitest'
import { playOut } from '../tests/deal.test'
import { initPhysics } from '../src/world/physics'
beforeAll(() => initPhysics())
test('many planets', () => {
  const from = +(process.env.SEED0 ?? 0), n = +(process.env.COUNT ?? 20); let bad = 0
  for (let i = from; i < from + n; i++) { const r = playOut('p' + i, 600); if (!r.ok) bad++; console.log(`RES ${r.ok ? 'ok ' : 'BAD'} p${i} ${r.h.rule} ${r.h.job} ${r.h.side} ${r.time.toFixed(0)}s downs ${r.downs} longest ${r.longest.toFixed(0)}` + (r.ok ? '' : ' at ' + r.log.at(-1))) }
  expect(bad).toBe(0)
}, 3e6)
