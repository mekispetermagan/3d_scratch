import { readFileSync, readdirSync } from 'node:fs'
import { defineConfig } from 'vite'

// Scratch resolves icons by filename relative to a single media directory.
// Keep those URLs local in both Vite and the static build.
const media = 'node_modules/scratch-blocks/media/'
const files = readdirSync(media).filter(name => /\.(svg|png|gif|cur)$/.test(name))
export default defineConfig({
  plugins: [{
    name: 'scratch-icons',
    generateBundle() {
      for (const name of files) {
        this.emitFile({ type: 'asset', fileName: 'blocks/' + name, source: readFileSync(media + name) })
      }
      this.emitFile({ type: 'asset', fileName: 'blocks/LICENSE', source: readFileSync(media + '../LICENSE') })
    },
  }],
})
