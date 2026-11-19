import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')

export const config = {
  root,
  port: Number(process.env.PORT ?? 8787),
  /** PGlite data directory; 'memory://' for an in-memory database (tests). */
  databaseDir: process.env.DATABASE_DIR ?? resolve(root, 'server/data/pgdata'),
  /** Originals and generated variants live here. */
  storageDir: process.env.STORAGE_DIR ?? resolve(root, 'server/storage'),
  /** Public site the catalog is imported from. */
  sourceSite: process.env.SOURCE_SITE ?? 'https://landiamano.com',
  /** Widths we generate; requests snap up to the nearest one. */
  widths: [160, 320, 640, 1024, 1600] as const,
}
