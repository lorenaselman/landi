import { readFileSync } from 'node:fs'
import { Hono } from 'hono'
import type { DB } from './db'
import { getVariant, ImageNotFound, OriginUnavailable } from './images'
import { adminRoutes } from './admin'
import { shopRoutes } from './shop'
import { getCreator, getProduct, listArtists, listCategories, listCreators, listProducts, search } from './queries'

export function createApp(db: DB, storage?: string) {
  const app = new Hono()

  app.get('/api/health', async (c) => {
    const { rows } = await db.query<{ status: string; n: number }>('select status, count(*)::int n from product_images group by status')
    const images = Object.fromEntries(rows.map((r) => [r.status, r.n]))
    const products = (await db.query<{ n: number }>('select count(*)::int n from products')).rows[0].n
    return c.json({ ok: true, products, images })
  })

  // Public catalog. Short cache so a fresh import shows up within a minute.
  const catalogCache = { 'cache-control': 'public, max-age=60' }
  app.get('/api/products', async (c) =>
    c.json(await listProducts(db, { category: c.req.query('categoria'), artist: c.req.query('artista') }), 200, catalogCache),
  )
  app.get('/api/products/:id', async (c) => {
    const product = await getProduct(db, c.req.param('id'))
    return product ? c.json(product, 200, catalogCache) : c.json({ error: 'No encontramos esa pieza.' }, 404)
  })
  app.get('/api/artists', async (c) => c.json(await listArtists(db), 200, catalogCache))
  app.get('/api/creators', async (c) => c.json(await listCreators(db), 200, catalogCache))
  app.get('/api/creators/:slug', async (c) => {
    const creator = await getCreator(db, c.req.param('slug'))
    return creator ? c.json(creator, 200, catalogCache) : c.json({ error: 'No encontramos ese perfil.' }, 404)
  })
  app.get('/api/categories', async (c) => c.json(await listCategories(db), 200, catalogCache))
  app.get('/api/search', async (c) => {
    const q = (c.req.query('q') ?? '').slice(0, 80)
    const limit = Math.min(20, Math.max(1, Number(c.req.query('limit')) || 6))
    return c.json(await search(db, q, limit), 200, catalogCache)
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

  app.route('/api', shopRoutes(db))

  // Admin panel API: never cached.
  app.use('/api/admin/*', async (c, next) => {
    await next()
    c.header('cache-control', 'no-store')
  })
  app.route('/api/admin', adminRoutes(db, storage))

  return app
}
