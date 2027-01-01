import { readFileSync, writeFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { bundle } from './tools/voices/bundle.mjs'
import { viteSingleFile } from 'vite-plugin-singlefile'
/** The icons go into the page itself too. */
const data = (f: string, type: string) => `data:${type};base64,${readFileSync(f).toString('base64')}`
const icons = { name: 'icons', transformIndexHtml: { order: 'pre' as const, handler: (h: string) => h.replace('%ICON%', data('src/ui/brand/icon.svg', 'image/svg+xml')).replace('%TOUCH%', data('brand/icon-180.png', 'image/png')) } }
bundle()
/** `x.bin?held` is a function that gives the file, so the text can be let go of after it is read. */
const held = { name: 'held', enforce: 'pre' as const, load(id: string) { if (id.endsWith('.bin?held')) return `export default () => ${JSON.stringify(data(id.slice(0, -5), 'application/octet-stream'))}` } }
/**
 * A browser keeps the text of a script for as long as the page is open, and keeps long texts in it a second time. So the big files go into
 * the page beside the script, and are taken off it when they are read. One letter outside plain ASCII makes the text take twice the room, so those are spelled out.
 */
const lean = { name: 'lean', apply: 'build' as const, enforce: 'post' as const, closeBundle() {
  const f = 'dist/index.html', html = readFileSync(f, 'utf8'), from = html.indexOf('<script type="module"'), to = html.lastIndexOf('</script>'), files: string[] = []
  if (from < 0) throw new Error('lean: no script in the page')
  const code = html.slice(from, to).replace(/(["'`])((?:data:application\/octet-stream;base64,|AGFzbQ)[A-Za-z0-9+/=]{100000,})\1/g, (_, _q, text: string) => { files.push(text); return `__take("file${files.length}")` }).replace(/[^\x00-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
  if (files.length !== 2) throw new Error(`lean: expected the shapes and the physics, found ${files.length}`)
  const beside = files.map((t, i) => `<script type="text/plain" id="file${i + 1}">${t}</script>\n`).join('') + '<script>window.__take = (id) => { const e = document.getElementById(id), t = e.textContent; e.remove(); return t }</script>\n'
  writeFileSync(f, html.slice(0, from) + beside + code + html.slice(to))
} }
// One self-contained HTML file: it runs from a link with nothing else to load.
export default defineConfig({ base: './', assetsInclude: ['**/*.bin'], plugins: [icons, held, viteSingleFile(), lean], build: { minify: !process.env.PLAIN, target: 'es2022', chunkSizeWarningLimit: 9000, assetsInlineLimit: 1e8 } })
