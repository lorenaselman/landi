import { randomBytes } from 'node:crypto'
import { config } from './config'
import type { DB } from './db'
import { reviewableArtists } from './reviews'
import { createPreference, fetchPayment, mercadoPagoEnabled, statusFromPayment } from './mercadopago'
import { MAX_LINES, MAX_QUANTITY, quote, type PaymentMethod, type Quote } from '../src/lib/pricing'

export type CartItemInput = { productId: string; quantity: number }

export type PricedLine = {
  productId: string
  name: string
  artistSlug: string
  artistName: string
  unitPrice: number
  quantity: number
  lineTotal: number
}

/** A field-level validation problem, shown next to the field in the checkout form. */
export class CheckoutError extends Error {
  constructor(message: string, readonly fields: Record<string, string> = {}, readonly status = 400) {
    super(message)
  }
}

/**
 * Prices a cart with the database prices (never the browser's). Only pieces that
 * are "Disponible" with a fixed price can be bought; made-to-order pieces go
 * through WhatsApp, as in the live shop.
 */
export async function priceCart(db: Pick<DB, 'query'>, items: CartItemInput[]) {
  if (!Array.isArray(items) || items.length === 0) throw new CheckoutError('Tu carrito está vacío.')
  if (items.length > MAX_LINES) throw new CheckoutError(`Podés comprar hasta ${MAX_LINES} piezas distintas por pedido.`)
  const merged = new Map<string, number>()
  for (const it of items) {
    const qty = Math.trunc(Number(it?.quantity))
    if (typeof it?.productId !== 'string' || !Number.isFinite(qty) || qty < 1) throw new CheckoutError('Revisá las cantidades del carrito.')
    merged.set(it.productId, Math.min(MAX_QUANTITY, (merged.get(it.productId) ?? 0) + qty))
  }
  const ids = [...merged.keys()]
  const { rows } = await db.query<{ id: string; name: string; price_ars: number | null; price_label: string; status: string; artist_slug: string; artist_name: string }>(
    `select p.id, p.name, p.price_ars, p.price_label, p.status, p.artist_slug, a.name artist_name
     from products p join artists a on a.slug = p.artist_slug where p.id = any($1::text[])`,
    [ids],
  )
  const byId = new Map(rows.map((r) => [r.id, r]))
  const unavailable: string[] = []
  const lines: PricedLine[] = []
  for (const [id, quantity] of merged) {
    const p = byId.get(id)
    if (!p || p.status !== 'Disponible' || p.price_ars == null || p.price_label.startsWith('Desde')) {
      unavailable.push(p?.name ?? id)
      continue
    }
    lines.push({ productId: id, name: p.name, artistSlug: p.artist_slug, artistName: p.artist_name, unitPrice: p.price_ars, quantity, lineTotal: p.price_ars * quantity })
  }
  return { lines, unavailable, subtotal: lines.reduce((s, l) => s + l.lineTotal, 0) }
}

export async function couponPercent(db: Pick<DB, 'query'>, code: string | undefined) {
  const c = (code ?? '').trim().toUpperCase()
  if (!c) return undefined
  const row = (await db.query<{ percent: number }>('select percent from coupons where code = $1 and active', [c])).rows[0]
  return { code: c, percent: row?.percent ?? null }
}

export async function quoteCart(db: DB, input: { items: CartItemInput[]; payment?: string; postalCode?: string; coupon?: string }) {
  const payment: PaymentMethod = input.payment === 'mercadopago' ? 'mercadopago' : 'transferencia'
  const priced = await priceCart(db, input.items)
  return { ...priced, quote: quote(priced.subtotal, payment, input.postalCode ?? '', await couponPercent(db, input.coupon)) }
}

/* ───────────────────────── Order creation ───────────────────────── */

export type OrderInput = {
  items: CartItemInput[]
  payment: string
  name: string
  email: string
  phone: string
  address: string
  city: string
  province: string
  postalCode: string
  coupon?: string
  notes?: string
  newsletter?: boolean
  website?: string // honeypot: people never fill it
}

const LIMITS = { name: 120, email: 255, phone: 40, address: 300, city: 120, province: 120, postalCode: 20, coupon: 40, notes: 1000 } as const
const LABELS: Record<string, string> = { name: 'tu nombre', email: 'tu email', phone: 'tu teléfono', address: 'tu dirección', city: 'tu ciudad', province: 'tu provincia', postalCode: 'tu código postal' }

function validateBuyer(input: OrderInput) {
  const fields: Record<string, string> = {}
  const str = (k: keyof typeof LIMITS) => (typeof input[k] === 'string' ? (input[k] as string).trim() : '')
  for (const k of ['name', 'email', 'phone', 'address', 'city', 'province', 'postalCode'] as const) {
    const v = str(k)
    if (!v) fields[k] = `Completá ${LABELS[k]}.`
    else if (v.length > LIMITS[k]) fields[k] = `Es muy largo: máximo ${LIMITS[k]} caracteres.`
  }
  if (!fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str('email'))) fields.email = 'Escribí un email válido, por ejemplo nombre@gmail.com.'
  if (!fields.phone && str('phone').replace(/\D/g, '').length < 8) fields.phone = 'Escribí un teléfono con código de área.'
  if (!fields.postalCode && !/^[a-z]?\d{4}[a-z]{0,3}$/i.test(str('postalCode'))) fields.postalCode = 'Escribí un código postal válido, por ejemplo 5000.'
  if (str('notes').length > LIMITS.notes) fields.notes = `Las notas pueden tener hasta ${LIMITS.notes} caracteres.`
  if (str('coupon').length > LIMITS.coupon) fields.coupon = 'Ese código no es válido. Revisalo o dejalo vacío.'
  if (input.payment !== 'transferencia' && input.payment !== 'mercadopago') fields.payment = 'Elegí un medio de pago.'
  if (Object.keys(fields).length) throw new CheckoutError('Revisá los datos marcados.', fields)
  return {
    name: str('name'), email: str('email').toLowerCase(), phone: str('phone'), address: str('address'),
    city: str('city'), province: str('province'), postalCode: str('postalCode').toUpperCase(), notes: str('notes'),
  }
}

/** Orders per IP: 5 every 10 minutes. */
const recent = new Map<string, number[]>()
export function orderRateLimited(ip: string) {
  const now = Date.now()
  const list = (recent.get(ip) ?? []).filter((t) => now - t < 10 * 60_000)
  recent.set(ip, list)
  if (list.length >= 5) return true
  list.push(now)
  return false
}

export async function createOrder(db: DB, input: OrderInput) {
  if (input.website) throw new CheckoutError('No pudimos procesar el pedido.')
  const buyer = validateBuyer(input)
  const payment = input.payment as PaymentMethod
  if (payment === 'mercadopago' && !mercadoPagoEnabled()) {
    throw new CheckoutError('Mercado Pago todavía no está disponible. Elegí transferencia o escribinos por WhatsApp.', { payment: 'Mercado Pago todavía no está disponible.' })
  }
  const coupon = await couponPercent(db, input.coupon)
  const token = randomBytes(18).toString('base64url')

  const order = await db.transaction(async (tx) => {
    const priced = await priceCart(tx, input.items)
    if (priced.unavailable.length) {
      throw new CheckoutError(`${priced.unavailable.join(', ')} ya no está disponible. Quitala del carrito para seguir.`, {}, 409)
    }
    const q: Quote = quote(priced.subtotal, payment, buyer.postalCode, coupon)
    if (q.couponInvalid) throw new CheckoutError('Ese código no es válido. Revisalo o dejalo vacío.', { coupon: 'Ese código no es válido. Revisalo o dejalo vacío.' })
    const shippingMode = q.shippingMode === 'cordoba' ? 'cordoba' : 'coordinar'
    const { rows } = await tx.query<{ id: number; number: number }>(
      `insert into orders (token, status, payment_method, name, email, phone, address, city, province, postal_code, notes, newsletter,
                           subtotal, discount_type, discount_amount, coupon_code, shipping_mode, shipping_cost, total)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19) returning id, number`,
      [token, payment === 'transferencia' ? 'awaiting_transfer' : 'awaiting_payment', payment, buyer.name, buyer.email, buyer.phone,
        buyer.address, buyer.city, buyer.province, buyer.postalCode, buyer.notes, !!input.newsletter,
        q.subtotal, q.discountType, q.discountAmount, q.coupon, shippingMode, q.shippingCost, q.total],
    )
    const { id, number } = rows[0]
    for (const l of priced.lines) {
      await tx.query(
        'insert into order_items (order_id, product_id, name, artist_slug, artist_name, unit_price, quantity) values ($1, $2, $3, $4, $5, $6, $7)',
        [id, l.productId, l.name, l.artistSlug, l.artistName, l.unitPrice, l.quantity],
      )
    }
    await tx.query('insert into order_events (order_id, status, note) values ($1, $2, $3)', [id, payment === 'transferencia' ? 'awaiting_transfer' : 'awaiting_payment', 'Pedido creado'])
    if (input.newsletter) {
      await tx.query(`insert into newsletter_subscribers (email, name) values ($1, $2) on conflict (email) do nothing`, [buyer.email, buyer.name])
    }
    return { id, number, total: q.total, lines: priced.lines }
  })

  if (!order) throw new Error('Order was not created')
  if (payment === 'transferencia') return { token, number: order.number, total: order.total }

  try {
    const pref = await createPreference({ token, number: order.number, total: order.total, email: buyer.email, name: buyer.name, items: order.lines })
    await db.query('update orders set mp_preference_id = $2, updated_at = now() where id = $1', [order.id, pref.preferenceId])
    return { token, number: order.number, total: order.total, paymentUrl: pref.url }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err)
    await setStatus(db, order.id, 'payment_failed', null, `No se pudo iniciar el pago: ${reason}`.slice(0, 300))
    throw new CheckoutError('No pudimos conectar con Mercado Pago. Probá de nuevo o elegí transferencia.', {}, 502)
  }
}

/* ───────────────────────── Status ───────────────────────── */

export type OrderStatus = 'awaiting_transfer' | 'awaiting_payment' | 'paid' | 'payment_failed' | 'cancelled'

export async function setStatus(db: Pick<DB, 'query'>, orderId: number, status: OrderStatus, userId: number | null, note = '') {
  await db.query('update orders set status = $2, updated_at = now() where id = $1', [orderId, status])
  await db.query('insert into order_events (order_id, status, note, user_id) values ($1, $2, $3, $4)', [orderId, status, note, userId])
}

/** Checks a Mercado Pago payment with their API and updates the order it belongs to. */
export async function applyMercadoPagoPayment(db: DB, paymentId: string) {
  if (!mercadoPagoEnabled()) return null
  const payment = await fetchPayment(paymentId)
  if (!payment) return null
  const order = (await db.query<{ id: number; status: string; total: number; mp_payment_id: string | null }>(
    'select id, status, total, mp_payment_id from orders where token = $1',
    [payment.externalReference],
  )).rows[0]
  if (!order || order.status === 'cancelled') return null
  // A paid order stays paid; the amount must match what we charged.
  if (order.status === 'paid') return 'paid'
  const next = Math.round(payment.amount) === order.total ? statusFromPayment(payment.status) : 'payment_failed'
  if (next !== order.status || order.mp_payment_id !== payment.id) {
    await db.query('update orders set mp_payment_id = $2 where id = $1', [order.id, payment.id])
    await setStatus(db, order.id, next, null, `Mercado Pago: ${payment.status} (pago ${payment.id})`)
  }
  return next
}

/** What the buyer sees on /pedido/:token. */
export async function publicOrder(db: DB, token: string) {
  const order = (await db.query<{
    id: number; number: number; status: OrderStatus; payment_method: PaymentMethod; name: string; email: string
    subtotal: number; discount_type: string; discount_amount: number; coupon_code: string | null
    shipping_mode: string; shipping_cost: number; total: number; created_at: Date
  }>(
    `select id, number, status, payment_method, name, email, subtotal, discount_type, discount_amount, coupon_code,
            shipping_mode, shipping_cost, total, created_at from orders where token = $1`,
    [token],
  )).rows[0]
  if (!order) return null
  const items = (await db.query<{ product_id: string; name: string; artist_name: string; unit_price: number; quantity: number }>(
    'select product_id, name, artist_name, unit_price, quantity from order_items where order_id = $1 order by id',
    [order.id],
  )).rows
  const t = config.transfer
  const hasTransferData = !!(t.alias || t.cvu)
  return {
    number: order.number,
    status: order.status,
    paymentMethod: order.payment_method,
    firstName: order.name.split(' ')[0],
    email: order.email,
    subtotal: order.subtotal,
    discountType: order.discount_type,
    discountAmount: order.discount_amount,
    coupon: order.coupon_code,
    shippingMode: order.shipping_mode,
    shippingCost: order.shipping_cost,
    total: order.total,
    createdAt: order.created_at,
    items: items.map((i) => ({ productId: i.product_id, name: i.name, artist: i.artist_name, unitPrice: i.unit_price, quantity: i.quantity })),
    // Bank details only while the transfer is pending.
    transfer: order.status === 'awaiting_transfer' && hasTransferData ? t : null,
    whatsapp: config.whatsappNumber,
    // Once paid, the buyer can review each artist in the order.
    reviews: order.status === 'paid' ? await reviewableArtists(db, order.id) : [],
  }
}
