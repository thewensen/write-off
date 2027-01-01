import { expect, test } from 'vitest'
import { carved, fingerprint } from '../src/art/carve'
import { Kit, whole } from '../src/art/kit'
import { everything } from '../tools/sculpt'

test('every clay shape was carved beforehand from the recipe as it is now (npm run sculpt)', () => {
  const stale: string[] = []; let n = 0
  Kit.carver = (key, c) => { n++; if (Math.abs((fingerprint(key) ?? 1e9) - c.mark) > 1e-3) stale.push(key); return carved(key, true) ?? whole(c.skin()) }
  try { everything() } finally { Kit.carver = null }
  expect(n).toBeGreaterThan(100); expect(stale).toEqual([])
})
