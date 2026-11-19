import { PGlite } from '@electric-sql/pglite'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { config } from './config'

export type DB = PGlite

/**
 * Opens the database and applies pending migrations from server/migrations.
 * Locally this is PGlite (PostgreSQL compiled to WebAssembly, no install needed);
 * the SQL is plain PostgreSQL, so it runs unchanged on Supabase or any Postgres.
 */
export async function openDb(dir = config.databaseDir): Promise<DB> {
  if (!dir.startsWith('memory://')) mkdirSync(dir, { recursive: true })
  const db = new PGlite(dir)
  await migrate(db)
  return db
}

async function migrate(db: DB) {
  await db.exec('create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())')
  const done = new Set((await db.query<{ name: string }>('select name from schema_migrations')).rows.map((r) => r.name))
  const folder = resolve(import.meta.dirname, 'migrations')
  for (const file of readdirSync(folder).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue
    await db.transaction(async (tx) => {
      await tx.exec(readFileSync(join(folder, file), 'utf8'))
      await tx.query('insert into schema_migrations (name) values ($1)', [file])
    })
  }
}
