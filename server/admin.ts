import { randomBytes } from 'node:crypto'
import { Hono, type Context } from 'hono'
import { config } from './config'
import type { DB } from './db'
import { createAdmin, login, loginBlocked, logout, requireAdmin, requireTeam, sha256, startSession, validatePassword, type Admin } from './auth'
import { ensureOriginal, getVariant } from './images'
import { setStatus, type OrderStatus } from './orders'

export const INSPIRATION_MAX = 1200
export const BIO_MAX = 2000
export const BRAND_MAX = 60
export const TECHNIQUES_MAX = 300

/** What an artist (or the team) can edit on a profile. Overrides win over the imported values. */
type ProfileColumn = 'instagram' | 'bio_override' | 'brand_override' | 'techniques_override'
const PROFILE_FIELDS: { key: string; column: ProfileColumn; label: string; max: number }[] = [
  { key: 'instagram', column: 'instagram', label: 'El usuario de Instagram', max: 30 },
  { key: 'bio', column: 'bio_override', label: 'La biografía', max: BIO_MAX },
  { key: 'brand', column: 'brand_override', label: 'El nombre de la marca', max: BRAND_MAX },
  { key: 'techniques', column: 'techniques_override', label: 'El texto de técnicas', max: TECHNIQUES_MAX },
]
const INVITE_DAYS = 7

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

type Env = { Variables: { admin: Admin } }

/** Artists only see their own store; the team sees everything. */
const scope = (c: Context<Env>) => {
  const me = c.get('admin')
  return me.role === 'artist' ? me.artistSlug : null
}

async function logChange(db: Pick<DB, 'query'>, entity: 'product' | 'artist', id: string, field: string, oldValue: string, newValue: string, userId: number) {
  await db.query(
    `insert into content_changes (entity, entity_id, field, old_value, new_value, user_id) values ($1, $2, $3, $4, $5, $6)`,
    [entity, id, field, oldValue, newValue, userId],
  )
}

export function adminRoutes(db: DB, storage?: string) {
  const app = new Hono<Env>()

  /* ── Public: login and invitations ─────────────────────────── */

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

  const findInvitation = async (token: string) =>
    (
      await db.query<{ token_hash: string; artist_slug: string; artist_name: string; used_at: Date | null; expired: boolean }>(
        `select i.token_hash, i.artist_slug, a.name artist_name, i.used_at, i.expires_at < now() expired
         from artist_invitations i join artists a on a.slug = i.artist_slug where i.token_hash = $1`,
        [sha256(token)],
      )
    ).rows[0]
  const invitationProblem = (inv: Awaited<ReturnType<typeof findInvitation>>) =>
    !inv
      ? 'Este enlace no es válido. Pedile uno nuevo al equipo de Landi.'
      : inv.used_at
        ? 'Este enlace ya se usó. Si ya creaste tu cuenta, iniciá sesión; si no, pedí un enlace nuevo.'
        : inv.expired
          ? 'Este enlace venció. Pedile uno nuevo al equipo de Landi.'
          : null

  app.get('/invitations/:token', async (c) => {
    const inv = await findInvitation(c.req.param('token'))
    const problem = invitationProblem(inv)
    return problem ? c.json({ error: problem }, 410) : c.json({ artist: inv!.artist_name })
  })

  app.post('/invitations/:token/accept', async (c) => {
    const body = await c.req.json<{ email?: string; name?: string; password?: string }>().catch(() => ({}) as { email?: string; name?: string; password?: string })
    const inv = await findInvitation(c.req.param('token'))
    const problem = invitationProblem(inv)
    if (problem) return c.json({ error: problem }, 410)
    const email = (body.email ?? '').trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return c.json({ error: 'Escribí un email válido.' }, 400)
    const passwordProblem = validatePassword(body.password ?? '')
    if (passwordProblem) return c.json({ error: passwordProblem }, 400)
    if ((await db.query('select 1 from admin_users where email = $1', [email])).rows.length) {
      return c.json({ error: 'Ya existe una cuenta con ese email. Iniciá sesión o usá otro email.' }, 409)
    }
    const name = (body.name ?? '').trim() || inv!.artist_name
    const user = await createAdmin(db, email, name, body.password!, inv!.artist_slug)
    await db.query('update artist_invitations set used_at = now(), used_by = $2 where token_hash = $1', [inv!.token_hash, user.id])
    await startSession(db, c, user)
    return c.json(user)
  })

  /* ── Everything below needs a session ──────────────────────── */

  app.use('/*', async (c, next) => {
    const p = c.req.path
    if (p.endsWith('/login') || p.includes('/invitations/')) return next()
    return requireAdmin(db)(c, next)
  })

  app.post('/logout', async (c) => {
    await logout(db, c)
    return c.json({ ok: true })
  })

  app.get('/me', async (c) => {
    const me = c.get('admin')
    const artistName = me.artistSlug ? (await db.query<{ name: string }>('select name from artists where slug = $1', [me.artistSlug])).rows[0]?.name : null
    return c.json({ ...me, artistName })
  })

  app.get('/overview', async (c) => {
    const mine = scope(c)
    const { rows } = await db.query<Record<string, number>>(
      `select (select count(*)::int from products where $1::text is null or artist_slug = $1) products,
              (select count(*)::int from products where inspiration = '' and ($1::text is null or artist_slug = $1)) missing_inspiration,
              (select count(distinct artist_slug)::int from products where $1::text is null or artist_slug = $1) artists,
              (select count(*)::int from artists a where instagram = '' and ($1::text is null or slug = $1)
                 and exists (select 1 from products p where p.artist_slug = a.slug)) missing_instagram,
              (select count(*)::int from product_images i join products p on p.id = i.product_id
                 where i.status = 'failed' and ($1::text is null or p.artist_slug = $1)) images_failed,
              (select count(*)::int from artists a where exists (select 1 from products p where p.artist_slug = a.slug)
                 and not exists (select 1 from admin_users u where u.artist_slug = a.slug) and $1::text is null) artists_without_access,
              (select count(distinct o.id)::int from orders o join order_items oi on oi.order_id = o.id
                 where o.status = case when $1::text is null then 'awaiting_transfer' else 'paid' end
                   and ($1::text is null or oi.artist_slug = $1)) orders_attention,
              (select count(*)::int from reviews where status = 'pending' and $1::text is null) reviews_pending`,
      [mine],
    )
    return c.json(rows[0])
  })

  /* ── Pieces ─────────────────────────────────────────────────── */

  app.get('/products', async (c) => {
    const pending = c.req.query('pendientes') === '1'
    const { rows } = await db.query(
      `select p.id, p.name, p.inspiration, a.name artist, p.url, p.updated_at,
              (select json_build_object('id', i.id, 'color', i.dominant_color, 'blur', i.blur_data_url)
                 from product_images i where i.product_id = p.id order by i.position limit 1) cover
       from products p join artists a on a.slug = p.artist_slug
       where (not $1 or p.inspiration = '') and ($2::text is null or p.artist_slug = $2)
       order by a.name, p.position`,
      [pending, scope(c)],
    )
    return c.json(rows)
  })

  app.patch('/products/:id', async (c) => {
    const body = await c.req.json<{ inspiration?: unknown }>().catch(() => ({}) as { inspiration?: unknown })
    if (typeof body.inspiration !== 'string') return c.json({ error: 'Falta el texto de inspiración.' }, 400)
    const text = body.inspiration.trim()
    if (text.length > INSPIRATION_MAX) return c.json({ error: `El texto es muy largo: máximo ${INSPIRATION_MAX} caracteres.` }, 400)
    const id = c.req.param('id')
    const mine = scope(c)
    const result = await db.transaction(async (tx) => {
      const old = (await tx.query<{ inspiration: string; artist_slug: string }>('select inspiration, artist_slug from products where id = $1 for update', [id])).rows[0]
      if (!old) return 'missing' as const
      if (mine && old.artist_slug !== mine) return 'forbidden' as const
      if (old.inspiration !== text) {
        await tx.query('update products set inspiration = $2, updated_at = now() where id = $1', [id, text])
        await logChange(tx, 'product', id, 'inspiration', old.inspiration, text, c.get('admin').id)
      }
      return { id, inspiration: text }
    })
    if (result === 'missing') return c.json({ error: 'No encontramos esa pieza.' }, 404)
    if (result === 'forbidden') return c.json({ error: 'Solo podés editar tus propias piezas.' }, 403)
    return c.json(result)
  })

  /* ── Artists ────────────────────────────────────────────────── */

  app.get('/artists', async (c) => {
    const { rows } = await db.query(
      `select a.slug, a.name, a.instagram, a.image_url image, a.store_url store, a.bio imported_bio, a.bio_override bio,
              a.brand imported_brand, a.brand_override brand, a.techniques imported_techniques, a.techniques_override techniques,
              a.category, a.joined_label,
              count(p.id)::int pieces, count(p.id) filter (where p.inspiration = '')::int missing_inspiration,
              (select json_agg(json_build_object('email', u.email, 'name', u.name, 'last_login_at', u.last_login_at))
                 from admin_users u where u.artist_slug = a.slug) accounts,
              (select max(i.expires_at) from artist_invitations i where i.artist_slug = a.slug and i.used_at is null and i.expires_at > now()) invite_expires_at
       from artists a left join products p on p.artist_slug = a.slug
       where a.active and ($1::text is null or a.slug = $1)
       group by a.slug order by a.name`,
      [scope(c)],
    )
    return c.json(rows)
  })

  app.patch('/artists/:slug', async (c) => {
    const body = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>)
    const slug = c.req.param('slug')
    const mine = scope(c)
    if (mine && mine !== slug) return c.json({ error: 'Solo podés editar tu propio perfil.' }, 403)
    const fields = PROFILE_FIELDS.filter((f) => body[f.key] !== undefined)
    if (!fields.length) return c.json({ error: 'No hay nada para guardar.' }, 400)

    const updates: { column: ProfileColumn; label: string; value: string }[] = []
    for (const f of fields) {
      const raw = body[f.key]
      if (typeof raw !== 'string') return c.json({ error: `${f.label} tiene que ser texto.` }, 400)
      if (f.key === 'instagram') {
        const parsed = normalizeInstagram(raw)
        if ('error' in parsed) return c.json({ error: parsed.error }, 400)
        updates.push({ column: f.column, label: f.key, value: parsed.value })
        continue
      }
      const value = raw.trim()
      if (value.length > f.max) return c.json({ error: `${f.label} es muy largo: máximo ${f.max} caracteres.` }, 400)
      updates.push({ column: f.column, label: f.key, value })
    }

    const result = await db.transaction(async (tx) => {
      const old = (await tx.query<Record<ProfileColumn, string>>(
        'select instagram, bio_override, brand_override, techniques_override from artists where slug = $1 for update',
        [slug],
      )).rows[0]
      if (!old) return null
      for (const u of updates) {
        if (old[u.column] === u.value) continue
        await tx.query(`update artists set ${u.column} = $2, updated_at = now() where slug = $1`, [slug, u.value])
        await logChange(tx, 'artist', slug, u.label, old[u.column], u.value, c.get('admin').id)
      }
      const now = (await tx.query<{ instagram: string; bio: string; brand: string; techniques: string }>(
        'select instagram, bio_override bio, brand_override brand, techniques_override techniques from artists where slug = $1',
        [slug],
      )).rows[0]
      return { slug, ...now }
    })
    return result ? c.json(result) : c.json({ error: 'No encontramos esa artista.' }, 404)
  })

  /* ── Team only: invitations, access, photos ─────────────────── */

  app.post('/artists/:slug/invite', requireTeam, async (c) => {
    const slug = c.req.param('slug')
    const artist = (await db.query<{ name: string }>('select name from artists where slug = $1', [slug])).rows[0]
    if (!artist) return c.json({ error: 'No encontramos esa artista.' }, 404)
    const token = randomBytes(24).toString('base64url')
    const { rows } = await db.query<{ expires_at: Date }>(
      `insert into artist_invitations (token_hash, artist_slug, created_by, expires_at)
       values ($1, $2, $3, now() + interval '${INVITE_DAYS} days') returning expires_at`,
      [sha256(token), slug, c.get('admin').id],
    )
    return c.json({ url: `${config.publicSiteUrl}/admin/invitacion/${token}`, artist: artist.name, expiresAt: rows[0].expires_at })
  })

  app.delete('/artists/:slug/access', requireTeam, async (c) => {
    const slug = c.req.param('slug')
    // Deleting the accounts also ends their sessions (cascade).
    const { affectedRows } = await db.query('delete from admin_users where artist_slug = $1', [slug])
    await db.query('delete from artist_invitations where artist_slug = $1 and used_at is null', [slug])
    return c.json({ slug, removedAccounts: affectedRows ?? 0 })
  })

  app.get('/images', requireTeam, async (c) => {
    const { rows } = await db.query(
      `select i.id, i.product_id, p.name product, i.position, i.status, i.last_error, i.source_url
       from product_images i join products p on p.id = i.product_id
       where i.status <> 'ready' order by p.name, i.position`,
    )
    return c.json(rows)
  })

  app.post('/images/:id/retry', requireTeam, async (c) => {
    const id = c.req.param('id')
    try {
      await ensureOriginal(db, id, storage)
      for (const w of config.widths) await getVariant(db, id, w, storage)
      return c.json({ id, status: 'ready' })
    } catch (err) {
      return c.json({ id, status: 'failed', error: err instanceof Error ? err.message : String(err) }, 502)
    }
  })

  /* ── Orders ─────────────────────────────────────────────────────
     Team: every order. Artist: only orders with her pieces, only her lines, and
     the buyer's contact details only once the payment is confirmed. */

  app.get('/orders', async (c) => {
    const mine = scope(c)
    const status = c.req.query('estado') || null
    const { rows } = await db.query<{
      id: number; number: number; status: OrderStatus; payment_method: string; created_at: Date
      name: string; email: string; phone: string; address: string; city: string; province: string; postal_code: string; notes: string
      subtotal: number; discount_type: string; discount_amount: number; coupon_code: string | null
      shipping_mode: string; shipping_cost: number; total: number
      items: { product_id: string; name: string; artist_name: string; artist_slug: string; unit_price: number; quantity: number }[]
      events: { status: string; note: string; editor: string | null; created_at: string }[]
    }>(
      `select o.*,
              (select json_agg(json_build_object('product_id', oi.product_id, 'name', oi.name, 'artist_name', oi.artist_name,
                      'artist_slug', oi.artist_slug, 'unit_price', oi.unit_price, 'quantity', oi.quantity) order by oi.id)
                 from order_items oi where oi.order_id = o.id and ($1::text is null or oi.artist_slug = $1)) items,
              (select json_agg(json_build_object('status', e.status, 'note', e.note, 'editor', u.name, 'created_at', e.created_at) order by e.id)
                 from order_events e left join admin_users u on u.id = e.user_id where e.order_id = o.id) events
       from orders o
       where ($1::text is null or exists (select 1 from order_items oi where oi.order_id = o.id and oi.artist_slug = $1))
         and ($2::text is null or o.status = $2)
       order by o.created_at desc limit 200`,
      [mine, status],
    )
    return c.json(
      rows.map((o) => {
        const showContact = !mine || o.status === 'paid'
        const items = o.items ?? []
        return {
          id: o.id, number: o.number, status: o.status, paymentMethod: o.payment_method, createdAt: o.created_at,
          items,
          itemsTotal: items.reduce((s, i) => s + i.unit_price * i.quantity, 0),
          shippingMode: o.shipping_mode, city: o.city, province: o.province,
          // Money and history: team only.
          ...(mine ? {} : { subtotal: o.subtotal, discountType: o.discount_type, discountAmount: o.discount_amount, coupon: o.coupon_code, shippingCost: o.shipping_cost, total: o.total, events: o.events ?? [] }),
          buyer: showContact
            ? { name: o.name, email: o.email, phone: o.phone, address: o.address, postalCode: o.postal_code, notes: o.notes }
            : null,
        }
      }),
    )
  })

  /* ── Reviews ─────────────────────────────────────────────────────
     Team: every review, to approve or reject. Artist: the ones about her (read only). */

  app.get('/reviews', async (c) => {
    const { rows } = await db.query(
      `select r.id, r.artist_slug, a.name artist_name, r.rating, r.body, r.author, r.status, r.created_at, o.number order_number,
              r.decided_at, u.name decided_by
       from reviews r join artists a on a.slug = r.artist_slug join orders o on o.id = r.order_id
       left join admin_users u on u.id = r.decided_by
       where $1::text is null or r.artist_slug = $1
       order by (r.status = 'pending') desc, r.created_at desc limit 300`,
      [scope(c)],
    )
    return c.json(rows)
  })

  app.post('/reviews/:id/status', requireTeam, async (c) => {
    const body = await c.req.json<{ status?: string }>().catch(() => ({}) as { status?: string })
    if (body.status !== 'approved' && body.status !== 'rejected') return c.json({ error: 'Estado no válido.' }, 400)
    const { rows } = await db.query<{ id: number; status: string }>(
      'update reviews set status = $2, decided_at = now(), decided_by = $3 where id = $1 returning id, status',
      [Number(c.req.param('id')), body.status, c.get('admin').id],
    )
    return rows[0] ? c.json(rows[0]) : c.json({ error: 'No encontramos esa reseña.' }, 404)
  })

  app.post('/orders/:id/status', requireTeam, async (c) => {
    const body = await c.req.json<{ status?: string; note?: string }>().catch(() => ({}) as { status?: string; note?: string })
    const id = Number(c.req.param('id'))
    const next = body.status
    if (next !== 'paid' && next !== 'cancelled') return c.json({ error: 'Estado no válido.' }, 400)
    const order = (await db.query<{ status: OrderStatus; payment_method: string }>('select status, payment_method from orders where id = $1', [id])).rows[0]
    if (!order) return c.json({ error: 'No encontramos ese pedido.' }, 404)
    if (order.status === 'cancelled') return c.json({ error: 'Este pedido ya está cancelado.' }, 409)
    if (next === 'paid' && order.status !== 'awaiting_transfer') {
      return c.json({ error: 'Solo se marcan a mano las transferencias. Los pagos de Mercado Pago se confirman solos.' }, 409)
    }
    const note = (body.note ?? '').trim().slice(0, 300) || (next === 'paid' ? 'Transferencia recibida' : 'Pedido cancelado')
    await db.transaction((tx) => setStatus(tx, id, next, c.get('admin').id, note))
    return c.json({ id, status: next })
  })

  /* ── History (artists see changes to their own store) ───────── */

  app.get('/history', async (c) => {
    const { rows } = await db.query(
      `select ch.id, ch.entity, ch.entity_id, ch.field, ch.old_value, ch.new_value, ch.changed_at,
              coalesce(u.name, 'Cuenta eliminada') editor,
              coalesce(p.name, a.name, ch.entity_id) label
       from content_changes ch
       left join admin_users u on u.id = ch.user_id
       left join products p on ch.entity = 'product' and p.id = ch.entity_id
       left join artists a on ch.entity = 'artist' and a.slug = ch.entity_id
       where $1::text is null or p.artist_slug = $1 or a.slug = $1
       order by ch.changed_at desc, ch.id desc limit 100`,
      [scope(c)],
    )
    return c.json(rows)
  })

  return app
}
