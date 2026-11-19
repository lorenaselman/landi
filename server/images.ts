import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import { config } from './config'
import type { DB } from './db'
import { fetchWithRetry } from './http'

export class ImageNotFound extends Error {}
export class OriginUnavailable extends Error {}

type ImageRow = { id: string; source_url: string; status: string; width: number | null }

/** Small semaphore so a burst of requests can't open hundreds of origin downloads or sharp jobs. */
function limiter(max: number) {
  let active = 0
  const queue: (() => void)[] = []
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((r) => queue.push(r))
    active++
    try {
      return await fn()
    } finally {
      active--
      queue.shift()?.()
    }
  }
}
const downloads = limiter(6)
const encodes = limiter(Math.max(2, availableParallelism() - 1))
/** Identical concurrent requests share one job. */
const inFlight = new Map<string, Promise<unknown>>()
function once<T>(key: string, job: () => Promise<T>): Promise<T> {
  const running = inFlight.get(key) as Promise<T> | undefined
  if (running) return running
  const p = job().finally(() => inFlight.delete(key))
  inFlight.set(key, p)
  return p
}

/** Snap a requested width up to the nearest width we generate. */
export function snapWidth(requested: number): number {
  const w = Number.isFinite(requested) && requested > 0 ? requested : 640
  return config.widths.find((x) => x >= w) ?? config.widths[config.widths.length - 1]
}

const originalPath = (storage: string, id: string) => join(storage, 'originals', id)
const variantPath = (id: string, width: number) => join('variants', id, `${width}.webp`)

function write(file: string, data: Buffer) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, data)
}

/**
 * Returns the original photo, downloading it once and keeping it on disk, so the
 * site keeps working when the origin (Supabase storage) is slow or down. The first
 * download also records size, dominant color and a tiny blurred preview.
 */
export async function ensureOriginal(db: DB, id: string, storage = config.storageDir): Promise<Buffer> {
  const file = originalPath(storage, id)
  const row = (await db.query<ImageRow>('select id, source_url, status, width from product_images where id = $1', [id])).rows[0]
  if (!row) throw new ImageNotFound(id)
  if (existsSync(file) && row.status === 'ready') return readFileSync(file)

  return once(`orig:${id}`, async () => {
    try {
      const data = existsSync(file)
        ? readFileSync(file)
        : await downloads(async () => {
            const res = await fetchWithRetry(row.source_url, { timeoutMs: 20_000, retries: 2 })
            if (!res.ok) throw new Error(`HTTP ${res.status}`)
            return Buffer.from(await res.arrayBuffer())
          })
      const meta = await describe(data)
      write(file, data)
      await db.query(
        `update product_images set status = 'ready', width = $2, height = $3, dominant_color = $4,
           blur_data_url = $5, last_error = null, fetched_at = now() where id = $1`,
        [id, meta.width, meta.height, meta.color, meta.blur],
      )
      return data
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      await db.query(`update product_images set status = 'failed', last_error = $2 where id = $1`, [id, message])
      throw new OriginUnavailable(`${id}: ${message}`)
    }
  })
}

/** Size (after EXIF rotation), dominant color and a ~16px blurred WebP preview. */
export async function describe(data: Buffer) {
  const upright = sharp(data, { failOn: 'none' }).rotate()
  const { data: px, info } = await upright.clone().resize(1, 1, { fit: 'cover' }).raw().toBuffer({ resolveWithObject: true })
  const meta = await sharp(data).metadata()
  const swap = (meta.orientation ?? 1) >= 5
  const hex = (n: number) => n.toString(16).padStart(2, '0')
  const blur = await upright.clone().resize(16, 16, { fit: 'inside' }).webp({ quality: 40 }).toBuffer()
  return {
    width: (swap ? meta.height : meta.width) ?? null,
    height: (swap ? meta.width : meta.height) ?? null,
    color: info.channels >= 3 ? `#${hex(px[0])}${hex(px[1])}${hex(px[2])}` : `#${hex(px[0]).repeat(3)}`,
    blur: `data:image/webp;base64,${blur.toString('base64')}`,
  }
}

/** Returns a resized WebP for the image, generating and storing it on first request. */
export async function getVariant(db: DB, id: string, requestedWidth: number, storage = config.storageDir) {
  const width = snapWidth(requestedWidth)
  const rel = variantPath(id, width)
  const abs = join(storage, rel)
  const known = (await db.query('select 1 from image_variants where image_id = $1 and width = $2', [id, width])).rows.length > 0
  if (known && existsSync(abs)) return { file: abs, width }

  return once(`var:${id}:${width}`, async () => {
    const original = await ensureOriginal(db, id, storage)
    const out = await encodes(() =>
      sharp(original, { failOn: 'none' })
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: width >= 1024 ? 78 : 72, effort: 4 })
        .toBuffer(),
    )
    write(abs, out)
    await db.query(
      `insert into image_variants (image_id, width, path, bytes) values ($1, $2, $3, $4)
       on conflict (image_id, width, format) do update set path = excluded.path, bytes = excluded.bytes, created_at = now()`,
      [id, width, rel, out.length],
    )
    return { file: abs, width }
  })
}
