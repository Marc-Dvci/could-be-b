import { createReadStream, existsSync } from 'node:fs'
import { join, normalize } from 'node:path'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const FULL = join(import.meta.dirname, '.cache', 'pack')

/** `npm run dev:full` serves the pack built on this machine instead of the excerpt that ships with the app. */
const fullPack = (): Plugin => ({
  name: 'full-pack',
  configureServer(server) {
    server.middlewares.use('/data', (req, res, next) => {
      const file = join(FULL, normalize(decodeURIComponent((req.url ?? '/').split('?')[0]!)))
      if (!file.startsWith(FULL) || !existsSync(file) || !file.endsWith('.json')) return next()
      res.setHeader('Content-Type', 'application/json')
      createReadStream(file).pipe(res)
    })
  },
})

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ...(mode === 'full' ? [fullPack()] : [])],
  test: {
    include: ['tests/unit/**/*.test.ts'],
    testTimeout: 10000,
    coverage: { include: ['src/core/**/*.ts'], exclude: ['src/core/types.ts'], thresholds: { lines: 90, branches: 85 } },
  },
}))
