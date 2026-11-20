import { Hono } from 'hono'
import { config } from './config'
import type { DB } from './db'
import { mercadoPagoEnabled, validWebhookSignature } from './mercadopago'
import { applyMercadoPagoPayment, CheckoutError, createOrder, orderRateLimited, publicOrder, quoteCart, type OrderInput } from './orders'
import { createReview, ReviewError } from './reviews'
import { CORDOBA_SHIPPING, TRANSFER_DISCOUNT } from '../src/lib/pricing'

/** Cart, checkout and order pages. */
export function shopRoutes(db: DB) {
  const app = new Hono()
  const noStore = { 'cache-control': 'no-store' }
  const fail = (c: { json: (b: unknown, s: number, h?: Record<string, string>) => Response }, err: unknown) => {
    if (err instanceof CheckoutError) return c.json({ error: err.message, fields: err.fields }, err.status, noStore)
    throw err
  }

  app.get('/shop/config', (c) =>
    c.json({ mercadoPago: mercadoPagoEnabled(), transferDiscount: TRANSFER_DISCOUNT, cordobaShipping: CORDOBA_SHIPPING, whatsapp: config.whatsappNumber }, 200, noStore),
  )

  // Prices and totals for the cart as the server sees them.
  app.post('/cart/quote', async (c) => {
    const body = await c.req.json().catch(() => ({}))
    try {
      return c.json(await quoteCart(db, body), 200, noStore)
    } catch (err) {
      return fail(c, err)
    }
  })

  app.post('/orders', async (c) => {
    const ip = c.req.header('x-forwarded-for')?.split(',')[0].trim() ?? 'local'
    if (orderRateLimited(ip)) return c.json({ error: 'Hiciste varios pedidos seguidos. Esperá unos minutos o escribinos por WhatsApp.' }, 429, noStore)
    const body = (await c.req.json().catch(() => ({}))) as OrderInput
    try {
      return c.json(await createOrder(db, body), 201, noStore)
    } catch (err) {
      return fail(c, err)
    }
  })

  // Private order page. Coming back from Mercado Pago, we confirm the payment with their API first.
  app.get('/orders/:token', async (c) => {
    const paymentId = c.req.query('payment_id')
    if (paymentId) await applyMercadoPagoPayment(db, paymentId).catch(() => null)
    const order = await publicOrder(db, c.req.param('token'))
    return order ? c.json(order, 200, noStore) : c.json({ error: 'No encontramos ese pedido.' }, 404, noStore)
  })

  // A review from the order page (paid orders only).
  app.post('/orders/:token/reviews', async (c) => {
    const body = await c.req.json().catch(() => ({}))
    try {
      return c.json(await createReview(db, c.req.param('token'), body), 201, noStore)
    } catch (err) {
      if (err instanceof ReviewError) return c.json({ error: err.message, fields: err.fields }, err.status, noStore)
      throw err
    }
  })

  // Mercado Pago notifications. Always answer 200 so they don't retry forever; we verify with their API.
  app.post('/payments/mercadopago/webhook', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { type?: string; data?: { id?: string | number } }
    const type = c.req.query('type') ?? body.type
    const dataId = String(c.req.query('data.id') ?? body.data?.id ?? '')
    if (type !== 'payment' || !dataId) return c.json({ ok: true })
    if (!validWebhookSignature(c.req.header('x-signature'), c.req.header('x-request-id'), dataId)) return c.json({ error: 'Firma inválida.' }, 401)
    await applyMercadoPagoPayment(db, dataId).catch(() => null)
    return c.json({ ok: true })
  })

  return app
}
