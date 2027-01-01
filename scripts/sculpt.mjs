// Carves the clay shapes beforehand, so the game doesn't have to: src/assets/sculpt.bin
import { writeFileSync } from 'node:fs'
import { createServer } from 'vite'
const s = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const t = Date.now(), { sculpt } = await s.ssrLoadModule('/tools/sculpt.ts'), out = sculpt(process.argv.includes('-v') ? console.log : undefined)
writeFileSync('src/assets/sculpt.bin', out); console.log(`${(out.length / 1024).toFixed(0)} KB in ${((Date.now() - t) / 1000).toFixed(1)} s`); await s.close()
