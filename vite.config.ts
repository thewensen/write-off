import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
// One self-contained HTML file: it runs from a link with nothing else to load.
export default defineConfig({ base: './', assetsInclude: ['**/*.bin'], plugins: [viteSingleFile()], build: { target: 'es2022', chunkSizeWarningLimit: 9000 } })
