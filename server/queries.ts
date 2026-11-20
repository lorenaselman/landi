import type { DB } from './db'

const TODO = 'TODO: confirm with artist'

/** A product in the exact shape the frontend uses (see src/lib/products.ts). */
export type ApiProduct = {
  id: string
  name: string
  price: string
  images: string[]
  category: string
  tags: string[]
  status: string
  description: string
  inspiration: string
  url: string
  ratio: number
  artist: { slug: string; name: string; bio: string; image: string; store: string; instagram: string }
  media: { id: string; width: number | null; height: number | null; color: string | null; blur: string | null }[]
}

type Row = {
  id: string; name: string; price_label: string; category: string; tags: string[]; status: string
  description: string; inspiration: string; url: string
  a_slug: string; a_name: string; a_bio: string; a_image: string; a_store: string; a_instagram: string
  media: { id: string; source_url: string; width: number | null; height: number | null; color: string | null; blur: string | null }[] | null
}

const COLS = `
  p.id, p.name, p.price_label, p.category, p.tags, p.status, p.description, p.inspiration, p.url,
         a.slug a_slug, a.name a_name, coalesce(nullif(a.bio_override, ''), a.bio) a_bio, a.image_url a_image, a.store_url a_store, a.instagram a_instagram,
         (select json_agg(json_build_object('id', i.id, 'source_url', i.source_url, 'width', i.width, 'height', i.height,
                 'color', i.dominant_color, 'blur', i.blur_data_url) order by i.position)
            from product_images i where i.product_id = p.id) media`
const SELECT = `select ${COLS} from products p join artists a on a.slug = p.artist_slug`

function toApi(r: Row): ApiProduct {
  const media = r.media ?? []
  const first = media[0]
  return {
    id: r.id,
    name: r.name,
    price: r.price_label,
    images: media.map((m) => m.source_url),
    category: r.category,
    tags: r.tags,
    status: r.status,
    description: r.description,
    inspiration: r.inspiration || TODO,
    url: r.url,
    ratio: first?.width && first.height ? Math.round((first.width / first.height) * 1000) / 1000 : 0.8,
    artist: { slug: r.a_slug, name: r.a_name, bio: r.a_bio || TODO, image: r.a_image, store: r.a_store, instagram: r.a_instagram || TODO },
    media: media.map(({ id, width, height, color, blur }) => ({ id, width, height, color, blur })),
  }
}

/** Products in shop order, optionally filtered by category/tag and artist name. */
export async function listProducts(db: DB, { category, artist }: { category?: string | null; artist?: string | null } = {}) {
  const { rows } = await db.query<Row>(
    `${SELECT}
     where ($1::text is null or p.category = $1 or $1 = any(p.tags))
       and ($2::text is null or a.name = $2)
     order by p.position`,
    [category || null, artist || null],
  )
  return rows.map(toApi)
}

export async function getProduct(db: DB, id: string) {
  const { rows } = await db.query<Row>(`${SELECT} where p.id = $1`, [id])
  return rows[0] ? toApi(rows[0]) : null
}

export async function listArtists(db: DB) {
  const { rows } = await db.query<{ slug: string; name: string; image: string; count: number }>(
    `select a.slug, a.name, a.image_url image, count(p.id)::int count
     from artists a left join products p on p.artist_slug = a.slug
     group by a.slug having count(p.id) > 0 order by a.name`,
  )
  return rows
}

/** Categories and tags with how many products carry each. */
export async function listCategories(db: DB) {
  const { rows } = await db.query<{ name: string; count: number }>(
    `select name, count(distinct id)::int count from (
       select id, category name from products where category <> ''
       union all select id, unnest(tags) from products
     ) t where name <> 'Otro' group by name order by name`,
  )
  return rows
}

/** Accent-insensitive, lowercase words, like landi_fold() in SQL. */
export const searchWords = (q: string) =>
  q
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w.length > 0)
    .slice(0, 6)

/**
 * Search products and artists. Every word must match: as a substring (ignoring
 * accents) or, for words of 4+ letters, within 1–2 typos of a word in the text.
 * Name matches rank first.
 */
export async function search(db: DB, q: string, limit = 8) {
  const words = searchWords(q)
  if (!words.length) return { products: [], artists: [] }

  const { rows } = await db.query<Row & { rank: number }>(
    `with q as (select unnest($1::text[]) w),
     hay as (
       select p.id, landi_fold(p.name) name_f,
              landi_fold(p.name || ' ' || p.category || ' ' || array_to_string(p.tags, ' ') || ' ' || a.name) all_f
       from products p join artists a on a.slug = p.artist_slug
     ),
     matched as (
       select h.id,
              sum(case when h.name_f like q.w || '%' or h.name_f like '% ' || q.w || '%' then 3
                       when h.name_f like '%' || q.w || '%' then 2 else 1 end) rank
       from hay h cross join q
       where h.all_f like '%' || q.w || '%'
          or (length(q.w) >= 4 and exists (
                select 1 from regexp_split_to_table(h.all_f, '[^a-z0-9]+') t
                where length(t) >= 3 and levenshtein(t, q.w) <= case when length(q.w) >= 7 then 2 else 1 end))
       group by h.id
       having count(*) = (select count(*) from q)
     )
     select m.rank, ${COLS}
     from matched m join products p on p.id = m.id join artists a on a.slug = p.artist_slug
     order by m.rank desc, similarity(landi_fold(p.name), $2) desc, p.position
     limit $3`,
    [words, words.join(' '), limit],
  )

  const artists = (await listArtists(db)).filter((a) => {
    const name = searchWords(a.name).join(' ')
    return words.every((w) => name.includes(w) || name.split(' ').some((t) => w.length >= 4 && levenshtein(t, w) <= 1))
  })
  return { products: rows.map(toApi), artists }
}

function levenshtein(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]
    d[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j]
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return d[b.length]
}

/** A creator as shown in /creadores and on her profile (same fields as the live site). */
export type ApiCreator = {
  slug: string
  name: string
  brand: string
  category: string
  bio: string
  techniques: string
  joinedLabel: string
  image: string
  instagram: string
  pieces: number
  reviews: { count: number; average: number }
}

type CreatorRow = {
  slug: string; name: string; brand: string; category: string; bio: string; techniques: string; joined_label: string
  image: string; instagram: string; pieces: number; review_count: number; review_avg: number | null
}

const CREATOR_SELECT = `
  select a.slug, a.name,
         coalesce(nullif(a.brand_override, ''), a.brand) brand, a.category,
         coalesce(nullif(a.bio_override, ''), a.bio) bio,
         coalesce(nullif(a.techniques_override, ''), a.techniques) techniques,
         a.joined_label, a.image_url image, a.instagram,
         (select count(*)::int from products p where p.artist_slug = a.slug) pieces,
         (select count(*)::int from reviews r where r.artist_slug = a.slug and r.status = 'approved') review_count,
         (select avg(rating)::float from reviews r where r.artist_slug = a.slug and r.status = 'approved') review_avg
  from artists a`

const toCreator = (r: CreatorRow): ApiCreator => ({
  slug: r.slug,
  name: r.name,
  brand: r.brand,
  category: r.category,
  bio: r.bio,
  techniques: r.techniques,
  joinedLabel: r.joined_label,
  image: r.image,
  instagram: r.instagram,
  pieces: r.pieces,
  reviews: { count: r.review_count, average: r.review_avg ? Math.round(r.review_avg * 10) / 10 : 0 },
})

/** Every active creator, those with pieces first, then by name. */
export async function listCreators(db: DB) {
  const { rows } = await db.query<CreatorRow>(`${CREATOR_SELECT} where a.active order by (select count(*) from products p where p.artist_slug = a.slug) = 0, a.name`)
  return rows.map(toCreator)
}

/** One creator's profile: her fields, pieces in shop order, approved reviews and the 1–5 star breakdown. */
export async function getCreator(db: DB, slug: string) {
  const row = (await db.query<CreatorRow>(`${CREATOR_SELECT} where a.slug = $1 and a.active`, [slug])).rows[0]
  if (!row) return null
  const { rows: productRows } = await db.query<Row>(`${SELECT} where p.artist_slug = $1 order by p.position`, [slug])
  const { rows: reviews } = await db.query<{ id: number; rating: number; body: string; author: string; created_at: Date }>(
    `select id, rating, body, author, created_at from reviews
     where artist_slug = $1 and status = 'approved' order by created_at desc limit 50`,
    [slug],
  )
  const { rows: stars } = await db.query<{ rating: number; n: number }>(
    `select rating, count(*)::int n from reviews where artist_slug = $1 and status = 'approved' group by rating`,
    [slug],
  )
  const breakdown = [5, 4, 3, 2, 1].map((rating) => ({ rating, count: stars.find((s) => s.rating === rating)?.n ?? 0 }))
  return {
    ...toCreator(row),
    products: productRows.map(toApi),
    reviewList: reviews.map((r) => ({ id: r.id, rating: r.rating, body: r.body, author: r.author, createdAt: r.created_at })),
    breakdown,
  }
}
