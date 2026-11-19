import { readFileSync } from 'node:fs'
import { Hono } from 'hono'
import type { DB } from './db'
import { getVariant, ImageNotFound, OriginUnavailable } from './images'

export function createApp(db: DB, storage?: string) {
  const app = new Hono()

  app.get('/api/health', async (c) => {
    const { rows } = await db.query<{ status: string; n: number }>('select status, count(*)::int n from product_images group by status')
    const images = Object.fromEntries(rows.map((r) => [r.status, r.n]))
    const products = (await db.query<{ n: number }>('select count(*)::int n from products')).rows[0].n
    return c.json({ ok: true, products, images })
  })

  // GET /api/images/:id?w=640 → resized WebP, cached forever by browsers and CDNs.
  app.get('/api/images/:id{[0-9a-f]{16}}', async (c) => {
    try {
      const { file } = await getVariant(db, c.req.param('id'), Number(c.req.query('w')), storage)
      return c.body(readFileSync(file), 200, {
        'content-type': 'image/webp',
        'cache-control': 'public, max-age=31536000, immutable',
      })
    } catch (err) {
      if (err instanceof ImageNotFound) return c.json({ error: 'No existe esa imagen.' }, 404)
      if (err instanceof OriginUnavailable) return c.json({ error: 'No pudimos descargar la foto original. Probá de nuevo en un momento.' }, 502)
      throw err
    }
  })

  return app
}
