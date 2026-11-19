// pnpm db:import — read landiamano.com, save the catalog in PostgreSQL, cache every
// original photo (with size, color and blurred preview), then refresh products.json.
import { join } from 'node:path'
import { exportCatalogJson, saveCatalog, scrapeCatalog } from '../catalog'
import { config } from '../config'
import { openDb } from '../db'
import { mapLimit } from '../http'
import { ensureOriginal } from '../images'

const skipImages = process.argv.includes('--no-images')
const db = await openDb()
const t0 = Date.now()

const catalog = await scrapeCatalog(config.sourceSite, console.log)
await saveCatalog(db, catalog)
console.log(`Guardado: ${catalog.products.length} productos, ${catalog.artists.length} artistas`)

if (!skipImages) {
  const pending = (await db.query<{ id: string }>("select id from product_images where status <> 'ready'")).rows
  let failed = 0
  await mapLimit(pending, 6, async ({ id }, i) => {
    try {
      await ensureOriginal(db, id)
    } catch (err) {
      failed++
      console.warn('  ✗', err instanceof Error ? err.message : err)
    }
    if ((i + 1) % 25 === 0) console.log(`  fotos ${i + 1}/${pending.length}`)
  })
  console.log(`Fotos originales: ${pending.length - failed} nuevas guardadas, ${failed} con error`)
}

const n = await exportCatalogJson(db, join(config.root, 'src/data/products.json'))
console.log(`products.json actualizado (${n} productos) en ${((Date.now() - t0) / 1000).toFixed(1)}s`)
await db.close()
