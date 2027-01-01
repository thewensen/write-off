/// <reference types="vite/client" />
import { expect, test } from 'vitest'
import { BARKS } from '../src/data/barks'
import { lineId } from '../src/data/voices'
import voices from '../src/data/voices.json'

const files = import.meta.glob('../src/data/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const all = Object.values(files).join('\n')
const spoken = [...all.matchAll(/L\('(\w+)', '((?:[^'\\]|\\.)+)'/g)].map((m) => ({ who: m[1], text: m[2] })).concat(BARKS)

test('at least 150 lines react to what you do, from all four of them, and nobody repeats themselves', () => {
  expect(BARKS.length).toBeGreaterThanOrEqual(150); expect(new Set(BARKS.map((b) => b.text)).size).toBe(BARKS.length)
  for (const w of ['fp', 'od', 'dez', 'pell']) expect(BARKS.filter((b) => b.who === w).length).toBeGreaterThan(9)
})
test('every line is short enough to read in a fight, and nobody uses slang', () => {
  expect(spoken.length).toBeGreaterThan(300)
  expect(spoken.filter((l) => l.text.split(/\s+/).length >= 20).map((l) => l.text)).toEqual([])
  for (const l of spoken) { expect(l.text, l.text).not.toMatch(/\b(gonna|wanna|lol|bro|dude|epic|noob|yeet|literally|vibes?)\b|—|→/i) }
})
test('everybody aboard has something new after every mission', () => {
  for (const after of ['total-loss', 'no-paperwork', 'dinner-for-six', 'act-of-god']) for (const who of ['fp', 'od', 'dez']) if (who !== 'dez' || after !== 'total-loss') expect(BARKS.some((b) => b.who === who && b.when?.after === after), who + after).toBe(true)
})
/** Everything that points at the end of act three has to be there to see, to hear and to do. */
const CLUES: Record<string, { seen: string; heard: string; played: string }> = {
  'you were made to fit': { seen: 'There is a letter J sewn inside the collar', heard: 'I cut it for somebody', played: 'Put on the jacket' },
  'six places': { seen: 'Six people. The Engine has printed five faces', heard: 'I set six places at supper', played: 'Sit down at the table' },
  'the tune': { seen: 'She hummed when she ate', heard: 'The same tune. Four notes up, two down', played: 'You were humming just now' },
  'the kitchen': { seen: 'A blue kitchen. Six chairs', heard: 'You have told me about this room', played: 'You know where the cups are' },
  'burnt toast': { seen: 'It is burning the toast', heard: 'Nobody takes it burnt', played: 'You take your toast burnt' },
  'somebody asked for you': { seen: 'There is a receipt instead', heard: 'You were requested', played: 'your number on it' },
}
test('every clue can be seen, heard and played', () => { for (const [k, c] of Object.entries(CLUES)) for (const [how, text] of Object.entries(c)) expect(all.includes(text), `${k}: ${how}`).toBe(true) })
test('every recording is there, and lines without one are only few', () => {
  const there = new Set(Object.keys(import.meta.glob('../tools/voices/lines/*.mp3')).map((f) => f.match(/(\w+)\.mp3$/)![1]))
  expect([...there].sort()).toEqual(Object.keys(voices.lines).sort())
  const mute = spoken.filter((l) => !(lineId(l.who, l.text) in voices.lines)).map((l) => l.text)
  if (mute.length) console.warn('No recording yet, see tools/voices/README.md:', mute)
  expect(mute.length).toBeLessThan(spoken.length * 0.1)
})
