// Lists everything anybody says out loud in tools/voices/lines.json, for tools/voices/record.py to record.
// Usage: npx vitest run --dir scripts lines
/// <reference types="vite/client" />
import { writeFileSync } from 'node:fs'
import { test } from 'vitest'
import { BARKS } from '../src/data/barks'
import { CLAIMS, JOBS, WANTED } from '../src/data/deal'
import { RULES } from '../src/data/rules'
import { TOUCH_WORDS, WORDS } from '../src/data/words'
import { lineId } from '../src/data/voices'

const files = import.meta.glob(['../src/data/**/*.ts', '../src/sim/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const all = Object.values(files).join('\n')
/** Who is on each tape, when it is not the usual woman. */
const MEN = ['piano', 'boat', 'stars', 'train', 'snow'], WOMEN = ['Marguerite Two-Doors', 'Aunt Claws']

test('lines', () => {
  const out = new Map<string, { id: string; who: string; voice: string; text: string }>()
  const add = (who: string, text: string, voice = who) => { const id = lineId(who, text); if (/\w/.test(text)) out.set(id, out.get(id) ?? { id, who, voice, text }) }
  for (const c of CLAIMS) { for (const t of c.tape) add('tape', t, MEN.includes(c.id) ? 'tape-man' : 'tape'); add('fp', c.remark); add('fp', `Nobody is left to object. I have packed ${c.souvenir}. For the shelf.`) }
  for (const m of all.matchAll(/L\('(\w+)', '((?:[^'\\]|\\.)+)'/g)) add(m[1], m[2])
  // One of two lines, as in L('fp', trap ? 'this' : 'that')
  for (const m of all.matchAll(/L\('(\w+)', \w+ \? '([^']+)' : '([^']+)'/g)) { add(m[1], m[2]); add(m[1], m[3], m[1] === 'tape' ? 'tape-man' : m[1]) }
  for (const b of BARKS) add(b.who, b.text)
  for (const j of Object.values(JOBS)) add('fp', j.ask)
  for (const r of Object.values(RULES)) for (const k of ['law', 'seen', 'used', 'twist', 'test'] as const) add('fp', r[k])
  for (const w of WANTED) {
    const v = WOMEN.includes(w.name) ? 'gang-woman' : 'gang'
    add('fp', `The person we want is called ${w.name}.`); add('fp', w.about); add('gang', w.last, v); add('gang', `I am ${w.name}. You will have read about me. I hope they spelled it properly.`, v)
  }
  for (const m of all.matchAll(/\[-?\d+, -?\d+, '([^']{20,})'\]/g)) add('fp', m[1])
  for (const w of [WORDS, TOUCH_WORDS]) { add('fp', `${w.howGrab} The one with the red light is aiming at you. Do not stand still.`); add('fp', `${w.howSwap} I have noted that you now own two things.`); add('fp', w.howDrop) }
  for (let i = 0; i < 7; i++) add('fp', `You took ${i} of 6. The rest is now a rounding error.`)
  add('fp', 'They have what they came for. I told them that was everything. It was nearly true.')
  const list = [...out.values()], count: Record<string, number> = {}
  for (const l of list) count[l.voice] = (count[l.voice] ?? 0) + 1
  writeFileSync('tools/voices/lines.json', '[\n' + list.map((l) => JSON.stringify(l)).join(',\n') + '\n]\n')
  console.log(list.length, 'lines', list.reduce((n, l) => n + l.text.length, 0), 'letters', count)
  const odd = [...all.matchAll(/L\('\w+', (?!')[^)]{0,90}/g)].map((m) => m[0]); console.log(odd.join('\n'))
})
