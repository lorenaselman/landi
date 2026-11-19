import { PGlite } from '@electric-sql/pglite'
import { fuzzystrmatch } from '@electric-sql/pglite/contrib/fuzzystrmatch'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { config } from './config'

export type DB = PGlite

/**
 * Opens the database and applies pending migrations from server/migrations.
 * Locally this is PGlite (PostgreSQL compiled to WebAssembly, no install needed);
 * the SQL is plain PostgreSQL, so it runs unchanged on Supabase or any Postgres.
 */
export async function openDb(dir = config.databaseDir): Promise<DB> {
  if (!dir.startsWith('memory://')) {
    mkdirSync(dir, { recursive: true })
    lock(dir)
  }
  const db = new PGlite(dir, { extensions: { pg_trgm, fuzzystrmatch } })
  await migrate(db)
  return db
}

/**
 * The local PGlite database can only be open in one process at a time; a second
 * one could corrupt it. (A hosted Postgres in production doesn't have this limit.)
 */
function lock(dir: string) {
  const file = `${dir}.lock`
  if (existsSync(file)) {
    const pid = Number(readFileSync(file, 'utf8'))
    const alive = (() => {
      try {
        process.kill(pid, 0)
        return pid !== process.pid
      } catch {
        return false
      }
    })()
    if (alive) {
      throw new Error(`La base de datos ya está abierta en otro proceso (pid ${pid}), probablemente "pnpm dev". Cerralo y volvé a correr este comando.`)
    }
  }
  writeFileSync(file, String(process.pid))
  const release = () => {
    try {
      if (readFileSync(file, 'utf8') === String(process.pid)) rmSync(file)
    } catch {
      /* already gone */
    }
  }
  process.once('exit', release)
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => (release(), process.exit(130)))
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
