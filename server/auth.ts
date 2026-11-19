import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto'
import type { Context, MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { config } from './config'
import type { DB } from './db'

const scrypt = (password: string, salt: Buffer, keylen: number, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) => scryptCb(password, salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))))

export const SESSION_COOKIE = 'landi_session'
const SESSION_HOURS = 12
const N = 16384
const R = 8
const P = 1

export type Admin = { id: number; email: string; name: string }
type Env = { Variables: { admin: Admin } }

/** scrypt with a random salt, stored as scrypt$N$r$p$salt$hash. */
export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const hash = await scrypt(password, salt, 64, { N, r: R, p: P })
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${hash.toString('base64')}`
}

export async function verifyPassword(password: string, stored: string) {
  const [kind, n, r, p, salt, hash] = stored.split('$')
  if (kind !== 'scrypt') return false
  const expected = Buffer.from(hash, 'base64')
  const actual = await scrypt(password, Buffer.from(salt, 'base64'), expected.length, { N: Number(n), r: Number(r), p: Number(p) })
  return timingSafeEqual(actual, expected)
}

export function validatePassword(password: string) {
  if (password.length < 10) return 'La contraseña tiene que tener al menos 10 caracteres.'
  return null
}

export async function createAdmin(db: DB, email: string, name: string, password: string) {
  const problem = validatePassword(password)
  if (problem) throw new Error(problem)
  const { rows } = await db.query<Admin>(
    'insert into admin_users (email, name, password_hash) values ($1, $2, $3) returning id, email, name',
    [email.trim().toLowerCase(), name.trim(), await hashPassword(password)],
  )
  return rows[0]
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

/** Failed logins per email+IP: 5 tries per 15 minutes. */
const failures = new Map<string, { count: number; until: number }>()
const WINDOW_MS = 15 * 60_000
export function loginBlocked(key: string) {
  const f = failures.get(key)
  return !!f && f.count >= 5 && f.until > Date.now()
}
function noteFailure(key: string) {
  const f = failures.get(key)
  const fresh = !f || f.until < Date.now()
  failures.set(key, { count: fresh ? 1 : f.count + 1, until: Date.now() + WINDOW_MS })
}

// Same cost whether or not the email exists, so timing doesn't reveal accounts.
const DUMMY_HASH = hashPassword(randomBytes(12).toString('hex'))

export async function login(db: DB, c: Context, email: string, password: string): Promise<Admin | null> {
  const key = `${email.trim().toLowerCase()}|${c.req.header('x-forwarded-for') ?? 'local'}`
  const { rows } = await db.query<Admin & { password_hash: string }>(
    'select id, email, name, password_hash from admin_users where email = $1',
    [email.trim().toLowerCase()],
  )
  const user = rows[0]
  const ok = await verifyPassword(password, user?.password_hash ?? (await DUMMY_HASH))
  if (!user || !ok) {
    noteFailure(key)
    return null
  }
  failures.delete(key)

  const token = randomBytes(32).toString('base64url')
  await db.query(`insert into admin_sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '${SESSION_HOURS} hours')`, [sha256(token), user.id])
  await db.query('update admin_users set last_login_at = now() where id = $1', [user.id])
  await db.query('delete from admin_sessions where expires_at < now()')
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Strict',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_HOURS * 3600,
  })
  return { id: user.id, email: user.email, name: user.name }
}

export async function logout(db: DB, c: Context) {
  const token = getCookie(c, SESSION_COOKIE)
  if (token) await db.query('delete from admin_sessions where token_hash = $1', [sha256(token)])
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
}

/** Requires a valid session; rejects cross-site writes. */
export function requireAdmin(db: DB): MiddlewareHandler<Env> {
  return async (c, next) => {
    if (c.req.method !== 'GET') {
      const origin = c.req.header('origin')
      const trusted = !origin || new URL(origin).host === c.req.header('host') || config.allowedOrigins.includes(origin)
      if (!trusted) return c.json({ error: 'Origen no permitido.' }, 403)
    }
    const token = getCookie(c, SESSION_COOKIE)
    if (!token) return c.json({ error: 'Iniciá sesión para continuar.' }, 401)
    const { rows } = await db.query<Admin>(
      `select u.id, u.email, u.name from admin_sessions s join admin_users u on u.id = s.user_id
       where s.token_hash = $1 and s.expires_at > now()`,
      [sha256(token)],
    )
    if (!rows[0]) return c.json({ error: 'Tu sesión venció. Iniciá sesión de nuevo.' }, 401)
    c.set('admin', rows[0])
    await next()
  }
}
