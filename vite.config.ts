import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import deployment from './vercel.json'

const headers = Object.fromEntries(deployment.headers[0].headers.map(({key, value}) => [key, value]))

function offline(): Plugin {
  return {
    name: 'studio-offline',
    apply: 'build',
    transformIndexHtml() {
      return [
        { tag: 'link', attrs: { rel: 'manifest', href: '/app.webmanifest' } },
        { tag: 'link', attrs: { rel: 'icon', type: 'image/svg+xml', href: '/studio.svg' } },
      ]
    },
    writeBundle({ dir }) {
      if (!dir) throw new Error('Missing output directory')
      // Include public examples, guide photos, lazy chunks, fonts and model files.
      const files = readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter(file => file.isFile() && file.name !== 'sw.js')
        .map(file => {
          const path = join(file.parentPath, file.name)
          const name = relative(dir, path).split(sep).map(encodeURIComponent).join('/')
          const hash = createHash('sha256').update(readFileSync(path)).digest('base64')
          return [name === 'index.html' ? '/' : '/' + name, 'sha256-' + hash]
        }).sort()
      const manifest = JSON.stringify(files)
      const version = createHash('sha256').update(manifest).digest('hex')
      const worker = readFileSync('service-worker.js', 'utf8')
      writeFileSync(join(dir, 'sw.js'), worker.replace('__BUILD__', version).replace('__FILES__', manifest))
    },
  }
}

export default defineConfig({
  plugins: [react(), offline()],
  build: { assetsInlineLimit: 0 },
  preview: { headers },
})
