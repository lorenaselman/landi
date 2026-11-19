import { beforeEach, describe, expect, it } from 'vitest'
import { normalizeInstagram } from '../admin'
import { createApp } from '../app'
import { createAdmin, hashPassword, verifyPassword } from '../auth'
import { saveCatalog, type Catalog } from '../catalog'
import { openDb, type DB } from '../db'
import { tempDir } from './helpers'

const product = (id: string, name: string, artistSlug: string, artistName: string, extra: Partial<Catalog['products'][number]> = {}) => ({
  id, name, priceLabel: '$ 1.000', priceArs: 1000, category: 'Hogar', tags: [] as string[], status: 'Disponible',
  description: '', url: `https://s/shop/${id}`, artistSlug, artistName, position: 0, images: [], ...extra,
})
const catalog: Catalog = {
  artists: [
    { slug: 'giovanna', name: 'Giovanna', bio: '', imageUrl: '', storeUrl: '' },
    { slug: 'mabel', name: 'Mabel', bio: '', imageUrl: '', storeUrl: '' },
  ],
  products: [
    product('taza-shine', 'Taza con Plato de Cerámica', 'giovanna', 'Giovanna', { category: 'Cerámica', tags: ['Tazas'], position: 0 }),
    product('ensaladera', 'Ensaladera de Cerámica', 'giovanna', 'Giovanna', { category: 'Cerámica', position: 1 }),
    product('vela-tierra', 'Vela Tierra Madre', 'mabel', 'Mabel', { category: 'Velas', position: 2 }),
  ],
}

let db: DB
let app: ReturnType<typeof createApp>
beforeEach(async () => {
  db = await openDb('memory://')
  await saveCatalog(db, catalog)
  app = createApp(db, tempDir())
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const body = async (res: Response | Promise<Response>): Promise<any> => (await res).json()

const json = (body: unknown, cookie?: string) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: JSON.stringify(body),
})
async function signIn(email = `ana${Math.random().toString(36).slice(2, 7)}@landi.test`) {
  await createAdmin(db, email, 'Ana', 'una-clave-larga-123')
  const res = await app.request('/api/admin/login', json({ email, password: 'una-clave-larga-123' }))
  expect(res.status).toBe(200)
  const cookie = res.headers.get('set-cookie')!
  expect(cookie).toMatch(/landi_session=.+HttpOnly/i)
  expect(cookie).toMatch(/SameSite=Strict/i)
  return cookie.split(';')[0]
}

describe('public catalog API', () => {
  it('lists products in shop order and filters by category and artist', async () => {
    const all = await body(app.request('/api/products'))
    expect(all.map((p: { id: string }) => p.id)).toEqual(['taza-shine', 'ensaladera', 'vela-tierra'])
    expect(all[0]).toMatchObject({ price: '$ 1.000', inspiration: 'TODO: confirm with artist', artist: { name: 'Giovanna' }, media: [] })
    expect(await body(app.request('/api/products?categoria=Tazas'))).toHaveLength(1)
    expect(await body(app.request('/api/products?artista=Mabel'))).toHaveLength(1)
    expect((await app.request('/api/products/nope')).status).toBe(404)
    expect(await body(app.request('/api/artists'))).toEqual([
      { slug: 'giovanna', name: 'Giovanna', image: '', count: 2 },
      { slug: 'mabel', name: 'Mabel', image: '', count: 1 },
    ])
  })

  it('searches ignoring accents and tolerating typos, name matches first', async () => {
    const names = async (q: string) =>
      ((await body(app.request(`/api/search?q=${encodeURIComponent(q)}`))).products as { name: string }[]).map((p) => p.name)
    // Equal rank (both have the word in the name): the closer, shorter name comes first.
    expect(await names('ceramica')).toEqual(['Ensaladera de Cerámica', 'Taza con Plato de Cerámica'])
    // A name match outranks a match on artist or category only.
    expect(await names('madre velas')).toEqual(['Vela Tierra Madre'])
    expect(await names('tasa')).toEqual(['Taza con Plato de Cerámica'])
    expect(await names('vela madre')).toEqual(['Vela Tierra Madre'])
    expect(await names('giovana')).toHaveLength(2)
    expect(await names('xyzw')).toEqual([])
    const artists = (await body(app.request('/api/search?q=mabel'))).artists
    expect(artists).toEqual([{ slug: 'mabel', name: 'Mabel', image: '', count: 1 }])
  })
})

describe('admin auth', () => {
  it('hashes passwords with scrypt and verifies them', async () => {
    const h = await hashPassword('una-clave-larga-123')
    expect(h).toMatch(/^scrypt\$/)
    expect(await verifyPassword('una-clave-larga-123', h)).toBe(true)
    expect(await verifyPassword('otra', h)).toBe(false)
  })

  it('rejects short passwords, wrong credentials and anonymous requests', async () => {
    await expect(createAdmin(db, 'x@landi.test', 'X', 'corta')).rejects.toThrow(/10 caracteres/)
    await createAdmin(db, 'bea@landi.test', 'Bea', 'una-clave-larga-123')
    expect((await app.request('/api/admin/login', json({ email: 'bea@landi.test', password: 'mal' }))).status).toBe(401)
    expect((await app.request('/api/admin/login', json({ email: 'nadie@landi.test', password: 'mal' }))).status).toBe(401)
    expect((await app.request('/api/admin/overview')).status).toBe(401)
    expect((await app.request('/api/admin/products/vela-tierra', { method: 'PATCH', body: '{}' })).status).toBe(401)
  })

  it('locks an email after 5 failed attempts', async () => {
    await createAdmin(db, 'lock@landi.test', 'Lock', 'una-clave-larga-123')
    for (let i = 0; i < 5; i++) await app.request('/api/admin/login', json({ email: 'lock@landi.test', password: 'mal' }))
    const res = await app.request('/api/admin/login', json({ email: 'lock@landi.test', password: 'una-clave-larga-123' }))
    expect(res.status).toBe(429)
  })

  it('logs out by deleting the session', async () => {
    const cookie = await signIn()
    expect((await app.request('/api/admin/me', { headers: { cookie } })).status).toBe(200)
    await app.request('/api/admin/logout', { method: 'POST', headers: { cookie } })
    expect((await app.request('/api/admin/me', { headers: { cookie } })).status).toBe(401)
  })

  it('blocks writes from another site', async () => {
    const cookie = await signIn()
    const res = await app.request('http://landi.local/api/admin/products/vela-tierra', {
      method: 'PATCH',
      headers: { cookie, 'content-type': 'application/json', origin: 'https://evil.example', host: 'landi.local' },
      body: JSON.stringify({ inspiration: 'x' }),
    })
    expect(res.status).toBe(403)
  })
})

describe('admin content editing', () => {
  it('saves inspiration and Instagram, records history, and the public API shows them', async () => {
    const cookie = await signIn('carla@landi.test')
    const patch = (path: string, body: unknown) =>
      app.request(`/api/admin${path}`, { method: 'PATCH', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) })

    expect((await body(app.request('/api/admin/overview', { headers: { cookie } })))).toMatchObject({ missing_inspiration: 3, missing_instagram: 2 })

    expect((await patch('/products/vela-tierra', { inspiration: '  El monte en otoño.  ' })).status).toBe(200)
    expect((await patch('/artists/mabel', { instagram: 'https://www.instagram.com/Mabel.Velas/?hl=es' })).status).toBe(200)
    expect((await patch('/artists/mabel', { instagram: 'no válido!' })).status).toBe(400)
    expect((await patch('/products/vela-tierra', { inspiration: 'x'.repeat(1201) })).status).toBe(400)
    expect((await patch('/products/nope', { inspiration: 'x' })).status).toBe(404)

    const vela = await body(app.request('/api/products/vela-tierra'))
    expect(vela).toMatchObject({ inspiration: 'El monte en otoño.', artist: { instagram: 'mabel.velas' } })

    const pending = await body(app.request('/api/admin/products?pendientes=1', { headers: { cookie } }))
    expect(pending.map((p: { id: string }) => p.id)).not.toContain('vela-tierra')

    const history = await body(app.request('/api/admin/history', { headers: { cookie } }))
    expect(history.map((h: { field: string; new_value: string; editor: string }) => [h.field, h.new_value, h.editor])).toEqual([
      ['instagram', 'mabel.velas', 'Ana'],
      ['inspiration', 'El monte en otoño.', 'Ana'],
    ])
    expect((await app.request('/api/admin/products', { headers: { cookie } })).headers.get('cache-control')).toBe('no-store')
  })

  it('the importer never overwrites what the panel saved', async () => {
    await db.query(`update products set inspiration = 'Guardado en el panel' where id = 'ensaladera'`)
    const summary = await saveCatalog(db, {
      ...catalog,
      products: catalog.products.map((p) => (p.id === 'ensaladera' ? { ...p, priceLabel: '$ 2.000' } : p)).filter((p) => p.id !== 'vela-tierra'),
    })
    expect(summary).toEqual({ added: [], updated: ['Ensaladera de Cerámica'], removed: ['Vela Tierra Madre'] })
    const row = (await db.query<{ inspiration: string; price_label: string }>(`select inspiration, price_label from products where id = 'ensaladera'`)).rows[0]
    expect(row).toEqual({ inspiration: 'Guardado en el panel', price_label: '$ 2.000' })
  })
})

describe('normalizeInstagram', () => {
  it.each([
    ['@mabel.velas', 'mabel.velas'],
    ['Mabel_Velas', 'mabel_velas'],
    ['instagram.com/botania.arte/', 'botania.arte'],
    ['', ''],
  ])('%s → %s', (input, value) => expect(normalizeInstagram(input)).toEqual({ value }))
  it.each(['con espacio', '.empieza', 'termina.', 'dos..puntos', 'a'.repeat(31)])('rejects %s', (input) =>
    expect(normalizeInstagram(input)).toHaveProperty('error'),
  )
})
