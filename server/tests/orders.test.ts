import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../app'
import { createAdmin } from '../auth'
import { saveCatalog, type Catalog } from '../catalog'
import { config } from '../config'
import { openDb, type DB } from '../db'
import { quote, shippingFor } from '../../src/lib/pricing'
import { tempDir } from './helpers'

/* ── Pricing rules (shared with the browser) ─────────────────── */

describe('pricing rules (same as the live shop)', () => {
  it('transfer gets 5% off; Mercado Pago does not', () => {
    expect(quote(108000, 'transferencia', '')).toMatchObject({ discountType: 'transfer', discountAmount: 5400, total: 102600, shippingMode: 'pendiente' })
    expect(quote(108000, 'mercadopago', '')).toMatchObject({ discountType: 'none', discountAmount: 0, total: 108000 })
  })
  it('a valid coupon replaces the transfer discount; an invalid one is flagged', () => {
    expect(quote(100000, 'transferencia', '', { code: 'amor-al-arte-10', percent: 10 })).toMatchObject({ discountType: 'coupon', discountAmount: 10000, coupon: 'AMOR-AL-ARTE-10' })
    expect(quote(100000, 'transferencia', '', { code: 'NOPE', percent: null })).toMatchObject({ couponInvalid: true, discountAmount: 0 })
  })
  it('Córdoba capital (CP 5000–5023) pays $15.000; other zones are "a coordinar"', () => {
    expect(shippingFor('5000')).toEqual({ mode: 'cordoba', cost: 15000 })
    expect(shippingFor('X5023ABC')).toEqual({ mode: 'cordoba', cost: 15000 })
    expect(shippingFor('5024')).toEqual({ mode: 'coordinar', cost: 0 })
    expect(shippingFor('1000')).toEqual({ mode: 'coordinar', cost: 0 })
    expect(quote(108000, 'transferencia', '5000').total).toBe(117600)
  })
})

/* ── API ─────────────────────────────────────────────────────── */

const p = (id: string, name: string, priceArs: number, status: string, artistSlug: string, artistName: string, position: number, priceLabel = `$ ${priceArs.toLocaleString('es-AR')}`) => ({
  id, name, priceLabel, priceArs, category: 'Hogar', tags: [], status, description: '', url: `https://s/shop/${id}`, artistSlug, artistName, position, images: [],
})
const catalog: Catalog = {
  artists: [
    { slug: 'giovanna', name: 'Giovanna', bio: '', imageUrl: '', storeUrl: '' },
    { slug: 'clarita', name: 'Clarita', bio: '', imageUrl: '', storeUrl: '' },
  ],
  products: [
    p('juego-miro', 'Juego de Desayuno Miró', 38000, 'Disponible', 'giovanna', 'Giovanna', 0),
    p('collar', 'Collar Perlas Barrocas', 70000, 'Disponible', 'clarita', 'Clarita', 1),
    p('lampara', 'Lámpara a medida', 156990, 'Por encargo', 'giovanna', 'Giovanna', 2, 'Desde $ 156.990'),
    p('agotada', 'Taza agotada', 20000, 'Agotado', 'giovanna', 'Giovanna', 3),
  ],
}

// A fake Mercado Pago API: preferences and payments.
const mp = { payments: new Map<string, { status: string; external_reference: string; transaction_amount: number }>(), preferences: 0, url: '' }
const mpServer = createServer((req, res) => {
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', () => {
    if (req.headers.authorization !== 'Bearer TEST-123') return res.writeHead(401).end('{}')
    if (req.method === 'POST' && req.url === '/checkout/preferences') {
      mp.preferences++
      const pref = JSON.parse(body)
      return res.writeHead(201, { 'content-type': 'application/json' }).end(JSON.stringify({
        id: `pref-${mp.preferences}`, init_point: 'https://mp.example/live', sandbox_init_point: `https://mp.example/sandbox?ref=${pref.external_reference}&amount=${pref.items[0].unit_price}`,
      }))
    }
    const m = req.url?.match(/^\/v1\/payments\/(\d+)$/)
    if (req.method === 'GET' && m && mp.payments.has(m[1])) {
      return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ id: Number(m[1]), ...mp.payments.get(m[1]) }))
    }
    res.writeHead(404).end('{}')
  })
})
beforeAll(async () => {
  await new Promise<void>((r) => mpServer.listen(0, '127.0.0.1', r))
  mp.url = `http://127.0.0.1:${(mpServer.address() as AddressInfo).port}`
})
afterAll(() => new Promise<void>((r) => mpServer.close(() => r())))

let db: DB
let app: ReturnType<typeof createApp>
let ip = 0
beforeEach(async () => {
  db = await openDb('memory://')
  await saveCatalog(db, catalog)
  app = createApp(db, tempDir())
  config.mercadoPago.accessToken = ''
  config.mercadoPago.webhookSecret = ''
  config.mercadoPago.apiUrl = mp.url
  config.transfer = { holder: 'Titular de prueba', alias: 'alias.prueba', cvu: '0000000000000000000000', cuit: '20-00000000-0' }
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = async (res: Response | Promise<Response>): Promise<any> => (await res).json()
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${++ip}`, ...headers }, body: JSON.stringify(body) })
const buyer = { name: 'Ana Pérez', email: 'Ana@Example.com', phone: '351 555-1234', address: 'Av. Siempre Viva 742', city: 'Córdoba', province: 'Córdoba', postalCode: '5000' }

describe('POST /api/cart/quote', () => {
  it('uses database prices, ignores prices sent by the browser, and lists unbuyable pieces', async () => {
    const q = await json(post('/api/cart/quote', {
      items: [{ productId: 'juego-miro', quantity: 1, price: 1 }, { productId: 'collar', quantity: 1 }, { productId: 'lampara', quantity: 1 }, { productId: 'agotada', quantity: 1 }, { productId: 'no-existe', quantity: 1 }],
      payment: 'transferencia', postalCode: '5000',
    }))
    expect(q.subtotal).toBe(108000)
    expect(q.unavailable).toEqual(['Lámpara a medida', 'Taza agotada', 'no-existe'])
    expect(q.quote).toMatchObject({ discountAmount: 5400, shippingCost: 15000, total: 117600 })
  })
  it('caps quantities at 10 and rejects an empty cart', async () => {
    expect((await json(post('/api/cart/quote', { items: [{ productId: 'collar', quantity: 99 }] }))).lines[0].quantity).toBe(10)
    expect((await post('/api/cart/quote', { items: [] })).status).toBe(400)
  })
})

describe('POST /api/orders (transfer)', () => {
  it('creates the order with frozen prices and shows the bank details on the private page', async () => {
    const res = await post('/api/orders', { items: [{ productId: 'juego-miro', quantity: 1 }, { productId: 'collar', quantity: 2 }], payment: 'transferencia', ...buyer, newsletter: true })
    expect(res.status).toBe(201)
    const created = await json(res)
    expect(created).toMatchObject({ number: 1001, total: 178000 - 8900 + 15000 })

    // Later catalog price changes don't touch the order.
    await db.query(`update products set price_ars = 1 where id = 'collar'`)
    const order = await json(app.request(`/api/orders/${created.token}`))
    expect(order).toMatchObject({ number: 1001, status: 'awaiting_transfer', firstName: 'Ana', email: 'ana@example.com', discountType: 'transfer', shippingMode: 'cordoba', total: 184100 })
    expect(order.items).toEqual([
      { productId: 'juego-miro', name: 'Juego de Desayuno Miró', artist: 'Giovanna', unitPrice: 38000, quantity: 1 },
      { productId: 'collar', name: 'Collar Perlas Barrocas', artist: 'Clarita', unitPrice: 70000, quantity: 2 },
    ])
    expect(order.transfer).toEqual(config.transfer)
    expect((await db.query('select email from newsletter_subscribers')).rows).toEqual([{ email: 'ana@example.com' }])
    expect((await app.request('/api/orders/no-existe')).status).toBe(404)
  })

  it('validates each field, the coupon, availability and the honeypot', async () => {
    const bad = await json(post('/api/orders', { items: [{ productId: 'collar', quantity: 1 }], payment: 'transferencia', ...buyer, email: 'nope', postalCode: '', phone: '12' }))
    expect(bad.fields).toEqual({ email: expect.any(String), postalCode: 'Completá tu código postal.', phone: expect.any(String) })

    const coupon = await post('/api/orders', { items: [{ productId: 'collar', quantity: 1 }], payment: 'transferencia', ...buyer, coupon: 'NOPE' })
    expect(await coupon.json()).toMatchObject({ fields: { coupon: 'Ese código no es válido. Revisalo o dejalo vacío.' } })

    const ok = await json(post('/api/orders', { items: [{ productId: 'collar', quantity: 1 }], payment: 'transferencia', ...buyer, postalCode: '1000', coupon: 'amor-al-arte-10' }))
    expect(ok.total).toBe(63000) // 10% coupon instead of 5%, shipping "a coordinar"

    expect((await post('/api/orders', { items: [{ productId: 'lampara', quantity: 1 }], payment: 'transferencia', ...buyer })).status).toBe(409)
    expect((await post('/api/orders', { items: [{ productId: 'collar', quantity: 1 }], payment: 'transferencia', ...buyer, website: 'spam' })).status).toBe(400)
    expect((await db.query('select count(*)::int n from orders')).rows[0]).toEqual({ n: 1 })
  })

  it('limits each IP to 5 orders every 10 minutes', async () => {
    const order = { items: [{ productId: 'collar', quantity: 1 }], payment: 'transferencia', ...buyer }
    const statuses = []
    for (let i = 0; i < 6; i++) statuses.push((await post('/api/orders', order, { 'x-forwarded-for': '203.0.113.9' })).status)
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429])
  })
})

describe('Mercado Pago', () => {
  it('is refused while there are no credentials', async () => {
    const res = await post('/api/orders', { items: [{ productId: 'collar', quantity: 1 }], payment: 'mercadopago', ...buyer })
    expect(res.status).toBe(400)
    expect((await json(app.request('/api/shop/config'))).mercadoPago).toBe(false)
  })

  it('creates a preference, then confirms the payment with the API (never the query string)', async () => {
    config.mercadoPago.accessToken = 'TEST-123'
    const created = await json(post('/api/orders', { items: [{ productId: 'collar', quantity: 1 }], payment: 'mercadopago', ...buyer }))
    expect(created.paymentUrl).toBe(`https://mp.example/sandbox?ref=${created.token}&amount=85000`) // 70.000 + 15.000 shipping, no transfer discount
    expect((await json(app.request(`/api/orders/${created.token}`))).status).toBe('awaiting_payment')

    // A payment for a different amount is not accepted.
    mp.payments.set('111', { status: 'approved', external_reference: created.token, transaction_amount: 1 })
    expect((await json(app.request(`/api/orders/${created.token}?payment_id=111`))).status).toBe('payment_failed')

    mp.payments.set('222', { status: 'approved', external_reference: created.token, transaction_amount: 85000 })
    expect((await json(app.request(`/api/orders/${created.token}?payment_id=222`))).status).toBe('paid')
    expect((await json(app.request(`/api/orders/${created.token}`))).transfer).toBeNull()
  })

  it('accepts webhooks only with a valid signature when a secret is set', async () => {
    config.mercadoPago.accessToken = 'TEST-123'
    config.mercadoPago.webhookSecret = 'secreto'
    const created = await json(post('/api/orders', { items: [{ productId: 'collar', quantity: 1 }], payment: 'mercadopago', ...buyer }))
    mp.payments.set('333', { status: 'approved', external_reference: created.token, transaction_amount: 85000 })
    const hook = (signature: string) => app.request('/api/payments/mercadopago/webhook?type=payment&data.id=333', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': signature, 'x-request-id': 'req-1' }, body: '{}',
    })
    expect((await hook('ts=1,v1=bad')).status).toBe(401)
    expect((await json(app.request(`/api/orders/${created.token}`))).status).toBe('awaiting_payment')
    const v1 = createHmac('sha256', 'secreto').update('id:333;request-id:req-1;ts:1;').digest('hex')
    expect((await hook(`ts=1,v1=${v1}`)).status).toBe(200)
    expect((await json(app.request(`/api/orders/${created.token}`))).status).toBe('paid')
  })
})

describe('orders in the panel', () => {
  const PASSWORD = 'una-clave-larga-123'
  const login = async (email: string) => {
    const res = await app.request('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) })
    return res.headers.get('set-cookie')!.split(';')[0]
  }

  it('the team sees everything and confirms transfers; an artist sees only her lines, and the buyer once paid', async () => {
    await createAdmin(db, 'equipo@landi.test', 'Equipo', PASSWORD)
    await createAdmin(db, 'clarita@landi.test', 'Clarita', PASSWORD, 'clarita')
    const team = await login('equipo@landi.test')
    const clarita = await login('clarita@landi.test')
    await post('/api/orders', { items: [{ productId: 'juego-miro', quantity: 1 }, { productId: 'collar', quantity: 1 }], payment: 'transferencia', ...buyer, notes: 'Envolver para regalo' })

    const [teamView] = await json(app.request('/api/admin/orders', { headers: { cookie: team } }))
    expect(teamView).toMatchObject({ number: 1001, status: 'awaiting_transfer', total: 117600, buyer: { name: 'Ana Pérez', notes: 'Envolver para regalo' } })
    expect(teamView.items).toHaveLength(2)

    const [before] = await json(app.request('/api/admin/orders', { headers: { cookie: clarita } }))
    expect(before.items.map((i: { name: string }) => i.name)).toEqual(['Collar Perlas Barrocas'])
    expect(before).toMatchObject({ itemsTotal: 70000, buyer: null })
    expect(before.total).toBeUndefined()

    expect((await app.request(`/api/admin/orders/${teamView.id}/status`, { method: 'POST', headers: { cookie: clarita, 'content-type': 'application/json' }, body: '{"status":"paid"}' })).status).toBe(403)
    expect((await app.request(`/api/admin/orders/${teamView.id}/status`, { method: 'POST', headers: { cookie: team, 'content-type': 'application/json' }, body: '{"status":"paid"}' })).status).toBe(200)

    const [after] = await json(app.request('/api/admin/orders', { headers: { cookie: clarita } }))
    expect(after).toMatchObject({ status: 'paid', buyer: { name: 'Ana Pérez', phone: '351 555-1234' } })
    expect((await json(app.request('/api/admin/overview', { headers: { cookie: clarita } }))).orders_attention).toBe(1)
  })
})
