import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parse } from 'node-html-parser'
import { createApp } from '../app'
import { createAdmin } from '../auth'
import { readProfile, saveCatalog, scrapeCatalog, type Catalog } from '../catalog'
import { openDb, type DB } from '../db'
import { origin, tempDir } from './helpers'

// Same markup as a live profile (landiamano.com/aldu), trimmed.
const profileHtml = (name: string, lines: string[]) => `<!doctype html><html><head>
<script type="application/ld+json">${JSON.stringify({ '@type': 'ProfilePage', mainEntity: { name, image: `/img/${name}.png` } })}</script>
</head><body><main><section><div><div><img src="/img/x.png" alt="${name}"></div><div><h1>${name}</h1>
<div><a href="#resenas"><span>Nuevo<span>· 0 reseñas</span></span></a></div>${lines.map((l) => `<p>${l}</p>`).join('')}</div></div></section>
<section><h2>Sus piezas</h2><p>0 piezas</p><section id="resenas"><p>Reseñas de la tienda</p></section></section></main></body></html>`

const BIO = 'Aldu lleva toda la vida haciendo cosas con las manos. De chica fue a clases de mosaiquismo.'

describe('readProfile', () => {
  it('reads brand, category, bio, techniques and "en Landi desde" like the live profile', () => {
    const doc = parse(profileHtml('Aldu', ['Espejos de Mosaicos', 'Hogar', BIO, '<span>Técnicas:</span> Mosaiquismo', 'Creadora en Landi desde Agosto 2026']))
    expect(readProfile(doc)).toEqual({
      name: 'Aldu',
      fields: { brand: 'Espejos de Mosaicos', category: 'Hogar', bio: BIO, techniques: 'Mosaiquismo', joinedLabel: 'Creadora en Landi desde Agosto 2026' },
    })
  })
  it('leaves missing lines empty instead of guessing', () => {
    const doc = parse(profileHtml('Facu', ['Proyecto Curvo', 'Hogar', 'Creadora en Landi desde Septiembre 2026']))
    expect(readProfile(doc).fields).toEqual({ brand: 'Proyecto Curvo', category: 'Hogar', bio: '', techniques: '', joinedLabel: 'Creadora en Landi desde Septiembre 2026' })
  })
})

let cleanup: (() => Promise<void>)[] = []
afterEach(async () => {
  for (const fn of cleanup) await fn()
  cleanup = []
})

describe('scrapeCatalog with /creadores', () => {
  it('imports creators listed in /creadores even without pieces, and skips links that are not profiles', async () => {
    const o = await origin({
      '/shop': '<main></main>',
      '/creadores': '<main><a href="/aldu">Ver perfil</a><a href="/quiero-vender">Vender</a><a href="/roto">x</a></main>',
      '/aldu': profileHtml('Aldu', ['Espejos de Mosaicos', 'Hogar', BIO, 'Técnicas: Mosaiquismo', 'Creadora en Landi desde Agosto 2026']),
    })
    cleanup.push(o.close)
    const { artists } = await scrapeCatalog(o.url)
    expect(artists).toEqual([
      {
        slug: 'aldu', name: 'Aldu', bio: BIO, brand: 'Espejos de Mosaicos', category: 'Hogar', techniques: 'Mosaiquismo',
        joinedLabel: 'Creadora en Landi desde Agosto 2026', imageUrl: `${o.url}/img/Aldu.png`, storeUrl: `${o.url}/aldu`,
      },
    ])
  })
})

/* ── API ─────────────────────────────────────────────────────── */

const p = (id: string, artistSlug: string, artistName: string, position: number) => ({
  id, name: `Pieza ${id}`, priceLabel: '$ 10.000', priceArs: 10000, category: 'Hogar', tags: [], status: 'Disponible', description: '',
  url: `https://s/shop/${id}`, artistSlug, artistName, position, images: [],
})
const catalog: Catalog = {
  artists: [
    { slug: 'aldu', name: 'Aldu', bio: BIO, imageUrl: '', storeUrl: 'https://s/aldu', brand: 'Espejos de Mosaicos', category: 'Hogar', techniques: 'Mosaiquismo', joinedLabel: 'Creadora en Landi desde Agosto 2026' },
    { slug: 'mabel', name: 'Mabel', bio: 'Velas de soja.', imageUrl: '', storeUrl: 'https://s/mabel', brand: 'Amaika Velas', category: 'Velas' },
    { slug: 'facu', name: 'Facu', bio: '', imageUrl: '', storeUrl: 'https://s/facu', brand: 'Proyecto Curvo', category: 'Hogar' },
  ],
  products: [p('espejo', 'aldu', 'Aldu', 0), p('vela', 'mabel', 'Mabel', 1), p('vela-2', 'mabel', 'Mabel', 2)],
}

let db: DB
let app: ReturnType<typeof createApp>
beforeEach(async () => {
  db = await openDb('memory://')
  await saveCatalog(db, catalog)
  app = createApp(db, tempDir())
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = async (res: Response | Promise<Response>): Promise<any> => (await res).json()
const send = (path: string, body: unknown, cookie?: string, method = 'POST') =>
  app.request(path, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) })
const buyer = { name: 'Ana Pérez', email: 'ana@example.com', phone: '351 555-1234', address: 'Calle 1', city: 'Córdoba', province: 'Córdoba', postalCode: '5000' }

async function team() {
  await createAdmin(db, 'equipo@landi.test', 'Equipo', 'una-clave-larga-123')
  const res = await send('/api/admin/login', { email: 'equipo@landi.test', password: 'una-clave-larga-123' })
  return res.headers.get('set-cookie')!.split(';')[0]
}
async function paidOrder(cookie: string, items = [{ productId: 'espejo', quantity: 1 }, { productId: 'vela', quantity: 1 }]) {
  const order = await json(send('/api/orders', { items, payment: 'transferencia', ...buyer }))
  const { id } = (await db.query<{ id: number }>('select id from orders where token = $1', [order.token])).rows[0]
  expect((await send(`/api/admin/orders/${id}/status`, { status: 'paid' }, cookie)).status).toBe(200)
  return order.token as string
}

describe('GET /api/creators', () => {
  it('lists active creators with brand and pieces (those with pieces first), and hides the ones that left', async () => {
    const list = await json(app.request('/api/creators'))
    expect(list.map((c: { slug: string }) => c.slug)).toEqual(['aldu', 'mabel', 'facu'])
    expect(list[0]).toMatchObject({ name: 'Aldu', brand: 'Espejos de Mosaicos', category: 'Hogar', techniques: 'Mosaiquismo', pieces: 1, reviews: { count: 0, average: 0 } })

    await saveCatalog(db, { artists: catalog.artists.slice(0, 2), products: catalog.products })
    expect((await json(app.request('/api/creators'))).map((c: { slug: string }) => c.slug)).toEqual(['aldu', 'mabel'])
    expect((await app.request('/api/creators/facu')).status).toBe(404)
  })

  it('returns a profile with her pieces in shop order', async () => {
    const mabel = await json(app.request('/api/creators/mabel'))
    expect(mabel).toMatchObject({ slug: 'mabel', brand: 'Amaika Velas', pieces: 2, reviewList: [], breakdown: [5, 4, 3, 2, 1].map((rating) => ({ rating, count: 0 })) })
    expect(mabel.products.map((x: { id: string }) => x.id)).toEqual(['vela', 'vela-2'])
    expect(mabel.products[0].artist.slug).toBe('mabel')
  })
})

describe('buyer reviews', () => {
  it('only paid orders can review, only artists in the order, once each; shown after approval', async () => {
    const cookie = await team()
    // Not paid yet.
    const pending = await json(send('/api/orders', { items: [{ productId: 'espejo', quantity: 1 }], payment: 'transferencia', ...buyer }))
    expect((await send(`/api/orders/${pending.token}/reviews`, { artist: 'aldu', rating: 5 })).status).toBe(403)
    expect((await json(app.request(`/api/orders/${pending.token}`))).reviews).toEqual([])

    const token = await paidOrder(cookie)
    expect((await json(app.request(`/api/orders/${token}`))).reviews).toEqual([
      { slug: 'aldu', name: 'Aldu', review: null },
      { slug: 'mabel', name: 'Mabel', review: null },
    ])
    expect(await json(send(`/api/orders/${token}/reviews`, { artist: 'aldu', rating: 7, body: 'x'.repeat(1001) }))).toMatchObject({ fields: { rating: expect.any(String), body: expect.any(String) } })
    expect((await send(`/api/orders/${token}/reviews`, { artist: 'facu', rating: 5 })).status).toBe(400)
    expect((await send('/api/orders/no-existe/reviews', { artist: 'aldu', rating: 5 })).status).toBe(404)

    const ok = await send(`/api/orders/${token}/reviews`, { artist: 'aldu', rating: 5, body: '  Hermoso espejo, llegó perfecto.  ' })
    expect(ok.status).toBe(201)
    expect((await send(`/api/orders/${token}/reviews`, { artist: 'aldu', rating: 1 })).status).toBe(409)
    expect((await json(app.request(`/api/orders/${token}`))).reviews[0].review).toEqual({ rating: 5, status: 'pending' })

    // Pending reviews don't show on the profile.
    expect((await json(app.request('/api/creators/aldu'))).reviewList).toEqual([])
    const queue = await json(app.request('/api/admin/reviews', { headers: { cookie } }))
    expect(queue[0]).toMatchObject({ artist_slug: 'aldu', author: 'Ana', body: 'Hermoso espejo, llegó perfecto.', status: 'pending', order_number: expect.any(Number) })
    expect((await json(app.request('/api/admin/overview', { headers: { cookie } }))).reviews_pending).toBe(1)

    expect((await send(`/api/admin/reviews/${queue[0].id}/status`, { status: 'approved' }, cookie)).status).toBe(200)
    const aldu = await json(app.request('/api/creators/aldu'))
    expect(aldu.reviews).toEqual({ count: 1, average: 5 })
    expect(aldu.reviewList).toEqual([expect.objectContaining({ rating: 5, author: 'Ana', body: 'Hermoso espejo, llegó perfecto.' })])
    expect(aldu.breakdown[0]).toEqual({ rating: 5, count: 1 })
  })

  it('artists see reviews about them but cannot moderate', async () => {
    const cookie = await team()
    const token = await paidOrder(cookie)
    await send(`/api/orders/${token}/reviews`, { artist: 'mabel', rating: 4, author: 'Ana P.' })
    const { url } = await json(send('/api/admin/artists/aldu/invite', {}, cookie))
    const accepted = await send(`/api/admin/invitations/${url.split('/').pop()}/accept`, { email: 'aldu@landi.test', password: 'una-clave-larga-123' })
    const alduCookie = accepted.headers.get('set-cookie')!.split(';')[0]
    expect(await json(app.request('/api/admin/reviews', { headers: { cookie: alduCookie } }))).toEqual([])
    const [review] = await json(app.request('/api/admin/reviews', { headers: { cookie } }))
    expect((await send(`/api/admin/reviews/${review.id}/status`, { status: 'approved' }, alduCookie)).status).toBe(403)
  })
})

describe('profile edits', () => {
  it('brand and techniques written in the panel win and survive the next import', async () => {
    const cookie = await team()
    const res = await send('/api/admin/artists/aldu', { brand: 'Aldu Mosaicos', techniques: 'Mosaiquismo y vitrofusión' }, cookie, 'PATCH')
    expect(await json(res)).toMatchObject({ brand: 'Aldu Mosaicos', techniques: 'Mosaiquismo y vitrofusión' })
    expect((await send('/api/admin/artists/aldu', { brand: 'x'.repeat(61) }, cookie, 'PATCH')).status).toBe(400)
    await saveCatalog(db, catalog)
    expect(await json(app.request('/api/creators/aldu'))).toMatchObject({ brand: 'Aldu Mosaicos', techniques: 'Mosaiquismo y vitrofusión', category: 'Hogar' })
  })
})
