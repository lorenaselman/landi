// pnpm images:warm — generate every WebP size for every photo ahead of time,
// so no visitor ever waits for the first resize.
import { config } from '../config'
import { openDb } from '../db'
import { mapLimit } from '../http'
import { getVariant } from '../images'

const db = await openDb()
const ids = (await db.query<{ id: string }>('select id from product_images order by product_id, position')).rows.map((r) => r.id)
const jobs = ids.flatMap((id) => config.widths.map((w) => ({ id, w })))
const t0 = Date.now()
let failed = 0
await mapLimit(jobs, 8, async ({ id, w }, i) => {
  try {
    await getVariant(db, id, w)
  } catch (err) {
    failed++
    console.warn('  ✗', id, w, err instanceof Error ? err.message : err)
  }
  if ((i + 1) % 200 === 0) console.log(`  ${i + 1}/${jobs.length}`)
})
const { rows } = await db.query<{ n: number; mb: number }>('select count(*)::int n, round(sum(bytes) / 1e6, 1)::float mb from image_variants')
console.log(`Listo: ${jobs.length - failed}/${jobs.length} versiones en ${((Date.now() - t0) / 1000).toFixed(1)}s · ${rows[0].n} guardadas (${rows[0].mb} MB)`)
await db.close()
