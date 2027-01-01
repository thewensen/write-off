import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { bundle } from './tools/voices/bundle.mjs'
import { viteSingleFile } from 'vite-plugin-singlefile'
/** The icons go into the page itself too. */
const data = (f: string, type: string) => `data:${type};base64,${readFileSync(f).toString('base64')}`
const icons = { name: 'icons', transformIndexHtml: { order: 'pre' as const, handler: (h: string) => h.replace('%ICON%', data('src/ui/brand/icon.svg', 'image/svg+xml')).replace('%TOUCH%', data('brand/icon-180.png', 'image/png')) } }
bundle()
// One self-contained HTML file: it runs from a link with nothing else to load.
export default defineConfig({ base: './', assetsInclude: ['**/*.bin'], plugins: [icons, viteSingleFile()], build: { target: 'es2022', chunkSizeWarningLimit: 9000, assetsInlineLimit: 1e8 } })
