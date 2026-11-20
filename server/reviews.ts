import type { DB } from './db'

export const REVIEW_BODY_MAX = 1000
export const REVIEW_AUTHOR_MAX = 40

export class ReviewError extends Error {
  constructor(message: string, readonly status: 400 | 403 | 404 | 409, readonly fields: Record<string, string> = {}) {
    super(message)
  }
}

type Input = { artist?: unknown; rating?: unknown; body?: unknown; author?: unknown }

/** The artists a buyer can review from her order page, with the review she already left (if any). */
export async function reviewableArtists(db: DB, orderId: number) {
  const { rows } = await db.query<{ slug: string; name: string; rating: number | null; status: string | null }>(
    `select oi.artist_slug slug, min(oi.artist_name) name, r.rating, r.status
     from order_items oi left join reviews r on r.order_id = oi.order_id and r.artist_slug = oi.artist_slug
     where oi.order_id = $1 group by oi.artist_slug, r.rating, r.status order by min(oi.id)`,
    [orderId],
  )
  return rows.map((r) => ({ slug: r.slug, name: r.name, review: r.rating ? { rating: r.rating, status: r.status } : null }))
}

/**
 * A buyer reviews one artist from a paid order (link with the private order token).
 * One review per order and artist; it waits for the team's approval before it shows.
 */
export async function createReview(db: DB, token: string, input: Input) {
  const order = (await db.query<{ id: number; status: string; name: string }>('select id, status, name from orders where token = $1', [token])).rows[0]
  if (!order) throw new ReviewError('No encontramos ese pedido.', 404)
  if (order.status !== 'paid') throw new ReviewError('Vas a poder dejar tu reseña cuando confirmemos el pago.', 403)

  const fields: Record<string, string> = {}
  const artist = typeof input.artist === 'string' ? input.artist : ''
  const rating = Number(input.rating)
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) fields.rating = 'Elegí de 1 a 5 estrellas.'
  const body = typeof input.body === 'string' ? input.body.trim() : ''
  if (body.length > REVIEW_BODY_MAX) fields.body = `Máximo ${REVIEW_BODY_MAX} caracteres.`
  const author = (typeof input.author === 'string' && input.author.trim() ? input.author.trim() : order.name.split(' ')[0]).replace(/\s+/g, ' ')
  if (author.length > REVIEW_AUTHOR_MAX) fields.author = `Máximo ${REVIEW_AUTHOR_MAX} caracteres.`
  if (Object.keys(fields).length) throw new ReviewError('Revisá los datos marcados.', 400, fields)

  const inOrder = (await db.query('select 1 from order_items where order_id = $1 and artist_slug = $2 limit 1', [order.id, artist])).rows.length > 0
  if (!inOrder) throw new ReviewError('Solo podés reseñar a artistas de este pedido.', 400)

  const { rows } = await db.query<{ id: number }>(
    `insert into reviews (artist_slug, order_id, rating, body, author) values ($1, $2, $3, $4, $5)
     on conflict (order_id, artist_slug) do nothing returning id`,
    [artist, order.id, rating, body, author],
  )
  if (!rows[0]) throw new ReviewError('Ya dejaste una reseña para esta artista. ¡Gracias!', 409)
  return { id: rows[0].id, status: 'pending' as const }
}
