import { useEffect, useMemo, useRef } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { motion, useScroll, useTransform } from 'framer-motion'
import { artistSlug, joinedText, useCreator, useCreators, type CreatorProfile } from '../lib/creators'
import { useCatalog } from '../lib/catalog'
import { Masonry } from '../components/Masonry'
import { ProductOverlay } from '../components/ProductOverlay'
import { Stars } from '../components/Stars'
import { Avatar } from '../components/Avatar'
import { buttonClass } from '../components/Button'
import { useReducedMotion } from '../hooks/useMedia'
import { BRAND } from '../lib/concept'

const ease = [0.22, 1, 0.36, 1] as const
const reveal = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.8, ease },
}

/** /creadores/:slug — a creator's profile: story, techniques, her pieces and buyer reviews. */
export default function CreatorPage() {
  const { slug = '' } = useParams()
  const { data, error, loading, retry } = useCreator(slug)

  useEffect(() => {
    if (data) document.title = `${data.name}${data.brand && data.brand !== data.name ? ` · ${data.brand}` : ''} — ${BRAND}`
  }, [data])

  if (error && !data) {
    return (
      <div className="container-x pb-10 pt-36">
        <div className="glass-strong mx-auto max-w-lg rounded-[28px] border border-line p-8 text-center">
          <h1 className="text-3xl font-light">No encontramos ese perfil</h1>
          <p className="mt-3 text-muted">{error}</p>
          <div className="mt-6 flex justify-center gap-2">
            <Link to="/creadores" className={buttonClass('primary')}>Ver creadores</Link>
            <button type="button" onClick={retry} className={buttonClass('secondary')}>Probar de nuevo</button>
          </div>
        </div>
      </div>
    )
  }
  if (loading || !data) return <ProfileSkeleton />
  return <Profile creator={data} />
}

function Profile({ creator: c }: { creator: CreatorProfile }) {
  const location = useLocation()
  const reduced = useReducedMotion()
  const { products } = useCatalog()
  // Pieces from the shared catalog, so the detail panel (and prev/next) work like in the shop.
  const pieces = useMemo(() => {
    const fromCatalog = products.filter((p) => artistSlug(p) === c.slug)
    return fromCatalog.length ? fromCatalog : c.products
  }, [products, c])
  const hero = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: hero, offset: ['start start', 'end start'] })
  const photoY = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : 90])
  const photoScale = useTransform(scrollYProgress, [0, 1], [1, reduced ? 1 : 1.08])
  const base = `/creadores/${c.slug}`
  const rated = c.reviews.count > 0

  return (
    <>
      <div className="container-x pt-28 md:pt-36">
        <Link to="/creadores" className="group inline-flex min-h-10 items-center gap-2 text-sm font-medium text-muted hover:text-ink">
          <span className="transition-transform duration-300 group-hover:-translate-x-1" aria-hidden>←</span>
          Creadores
        </Link>
      </div>

      {/* Hero: portrait + who she is */}
      <section ref={hero} className="container-x mt-6 grid items-end gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <motion.div
          className={`relative overflow-hidden rounded-[28px] bg-ink/[0.07] ${c.image ? 'aspect-[4/5]' : 'aspect-[16/9] lg:aspect-[4/5]'}`}
          initial={{ opacity: 0, scale: reduced ? 1 : 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1, ease }}
        >
          {c.image ? (
            <motion.img src={c.image} alt={c.name} className="h-full w-full object-cover" style={{ y: photoY, scale: photoScale }} />
          ) : (
            <span className="grid h-full place-items-center font-display text-[8rem] font-light leading-none text-ink/30 lg:text-[12rem]" aria-hidden>{c.name[0]}</span>
          )}
        </motion.div>

        <div className="pb-2">
          <motion.p className="eyebrow" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}>
            {c.category || 'Creadora en Landi'}
          </motion.p>
          <h1 className="mt-4 overflow-hidden pb-[0.06em] text-[clamp(3.2rem,8vw,7rem)] font-light leading-[0.92]">
            <motion.span className="block" initial={{ y: reduced ? 0 : '105%' }} animate={{ y: 0 }} transition={{ duration: 1, ease, delay: 0.1 }}>
              {c.name}
            </motion.span>
          </h1>
          {c.brand && c.brand !== c.name && (
            <motion.p className="mt-3 text-2xl font-light text-muted" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease, delay: 0.3 }}>
              {c.brand}
            </motion.p>
          )}

          <motion.div
            className="mt-8 flex flex-wrap items-center gap-2 text-sm"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease, delay: 0.4 }}
          >
            <a href="#resenas" className="glass inline-flex min-h-10 items-center gap-2 rounded-full border border-line px-4 font-medium hover:border-ink/40">
              {rated ? (
                <>
                  <Stars value={c.reviews.average} className="h-3.5" />
                  <span className="tabular-nums">{c.reviews.average.toLocaleString('es-AR')}</span>
                  <span className="text-muted">· {c.reviews.count} {c.reviews.count === 1 ? 'reseña' : 'reseñas'}</span>
                </>
              ) : (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
                  Nuevo <span className="text-muted">· 0 reseñas</span>
                </>
              )}
            </a>
            {c.instagram && (
              <a
                href={`https://instagram.com/${c.instagram}`}
                target="_blank"
                rel="noopener noreferrer"
                className="glass inline-flex min-h-10 items-center gap-2 rounded-full border border-line px-4 font-medium hover:border-ink/40"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
                </svg>
                @{c.instagram}
              </a>
            )}
            {c.joinedLabel && <span className="px-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted">{joinedText(c.joinedLabel)}</span>}
          </motion.div>

          {pieces.length > 0 && (
            <motion.a
              href="#sus-piezas"
              className={buttonClass('primary', 'mt-8')}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease, delay: 0.5 }}
            >
              Ver sus {pieces.length} {pieces.length === 1 ? 'pieza' : 'piezas'}
            </motion.a>
          )}
        </div>
      </section>

      {/* Story + techniques */}
      {(c.bio || c.techniques) && (
        <section className="container-x mt-24 grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16" aria-labelledby="historia">
          <motion.h2 id="historia" className="text-4xl font-light md:text-5xl" {...reveal}>
            Su historia
          </motion.h2>
          <div>
            {c.bio && (
              <motion.p className="whitespace-pre-line text-lg leading-relaxed text-ink/85 md:text-xl md:leading-relaxed" {...reveal}>
                {c.bio}
              </motion.p>
            )}
            {c.techniques && (
              <motion.div className="glass mt-10 rounded-card border border-line p-6" {...reveal}>
                <p className="eyebrow">Técnicas</p>
                <p className="mt-2 text-lg leading-relaxed">{c.techniques}</p>
              </motion.div>
            )}
          </div>
        </section>
      )}

      {/* Her pieces */}
      <section id="sus-piezas" className="container-x mt-28 scroll-mt-32" aria-labelledby="piezas-title">
        <motion.div className="mb-8 flex items-end justify-between gap-4" {...reveal}>
          <h2 id="piezas-title" className="text-4xl font-light md:text-5xl">Sus piezas</h2>
          <p className="text-sm font-medium text-muted">{pieces.length} {pieces.length === 1 ? 'pieza' : 'piezas'}</p>
        </motion.div>
        {pieces.length ? (
          <Masonry items={pieces} search={location.search} basePath={base} />
        ) : (
          <div className="glass rounded-card border border-line px-6 py-16 text-center">
            <p className="text-2xl font-light">Pronto vas a ver sus piezas acá.</p>
            <p className="mt-2 text-muted">Mientras tanto, conocé a otros creadores de Landi.</p>
          </div>
        )}
      </section>

      <Reviews creator={c} />
      <OtherCreators slug={c.slug} />

      <ProductOverlay basePath={base} items={pieces} title={`${c.name} — ${BRAND}`} />
    </>
  )
}

function Reviews({ creator: c }: { creator: CreatorProfile }) {
  const total = c.reviews.count
  return (
    <section id="resenas" className="container-x mt-28 scroll-mt-32" aria-labelledby="resenas-title">
      <motion.div className="glass-strong grid gap-10 rounded-[28px] border border-line p-6 sm:p-10 lg:grid-cols-[320px_1fr] lg:gap-16" {...reveal}>
        <div>
          <p id="resenas-title" className="eyebrow">Reseñas de la tienda</p>
          <p className="mt-4 flex items-baseline gap-2">
            <span className="text-7xl font-light tabular-nums">{total ? c.reviews.average.toLocaleString('es-AR') : '0'}</span>
            <span className="text-muted">de 5</span>
          </p>
          <div className="mt-2"><Stars value={c.reviews.average} /></div>
          <p className="mt-2 text-sm text-muted">{total} {total === 1 ? 'reseña' : 'reseñas'}</p>
          <ul className="mt-6 grid gap-2" aria-label="Reseñas por estrellas">
            {c.breakdown.map((b) => (
              <li key={b.rating} className="grid grid-cols-[1rem_1fr_1.5rem] items-center gap-3 text-sm tabular-nums">
                <span>{b.rating}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-ink/10">
                  <motion.span
                    className="block h-full rounded-full bg-ink"
                    initial={{ width: 0 }}
                    whileInView={{ width: `${total ? (b.count / total) * 100 : 0}%` }}
                    viewport={{ once: true }}
                    transition={{ duration: 1, ease, delay: 0.2 + (5 - b.rating) * 0.06 }}
                  />
                </span>
                <span className="text-right text-muted">{b.count}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          {c.reviewList.length ? (
            <ul className="grid gap-4">
              {c.reviewList.map((r, i) => (
                <motion.li
                  key={r.id}
                  className="rounded-card border border-line p-5"
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, ease, delay: Math.min(i, 5) * 0.06 }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <Stars value={r.rating} className="h-3.5" />
                    <time className="text-xs text-muted" dateTime={r.createdAt}>
                      {new Date(r.createdAt).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}
                    </time>
                  </div>
                  {r.body && <p className="mt-3 leading-relaxed">{r.body}</p>}
                  <p className="mt-3 text-sm font-semibold">{r.author} <span className="font-normal text-muted">· compró en Landi</span></p>
                </motion.li>
              ))}
            </ul>
          ) : (
            <div className="flex h-full flex-col justify-center">
              <h3 className="text-3xl font-light">¿Compraste una pieza de {c.name}?</h3>
              <p className="mt-3 max-w-md leading-relaxed text-muted">
                Todavía no hay reseñas. Las dejan quienes compraron sus piezas, desde la página de su pedido, una vez confirmado el pago.
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </section>
  )
}

function OtherCreators({ slug }: { slug: string }) {
  const { data } = useCreators()
  const others = useMemo(() => (data ?? []).filter((c) => c.slug !== slug && c.pieces > 0).slice(0, 6), [data, slug])
  if (!others.length) return null
  return (
    <section className="container-x mt-28" aria-labelledby="otros-title">
      <motion.div className="flex items-end justify-between gap-4" {...reveal}>
        <h2 id="otros-title" className="text-4xl font-light md:text-5xl">Otros creadores</h2>
        <Link to="/creadores" className="text-sm font-semibold underline-offset-4 hover:underline">Ver todos</Link>
      </motion.div>
      <ul className="no-scrollbar -mx-4 mt-8 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 lg:grid-cols-6">
        {others.map((o, i) => (
          <motion.li key={o.slug} className="w-40 shrink-0 sm:w-auto" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6, ease, delay: i * 0.05 }}>
            <Link to={`/creadores/${o.slug}`} className="group glass flex flex-col items-center rounded-card border border-line p-5 text-center transition-colors hover:border-ink/40">
              <Avatar src={o.image} name={o.name} className="h-20 w-20 text-2xl transition-transform duration-500 group-hover:scale-105" />
              <span className="mt-3 font-display text-lg leading-tight">{o.name}</span>
              <span className="mt-0.5 line-clamp-1 text-xs text-muted">{o.brand || o.category}</span>
            </Link>
          </motion.li>
        ))}
      </ul>
    </section>
  )
}

function ProfileSkeleton() {
  return (
    <div className="container-x grid gap-10 pt-40 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16" aria-busy="true" aria-label="Cargando perfil">
      <div className="aspect-[4/5] animate-pulse rounded-[28px] bg-ink/[0.07]" />
      <div className="self-end">
        <div className="h-4 w-24 animate-pulse rounded-full bg-ink/[0.07]" />
        <div className="mt-5 h-20 w-3/4 animate-pulse rounded-3xl bg-ink/[0.07]" />
        <div className="mt-4 h-6 w-1/2 animate-pulse rounded-full bg-ink/[0.05]" />
      </div>
    </div>
  )
}
