// Joins the recordings into packs of about 300 KB, in story order, so that the lines of a scene arrive together. vite.config.ts runs this before every build.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
const SIZE = 300_000, HERE = new URL('.', import.meta.url), OUT = new URL('../../public/voices/', HERE), INDEX = new URL('../../src/data/voices.json', HERE)
export function bundle() {
  const seconds = JSON.parse(readFileSync(new URL('seconds.json', HERE))), ids = JSON.parse(readFileSync(new URL('lines.json', HERE))).map((l) => l.id).filter((id) => id in seconds)
  const packs = [], lines = {}; let now = [], size = 0
  const close = () => { if (!size) return; const b = Buffer.concat(now), name = `${String(packs.length).padStart(2, '0')}-${createHash('sha1').update(b).digest('hex').slice(0, 6)}`; packs.push([name, b]); now = []; size = 0 }
  for (const id of ids) { const b = readFileSync(new URL(`lines/${id}.mp3`, HERE)); if (size + b.length > SIZE) close(); lines[id] = [packs.length, size, b.length, seconds[id]]; now.push(b); size += b.length }
  close(); mkdirSync(OUT, { recursive: true })
  for (const f of readdirSync(OUT)) if (!packs.some(([n]) => f === n + '.mp3')) rmSync(new URL(f, OUT))
  for (const [n, b] of packs) if (!existsSync(new URL(n + '.mp3', OUT))) writeFileSync(new URL(n + '.mp3', OUT), b)
  const json = JSON.stringify({ packs: packs.map(([n]) => n), lines }) + '\n'
  if (!existsSync(INDEX) || readFileSync(INDEX, 'utf8') !== json) writeFileSync(INDEX, json)
}
