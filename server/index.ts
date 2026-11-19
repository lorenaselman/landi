import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { createApp } from './app'
import { config } from './config'
import { openDb } from './db'

const db = await openDb()
const app = createApp(db)

// Production: also serve the built site (pnpm build), with SPA fallback.
const dist = join(config.root, 'dist')
if (existsSync(dist)) {
  app.use('/*', serveStatic({ root: './dist' }))
  app.get('*', (c) => c.html(readFileSync(join(dist, 'index.html'), 'utf8')))
}

serve({ fetch: app.fetch, port: config.port }, ({ port }) => console.log(`API en http://localhost:${port}`))
