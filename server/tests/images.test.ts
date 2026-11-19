import { existsSync } from 'node:fs'
import sharp from 'sharp'
import { afterEach, describe, expect, it } from 'vitest'
import { createApp } from '../app'
import { openDb, type DB } from '../db'
import { ensureOriginal, getVariant, OriginUnavailable, snapWidth } from '../images'
import { origin, samplePhoto, tempDir } from './helpers'

const ID = '0123456789abcdef'

async function seed(db: DB, sourceUrl: string) {
  await db.query(`insert into artists (slug, name) values ('mabel', 'Mabel')`)
  await db.query(`insert into products (id, name, price_label, url, artist_slug, position) values ('vela', 'Vela', '$ 1', 'x', 'mabel', 0)`)
  await db.query(`insert into product_images (id, product_id, position, source_url) values ($1, 'vela', 0, $2)`, [ID, sourceUrl])
}

let cleanup: (() => Promise<void>)[] = []
afterEach(async () => {
  for (const fn of cleanup) await fn()
  cleanup = []
})

describe('snapWidth', () => {
  it('rounds up to the next generated width and caps at the largest', () => {
    expect(snapWidth(300)).toBe(320)
    expect(snapWidth(640)).toBe(640)
    expect(snapWidth(5000)).toBe(1600)
    expect(snapWidth(NaN)).toBe(640)
  })
})

describe('image pipeline', () => {
  it('downloads the original once, records metadata, and serves resized WebP from cache', async () => {
    const photo = await samplePhoto()
    const o = await origin({ '/photo.jpg': photo })
    cleanup.push(o.close)
    const db = await openDb('memory://')
    const storage = tempDir()
    await seed(db, `${o.url}/photo.jpg?token=abc`)

    const v = await getVariant(db, ID, 300, storage)
    expect(v.width).toBe(320)
    const meta = await sharp(v.file).metadata()
    expect(meta.format).toBe('webp')
    expect(meta.width).toBe(320)

    const row = (await db.query<{ status: string; width: number; height: number; dominant_color: string; blur_data_url: string }>('select * from product_images')).rows[0]
    expect(row).toMatchObject({ status: 'ready', width: 1200, height: 1600, dominant_color: expect.stringMatching(/^#[0-9a-f]{6}$/) })
    expect(row.blur_data_url).toMatch(/^data:image\/webp;base64,/)

    // Same size again, and a new size: no new download.
    await getVariant(db, ID, 320, storage)
    await getVariant(db, ID, 1024, storage)
    expect(o.hits['/photo.jpg']).toBe(1)
  })

  it('keeps working from the cached original when the origin goes down', async () => {
    const o = await origin({ '/photo.jpg': await samplePhoto() })
    const db = await openDb('memory://')
    const storage = tempDir()
    await seed(db, `${o.url}/photo.jpg`)
    await ensureOriginal(db, ID, storage)
    await o.close()

    const v = await getVariant(db, ID, 640, storage)
    expect(existsSync(v.file)).toBe(true)
  })

  it('marks the photo as failed when the origin keeps erroring', async () => {
    const o = await origin({ '/photo.jpg': 500 })
    cleanup.push(o.close)
    const db = await openDb('memory://')
    await seed(db, `${o.url}/photo.jpg`)

    await expect(getVariant(db, ID, 320, tempDir())).rejects.toBeInstanceOf(OriginUnavailable)
    expect(o.hits['/photo.jpg']).toBe(3) // first try + 2 retries
    const row = (await db.query<{ status: string; last_error: string }>('select status, last_error from product_images')).rows[0]
    expect(row).toEqual({ status: 'failed', last_error: 'HTTP 500' })
  })

  it('shares one download between simultaneous requests for the same photo', async () => {
    const o = await origin({ '/photo.jpg': await samplePhoto() })
    cleanup.push(o.close)
    const db = await openDb('memory://')
    const storage = tempDir()
    await seed(db, `${o.url}/photo.jpg`)

    await Promise.all([160, 320, 640, 1024, 1600].map((w) => getVariant(db, ID, w, storage)))
    expect(o.hits['/photo.jpg']).toBe(1)
  })
})

describe('GET /api/images/:id', () => {
  it('returns WebP with a long-lived cache header, 404 for unknown ids, 502 when the origin is down', async () => {
    const o = await origin({ '/photo.jpg': await samplePhoto(), '/broken.jpg': 503 })
    cleanup.push(o.close)
    const db = await openDb('memory://')
    await seed(db, `${o.url}/photo.jpg`)
    await db.query(`insert into product_images (id, product_id, position, source_url) values ('fedcba9876543210', 'vela', 1, $1)`, [`${o.url}/broken.jpg`])
    const app = createApp(db, tempDir())

    const ok = await app.request(`/api/images/${ID}?w=640`)
    expect(ok.status).toBe(200)
    expect(ok.headers.get('content-type')).toBe('image/webp')
    expect(ok.headers.get('cache-control')).toContain('immutable')

    expect((await app.request('/api/images/ffffffffffffffff?w=640')).status).toBe(404)
    expect((await app.request('/api/images/not-an-id')).status).toBe(404)
    expect((await app.request('/api/images/fedcba9876543210?w=640')).status).toBe(502)
  })
})
