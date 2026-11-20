import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useCreators, type Creator } from '../lib/creators'
import { useCatalog } from '../lib/catalog'
import { artistSlug } from '../lib/creators'
import { fold } from '../lib/search'
import { Chip } from '../components/Chip'
import { ProductImage } from '../components/ProductImage'
import { useReducedMotion } from '../hooks/useMedia'
import { BRAND } from '../lib/concept'

const ease = [0.22, 1, 0.36, 1] as const

/** /creadores — every creator, searchable by name or brand, filterable by category (like the live page). */
export default function CreatorsPage() {
  const { data, error, loading, retry } = useCreators()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const reduced = useReducedMotion()

  useEffect(() => {
    document.title = `Nuestros creadores — ${BRAND}`
  }, [])

  const creators = useMemo(() => data ?? [], [data])
  const categories = useMemo(() => [...new Set(creators.map((c) => c.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), [creators])
  const words = fold(query).split(/\s+/).filter(Boolean)
  const shown = creators.filter(
    (c) => (!category || c.category === category) && words.every((w) => fold(`${c.name} ${c.brand}`).includes(w)),
  )

  return (
    <div className="pb-10 pt-32 md:pt-40">
      <header className="container-x">
        <motion.p className="eyebrow" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}>
          Comunidad Landi
        </motion.p>
        <h1 className="mt-4 text-[clamp(3rem,8.5vw,7.5rem)] font-light leading-[0.92]">
          {['Nuestros', 'creadores'].map((line, i) => (
            <span key={line} className="block overflow-hidden pb-[0.06em]">
              <motion.span className="block" initial={{ y: reduced ? 0 : '105%' }} animate={{ y: 0 }} transition={{ duration: 1, ease, delay: 0.05 + i * 0.1 }}>
                {line}
              </motion.span>
            </span>
          ))}
        </h1>
        <motion.p
          className="mt-6 max-w-xl text-lg leading-relaxed text-muted"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease, delay: 0.35 }}
        >
          Detrás de cada pieza hay una historia, un oficio y unas manos. Conocé a las artesanas y artesanos que hacen Landi posible.
        </motion.p>
      </header>

      <div className="glass sticky top-24 z-30 mt-12 border-y border-line md:top-28">
        <div className="container-x flex flex-col gap-3 py-3 md:flex-row md:items-center">
          <label className="relative block md:w-80 md:shrink-0">
            <span className="sr-only">Buscar por nombre o marca</span>
            <svg className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre o marca…"
              className="field rounded-full pl-11"
            />
          </label>
          <div className="no-scrollbar flex flex-1 items-center gap-1 overflow-x-auto" role="group" aria-label="Filtrar por categoría">
            <Chip layoutGroup="creators-cat" active={!category} onClick={() => setCategory(null)}>Todos</Chip>
            {categories.map((c) => (
              <Chip key={c} layoutGroup="creators-cat" active={category === c} onClick={() => setCategory(category === c ? null : c)}>
                {c}
              </Chip>
            ))}
          </div>
          <p className="shrink-0 text-sm font-medium text-muted" aria-live="polite">
            {data ? `${shown.length} ${shown.length === 1 ? 'creador' : 'creadores'}` : ''}
          </p>
        </div>
      </div>

      <section className="container-x pt-10" aria-label="Creadores">
        {error && !data ? (
          <div className="glass rounded-card border border-line py-20 text-center">
            <p className="text-2xl font-light">{error}</p>
            <button type="button" onClick={retry} className="mt-5 text-sm font-semibold underline underline-offset-4">Probar de nuevo</button>
          </div>
        ) : loading ? (
          <ul className="grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <li key={i}>
                <div className="aspect-[4/5] animate-pulse rounded-card bg-ink/[0.07]" />
                <div className="mt-5 h-7 w-1/2 animate-pulse rounded-full bg-ink/[0.07]" />
                <div className="mt-3 h-4 w-3/4 animate-pulse rounded-full bg-ink/[0.05]" />
              </li>
            ))}
          </ul>
        ) : shown.length === 0 ? (
          <div className="glass rounded-card border border-line py-20 text-center">
            <p className="text-3xl font-light">No encontramos creadores con esa búsqueda.</p>
            <p className="mt-2 text-muted">Probá con otro nombre o marca, o elegí otra categoría.</p>
            <button type="button" className="mt-5 text-sm font-semibold underline underline-offset-4" onClick={() => (setQuery(''), setCategory(null))}>
              Ver todos
            </button>
          </div>
        ) : (
          <motion.ul layout className="grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence initial={false}>
              {shown.map((c, i) => (
                <CreatorCard key={c.slug} creator={c} index={i} />
              ))}
            </AnimatePresence>
          </motion.ul>
        )}
      </section>
    </div>
  )
}

function CreatorCard({ creator: c, index }: { creator: Creator; index: number }) {
  const { products } = useCatalog()
  const reduced = useReducedMotion()
  const pieces = useMemo(() => products.filter((p) => artistSlug(p) === c.slug && p.images.length).slice(0, 3), [products, c.slug])
  const [failed, setFailed] = useState(false)

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: reduced ? 0 : 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.2 } }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.8, ease, delay: (index % 3) * 0.08 }}
    >
      <Link to={`/creadores/${c.slug}`} className="group block" data-cursor="ver">
        <div className="relative aspect-[4/5] overflow-hidden rounded-card bg-ink/[0.07]">
          {c.image && !failed ? (
            <img
              src={c.image}
              alt=""
              loading="lazy"
              onError={() => setFailed(true)}
              className="h-full w-full object-cover transition-transform duration-[1.2s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
            />
          ) : (
            <span className="grid h-full w-full place-items-center font-display text-[9rem] font-light text-ink/25" aria-hidden>
              {c.name[0]}
            </span>
          )}
          {/* Her pieces slide up on hover (always visible on touch). */}
          {pieces.length > 0 && (
            <div className="absolute inset-x-3 bottom-3 flex gap-2 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)]:translate-y-[calc(100%+1rem)] [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100">
              {pieces.map((p) => (
                <ProductImage
                  key={p.id}
                  name={p.name}
                  src={p.images[0]}
                  media={p.media?.[0]}
                  sizes="120px"
                  alt=""
                  loading="lazy"
                  className="aspect-square w-1/3 rounded-2xl border-2 border-bg/80 object-cover shadow-lg"
                />
              ))}
            </div>
          )}
          {c.category && (
            <span className="glass absolute left-3 top-3 rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wider">
              {c.category}
            </span>
          )}
        </div>
        <div className="mt-5 flex items-baseline justify-between gap-3">
          <h2 className="font-display text-3xl font-light leading-tight">{c.name}</h2>
          <span className="shrink-0 text-sm tabular-nums text-muted">
            {c.pieces ? `${c.pieces} ${c.pieces === 1 ? 'pieza' : 'piezas'}` : 'Pronto'}
          </span>
        </div>
        {c.brand && <p className="mt-1 font-medium">{c.brand}</p>}
        {c.bio && <p className="mt-3 line-clamp-3 leading-relaxed text-muted">{c.bio}</p>}
        <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold">
          Ver perfil
          <span className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden>→</span>
        </span>
      </Link>
    </motion.li>
  )
}
