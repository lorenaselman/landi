import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { parse, type HTMLElement } from 'node-html-parser'
import type { DB } from './db'
import { fetchWithRetry, mapLimit } from './http'
import { listProducts } from './queries'

export type ScrapedArtist = {
  slug: string
  name: string
  bio: string
  imageUrl: string
  storeUrl: string
  brand?: string
  category?: string
  techniques?: string
  joinedLabel?: string
}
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

// Top-level paths on the live site that are not creator profiles.
const RESERVED = new Set(['shop', 'carrito', 'auth', 'creadores', 'quiero-vender', 'mayorista', 'privacidad', 'terminos'])

/**
 * The profile header of a live creator page: name (h1), brand, category, bio,
 * "Técnicas: …" and "Creadora en Landi desde …". Missing lines stay empty.
 */
export function readProfile(doc: HTMLElement) {
  const section = doc.querySelector('main section') ?? doc.querySelector('main')
  const lines = (section?.querySelectorAll('p') ?? []).map((p) => p.text.trim()).filter(Boolean)
  const techniquesLine = lines.find((l) => /^t[ée]cnicas:/i.test(l))
  const joinedLabel = squash(lines.find((l) => /en landi desde/i.test(l)) ?? '')
  const rest = lines.filter((l) => l !== techniquesLine && squash(l) !== joinedLabel)
  // In order: brand, category, bio. The bio is the longest one (some profiles have none).
  const bio = rest.length > 2 ? [...rest].sort((a, b) => b.length - a.length)[0] : ''
  const [brand = '', category = ''] = rest.filter((l) => l !== bio)
  return {
    name: section?.querySelector('h1')?.text.trim(),
    fields: {
      bio: bio.replace(/\n{3,}/g, '\n\n'),
      brand: squash(brand),
      category: squash(category),
      techniques: squash((techniquesLine ?? '').replace(/^t[ée]cnicas:/i, '')),
      joinedLabel,
    },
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

  // Every creator listed in /creadores, plus any creator with pieces in the shop.
  const listed = await getHtml(`${site}/creadores`)
    .then((doc) => doc.querySelectorAll('main a[href^="/"]').map((a) => a.getAttribute('href')!.split(/[?#]/)[0].slice(1)))
    .catch(() => [] as string[])
  const storeSlugs = [...new Set([...listed.filter((s) => /^[a-z0-9-]+$/.test(s) && !RESERVED.has(s)), ...products.map((p) => p.artistSlug)].filter(Boolean))]
  const artists = await mapLimit(storeSlugs, 4, async (slug): Promise<ScrapedArtist | null> => {
    let doc: HTMLElement
    try {
      doc = await getHtml(`${site}/${slug}`)
    } catch (err) {
      if (products.some((p) => p.artistSlug === slug)) throw err
      return null // listed link that is not a profile
    }
    const ld = jsonLd(doc, 'ProfilePage') as { mainEntity?: { name?: string; image?: string } } | undefined
    const fallbackName = products.find((p) => p.artistSlug === slug)?.artistName ?? ''
    const profile = readProfile(doc)
    const name = squash(ld?.mainEntity?.name ?? profile.name ?? fallbackName)
    if (!name) return null
    return { slug, name, imageUrl: abs(ld?.mainEntity?.image ?? ''), storeUrl: `${site}/${slug}`, ...profile.fields }
  }).then((list) => list.filter((a): a is ScrapedArtist => a !== null))
  log(`${artists.length} artistas`)
  return { artists, products }
}

/**
 * Upserts the scraped catalog. Fields we curate ourselves (inspiration, Instagram)
 * are never overwritten by the import; photos that disappeared are removed.
 */
export type SyncSummary = { added: string[]; updated: string[]; removed: string[] }

export async function saveCatalog(db: DB, { artists, products }: Catalog): Promise<SyncSummary> {
  // Snapshot before writing, to report what changed.
  const before = new Map(
    (
      await db.query<{ id: string; name: string; sig: string }>(
        `select id, name, concat_ws('|', name, price_label, status, category, description, array_to_string(tags, ','),
           coalesce((select string_agg(split_part(source_url, '?', 1), ',' order by position) from product_images i where i.product_id = p.id), '')) sig
         from products p`,
      )
    ).rows.map((r) => [r.id, r]),
  )
  const sig = (p: ScrapedProduct) =>
    [p.name, p.priceLabel, p.status, p.category, p.description, p.tags.join(','), p.images.map((u) => u.split('?')[0]).join(',')].join('|')
  const seen = new Set(products.map((p) => p.id))
  const summary: SyncSummary = {
    added: products.filter((p) => !before.has(p.id)).map((p) => p.name),
    updated: products.filter((p) => before.has(p.id) && before.get(p.id)!.sig !== sig(p)).map((p) => p.name),
    removed: [...before.values()].filter((r) => !seen.has(r.id)).map((r) => r.name),
  }

  await db.transaction(async (tx) => {
    for (const a of artists) {
      await tx.query(
        `insert into artists (slug, name, bio, image_url, store_url, brand, category, techniques, joined_label, active)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, true)
         on conflict (slug) do update set name = excluded.name,
           bio = coalesce(nullif(excluded.bio, ''), artists.bio),
           image_url = excluded.image_url, store_url = excluded.store_url,
           brand = excluded.brand, category = excluded.category, techniques = excluded.techniques,
           joined_label = excluded.joined_label, active = true, updated_at = now()`,
        [a.slug, a.name, a.bio, a.imageUrl, a.storeUrl, a.brand ?? '', a.category ?? '', a.techniques ?? '', a.joinedLabel ?? ''],
      )
    }
    // Creators that left the live site stay in the database (orders and reviews point to them) but are hidden.
    await tx.query('update artists set active = false where not (slug = any($1::text[]))', [artists.map((a) => a.slug)])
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
  return summary
}

/** Writes the catalog in the frontend's products.json shape (the static fallback bundled with the site). */
export async function exportCatalogJson(db: DB, file: string) {
  const products = await listProducts(db)
  writeFileSync(file, JSON.stringify(products, null, 2) + '\n')
  return products.length
}
