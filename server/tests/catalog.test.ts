import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { exportCatalogJson, imageId, saveCatalog, scrapeCatalog, type Catalog } from '../catalog'
import { openDb } from '../db'
import { origin, tempDir } from './helpers'

const productPage = (name: string, extra = '') => `<!doctype html><html><head>
<script type="application/ld+json">${JSON.stringify({
  '@type': 'Product', name, description: 'Corta…', category: 'Velas', keywords: 'Velas, Hogar, regalo personalizado',
  brand: { name: 'Mabel' }, image: ['/img/a.webp', 'https://cdn.example/b.jpg?token=1', 'https://cdn.example/b.jpg?token=2'],
  offers: { lowPrice: 41900, availability: 'https://schema.org/PreOrder' },
})}</script></head><body><main>
<h3>Descripción</h3><div><div role="region">Vela de soja hecha a mano, con mecha de algodón.</div></div>
<a href="/mabel#resenas">Reseñas</a>${extra}</main></body></html>`

let cleanup: (() => Promise<void>)[] = []
afterEach(async () => {
  for (const fn of cleanup) await fn()
  cleanup = []
})

describe('scrapeCatalog', () => {
  it('reads products and artists from the shop pages', async () => {
    const o = await origin({
      '/shop': '<main><a href="/shop/vela-tierra">x</a><a href="/shop/vela-tierra?ref=1">y</a></main>',
      '/shop/vela-tierra': productPage('Vela  Tierra Madre'),
      '/mabel': `<script type="application/ld+json">${JSON.stringify({ '@type': 'ProfilePage', mainEntity: { name: 'Mabel', image: '/img/mabel.jpg' } })}</script>
        <main><section><h1>Mabel</h1><p>Amaika Velas</p><p>Velas</p><p>Empecé hace 3 años, como un pasatiempo.</p><p>Creadora en Landi desde Septiembre 2026</p></section></main>`,
    })
    cleanup.push(o.close)
    const { products, artists } = await scrapeCatalog(o.url)

    expect(products).toHaveLength(1)
    expect(products[0]).toMatchObject({
      id: 'vela-tierra',
      name: 'Vela Tierra Madre',
      priceLabel: 'Desde $ 41.900',
      priceArs: 41900,
      status: 'Por encargo',
      category: 'Velas',
      tags: ['Velas', 'Hogar'],
      description: 'Vela de soja hecha a mano, con mecha de algodón.',
      artistSlug: 'mabel',
    })
    // Relative URLs become absolute; the same photo with a different signature is kept once.
    expect(products[0].images).toEqual([`${o.url}/img/a.webp`, 'https://cdn.example/b.jpg?token=1'])
    expect(artists).toEqual([{
      slug: 'mabel', name: 'Mabel', bio: 'Empecé hace 3 años, como un pasatiempo.', imageUrl: `${o.url}/img/mabel.jpg`, storeUrl: `${o.url}/mabel`,
      brand: 'Amaika Velas', category: 'Velas', techniques: '', joinedLabel: 'Creadora en Landi desde Septiembre 2026',
    }])
  })
})

describe('saveCatalog + exportCatalogJson', () => {
  const catalog = (images: string[], name = 'Vela'): Catalog => ({
    artists: [{ slug: 'mabel', name: 'Mabel', bio: 'Bio', imageUrl: '', storeUrl: 'https://s/mabel' }],
    products: [{ id: 'vela', name, priceLabel: '$ 1.000', priceArs: 1000, category: 'Velas', tags: [], status: 'Disponible', description: 'D', url: 'https://s/shop/vela', artistSlug: 'mabel', artistName: 'Mabel', position: 0, images }],
  })

  it('updates live data but never overwrites curated fields, and drops vanished photos', async () => {
    const db = await openDb('memory://')
    await saveCatalog(db, catalog(['https://cdn/a.jpg', 'https://cdn/b.jpg']))
    await db.query(`update products set inspiration = 'El monte en otoño'`)
    await db.query(`update artists set instagram = 'mabel.velas'`)

    await saveCatalog(db, catalog(['https://cdn/b.jpg'], 'Vela nueva'))
    const p = (await db.query<{ name: string; inspiration: string }>('select name, inspiration from products')).rows[0]
    expect(p).toEqual({ name: 'Vela nueva', inspiration: 'El monte en otoño' })
    const imgs = (await db.query<{ id: string; position: number }>('select id, position from product_images')).rows
    expect(imgs).toEqual([{ id: imageId('vela', 'https://cdn/b.jpg'), position: 0 }])

    const file = join(tempDir(), 'products.json')
    await exportCatalogJson(db, file)
    const [out] = JSON.parse(readFileSync(file, 'utf8'))
    expect(out).toMatchObject({
      id: 'vela', name: 'Vela nueva', price: '$ 1.000', inspiration: 'El monte en otoño',
      images: ['https://cdn/b.jpg'],
      artist: { name: 'Mabel', instagram: 'mabel.velas' },
      media: [{ id: imageId('vela', 'https://cdn/b.jpg'), width: null, color: null }],
    })
  })
})
