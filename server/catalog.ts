import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { parse, type HTMLElement } from 'node-html-parser'
import type { DB } from './db'
import { fetchWithRetry, mapLimit } from './http'

export type ScrapedArtist = { slug: string; name: string; bio: string; imageUrl: string; storeUrl: string }
export type ScrapedProduct = {
  id: string
  name: string
  priceLabel: string
  priceArs: number | null
  category: string
  tags: string[]
  status: string
  description: string
  url: string
  artistSlug: string
  artistName: string
  position: number
  images: string[]
}
export type Catalog = { artists: ScrapedArtist[]; products: ScrapedProduct[] }

const TODO = 'TODO: confirm with artist'
const STATUS_FROM_SCHEMA: Record<string, string> = {
  InStock: 'Disponible',
  PreOrder: 'Por encargo',
  BackOrder: 'Por encargo',
  OutOfStock: 'Agotado',
  SoldOut: 'Agotado',
}

/** Stable id for a product photo: product + URL without its (rotating) signature query string. */
export const imageId = (productId: string, url: string) =>
  createHash('sha1').update(`${productId}|${url.split('?')[0]}`).digest('hex').slice(0, 16)

const formatArs = (n: number) => '$ ' + Math.round(n).toLocaleString('es-AR')
const squash = (s: string) => s.replace(/\s+/g, ' ').trim()

function jsonLd(doc: HTMLElement, type: string): Record<string, unknown> | undefined {
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(s.text)
      if (data?.['@type'] === type) return data
    } catch {
      /* ignore malformed blocks */
    }
  }
}

async function getHtml(url: string) {
  const res = await fetchWithRetry(url)
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return parse(await res.text())
}

/** Reads the public shop: every product page, then every artist profile it links to. */
export async function scrapeCatalog(site: string, log: (msg: string) => void = () => {}): Promise<Catalog> {
  const abs = (u: string) => (!u ? '' : u.startsWith('http') ? u : site + u)
  const shop = await getHtml(`${site}/shop`)
  const slugs = [...new Set(shop.querySelectorAll('a[href^="/shop/"]').map((a) => a.getAttribute('href')!.split('?')[0].replace('/shop/', '')))]
  log(`${slugs.length} productos en ${site}/shop`)

  const products = await mapLimit(slugs, 6, async (slug, position): Promise<ScrapedProduct> => {
    const doc = await getHtml(`${site}/shop/${slug}`)
    const ld = jsonLd(doc, 'Product') as
      | { name?: string; description?: string; image?: string | string[]; category?: string; keywords?: string; brand?: { name?: string }; offers?: { price?: number; lowPrice?: number; availability?: string } }
      | undefined
    if (!ld?.name) throw new Error(`${slug}: no product data`)

    // Full description lives in the "Descripción" accordion (the JSON-LD copy is truncated).
    const heading = doc.querySelectorAll('h3').find((h) => h.text.trim() === 'Descripción')
    const region = heading?.parentNode?.querySelector('[role=region]')
    const description = (region?.text ?? ld.description ?? '').trim()

    const leafStatus = doc
      .querySelectorAll('main *')
      .find((e) => e.childNodes.every((c) => c.nodeType === 3) && /^(disponible|por encargo|agotado|sin stock)$/i.test(e.text.trim()))
      ?.text.trim()
    const schemaStatus = STATUS_FROM_SCHEMA[(ld.offers?.availability ?? '').split('/').pop() ?? '']
    const status = leafStatus ? leafStatus[0].toUpperCase() + leafStatus.slice(1).toLowerCase() : (schemaStatus ?? '')

    const low = ld.offers?.lowPrice
    const price = ld.offers?.price
    const priceArs = low ?? price ?? null
    let priceLabel = priceArs == null ? '' : formatArs(priceArs)
    if (priceLabel && (low != null || status === 'Por encargo')) priceLabel = `Desde ${priceLabel}`

    const store = doc.querySelectorAll('main a[href$="#resenas"]')[0]?.getAttribute('href')?.replace('#resenas', '') ?? ''
    const listed = (Array.isArray(ld.image) ? ld.image : ld.image ? [ld.image] : []).map(abs)
    const images = listed.filter((u, i) => listed.findIndex((v) => imageId(slug, v) === imageId(slug, u)) === i)

    return {
      id: slug,
      name: squash(ld.name),
      priceLabel,
      priceArs: priceArs == null ? null : Math.round(priceArs),
      category: (ld.category ?? '').trim(),
      tags: (ld.keywords ?? '')
        .split(',')
        .map((k) => k.trim())
        .filter((k) => k && !['regalo personalizado', 'hecho a mano'].includes(k.toLowerCase())),
      status,
      description,
      url: `${site}/shop/${slug}`,
      artistSlug: store.replace(/^\//, ''),
      artistName: squash(ld.brand?.name ?? ''),
      position,
      images,
    }
  })

  const storeSlugs = [...new Set(products.map((p) => p.artistSlug).filter(Boolean))]
  const artists = await mapLimit(storeSlugs, 4, async (slug): Promise<ScrapedArtist> => {
    const doc = await getHtml(`${site}/${slug}`)
    const ld = jsonLd(doc, 'ProfilePage') as { mainEntity?: { name?: string; image?: string } } | undefined
    const bio = doc
      .querySelectorAll('main p')
      .map((p) => p.text.trim())
      .sort((a, b) => b.length - a.length)[0]
    const fallbackName = products.find((p) => p.artistSlug === slug)?.artistName ?? slug
    return {
      slug,
      name: squash(ld?.mainEntity?.name ?? fallbackName),
      bio: bio ?? '',
      imageUrl: abs(ld?.mainEntity?.image ?? ''),
      storeUrl: `${site}/${slug}`,
    }
  })
  log(`${artists.length} artistas`)
  return { artists, products }
}

/**
 * Upserts the scraped catalog. Fields we curate ourselves (inspiration, Instagram)
 * are never overwritten by the import; photos that disappeared are removed.
 */
export async function saveCatalog(db: DB, { artists, products }: Catalog) {
  await db.transaction(async (tx) => {
    for (const a of artists) {
      await tx.query(
        `insert into artists (slug, name, bio, image_url, store_url) values ($1, $2, $3, $4, $5)
         on conflict (slug) do update set name = excluded.name,
           bio = coalesce(nullif(excluded.bio, ''), artists.bio),
           image_url = excluded.image_url, store_url = excluded.store_url, updated_at = now()`,
        [a.slug, a.name, a.bio, a.imageUrl, a.storeUrl],
      )
    }
    for (const p of products) {
      await tx.query(
        `insert into products (id, name, price_label, price_ars, category, tags, status, description, url, artist_slug, position)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         on conflict (id) do update set name = excluded.name, price_label = excluded.price_label,
           price_ars = excluded.price_ars, category = excluded.category, tags = excluded.tags,
           status = excluded.status, description = excluded.description, url = excluded.url,
           artist_slug = excluded.artist_slug, position = excluded.position, updated_at = now()`,
        [p.id, p.name, p.priceLabel, p.priceArs, p.category, p.tags, p.status, p.description, p.url, p.artistSlug, p.position],
      )
      const ids = p.images.map((u) => imageId(p.id, u))
      await tx.query('delete from product_images where product_id = $1 and not (id = any($2::text[]))', [p.id, ids])
      // Free the (product, position) slots before renumbering.
      await tx.query('update product_images set position = -1 - position where product_id = $1', [p.id])
      for (const [position, url] of p.images.entries()) {
        await tx.query(
          `insert into product_images (id, product_id, position, source_url) values ($1, $2, $3, $4)
           on conflict (id) do update set product_id = excluded.product_id, position = excluded.position,
             source_url = excluded.source_url`,
          [ids[position], p.id, position, url],
        )
      }
    }
    // Products no longer listed on the live shop.
    await tx.query('delete from products where not (id = any($1::text[]))', [products.map((p) => p.id)])
  })
}

export type ExportedImage = { id: string; width: number | null; height: number | null; color: string | null; blur: string | null }

/** Writes the catalog in the frontend's products.json shape, plus `media` for the image loader. */
export async function exportCatalogJson(db: DB, file: string) {
  const products = (
    await db.query<{
      id: string; name: string; price_label: string; category: string; tags: string[]; status: string
      description: string; inspiration: string; url: string
      a_name: string; a_bio: string; a_image: string; a_store: string; a_instagram: string
    }>(
      `select p.*, a.name a_name, a.bio a_bio, a.image_url a_image, a.store_url a_store, a.instagram a_instagram
       from products p join artists a on a.slug = p.artist_slug order by p.position`,
    )
  ).rows
  const images = (
    await db.query<{ id: string; product_id: string; source_url: string; width: number | null; height: number | null; dominant_color: string | null; blur_data_url: string | null }>(
      'select id, product_id, source_url, width, height, dominant_color, blur_data_url from product_images order by product_id, position',
    )
  ).rows

  const out = products.map((p) => {
    const own = images.filter((i) => i.product_id === p.id)
    const first = own[0]
    return {
      id: p.id,
      name: p.name,
      price: p.price_label,
      images: own.map((i) => i.source_url),
      category: p.category,
      tags: p.tags,
      status: p.status,
      description: p.description,
      inspiration: p.inspiration || TODO,
      url: p.url,
      ratio: first?.width && first.height ? Math.round((first.width / first.height) * 1000) / 1000 : 0.8,
      artist: { name: p.a_name, bio: p.a_bio || TODO, image: p.a_image, store: p.a_store, instagram: p.a_instagram || TODO },
      media: own.map((i): ExportedImage => ({ id: i.id, width: i.width, height: i.height, color: i.dominant_color, blur: i.blur_data_url })),
    }
  })
  writeFileSync(file, JSON.stringify(out, null, 2) + '\n')
  return out.length
}
