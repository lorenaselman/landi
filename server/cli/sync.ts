// pnpm db:sync — one command to bring everything up to date:
// import the live catalog, cache new photos, generate every size, refresh products.json.
import { join } from 'node:path'
import { exportCatalogJson, saveCatalog, scrapeCatalog } from '../catalog'
import { config } from '../config'
import { openDb } from '../db'
import { mapLimit } from '../http'
import { getVariant } from '../images'

const db = await openDb()
const t0 = Date.now()
const catalog = await scrapeCatalog(config.sourceSite, console.log)
const summary = await saveCatalog(db, catalog)

const ids = (await db.query<{ id: string }>('select id from product_images')).rows.map((r) => r.id)
const jobs = ids.flatMap((id) => config.widths.map((w) => ({ id, w })))
const failed = new Set<string>()
await mapLimit(jobs, 8, async ({ id, w }) => {
  if (failed.has(id)) return
  try {
    await getVariant(db, id, w)
  } catch {
    failed.add(id)
  }
})
await exportCatalogJson(db, join(config.root, 'src/data/products.json'))

const list = (label: string, names: string[]) =>
  console.log(`${label}: ${names.length}${names.length ? '\n  · ' + names.slice(0, 12).join('\n  · ') + (names.length > 12 ? `\n  · …y ${names.length - 12} más` : '') : ''}`)
console.log(`\nResumen (${((Date.now() - t0) / 1000).toFixed(1)}s) · ${catalog.products.length} productos, ${catalog.artists.length} artistas`)
list('Nuevos', summary.added)
list('Cambiados', summary.updated)
list('Eliminados', summary.removed)
console.log(`Fotos: ${ids.length - failed.size} listas${failed.size ? `, ${failed.size} con error (ver el panel → Fotos)` : ''}`)
await db.close()
