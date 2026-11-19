import { useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { fold } from '../lib/search'
import { useCatalog } from '../lib/catalog'
import { Avatar } from './Avatar'

const ease = [0.22, 1, 0.36, 1] as const
const LETTERS = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('')

/** The "Artistas" trigger: badge with the artist count, chevron, active state. */
export function ArtistsTrigger({
  open,
  selected,
  onToggle,
  controls,
}: {
  open: boolean
  selected: string | null
  onToggle: () => void
  controls: string
}) {
  const { artistIndex } = useCatalog()
  const active = open || !!selected
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      className={`group relative flex min-h-10 shrink-0 items-center gap-2 rounded-full border pl-4 pr-3 text-sm font-semibold transition-all duration-300 ${
        active ? 'border-ink bg-ink text-bg' : 'border-line hover:border-ink/50 hover:bg-ink/5'
      }`}
    >
      <span>{selected ? selected : 'Artistas'}</span>
      <span
        className={`grid min-w-6 place-items-center rounded-full px-1.5 py-0.5 text-[11px] leading-none transition-colors ${
          active ? 'bg-bg/20 text-bg' : 'bg-ink/10 text-ink'
        }`}
        aria-label={`${artistIndex.length} artistas`}
      >
        {artistIndex.length}
      </span>
      <motion.svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.3, ease }} aria-hidden>
        <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
      </motion.svg>
    </button>
  )
}

/** Expanding panel with every artist: filter field, A–Z jump, grouped list. */
export function ArtistDrawer({
  id,
  open,
  selected,
  onSelect,
  onClose,
}: {
  id: string
  open: boolean
  selected: string | null
  onSelect: (name: string | null) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  const { artistIndex } = useCatalog()
  const filtered = useMemo(() => artistIndex.filter((a) => fold(a.name).includes(fold(query.trim()))), [artistIndex, query])
  const groups = useMemo(() => {
    const map = new Map<string, typeof filtered>()
    for (const a of filtered) {
      const letter = fold(a.name[0]).toUpperCase()
      map.set(letter, [...(map.get(letter) ?? []), a])
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b, 'es'))
  }, [filtered])
  const present = new Set(groups.map(([l]) => l))

  const jump = (letter: string) => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-letter="${letter}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    el?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
  }

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          id={id}
          role="region"
          aria-label="Artistas"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.45, ease }}
          className="overflow-hidden"
          onKeyDown={(e) => e.key === 'Escape' && onClose()}
        >
          <div className="pb-4 pt-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="glass flex h-11 flex-1 items-center gap-2 rounded-full border border-line px-4 focus-within:border-ink/40 sm:max-w-xs">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-muted" aria-hidden>
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                </svg>
                <span className="sr-only">Buscar entre artistas</span>
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar entre artistas"
                  className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-none placeholder:text-muted/80"
                  autoFocus
                />
              </label>
              <nav aria-label="Saltar a letra" className="no-scrollbar flex gap-0.5 overflow-x-auto">
                {LETTERS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    disabled={!present.has(l)}
                    onClick={() => jump(l)}
                    className="grid h-8 w-7 shrink-0 place-items-center rounded-md text-xs font-semibold text-ink transition-colors hover:bg-ink/10 disabled:text-muted/40 disabled:hover:bg-transparent"
                  >
                    {l}
                  </button>
                ))}
              </nav>
            </div>

            <div ref={listRef} className="mt-4 max-h-[min(46svh,420px)] overflow-y-auto overscroll-contain pr-1" data-lenis-prevent>
              {groups.length === 0 ? (
                <p className="py-8 text-center text-muted">Ninguna artista coincide con “{query}”.</p>
              ) : (
                <div className="gap-x-6 sm:columns-2 lg:columns-4">
                  {groups.map(([letter, list]) => (
                    <div key={letter} data-letter={letter} className="mb-5 break-inside-avoid">
                      <p className="eyebrow mb-1.5 px-2">{letter}</p>
                      <ul>
                        {list.map((a, i) => {
                          const active = selected === a.name
                          return (
                            <motion.li
                              key={a.name}
                              initial={{ opacity: 0, x: -8 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ duration: 0.35, ease, delay: 0.05 + i * 0.03 }}
                            >
                              <button
                                type="button"
                                aria-pressed={active}
                                onClick={() => onSelect(active ? null : a.name)}
                                className={`group flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition-colors ${
                                  active ? 'bg-ink text-bg' : 'hover:bg-ink/[0.07]'
                                }`}
                              >
                                <Avatar src={a.image} name={a.name} className="h-9 w-9 transition-transform duration-300 group-hover:scale-110" />
                                <span className="min-w-0 flex-1 truncate font-semibold">{a.name}</span>
                                <span className={`text-xs ${active ? 'text-bg/75' : 'text-muted'}`}>{a.count}</span>
                              </button>
                            </motion.li>
                          )
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
