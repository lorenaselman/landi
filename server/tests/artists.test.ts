import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../app'
import { createAdmin } from '../auth'
import { saveCatalog, type Catalog } from '../catalog'
import { openDb, type DB } from '../db'
import { tempDir } from './helpers'

const p = (id: string, name: string, artistSlug: string, artistName: string, position: number) => ({
  id, name, priceLabel: '$ 1', priceArs: 1, category: 'Hogar', tags: [], status: 'Disponible', description: '',
  url: `https://s/shop/${id}`, artistSlug, artistName, position, images: [],
})
const catalog: Catalog = {
  artists: [
    { slug: 'mabel', name: 'Mabel', bio: 'Bio importada de Mabel', imageUrl: '', storeUrl: '' },
    { slug: 'botania', name: 'Maru', bio: 'Bio de Maru', imageUrl: '', storeUrl: '' },
  ],
  products: [p('vela', 'Vela Tierra Madre', 'mabel', 'Mabel', 0), p('dije', 'Dije Margarita', 'botania', 'Maru', 1)],
}

let db: DB
let app: ReturnType<typeof createApp>
beforeEach(async () => {
  db = await openDb('memory://')
  await saveCatalog(db, catalog)
  app = createApp(db, tempDir())
})

const PASSWORD = 'una-clave-larga-123'
const req = (path: string, init: { method?: string; body?: unknown; cookie?: string } = {}) =>
  app.request(`/api/admin${path}`, {
    method: init.method ?? 'GET',
    headers: { ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(init.cookie ? { cookie: init.cookie } : {}) },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  })
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = async (res: Response | Promise<Response>): Promise<any> => (await res).json()
const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0]

async function team() {
  const email = `equipo${Math.random().toString(36).slice(2, 7)}@landi.test`
  await createAdmin(db, email, 'Equipo', PASSWORD)
  return cookieOf(await req('/login', { method: 'POST', body: { email, password: PASSWORD } }))
}
/** Invite an artist and accept the link; returns her session cookie. */
async function artist(slug: string, teamCookie: string, email = `${slug}${Math.random().toString(36).slice(2, 6)}@landi.test`) {
  const { url } = await json(req(`/artists/${slug}/invite`, { method: 'POST', cookie: teamCookie }))
  const token = url.split('/').pop()
  const res = await req(`/invitations/${token}/accept`, { method: 'POST', body: { email, password: PASSWORD } })
  expect(res.status).toBe(200)
  return cookieOf(res)
}

describe('invitations', () => {
  it('the team invites, the artist accepts once and gets her own account', async () => {
    const t = await team()
    const invite = await json(req('/artists/mabel/invite', { method: 'POST', cookie: t }))
    expect(invite.url).toMatch(/\/admin\/invitacion\/[\w-]{20,}$/)
    const token = invite.url.split('/').pop()

    expect(await json(req(`/invitations/${token}`))).toEqual({ artist: 'Mabel' })
    expect((await req(`/invitations/${token}/accept`, { method: 'POST', body: { email: 'mal', password: PASSWORD } })).status).toBe(400)
    expect((await req(`/invitations/${token}/accept`, { method: 'POST', body: { email: 'mabel@landi.test', password: 'corta' } })).status).toBe(400)

    const ok = await req(`/invitations/${token}/accept`, { method: 'POST', body: { email: 'Mabel@Landi.test', password: PASSWORD } })
    expect(await ok.json()).toMatchObject({ email: 'mabel@landi.test', name: 'Mabel', role: 'artist', artistSlug: 'mabel' })
    expect(await json(req('/me', { cookie: cookieOf(ok) }))).toMatchObject({ role: 'artist', artistName: 'Mabel' })

    // Used links can't be reused; she logs in with her password from now on.
    expect((await req(`/invitations/${token}`)).status).toBe(410)
    expect((await req(`/invitations/${token}/accept`, { method: 'POST', body: { email: 'otra@landi.test', password: PASSWORD } })).status).toBe(410)
    expect((await req('/login', { method: 'POST', body: { email: 'mabel@landi.test', password: PASSWORD } })).status).toBe(200)
  })

  it('rejects unknown and expired links, and emails that already have an account', async () => {
    const t = await team()
    expect((await req('/invitations/no-existe')).status).toBe(410)
    const { url } = await json(req('/artists/mabel/invite', { method: 'POST', cookie: t }))
    await db.query(`update artist_invitations set expires_at = now() - interval '1 minute'`)
    expect(await json(req(`/invitations/${url.split('/').pop()}`))).toEqual({ error: expect.stringMatching(/venció/) })

    await artist('mabel', t, 'mabel@landi.test')
    const second = await json(req('/artists/mabel/invite', { method: 'POST', cookie: t }))
    const dup = await req(`/invitations/${second.url.split('/').pop()}/accept`, { method: 'POST', body: { email: 'mabel@landi.test', password: PASSWORD } })
    expect(dup.status).toBe(409)
  })

  it('removing access deletes her accounts, sessions and pending links', async () => {
    const t = await team()
    const mabel = await artist('mabel', t)
    const pending = await json(req('/artists/mabel/invite', { method: 'POST', cookie: t }))
    expect(await json(req('/artists/mabel/access', { method: 'DELETE', cookie: t }))).toEqual({ slug: 'mabel', removedAccounts: 1 })
    expect((await req('/me', { cookie: mabel })).status).toBe(401)
    expect((await req(`/invitations/${pending.url.split('/').pop()}`)).status).toBe(410)
  })
})

describe('artist permissions', () => {
  it('an artist only sees and edits her own pieces and profile', async () => {
    const t = await team()
    const mabel = await artist('mabel', t)

    const pieces = await json(req('/products', { cookie: mabel }))
    expect(pieces.map((x: { id: string }) => x.id)).toEqual(['vela'])
    expect((await json(req('/artists', { cookie: mabel }))).map((a: { slug: string }) => a.slug)).toEqual(['mabel'])
    expect(await json(req('/overview', { cookie: mabel }))).toMatchObject({ products: 1, missing_inspiration: 1, artists: 1 })

    expect((await req('/products/vela', { method: 'PATCH', cookie: mabel, body: { inspiration: 'El monte en otoño' } })).status).toBe(200)
    expect((await req('/products/dije', { method: 'PATCH', cookie: mabel, body: { inspiration: 'hackeo' } })).status).toBe(403)
    expect((await req('/artists/botania', { method: 'PATCH', cookie: mabel, body: { instagram: 'hackeo' } })).status).toBe(403)

    // Team-only actions.
    expect((await req('/artists/mabel/invite', { method: 'POST', cookie: mabel })).status).toBe(403)
    expect((await req('/artists/botania/access', { method: 'DELETE', cookie: mabel })).status).toBe(403)
    expect((await req('/images', { cookie: mabel })).status).toBe(403)

    const untouched = (await db.query<{ inspiration: string }>(`select inspiration from products where id = 'dije'`)).rows[0]
    expect(untouched.inspiration).toBe('')
  })

  it('her bio edit is public, survives the importer, and history shows her name', async () => {
    const t = await team()
    const mabel = await artist('mabel', t)
    const res = await req('/artists/mabel', { method: 'PATCH', cookie: mabel, body: { bio: 'Hago velas desde 2021.', instagram: '@Mabel.Velas' } })
    expect(await res.json()).toEqual({ slug: 'mabel', instagram: 'mabel.velas', bio: 'Hago velas desde 2021.', brand: '', techniques: '' })

    await saveCatalog(db, catalog) // re-import with the old bio
    const pub = await json(app.request('/api/products/vela'))
    expect(pub.artist).toMatchObject({ bio: 'Hago velas desde 2021.', instagram: 'mabel.velas' })

    // Clearing her bio falls back to the imported one.
    await req('/artists/mabel', { method: 'PATCH', cookie: mabel, body: { bio: '' } })
    expect((await json(app.request('/api/products/vela'))).artist.bio).toBe('Bio importada de Mabel')

    const history = await json(req('/history', { cookie: mabel }))
    expect(history.map((h: { field: string }) => h.field)).toEqual(['bio', 'bio', 'instagram'])
    expect(new Set(history.map((h: { editor: string }) => h.editor))).toEqual(new Set(['Mabel']))

    // The team sees everyone's history; Maru's history is empty for Mabel.
    await req('/products/dije', { method: 'PATCH', cookie: t, body: { inspiration: 'Flores de mi jardín' } })
    expect((await json(req('/history', { cookie: mabel }))).some((h: { entity_id: string }) => h.entity_id === 'dije')).toBe(false)
    expect((await json(req('/history', { cookie: t }))).some((h: { entity_id: string }) => h.entity_id === 'dije')).toBe(true)
  })
})
