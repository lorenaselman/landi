import { Hono } from 'hono'
import { config } from './config'
import type { DB } from './db'
import { login, loginBlocked, logout, requireAdmin, type Admin } from './auth'
import { ensureOriginal, getVariant } from './images'

export const INSPIRATION_MAX = 1200

/** Accepts '@user', 'user', or any instagram.com profile URL; returns the bare username or an error. */
export function normalizeInstagram(input: string): { value: string } | { error: string } {
  let v = input.trim()
  if (!v) return { value: '' }
  const url = v.match(/instagram\.com\/([^/?#\s]+)/i)
  if (url) v = url[1]
  v = v.replace(/^@/, '').toLowerCase()
  if (!/^[a-z0-9._]{1,30}$/.test(v) || v.startsWith('.') || v.endsWith('.') || v.includes('..')) {
    return { error: 'Ese usuario de Instagram no es válido. Usá solo letras, números, puntos y guiones bajos (máx. 30).' }
  }
  return { value: v }
}

export function adminRoutes(db: DB, storage?: string) {
  const app = new Hono<{ Variables: { admin: Admin } }>()

  app.post('/login', async (c) => {
    const body = await c.req.json<{ email?: string; password?: string }>().catch(() => ({}) as { email?: string; password?: string })
    const email = (body.email ?? '').trim().toLowerCase()
    if (!email || !body.password) return c.json({ error: 'Escribí tu email y tu contraseña.' }, 400)
    if (loginBlocked(`${email}|${c.req.header('x-forwarded-for') ?? 'local'}`)) {
      return c.json({ error: 'Demasiados intentos. Esperá 15 minutos y probá de nuevo.' }, 429)
    }
    const admin = await login(db, c, email, body.password)
    return admin ? c.json(admin) : c.json({ error: 'El email o la contraseña no coinciden.' }, 401)
  })

  app.use('/*', async (c, next) => (c.req.path.endsWith('/login') ? next() : requireAdmin(db)(c, next)))

  app.post('/logout', async (c) => {
    await logout(db, c)
    return c.json({ ok: true })
  })

  app.get('/me', (c) => c.json(c.get('admin')))

  app.get('/overview', async (c) => {
    const { rows } = await db.query<{ products: number; missing_inspiration: number; artists: number; missing_instagram: number; images_failed: number }>(
      `select (select count(*)::int from products) products,
              (select count(*)::int from products where inspiration = '') missing_inspiration,
              (select count(distinct artist_slug)::int from products) artists,
              (select count(*)::int from artists a where instagram = '' and exists (select 1 from products p where p.artist_slug = a.slug)) missing_instagram,
              (select count(*)::int from product_images where status = 'failed') images_failed`,
    )
    return c.json(rows[0])
  })

  app.get('/products', async (c) => {
    const pending = c.req.query('pendientes') === '1'
    const { rows } = await db.query(
      `select p.id, p.name, p.inspiration, a.name artist, p.updated_at,
              (select json_build_object('id', i.id, 'color', i.dominant_color, 'blur', i.blur_data_url)
                 from product_images i where i.product_id = p.id order by i.position limit 1) cover
       from products p join artists a on a.slug = p.artist_slug
       where not $1 or p.inspiration = ''
       order by a.name, p.position`,
      [pending],
    )
    return c.json(rows)
  })

  app.patch('/products/:id', async (c) => {
    const body = await c.req.json<{ inspiration?: unknown }>().catch(() => ({}) as { inspiration?: unknown })
    if (typeof body.inspiration !== 'string') return c.json({ error: 'Falta el texto de inspiración.' }, 400)
    const text = body.inspiration.trim()
    if (text.length > INSPIRATION_MAX) return c.json({ error: `El texto es muy largo: máximo ${INSPIRATION_MAX} caracteres.` }, 400)
    const id = c.req.param('id')
    const result = await db.transaction(async (tx) => {
      const old = (await tx.query<{ inspiration: string }>('select inspiration from products where id = $1 for update', [id])).rows[0]
      if (!old) return null
      if (old.inspiration !== text) {
        await tx.query('update products set inspiration = $2, updated_at = now() where id = $1', [id, text])
        await tx.query(
          `insert into content_changes (entity, entity_id, field, old_value, new_value, user_id) values ('product', $1, 'inspiration', $2, $3, $4)`,
          [id, old.inspiration, text, c.get('admin').id],
        )
      }
      return { id, inspiration: text }
    })
    return result ? c.json(result) : c.json({ error: 'No encontramos esa pieza.' }, 404)
  })

  app.get('/artists', async (c) => {
    const { rows } = await db.query(
      `select a.slug, a.name, a.instagram, a.image_url image, count(p.id)::int pieces,
              count(p.id) filter (where p.inspiration = '')::int missing_inspiration
       from artists a join products p on p.artist_slug = a.slug
       group by a.slug order by a.name`,
    )
    return c.json(rows)
  })

  app.patch('/artists/:slug', async (c) => {
    const body = await c.req.json<{ instagram?: unknown }>().catch(() => ({}) as { instagram?: unknown })
    if (typeof body.instagram !== 'string') return c.json({ error: 'Falta el usuario de Instagram.' }, 400)
    const parsed = normalizeInstagram(body.instagram)
    if ('error' in parsed) return c.json({ error: parsed.error }, 400)
    const slug = c.req.param('slug')
    const result = await db.transaction(async (tx) => {
      const old = (await tx.query<{ instagram: string }>('select instagram from artists where slug = $1 for update', [slug])).rows[0]
      if (!old) return null
      if (old.instagram !== parsed.value) {
        await tx.query('update artists set instagram = $2, updated_at = now() where slug = $1', [slug, parsed.value])
        await tx.query(
          `insert into content_changes (entity, entity_id, field, old_value, new_value, user_id) values ('artist', $1, 'instagram', $2, $3, $4)`,
          [slug, old.instagram, parsed.value, c.get('admin').id],
        )
      }
      return { slug, instagram: parsed.value }
    })
    return result ? c.json(result) : c.json({ error: 'No encontramos esa artista.' }, 404)
  })

  app.get('/images', async (c) => {
    const { rows } = await db.query(
      `select i.id, i.product_id, p.name product, i.position, i.status, i.last_error, i.source_url
       from product_images i join products p on p.id = i.product_id
       where i.status <> 'ready' order by p.name, i.position`,
    )
    return c.json(rows)
  })

  app.post('/images/:id/retry', async (c) => {
    const id = c.req.param('id')
    try {
      await ensureOriginal(db, id, storage)
      for (const w of config.widths) await getVariant(db, id, w, storage)
      return c.json({ id, status: 'ready' })
    } catch (err) {
      return c.json({ id, status: 'failed', error: err instanceof Error ? err.message : String(err) }, 502)
    }
  })

  app.get('/history', async (c) => {
    const { rows } = await db.query(
      `select ch.id, ch.entity, ch.entity_id, ch.field, ch.old_value, ch.new_value, ch.changed_at,
              coalesce(u.name, 'Cuenta eliminada') editor,
              coalesce(p.name, a.name, ch.entity_id) label
       from content_changes ch
       left join admin_users u on u.id = ch.user_id
       left join products p on ch.entity = 'product' and p.id = ch.entity_id
       left join artists a on ch.entity = 'artist' and a.slug = ch.entity_id
       order by ch.changed_at desc, ch.id desc limit 100`,
    )
    return c.json(rows)
  })

  return app
}
