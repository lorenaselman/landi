import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Stars } from '../components/Stars'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import { Logo } from '../components/Logo'
import { ThemeToggle } from '../components/ThemeToggle'
import { imageUrl } from '../lib/images'
import { fold } from '../lib/search'
import { formatArs } from '../lib/pricing'

/* ───────────────────────── API ───────────────────────── */

class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api/admin${path}`, {
    method: init?.method ?? 'GET',
    headers: init?.body ? { 'content-type': 'application/json' } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    credentials: 'same-origin',
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? 'Algo salió mal. Probá de nuevo.', res.status)
  return data as T
}

type Account = { id: number; email: string; name: string; role: 'admin' | 'artist'; artistSlug: string | null; artistName?: string | null }
type Overview = {
  products: number; missing_inspiration: number; artists: number; missing_instagram: number
  images_failed: number; artists_without_access: number; orders_attention: number; reviews_pending: number
}
type AdminProduct = { id: string; name: string; inspiration: string; artist: string; url: string; cover: { id: string; color: string | null; blur: string | null } | null }
type AdminArtist = {
  slug: string; name: string; instagram: string; image: string; store: string; bio: string; imported_bio: string
  brand: string; imported_brand: string; techniques: string; imported_techniques: string; category: string; joined_label: string
  pieces: number; missing_inspiration: number
  accounts: { email: string; name: string; last_login_at: string | null }[] | null
  invite_expires_at: string | null
}
type AdminImage = { id: string; product_id: string; product: string; position: number; status: string; last_error: string | null }
type Change = { id: number; entity: 'product' | 'artist'; field: string; old_value: string | null; new_value: string | null; changed_at: string; editor: string; label: string }

const INSPIRATION_MAX = 1200
const BIO_MAX = 2000
const BRAND_MAX = 60
const TECHNIQUES_MAX = 300
const fmtDate = (s: string) => new Date(s).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const fmtDay = (s: string) => new Date(s).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })

/* ───────────────────────── Page ───────────────────────── */

export default function AdminPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [account, setAccount] = useState<Account | null | undefined>(undefined)
  const invite = location.pathname.match(/^\/admin\/invitacion\/([\w-]+)/)?.[1]

  useEffect(() => {
    document.title = 'Panel de contenido — Landi'
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex'
    document.head.appendChild(meta)
    api<Account>('/me').then(setAccount, () => setAccount(null))
    return () => meta.remove()
  }, [])

  const signedIn = (a: Account) => {
    // Reload /me so artists also get their store name.
    api<Account>('/me').then(setAccount, () => setAccount(a))
    if (invite) navigate('/admin', { replace: true })
  }

  let body: ReactNode = null
  if (invite && account !== undefined && !account) body = <AcceptInvite token={invite} onDone={signedIn} />
  else if (account) body = <Dashboard account={account} onSignedOut={() => setAccount(null)} />
  else if (account === null) body = <Login onSignedIn={signedIn} />

  return (
    <div className="min-h-screen">
      <header className="glass sticky top-0 z-30 border-b border-line">
        <div className="container-x flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="eyebrow hidden sm:inline">Panel de contenido</span>
          </div>
          <div className="flex items-center gap-1 text-sm">
            <Link to="/" className="hidden whitespace-nowrap rounded-full px-3 py-2 text-muted hover:text-ink sm:inline">Ver la tienda</Link>
            {account && (
              <button
                type="button"
                className="whitespace-nowrap rounded-full px-3 py-2 text-muted hover:text-ink"
                onClick={async () => {
                  await api('/logout', { method: 'POST' }).catch(() => {})
                  setAccount(null)
                }}
              >
                Cerrar sesión
              </button>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="container-x pb-24 pt-10">{body}</main>
    </div>
  )
}

/* ───────────────────────── Login & invitation ───────────────────────── */

function Login({ onSignedIn }: { onSignedIn: (a: Account) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onSignedIn(await api<Account>('/login', { method: 'POST', body: { email, password } }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos iniciar sesión.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="glass-strong mx-auto mt-10 max-w-sm rounded-[28px] border border-line p-8" noValidate>
      <h1 className="text-3xl font-light">Entrar al panel</h1>
      <p className="mt-2 text-sm text-muted">Para el equipo de Landi y las artistas.</p>
      <label htmlFor="email" className="mt-8 block text-sm font-semibold">Email</label>
      <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="field mt-1.5" required />
      <label htmlFor="password" className="mt-4 block text-sm font-semibold">Contraseña</label>
      <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field mt-1.5" required />
      <p role="alert" className="mt-3 min-h-5 text-sm text-accent">{error}</p>
      <Button type="submit" disabled={busy} className="mt-2 w-full">{busy ? 'Entrando…' : 'Entrar'}</Button>
      <p className="mt-4 text-xs text-muted">¿Te olvidaste la contraseña? Pedile un enlace nuevo al equipo de Landi.</p>
    </form>
  )
}

function AcceptInvite({ token, onDone }: { token: string; onDone: (a: Account) => void }) {
  const [artist, setArtist] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<{ artist: string }>(`/invitations/${token}`).then(
      (r) => setArtist(r.artist),
      (e) => setProblem(e instanceof Error ? e.message : 'Este enlace no es válido.'),
    )
  }, [token])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (password !== repeat) return setError('Las contraseñas no coinciden.')
    setBusy(true)
    setError('')
    try {
      onDone(await api<Account>(`/invitations/${token}/accept`, { method: 'POST', body: { email, name, password } }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos crear tu cuenta.')
    } finally {
      setBusy(false)
    }
  }

  if (problem) {
    return (
      <div className="glass-strong mx-auto mt-10 max-w-sm rounded-[28px] border border-line p-8">
        <h1 className="text-3xl font-light">No pudimos abrir tu invitación</h1>
        <p className="mt-3 text-muted">{problem}</p>
        <Link to="/admin" className="mt-6 inline-block text-sm font-semibold underline underline-offset-4">Ir a iniciar sesión</Link>
      </div>
    )
  }
  if (!artist) return null
  return (
    <form onSubmit={submit} className="glass-strong mx-auto mt-6 max-w-sm rounded-[28px] border border-line p-8" noValidate>
      <p className="eyebrow">Invitación</p>
      <h1 className="mt-2 text-3xl font-light">Hola, {artist}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Creá tu cuenta para cargar la inspiración de tus piezas, tu Instagram y tu biografía. Solo vas a ver y editar lo tuyo.
      </p>
      <label htmlFor="inv-name" className="mt-7 block text-sm font-semibold">Tu nombre</label>
      <input id="inv-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={artist} className="field mt-1.5" />
      <label htmlFor="inv-email" className="mt-4 block text-sm font-semibold">Email</label>
      <input id="inv-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field mt-1.5" required />
      <label htmlFor="inv-pass" className="mt-4 block text-sm font-semibold">Contraseña (mínimo 10 caracteres)</label>
      <input id="inv-pass" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field mt-1.5" required />
      <label htmlFor="inv-repeat" className="mt-4 block text-sm font-semibold">Repetí la contraseña</label>
      <input id="inv-repeat" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} className="field mt-1.5" required />
      <p role="alert" className="mt-3 min-h-5 text-sm text-accent">{error}</p>
      <Button type="submit" disabled={busy} className="mt-2 w-full">{busy ? 'Creando…' : 'Crear mi cuenta'}</Button>
    </form>
  )
}

/* ───────────────────────── Dashboard ───────────────────────── */

type Tab = 'inspiraciones' | 'artistas' | 'pedidos' | 'resenas' | 'fotos' | 'historial'
const TAB_LABEL: Record<'admin' | 'artist', Record<Tab, string>> = {
  admin: { inspiraciones: 'Inspiraciones', artistas: 'Artistas', pedidos: 'Pedidos', resenas: 'Reseñas', fotos: 'Fotos', historial: 'Historial' },
  artist: { inspiraciones: 'Mis piezas', artistas: 'Mi perfil', pedidos: 'Mis ventas', resenas: 'Mis reseñas', fotos: 'Fotos', historial: 'Historial' },
}

function Dashboard({ account, onSignedOut }: { account: Account; onSignedOut: () => void }) {
  const isArtist = account.role === 'artist'
  const tabs: Tab[] = isArtist ? ['inspiraciones', 'artistas', 'pedidos', 'resenas', 'historial'] : ['inspiraciones', 'artistas', 'pedidos', 'resenas', 'fotos', 'historial']
  const [tab, setTab] = useState<Tab>('inspiraciones')
  const [overview, setOverview] = useState<Overview | null>(null)
  const [toast, setToast] = useState('')

  const guard = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) onSignedOut()
      return err instanceof Error ? err.message : 'Algo salió mal.'
    },
    [onSignedOut],
  )
  const refresh = useCallback(() => api<Overview>('/overview').then(setOverview, guard), [guard])
  useEffect(() => {
    refresh()
  }, [refresh])
  const notify = (msg: string) => {
    setToast(msg)
    refresh()
    window.setTimeout(() => setToast(''), 2400)
  }

  type Tile = { tab: Tab; label: string; value: string; done: boolean; doneLabel: string }
  const tiles: Tile[] = !overview
    ? []
    : isArtist
      ? [
          { tab: 'inspiraciones', label: 'Piezas sin inspiración', value: `${overview.missing_inspiration} de ${overview.products}`, done: overview.missing_inspiration === 0, doneLabel: 'Completo' },
          { tab: 'artistas', label: 'Tu Instagram', value: 'Falta cargarlo', done: overview.missing_instagram === 0, doneLabel: 'Listo' },
          { tab: 'pedidos', label: 'Ventas para enviar', value: String(overview.orders_attention), done: overview.orders_attention === 0, doneLabel: 'Ninguna' },
        ]
      : [
          { tab: 'inspiraciones', label: 'Piezas sin inspiración', value: `${overview.missing_inspiration} de ${overview.products}`, done: overview.missing_inspiration === 0, doneLabel: 'Completo' },
          { tab: 'artistas', label: 'Artistas sin Instagram', value: `${overview.missing_instagram} de ${overview.artists}`, done: overview.missing_instagram === 0, doneLabel: 'Completo' },
          { tab: 'artistas', label: 'Artistas sin acceso', value: `${overview.artists_without_access} de ${overview.artists}`, done: overview.artists_without_access === 0, doneLabel: 'Todas' },
          { tab: 'pedidos', label: 'Transferencias por confirmar', value: String(overview.orders_attention), done: overview.orders_attention === 0, doneLabel: 'Ninguna' },
          { tab: 'resenas', label: 'Reseñas por revisar', value: String(overview.reviews_pending), done: overview.reviews_pending === 0, doneLabel: 'Ninguna' },
          { tab: 'fotos', label: 'Fotos con error', value: String(overview.images_failed), done: overview.images_failed === 0, doneLabel: 'Ninguna' },
        ]

  return (
    <>
      <p className="eyebrow">Hola, {account.name}</p>
      <h1 className="mt-2 text-4xl font-light md:text-5xl">{isArtist ? `Tu tienda: ${account.artistName ?? ''}` : 'Qué falta completar'}</h1>

      <div className={`mt-8 grid gap-3 ${isArtist ? 'sm:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6'}`}>
        {tiles.map((t) => (
          <button
            key={t.label}
            type="button"
            onClick={() => setTab(t.tab)}
            className={`glass rounded-card border p-5 text-left transition-colors ${tab === t.tab ? 'border-ink/50' : 'border-line hover:border-ink/30'}`}
          >
            <span className="flex items-center gap-2 text-sm text-muted">
              <span className={`h-2 w-2 rounded-full ${t.done ? 'bg-accent' : 'bg-ink/40'}`} aria-hidden />
              {t.label}
            </span>
            <span className="mt-2 block text-3xl font-light tabular-nums">{t.done ? t.doneLabel : t.value}</span>
          </button>
        ))}
      </div>

      <nav className="no-scrollbar mt-10 flex gap-1 overflow-x-auto border-b border-line" aria-label="Secciones">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            aria-current={tab === t ? 'page' : undefined}
            onClick={() => setTab(t)}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${tab === t ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {TAB_LABEL[account.role][t]}
          </button>
        ))}
      </nav>

      <section className="mt-8">
        {tab === 'inspiraciones' && <Inspirations isArtist={isArtist} onSaved={() => notify('Inspiración guardada')} onError={guard} />}
        {tab === 'artistas' && <Artists isArtist={isArtist} notify={notify} onError={guard} />}
        {tab === 'pedidos' && <Orders isArtist={isArtist} notify={notify} onError={guard} />}
        {tab === 'resenas' && <Reviews isArtist={isArtist} notify={notify} onError={guard} />}
        {tab === 'fotos' && !isArtist && <Photos onFixed={() => notify('Foto recuperada')} onError={guard} />}
        {tab === 'historial' && <History onError={guard} />}
      </section>

      <p aria-live="polite" className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-5 py-3 text-sm font-semibold text-bg shadow-xl transition-all ${toast ? 'opacity-100' : 'pointer-events-none translate-y-3 opacity-0'}`}>
        {toast}
      </p>
    </>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="glass rounded-card border border-line px-6 py-12 text-center text-muted">{children}</p>
}

/* ───────────────────────── Inspiraciones / Mis piezas ───────────────────────── */

function Inspirations({ isArtist, onSaved, onError }: { isArtist: boolean; onSaved: () => void; onError: (e: unknown) => string }) {
  const [onlyPending, setOnlyPending] = useState(!isArtist)
  const [filter, setFilter] = useState('')
  const [rows, setRows] = useState<AdminProduct[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    setRows(null)
    api<AdminProduct[]>(`/products${onlyPending ? '?pendientes=1' : ''}`).then(setRows, (e) => setError(onError(e)))
  }, [onlyPending, onError])

  const visible = useMemo(() => {
    const q = fold(filter.trim())
    return (rows ?? []).filter((r) => !q || fold(`${r.name} ${r.artist}`).includes(q))
  }, [rows, filter])

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={isArtist ? 'Buscar pieza' : 'Buscar pieza o artista'} aria-label="Buscar" className="field max-w-xs" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--accent))]" />
          Solo las que faltan
        </label>
        {rows && <span className="text-sm text-muted">{visible.length} piezas</span>}
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-accent">{error}</p>}
      <div className="mt-6 grid gap-4">
        {rows === null ? (
          <p className="text-muted">Cargando…</p>
        ) : visible.length === 0 ? (
          <Empty>{onlyPending ? 'Todas las piezas tienen su inspiración cargada.' : 'Ninguna pieza coincide con la búsqueda.'}</Empty>
        ) : (
          visible.map((r) => <InspirationRow key={r.id} row={r} showArtist={!isArtist} onSaved={onSaved} onError={onError} />)
        )}
      </div>
    </>
  )
}

function InspirationRow({ row, showArtist, onSaved, onError }: { row: AdminProduct; showArtist: boolean; onSaved: () => void; onError: (e: unknown) => string }) {
  const [text, setText] = useState(row.inspiration)
  const [savedText, setSavedText] = useState(row.inspiration)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = text.trim() !== savedText
  const id = `insp-${row.id}`

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      const r = await api<{ inspiration: string }>(`/products/${row.id}`, { method: 'PATCH', body: { inspiration: text } })
      setSavedText(r.inspiration)
      setText(r.inspiration)
      onSaved()
    } catch (e) {
      setError(onError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="glass grid gap-4 rounded-card border border-line p-4 sm:grid-cols-[72px_1fr]">
      <div
        className="h-[90px] w-[72px] overflow-hidden rounded-xl bg-ink/10"
        style={row.cover?.blur ? { backgroundImage: `url("${row.cover.blur}")`, backgroundSize: 'cover', backgroundColor: row.cover.color ?? undefined } : undefined}
      >
        {row.cover && <img src={imageUrl(row.cover.id, 160)} alt="" loading="lazy" className="h-full w-full object-cover" />}
      </div>
      <div className="min-w-0">
        <label htmlFor={id} className="block">
          <span className="font-semibold">{row.name}</span>
          {showArtist && <span className="text-sm text-muted"> · {row.artist}</span>}
        </label>
        <textarea
          id={id}
          value={text}
          maxLength={INSPIRATION_MAX}
          rows={3}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && dirty) save()
          }}
          placeholder="¿Qué te inspiró a crear esta pieza?"
          className="field mt-2 min-h-[88px] resize-y leading-relaxed"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button type="button" onClick={save} disabled={!dirty || busy} className="min-h-10 px-5 text-sm">
            {busy ? 'Guardando…' : 'Guardar'}
          </Button>
          <span className="text-xs tabular-nums text-muted">{text.length}/{INSPIRATION_MAX}</span>
          {!dirty && savedText && <span className="text-xs text-muted">Guardado</span>}
          <Link to={`/pieza/${row.id}`} target="_blank" className="text-xs text-muted underline-offset-4 hover:text-ink hover:underline">Ver en la tienda ↗</Link>
          {error && <span role="alert" className="text-sm text-accent">{error}</span>}
        </div>
      </div>
    </div>
  )
}

/* ───────────────────────── Artistas / Mi perfil ───────────────────────── */

function Artists({ isArtist, notify, onError }: { isArtist: boolean; notify: (msg: string) => void; onError: (e: unknown) => string }) {
  const [rows, setRows] = useState<AdminArtist[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => api<AdminArtist[]>('/artists').then(setRows, (e) => setError(onError(e))), [onError])
  useEffect(() => {
    load()
  }, [load])

  if (error) return <p role="alert" className="text-sm text-accent">{error}</p>
  if (!rows) return <p className="text-muted">Cargando…</p>
  return (
    <div className={`grid gap-4 ${isArtist ? 'max-w-2xl' : 'lg:grid-cols-2'}`}>
      {rows.map((a) => (
        <ArtistCard key={a.slug} artist={a} isArtist={isArtist} notify={notify} onError={onError} onAccessChanged={load} />
      ))}
    </div>
  )
}

function ArtistCard({ artist, isArtist, notify, onError, onAccessChanged }: {
  artist: AdminArtist; isArtist: boolean; notify: (msg: string) => void; onError: (e: unknown) => string; onAccessChanged: () => void
}) {
  const [instagram, setInstagram] = useState(artist.instagram)
  const [savedIg, setSavedIg] = useState(artist.instagram)
  // Text fields start from the imported value until someone writes their own.
  const start = { bio: artist.bio || artist.imported_bio, brand: artist.brand || artist.imported_brand, techniques: artist.techniques || artist.imported_techniques }
  type TextKey = keyof typeof start
  const [text, setText] = useState(start)
  const [saved, setSaved] = useState(start)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const igDirty = instagram.trim().replace(/^@/, '').toLowerCase() !== savedIg
  const dirty = (Object.keys(start) as TextKey[]).filter((k) => text[k].trim() !== saved[k].trim())
  const set = (k: TextKey) => (e: { target: { value: string } }) => setText((t) => ({ ...t, [k]: e.target.value }))

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const body: Record<string, string> = {}
      if (igDirty) body.instagram = instagram
      for (const k of dirty) body[k] = text[k]
      const r = await api<{ instagram: string } & Record<TextKey, string>>(`/artists/${artist.slug}`, { method: 'PATCH', body })
      setSavedIg(r.instagram)
      setInstagram(r.instagram)
      const next = { bio: r.bio || start.bio, brand: r.brand || start.brand, techniques: r.techniques || start.techniques }
      setSaved(next)
      setText(next)
      notify(isArtist ? 'Perfil guardado' : `Perfil de ${artist.name} guardado`)
    } catch (err) {
      setError(onError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="glass rounded-card border border-line p-5">
      <div className="flex items-center gap-3">
        <Avatar src={artist.image} name={artist.name} className="h-11 w-11" />
        <div className="min-w-0">
          <p className="font-semibold">{artist.name}</p>
          <p className="text-xs text-muted">
            {artist.pieces} piezas{artist.missing_inspiration ? ` · ${artist.missing_inspiration} sin inspiración` : ''}
            {artist.category ? ` · ${artist.category}` : ''}
          </p>
        </div>
        <a href={`/creadores/${artist.slug}`} target="_blank" rel="noopener noreferrer" className="ml-auto shrink-0 text-xs font-semibold text-muted underline-offset-4 hover:text-ink hover:underline">
          Ver perfil público ↗
        </a>
      </div>

      <form onSubmit={save} className="mt-4">
        <label htmlFor={`ig-${artist.slug}`} className="block text-sm font-semibold">Instagram</label>
        <span className="field mt-1.5 flex items-center gap-1 focus-within:border-ink/40">
          <span className="text-muted" aria-hidden>@</span>
          <input id={`ig-${artist.slug}`} value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="usuario o enlace del perfil" className="min-w-0 flex-1 bg-transparent outline-none" autoComplete="off" spellCheck={false} />
        </span>
        <p className="mt-1.5 min-h-4 text-xs">
          {savedIg ? (
            <a href={`https://instagram.com/${savedIg}`} target="_blank" rel="noopener noreferrer" className="text-muted underline-offset-4 hover:text-ink hover:underline">
              instagram.com/{savedIg} ↗
            </a>
          ) : (
            <span className="text-muted">Pegá el usuario o el enlace del perfil.</span>
          )}
        </p>

        <label htmlFor={`brand-${artist.slug}`} className="mt-4 block text-sm font-semibold">Nombre de la marca</label>
        <input id={`brand-${artist.slug}`} value={text.brand} maxLength={BRAND_MAX} onChange={set('brand')} placeholder="Ej.: Espejos de Mosaicos" className="field mt-1.5" />

        <label htmlFor={`bio-${artist.slug}`} className="mt-4 block text-sm font-semibold">Sobre {isArtist ? 'vos' : 'la artista'}</label>
        <textarea
          id={`bio-${artist.slug}`}
          value={text.bio}
          maxLength={BIO_MAX}
          rows={isArtist ? 7 : 4}
          onChange={set('bio')}
          placeholder="Tu historia, tu taller, cómo trabajás."
          className="field mt-1.5 resize-y leading-relaxed"
        />
        <span className="mt-1 block text-right text-xs tabular-nums text-muted">{text.bio.length}/{BIO_MAX}</span>

        <label htmlFor={`tec-${artist.slug}`} className="block text-sm font-semibold">Técnicas</label>
        <textarea
          id={`tec-${artist.slug}`}
          value={text.techniques}
          maxLength={TECHNIQUES_MAX}
          rows={2}
          onChange={set('techniques')}
          placeholder="Materiales y técnicas con las que trabajás."
          className="field mt-1.5 resize-y leading-relaxed"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={(!igDirty && !dirty.length) || busy} className="min-h-10 px-5 text-sm">{busy ? 'Guardando…' : 'Guardar'}</Button>
          {error && <span role="alert" className="text-sm text-accent">{error}</span>}
        </div>
      </form>

      {!isArtist && <Access artist={artist} notify={notify} onError={onError} onChanged={onAccessChanged} />}
    </div>
  )
}

/** Team only: who has access, invitation links, revoking. */
function Access({ artist, notify, onError, onChanged }: { artist: AdminArtist; notify: (msg: string) => void; onError: (e: unknown) => string; onChanged: () => void }) {
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [error, setError] = useState('')
  const accounts = artist.accounts ?? []

  const invite = async () => {
    setBusy(true)
    setError('')
    try {
      setLink(await api<{ url: string; expiresAt: string }>(`/artists/${artist.slug}/invite`, { method: 'POST' }))
      onChanged()
    } catch (e) {
      setError(onError(e))
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    setBusy(true)
    try {
      await api(`/artists/${artist.slug}/access`, { method: 'DELETE' })
      setConfirmRemove(false)
      setLink(null)
      notify(`Acceso de ${artist.name} quitado`)
      onChanged()
    } catch (e) {
      setError(onError(e))
    } finally {
      setBusy(false)
    }
  }
  const copy = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link.url)
      notify('Enlace copiado')
    } catch {
      setError('No se pudo copiar. Seleccioná el enlace y copialo a mano.')
    }
  }
  const message = link
    ? `Hola ${artist.name}! Te invitamos al panel de Landi para cargar la inspiración de tus piezas, tu Instagram y tu biografía. Creá tu cuenta acá (el enlace vence el ${fmtDay(link.expiresAt)}): ${link.url}`
    : ''

  const status = accounts.length
    ? `Acceso activo: ${accounts.map((a) => `${a.email}${a.last_login_at ? ` (último ingreso ${fmtDate(a.last_login_at)})` : ''}`).join(', ')}`
    : artist.invite_expires_at
      ? `Invitación enviada, vence el ${fmtDay(artist.invite_expires_at)}.`
      : 'Todavía no tiene acceso al panel.'

  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="flex items-start gap-2 text-sm">
        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${accounts.length ? 'bg-accent' : 'bg-ink/30'}`} aria-hidden />
        <span className="text-muted">{status}</span>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={invite} disabled={busy} className="min-h-10 px-4 text-sm">
          {accounts.length || artist.invite_expires_at ? 'Generar enlace nuevo' : 'Invitar'}
        </Button>
        {(accounts.length > 0 || artist.invite_expires_at) &&
          (confirmRemove ? (
            <>
              <Button type="button" onClick={remove} disabled={busy} className="min-h-10 px-4 text-sm">Sí, quitar acceso</Button>
              <Button type="button" variant="ghost" onClick={() => setConfirmRemove(false)} className="min-h-10 px-3 text-sm">Cancelar</Button>
            </>
          ) : (
            <Button type="button" variant="ghost" onClick={() => setConfirmRemove(true)} className="min-h-10 px-3 text-sm">Quitar acceso</Button>
          ))}
      </div>
      {link && (
        <div className="mt-3 rounded-2xl bg-ink/[0.06] p-3">
          <p className="text-xs text-muted">Enlace único para {artist.name} · vence el {fmtDay(link.expiresAt)} · sirve una sola vez</p>
          <input readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} aria-label="Enlace de invitación" className="mt-2 w-full truncate rounded-lg bg-transparent font-mono text-xs outline-none" />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={copy} className="min-h-9 px-4 text-xs">Copiar enlace</Button>
            <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center rounded-full bg-accent px-4 text-xs font-medium text-on-accent">
              Enviar por WhatsApp
            </a>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-accent">{error}</p>}
    </div>
  )
}

/* ───────────────────────── Fotos (team) ───────────────────────── */

function Photos({ onFixed, onError }: { onFixed: () => void; onError: (e: unknown) => string }) {
  const [rows, setRows] = useState<AdminImage[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [messages, setMessages] = useState<Record<string, string>>({})
  const load = useCallback(() => api<AdminImage[]>('/images').then(setRows, onError), [onError])
  useEffect(() => {
    load()
  }, [load])

  const retry = async (id: string) => {
    setBusy(id)
    try {
      await api(`/images/${id}/retry`, { method: 'POST' })
      onFixed()
      await load()
    } catch (e) {
      setMessages((m) => ({ ...m, [id]: onError(e) }))
    } finally {
      setBusy(null)
    }
  }

  if (!rows) return <p className="text-muted">Cargando…</p>
  if (!rows.length) return <Empty>Todas las fotos están descargadas y listas.</Empty>
  return (
    <ul className="grid gap-3">
      {rows.map((r) => (
        <li key={r.id} className="glass flex flex-wrap items-center justify-between gap-3 rounded-card border border-line p-4">
          <div className="min-w-0">
            <p className="font-semibold">{r.product} · foto {r.position + 1}</p>
            <p className="text-sm text-muted">{messages[r.id] ?? (r.status === 'failed' ? `No se pudo descargar: ${r.last_error ?? 'error desconocido'}` : 'Todavía no se descargó.')}</p>
          </div>
          <Button type="button" variant="secondary" onClick={() => retry(r.id)} disabled={busy === r.id} className="min-h-10 px-5 text-sm">
            {busy === r.id ? 'Reintentando…' : 'Reintentar'}
          </Button>
        </li>
      ))}
    </ul>
  )
}

/* ───────────────────────── Historial ───────────────────────── */

function History({ onError }: { onError: (e: unknown) => string }) {
  const [rows, setRows] = useState<Change[] | null>(null)
  useEffect(() => {
    api<Change[]>('/history').then(setRows, onError)
  }, [onError])

  if (!rows) return <p className="text-muted">Cargando…</p>
  if (!rows.length) return <Empty>Todavía no hay cambios. Acá vas a ver cada edición: quién la hizo y cuándo.</Empty>
  const what = (c: Change) =>
    c.entity === 'product'
      ? `Inspiración de ${c.label}`
      : `${{ bio: 'Biografía', brand: 'Marca', techniques: 'Técnicas', instagram: 'Instagram' }[c.field] ?? c.field} de ${c.label}`
  const short = (v: string | null) => (!v ? '(vacío)' : v.length > 90 ? `${v.slice(0, 90)}…` : v)
  return (
    <ol className="grid gap-2">
      {rows.map((c) => (
        <li key={c.id} className="glass grid gap-1 rounded-2xl border border-line px-4 py-3 sm:grid-cols-[150px_1fr]">
          <span className="text-sm tabular-nums text-muted">{fmtDate(c.changed_at)}</span>
          <span className="min-w-0 text-sm">
            <strong className="font-semibold">{c.editor}</strong> cambió <strong className="font-semibold">{what(c)}</strong>
            <span className="mt-1 block break-words text-muted">
              {short(c.old_value)} → {short(c.new_value)}
            </span>
          </span>
        </li>
      ))}
    </ol>
  )
}

/* ───────────────────────── Reseñas ───────────────────────── */

type AdminReview = {
  id: number; artist_slug: string; artist_name: string; rating: number; body: string; author: string
  status: 'pending' | 'approved' | 'rejected'; created_at: string; order_number: number; decided_at: string | null; decided_by: string | null
}
const REVIEW_STATUS: Record<AdminReview['status'], string> = { pending: 'Por revisar', approved: 'Publicada', rejected: 'No publicada' }

/** Team: approve or reject buyer reviews. Artist: read the ones about her. */
function Reviews({ isArtist, notify, onError }: { isArtist: boolean; notify: (msg: string) => void; onError: (e: unknown) => string }) {
  const [rows, setRows] = useState<AdminReview[] | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const load = useCallback(() => api<AdminReview[]>('/reviews').then(setRows, onError), [onError])
  useEffect(() => {
    load()
  }, [load])

  const decide = async (r: AdminReview, status: 'approved' | 'rejected') => {
    setBusy(r.id)
    try {
      await api(`/reviews/${r.id}/status`, { method: 'POST', body: { status } })
      notify(status === 'approved' ? `Reseña publicada en el perfil de ${r.artist_name}` : 'Reseña no publicada')
      await load()
    } catch (err) {
      notify(onError(err))
    } finally {
      setBusy(null)
    }
  }

  if (!rows) return <p className="text-muted">Cargando…</p>
  if (!rows.length) {
    return (
      <Empty>
        {isArtist
          ? 'Todavía no tenés reseñas. Quienes compran tus piezas pueden dejarte una desde la página de su pedido, una vez confirmado el pago.'
          : 'Todavía no hay reseñas. Las dejan quienes compraron, desde la página de su pedido, una vez confirmado el pago.'}
      </Empty>
    )
  }
  return (
    <ul className="grid gap-3">
      {rows.map((r) => (
        <li key={r.id} className={`glass rounded-card border p-5 ${r.status === 'pending' ? 'border-ink/40' : 'border-line'}`}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Stars value={r.rating} className="h-4" />
            <span className="text-sm font-semibold">{r.author}</span>
            <span className="text-sm text-muted">
              {isArtist ? '' : `sobre ${r.artist_name} · `}pedido #{r.order_number} · {fmtDay(r.created_at)}
            </span>
            <span className={`ml-auto rounded-full px-3 py-1 text-xs font-semibold ${r.status === 'pending' ? 'bg-ink text-bg' : 'bg-ink/10'}`}>{REVIEW_STATUS[r.status]}</span>
          </div>
          <p className={`mt-3 whitespace-pre-line leading-relaxed ${r.body ? '' : 'italic text-muted'}`}>{r.body || 'Sin comentario, solo estrellas.'}</p>
          {!isArtist && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {r.status !== 'approved' && (
                <Button type="button" disabled={busy === r.id} onClick={() => decide(r, 'approved')} className="min-h-10 px-5 text-sm">Publicar</Button>
              )}
              {r.status !== 'rejected' && (
                <Button type="button" variant="secondary" disabled={busy === r.id} onClick={() => decide(r, 'rejected')} className="min-h-10 px-5 text-sm">
                  {r.status === 'approved' ? 'Despublicar' : 'No publicar'}
                </Button>
              )}
              {r.decided_by && <span className="text-xs text-muted">Revisada por {r.decided_by}</span>}
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

/* ───────────────────────── Pedidos / Mis ventas ───────────────────────── */

type OrderStatus = 'awaiting_transfer' | 'awaiting_payment' | 'paid' | 'payment_failed' | 'cancelled'
type AdminOrder = {
  id: number; number: number; status: OrderStatus; paymentMethod: 'transferencia' | 'mercadopago'; createdAt: string
  items: { product_id: string; name: string; artist_name: string; unit_price: number; quantity: number }[]
  itemsTotal: number; shippingMode: 'cordoba' | 'coordinar'; city: string; province: string
  subtotal?: number; discountType?: string; discountAmount?: number; coupon?: string | null; shippingCost?: number; total?: number
  events?: { status: string; note: string; editor: string | null; created_at: string }[]
  buyer: { name: string; email: string; phone: string; address: string; postalCode: string; notes: string } | null
}

const STATUS: Record<OrderStatus, { label: string; tone: string }> = {
  awaiting_transfer: { label: 'Esperando transferencia', tone: 'bg-ink/10 text-ink' },
  awaiting_payment: { label: 'Esperando pago en Mercado Pago', tone: 'bg-ink/10 text-ink' },
  paid: { label: 'Pagado', tone: 'bg-accent text-on-accent' },
  payment_failed: { label: 'Pago rechazado', tone: 'border border-accent text-accent' },
  cancelled: { label: 'Cancelado', tone: 'border border-line text-muted' },
}
const FILTERS: { value: OrderStatus | ''; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'awaiting_transfer', label: 'Esperando transferencia' },
  { value: 'awaiting_payment', label: 'Esperando Mercado Pago' },
  { value: 'paid', label: 'Pagados' },
  { value: 'payment_failed', label: 'Pago rechazado' },
  { value: 'cancelled', label: 'Cancelados' },
]

function Orders({ isArtist, notify, onError }: { isArtist: boolean; notify: (msg: string) => void; onError: (e: unknown) => string }) {
  const [filter, setFilter] = useState<OrderStatus | ''>(isArtist ? 'paid' : '')
  const [rows, setRows] = useState<AdminOrder[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    setRows(null)
    return api<AdminOrder[]>(`/orders${filter ? `?estado=${filter}` : ''}`).then(setRows, (e) => setError(onError(e)))
  }, [filter, onError])
  useEffect(() => {
    load()
  }, [load])

  return (
    <>
      <div className="no-scrollbar flex gap-1 overflow-x-auto" role="group" aria-label="Filtrar pedidos">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={`min-h-10 shrink-0 rounded-full px-4 text-sm transition-colors ${filter === f.value ? 'bg-ink text-bg' : 'text-muted hover:text-ink'}`}
          >
            {f.label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-accent">{error}</p>}
      <div className="mt-6 grid gap-4">
        {rows === null ? (
          <p className="text-muted">Cargando…</p>
        ) : rows.length === 0 ? (
          <Empty>{isArtist ? 'Todavía no hay ventas con este estado.' : 'No hay pedidos con este estado.'}</Empty>
        ) : (
          rows.map((o) => <OrderCard key={o.id} order={o} isArtist={isArtist} notify={notify} onError={onError} onChanged={load} />)
        )}
      </div>
    </>
  )
}

function OrderCard({ order, isArtist, notify, onError, onChanged }: {
  order: AdminOrder; isArtist: boolean; notify: (m: string) => void; onError: (e: unknown) => string; onChanged: () => void
}) {
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const s = STATUS[order.status]

  const change = async (status: 'paid' | 'cancelled') => {
    setBusy(true)
    setError('')
    try {
      await api(`/orders/${order.id}/status`, { method: 'POST', body: { status } })
      notify(status === 'paid' ? `Pedido #${order.number}: pago recibido` : `Pedido #${order.number} cancelado`)
      onChanged()
    } catch (e) {
      setError(onError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="glass rounded-card border border-line p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold">Pedido #{order.number}</h3>
          <p className="text-sm text-muted">
            {fmtDate(order.createdAt)} · {order.paymentMethod === 'transferencia' ? 'Transferencia' : 'Mercado Pago'}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${s.tone}`}>{s.label}</span>
      </header>

      <ul className="mt-4 divide-y divide-line border-y border-line">
        {order.items.map((i) => (
          <li key={i.product_id} className="flex justify-between gap-4 py-2.5 text-sm">
            <span className="min-w-0">
              {i.quantity} × {i.name}
              {!isArtist && <span className="text-muted"> · {i.artist_name}</span>}
            </span>
            <span className="shrink-0 tabular-nums">{formatArs(i.unit_price * i.quantity)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
          {isArtist ? (
            <>
              <dt className="text-muted">Tus piezas</dt>
              <dd className="tabular-nums">{formatArs(order.itemsTotal)}</dd>
            </>
          ) : (
            <>
              <dt className="text-muted">Productos</dt>
              <dd className="tabular-nums">{formatArs(order.subtotal ?? 0)}</dd>
              {!!order.discountAmount && (
                <>
                  <dt className="text-muted">{order.discountType === 'coupon' ? `Código ${order.coupon}` : 'Descuento por transferencia (5%)'}</dt>
                  <dd className="tabular-nums">−{formatArs(order.discountAmount)}</dd>
                </>
              )}
              <dt className="text-muted">Envío</dt>
              <dd className="tabular-nums">{order.shippingMode === 'cordoba' ? formatArs(order.shippingCost ?? 0) : 'A coordinar'}</dd>
              <dt className="font-semibold">Total</dt>
              <dd className="font-semibold tabular-nums">{formatArs(order.total ?? 0)}</dd>
            </>
          )}
        </dl>
        <div className="text-sm">
          <p className="font-semibold">Envío a {order.city}, {order.province}</p>
          <p className="text-muted">{order.shippingMode === 'cordoba' ? 'Córdoba capital' : 'Costo a coordinar con el comprador'}</p>
          {order.buyer ? (
            <div className="mt-2 space-y-0.5">
              <p>{order.buyer.name}</p>
              <p className="text-muted">{order.buyer.address} · CP {order.buyer.postalCode}</p>
              <p className="text-muted">
                <a href={`mailto:${order.buyer.email}`} className="underline-offset-4 hover:underline">{order.buyer.email}</a> · {order.buyer.phone}
              </p>
              {order.buyer.notes && <p className="mt-2 rounded-xl bg-ink/[0.06] px-3 py-2">“{order.buyer.notes}”</p>}
            </div>
          ) : (
            <p className="mt-2 text-muted">Los datos del comprador aparecen cuando el pago esté confirmado.</p>
          )}
        </div>
      </div>

      {!isArtist && order.status !== 'cancelled' && (
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          {order.status === 'awaiting_transfer' && (
            <Button type="button" onClick={() => change('paid')} disabled={busy} className="min-h-10 px-5 text-sm">Marcar pago recibido</Button>
          )}
          {confirmCancel ? (
            <>
              <Button type="button" variant="secondary" onClick={() => change('cancelled')} disabled={busy} className="min-h-10 px-4 text-sm">Sí, cancelar pedido</Button>
              <Button type="button" variant="ghost" onClick={() => setConfirmCancel(false)} className="min-h-10 px-3 text-sm">Volver</Button>
            </>
          ) : (
            <Button type="button" variant="ghost" onClick={() => setConfirmCancel(true)} className="min-h-10 px-3 text-sm">Cancelar pedido</Button>
          )}
          {error && <span role="alert" className="text-sm text-accent">{error}</span>}
        </div>
      )}
      {!isArtist && !!order.events?.length && (
        <details className="mt-3 text-xs text-muted">
          <summary className="cursor-pointer">Historial del pedido</summary>
          <ol className="mt-2 space-y-1">
            {order.events.map((e, i) => (
              <li key={i}>
                {fmtDate(e.created_at)} · {STATUS[e.status as OrderStatus]?.label ?? e.status}
                {e.note ? ` — ${e.note}` : ''}
                {e.editor ? ` (${e.editor})` : ''}
              </li>
            ))}
          </ol>
        </details>
      )}
    </article>
  )
}
