import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/Button'
import { Logo } from '../components/Logo'
import { ThemeToggle } from '../components/ThemeToggle'
import { imageUrl } from '../lib/images'
import { fold } from '../lib/search'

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

type Admin = { id: number; email: string; name: string }
type Overview = { products: number; missing_inspiration: number; artists: number; missing_instagram: number; images_failed: number }
type AdminProduct = { id: string; name: string; inspiration: string; artist: string; cover: { id: string; color: string | null; blur: string | null } | null }
type AdminArtist = { slug: string; name: string; instagram: string; image: string; pieces: number; missing_inspiration: number }
type AdminImage = { id: string; product_id: string; product: string; position: number; status: string; last_error: string | null }
type Change = { id: number; entity: 'product' | 'artist'; field: string; old_value: string | null; new_value: string | null; changed_at: string; editor: string; label: string }

const INSPIRATION_MAX = 1200
const fmtDate = (s: string) => new Date(s).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/* ───────────────────────── Page ───────────────────────── */

export default function AdminPage() {
  const [admin, setAdmin] = useState<Admin | null | undefined>(undefined)

  useEffect(() => {
    document.title = 'Panel de contenido — Landi'
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex'
    document.head.appendChild(meta)
    api<Admin>('/me').then(setAdmin, () => setAdmin(null))
    return () => meta.remove()
  }, [])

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
            {admin && (
              <button
                type="button"
                className="whitespace-nowrap rounded-full px-3 py-2 text-muted hover:text-ink"
                onClick={async () => {
                  await api('/logout', { method: 'POST' }).catch(() => {})
                  setAdmin(null)
                }}
              >
                Cerrar sesión
              </button>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="container-x pb-24 pt-10">
        {admin === undefined ? null : admin ? <Dashboard admin={admin} onSignedOut={() => setAdmin(null)} /> : <Login onSignedIn={setAdmin} />}
      </main>
    </div>
  )
}

/* ───────────────────────── Login ───────────────────────── */

function Login({ onSignedIn }: { onSignedIn: (a: Admin) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onSignedIn(await api<Admin>('/login', { method: 'POST', body: { email, password } }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos iniciar sesión.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="glass-strong mx-auto mt-10 max-w-sm rounded-[28px] border border-line p-8" noValidate>
      <h1 className="text-3xl font-light">Entrar al panel</h1>
      <p className="mt-2 text-sm text-muted">Solo para el equipo de Landi.</p>
      <label htmlFor="email" className="mt-8 block text-sm font-semibold">Email</label>
      <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="field mt-1.5" required />
      <label htmlFor="password" className="mt-4 block text-sm font-semibold">Contraseña</label>
      <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field mt-1.5" required />
      <p role="alert" className="mt-3 min-h-5 text-sm text-accent">{error}</p>
      <Button type="submit" disabled={busy} className="mt-2 w-full">{busy ? 'Entrando…' : 'Entrar'}</Button>
    </form>
  )
}

/* ───────────────────────── Dashboard ───────────────────────── */

type Tab = 'inspiraciones' | 'instagram' | 'fotos' | 'historial'

function Dashboard({ admin, onSignedOut }: { admin: Admin; onSignedOut: () => void }) {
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
  const saved = (msg: string) => {
    setToast(msg)
    refresh()
    window.setTimeout(() => setToast(''), 2400)
  }

  const tiles: { tab: Tab; label: string; value: string; done: boolean; doneLabel: string }[] = overview
    ? [
        { tab: 'inspiraciones', label: 'Piezas sin inspiración', value: `${overview.missing_inspiration} de ${overview.products}`, done: overview.missing_inspiration === 0, doneLabel: 'Completo' },
        { tab: 'instagram', label: 'Artistas sin Instagram', value: `${overview.missing_instagram} de ${overview.artists}`, done: overview.missing_instagram === 0, doneLabel: 'Completo' },
        { tab: 'fotos', label: 'Fotos con error', value: String(overview.images_failed), done: overview.images_failed === 0, doneLabel: 'Ninguna' },
      ]
    : []

  return (
    <>
      <p className="eyebrow">Hola, {admin.name}</p>
      <h1 className="mt-2 text-4xl font-light md:text-5xl">Qué falta completar</h1>

      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <button
            key={t.tab}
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

      <nav className="mt-10 flex gap-1 overflow-x-auto border-b border-line" aria-label="Secciones">
        {(['inspiraciones', 'instagram', 'fotos', 'historial'] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            aria-current={tab === t ? 'page' : undefined}
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-4 py-3 text-sm font-semibold capitalize transition-colors ${tab === t ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {t}
          </button>
        ))}
      </nav>

      <section className="mt-8">
        {tab === 'inspiraciones' && <Inspirations onSaved={() => saved('Inspiración guardada')} onError={guard} />}
        {tab === 'instagram' && <Instagram onSaved={() => saved('Instagram guardado')} onError={guard} />}
        {tab === 'fotos' && <Photos onFixed={() => saved('Foto recuperada')} onError={guard} />}
        {tab === 'historial' && <History onError={guard} />}
      </section>

      <p aria-live="polite" className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-bg shadow-xl transition-all ${toast ? 'opacity-100' : 'pointer-events-none translate-y-3 opacity-0'}`}>
        {toast}
      </p>
    </>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="glass rounded-card border border-line px-6 py-12 text-center text-muted">{children}</p>
}

/* ───────────────────────── Inspiraciones ───────────────────────── */

function Inspirations({ onSaved, onError }: { onSaved: () => void; onError: (e: unknown) => string }) {
  const [onlyPending, setOnlyPending] = useState(true)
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
        <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Buscar pieza o artista" aria-label="Buscar pieza o artista" className="field max-w-xs" />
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
          visible.map((r) => <InspirationRow key={r.id} row={r} onSaved={onSaved} onError={onError} />)
        )}
      </div>
    </>
  )
}

function InspirationRow({ row, onSaved, onError }: { row: AdminProduct; onSaved: () => void; onError: (e: unknown) => string }) {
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
          <span className="text-sm text-muted"> · {row.artist}</span>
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
          placeholder="¿Qué inspiró a la artista a crear esta pieza?"
          className="field mt-2 min-h-[88px] resize-y leading-relaxed"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button type="button" onClick={save} disabled={!dirty || busy} className="min-h-10 px-5 text-sm">
            {busy ? 'Guardando…' : 'Guardar'}
          </Button>
          <span className="text-xs tabular-nums text-muted">{text.length}/{INSPIRATION_MAX}</span>
          {!dirty && savedText && <span className="text-xs text-muted">Guardado</span>}
          {error && <span role="alert" className="text-sm text-accent">{error}</span>}
        </div>
      </div>
    </div>
  )
}

/* ───────────────────────── Instagram ───────────────────────── */

function Instagram({ onSaved, onError }: { onSaved: () => void; onError: (e: unknown) => string }) {
  const [rows, setRows] = useState<AdminArtist[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api<AdminArtist[]>('/artists').then(setRows, (e) => setError(onError(e)))
  }, [onError])

  if (error) return <p role="alert" className="text-sm text-accent">{error}</p>
  if (!rows) return <p className="text-muted">Cargando…</p>
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {rows.map((a) => (
        <InstagramRow key={a.slug} artist={a} onSaved={onSaved} onError={onError} />
      ))}
    </div>
  )
}

function InstagramRow({ artist, onSaved, onError }: { artist: AdminArtist; onSaved: () => void; onError: (e: unknown) => string }) {
  const [value, setValue] = useState(artist.instagram)
  const [saved, setSaved] = useState(artist.instagram)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = value.trim().replace(/^@/, '').toLowerCase() !== saved
  const id = `ig-${artist.slug}`

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const r = await api<{ instagram: string }>(`/artists/${artist.slug}`, { method: 'PATCH', body: { instagram: value } })
      setSaved(r.instagram)
      setValue(r.instagram)
      onSaved()
    } catch (err) {
      setError(onError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="glass rounded-card border border-line p-4">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-ink/10 font-semibold">
          {artist.image ? <img src={artist.image} alt="" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} /> : artist.name[0]}
        </span>
        <label htmlFor={id} className="min-w-0">
          <span className="block font-semibold">{artist.name}</span>
          <span className="block text-xs text-muted">
            {artist.pieces} piezas{artist.missing_inspiration ? ` · ${artist.missing_inspiration} sin inspiración` : ''}
          </span>
        </label>
      </div>
      <div className="mt-3 flex gap-2">
        <span className="field flex flex-1 items-center gap-1 focus-within:border-ink/40">
          <span className="text-muted" aria-hidden>@</span>
          <input id={id} value={value} onChange={(e) => setValue(e.target.value)} placeholder="usuario o enlace de Instagram" className="min-w-0 flex-1 bg-transparent outline-none" autoComplete="off" spellCheck={false} />
        </span>
        <Button type="submit" disabled={!dirty || busy} className="min-h-11 px-5 text-sm">{busy ? 'Guardando…' : 'Guardar'}</Button>
      </div>
      <p className="mt-2 min-h-5 text-xs">
        {error ? (
          <span role="alert" className="text-accent">{error}</span>
        ) : saved ? (
          <a href={`https://instagram.com/${saved}`} target="_blank" rel="noopener noreferrer" className="text-muted underline-offset-4 hover:text-ink hover:underline">
            instagram.com/{saved} ↗
          </a>
        ) : (
          <span className="text-muted">Pegá el usuario o el enlace del perfil.</span>
        )}
      </p>
    </form>
  )
}

/* ───────────────────────── Fotos ───────────────────────── */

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
  const what = (c: Change) => (c.entity === 'product' ? `Inspiración de ${c.label}` : `Instagram de ${c.label}`)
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
