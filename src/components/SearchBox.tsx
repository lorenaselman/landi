import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { highlight } from '../lib/search'
import { searchLocal, searchServer, useCatalog, type ArtistHit } from '../lib/catalog'
import type { Product } from '../lib/products'
import { Avatar } from './Avatar'
import { ProductImage } from './ProductImage'

const SUGGESTIONS = ['Cerámica', 'Joyería', 'Velas', 'Hogar', 'Taza', 'Espejo']
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

function Marked({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlight(text, query).map((part, i) => (part.match ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>))}
    </>
  )
}

type Option = { kind: 'product'; product: Product } | { kind: 'artist'; artist: ArtistHit }

/**
 * Live search over products and artists (accessible combobox).
 * ↑ ↓ move, Enter opens, Esc clears/closes, "/" or ⌘K / Ctrl+K focuses from anywhere.
 */
export function SearchBox({
  variant = 'hero',
  onProduct,
  onArtist,
  placeholder = 'Buscá piezas o artistas',
}: {
  variant?: 'hero' | 'bar'
  onProduct: (p: Product) => void
  onArtist: (name: string) => void
  placeholder?: string
}) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const catalog = useCatalog()
  const { artistIndex } = catalog
  // Local results appear instantly; the server's typo-tolerant results replace them when they arrive.
  const local = useMemo(() => searchLocal(catalog, query), [catalog, query])
  const [server, setServer] = useState<{ q: string; r: NonNullable<Awaited<ReturnType<typeof searchServer>>> } | null>(null)
  useEffect(() => {
    const q = query.trim()
    if (!q) return
    const ctl = new AbortController()
    const t = window.setTimeout(async () => {
      const r = await searchServer(catalog, q, ctl.signal)
      if (r && !ctl.signal.aborted) setServer({ q, r })
    }, 150)
    return () => {
      window.clearTimeout(t)
      ctl.abort()
    }
  }, [catalog, query])
  const results = server && server.q === query.trim() ? server.r : local
  const options: Option[] = useMemo(
    () => [
      ...results.products.map((product) => ({ kind: 'product' as const, product })),
      ...results.artists.map((artist) => ({ kind: 'artist' as const, artist })),
    ],
    [results],
  )
  const hasQuery = query.trim().length > 0

  useEffect(() => setActive(0), [query])

  // Global shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Close when clicking outside.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  const choose = (o: Option) => {
    setOpen(false)
    inputRef.current?.blur()
    if (o.kind === 'product') onProduct(o.product)
    else onArtist(o.artist.name)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => (options.length ? (i + 1) % options.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (options.length ? (i - 1 + options.length) % options.length : 0))
    } else if (e.key === 'Enter' && open && options[active]) {
      e.preventDefault()
      choose(options[active])
    } else if (e.key === 'Escape') {
      if (query) setQuery('')
      else {
        setOpen(false)
        inputRef.current?.blur()
      }
    }
  }

  // Keep the active option in view by scrolling the list only (never the page).
  useEffect(() => {
    const list = document.getElementById(`${id}-list`)
    const el = document.getElementById(`${id}-opt-${active}`)
    if (!list || !el) return
    const top = el.offsetTop - list.offsetTop
    if (top < list.scrollTop) list.scrollTop = top - 8
    else if (top + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + el.offsetHeight - list.clientHeight + 8
  }, [active, id])

  const hero = variant === 'hero'
  const listId = `${id}-list`
  const showPanel = open

  let index = -1
  const optionProps = (o: Option) => {
    index += 1
    const i = index
    return {
      id: `${id}-opt-${i}`,
      role: 'option' as const,
      'aria-selected': active === i,
      onPointerMove: () => setActive(i),
      onClick: () => choose(o),
      className: `flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors ${active === i ? 'bg-ink/[0.08]' : ''}`,
    }
  }

  return (
    <div ref={rootRef} className={`relative w-full ${hero ? 'max-w-2xl' : ''}`} data-lenis-prevent>
      <div
        className={`glass-strong flex items-center gap-3 rounded-full border border-line shadow-[0_20px_60px_-30px_rgb(0_0_0/0.35)] transition-[box-shadow,border-color] focus-within:border-ink/40 ${
          hero ? 'h-16 px-6' : 'h-12 px-4'
        }`}
      >
        <svg width={hero ? 20 : 17} height={hero ? 20 : 17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0 text-muted" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
        </svg>
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showPanel && options.length ? `${id}-opt-${active}` : undefined}
          aria-label="Buscar piezas o artistas"
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className={`min-w-0 flex-1 bg-transparent font-medium text-ink outline-none placeholder:text-muted/80 [&::-webkit-search-cancel-button]:hidden ${
            hero ? 'text-lg' : 'text-[15px]'
          }`}
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              inputRef.current?.focus()
            }}
            aria-label="Borrar búsqueda"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/10 hover:text-ink"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        ) : (
          <kbd className="hidden shrink-0 rounded-md border border-line px-2 py-0.5 text-xs font-semibold text-muted sm:block" aria-hidden>
            {isMac ? '⌘K' : 'Ctrl K'}
          </kbd>
        )}
      </div>

      <AnimatePresence>
        {showPanel && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.99 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="glass-strong absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-[24px] border border-line text-left shadow-[0_30px_80px_-30px_rgb(0_0_0/0.45)]"
          >
            <div id={listId} role="listbox" aria-label="Resultados" className="max-h-[min(60svh,460px)] overflow-y-auto overscroll-contain p-2">
              {!hasQuery && (
                <div className="p-3">
                  <p className="eyebrow">Probá con</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {SUGGESTIONS.map((s) => (
                      <button key={s} type="button" onClick={() => setQuery(s)} className="rounded-full border border-line px-3 py-1.5 text-sm font-medium hover:border-ink/40 hover:bg-ink/5">
                        {s}
                      </button>
                    ))}
                  </div>
                  <p className="eyebrow mt-6">Artistas</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {artistIndex.map((a) => (
                      <button key={a.name} type="button" onClick={() => choose({ kind: 'artist', artist: a })} className="rounded-full px-3 py-1.5 text-sm text-muted hover:bg-ink/5 hover:text-ink">
                        {a.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {hasQuery && options.length === 0 && (
                <div className="px-4 py-10 text-center">
                  <p className="text-2xl font-light">Nada por acá para “{query.trim()}”.</p>
                  <p className="mt-2 text-sm text-muted">Probá con otra palabra, el nombre de una artista o una categoría.</p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {SUGGESTIONS.slice(0, 4).map((s) => (
                      <button key={s} type="button" onClick={() => setQuery(s)} className="rounded-full border border-line px-3 py-1.5 text-sm font-medium hover:bg-ink/5">
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.products.length > 0 && (
                <div role="group" aria-label="Piezas">
                  <p className="eyebrow px-3 pb-1 pt-3" aria-hidden>
                    Piezas
                  </p>
                  {results.products.map((p) => {
                    const o: Option = { kind: 'product', product: p }
                    return (
                      <div key={p.id} {...optionProps(o)}>
                        <ProductImage name={p.name} src={p.images[0]} media={p.media?.[0]} sizes="40px" alt="" loading="lazy" className="h-12 w-10 shrink-0 rounded-lg object-cover" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">
                            <Marked text={p.name} query={query} />
                          </span>
                          <span className="block truncate text-sm text-muted">
                            por <Marked text={p.artist.name} query={query} /> · {p.price}
                          </span>
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}

              {results.artists.length > 0 && (
                <div role="group" aria-label="Artistas">
                  <p className="eyebrow px-3 pb-1 pt-3" aria-hidden>
                    Artistas
                  </p>
                  {results.artists.map((a) => {
                    const o: Option = { kind: 'artist', artist: a }
                    return (
                      <div key={a.name} {...optionProps(o)}>
                        <Avatar src={a.image} name={a.name} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">
                            <Marked text={a.name} query={query} />
                          </span>
                          <span className="block text-sm text-muted">
                            {a.count} {a.count === 1 ? 'pieza' : 'piezas'}
                          </span>
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            {options.length > 0 && (
              <p className="hidden border-t border-line px-5 py-2.5 text-xs text-muted sm:block" aria-hidden>
                ↑ ↓ para moverte · Enter para abrir · Esc para cerrar
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <p className="sr-only" aria-live="polite">
        {hasQuery ? `${results.products.length} piezas y ${results.artists.length} artistas` : ''}
      </p>
    </div>
  )
}
