import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion'
import { artists, categories, filterProducts, LIVE_SITE, products } from '../lib/products'
import { Masonry } from '../components/Masonry'
import { CanvasView } from '../components/CanvasView'
import { ProductPanel } from '../components/ProductPanel'
import { Chip } from '../components/Chip'
import { useReducedMotion } from '../hooks/useMedia'

const ease = [0.22, 1, 0.36, 1] as const
const HERO_IDS = ['collar-perlas-barrocas', 'espejo-noche-estrellada', 'imilac-xl']

function Hero() {
  const ref = useRef<HTMLElement>(null)
  const reduced = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const y1 = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : -120])
  const y2 = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : -220])
  const y3 = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : -60])
  const heroItems = HERO_IDS.map((id) => products.find((p) => p.id === id)).filter((p) => p !== undefined)
  const ys = [y1, y2, y3]
  const placement = [
    'right-[4%] top-[6%] w-[30%] max-w-[300px] rotate-[3deg]',
    'right-[30%] top-[48%] w-[22%] max-w-[220px] -rotate-[4deg]',
    'right-[-2%] top-[62%] w-[20%] max-w-[200px] rotate-[6deg]',
  ]

  return (
    <section ref={ref} className="container-x relative pb-14 pt-32 md:min-h-[78svh] md:pb-24 md:pt-44">
      <motion.a
        href={`${LIVE_SITE}/dia-de-la-madre`}
        className="inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-xs text-muted transition-colors hover:border-ink hover:text-ink"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease }}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
        Día de la Madre · 18 de octubre — Encontrá su regalo
      </motion.a>

      <h1 className="mt-8 max-w-[12ch] font-display text-[clamp(3.2rem,10vw,9.5rem)] font-light leading-[0.92]">
        {['Piezas', 'hechas', 'a mano'].map((word, i) => (
          <span key={word} className="block overflow-hidden pb-[0.06em]">
            <motion.span
              className="block"
              initial={{ y: reduced ? 0 : '105%' }}
              animate={{ y: 0 }}
              transition={{ duration: 1, ease, delay: 0.1 + i * 0.09 }}
            >
              {word}
            </motion.span>
          </span>
        ))}
      </h1>
      <motion.p
        className="mt-8 max-w-md text-lg leading-relaxed text-muted"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: 0.5 }}
      >
        Piezas con historia, compra simple. Conocé quién hizo cada pieza, pagá online y seguí tu pedido desde tu cuenta.
      </motion.p>

      <div className="no-scrollbar -mx-4 mt-10 flex gap-3 overflow-x-auto px-4 md:hidden" aria-hidden>
        {heroItems.map((p, i) => (
          <motion.img
            key={p.id}
            src={p.images[0]}
            alt=""
            className={`aspect-[3/4] w-[42%] shrink-0 rounded-card object-cover ${i === 1 ? 'mt-8' : ''}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, ease, delay: 0.4 + i * 0.1 }}
          />
        ))}
      </div>

      <div className="pointer-events-none absolute inset-0 hidden md:block" aria-hidden>
        {heroItems.map((p, i) => (
          <motion.div
            key={p.id}
            className={`absolute ${placement[i]}`}
            style={{ y: ys[i] }}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.1, ease, delay: 0.35 + i * 0.12 }}
          >
            <img src={p.images[0]} alt="" className="aspect-[3/4] w-full rounded-card object-cover shadow-2xl shadow-black/10" />
          </motion.div>
        ))}
      </div>
    </section>
  )
}

export function ShopPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const category = params.get('categoria')
  const artist = params.get('artista')
  const view = params.get('vista') === 'lienzo' ? 'lienzo' : 'grilla'

  const items = useMemo(() => filterProducts({ category, artist }), [category, artist])
  const open = id ? products.find((p) => p.id === id) : undefined
  const search = location.search

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true, preventScrollReset: true })
  }

  // Prev/next walk the current filtered list (or all products if the open one is filtered out).
  const list = open && items.some((p) => p.id === open.id) ? items : products
  const step = useCallback(
    (d: number) => {
      if (!open) return
      const i = list.findIndex((p) => p.id === open.id)
      const next = list[(i + d + list.length) % list.length]
      navigate({ pathname: `/pieza/${next.id}`, search }, { replace: true, preventScrollReset: true })
    },
    [open, list, navigate, search],
  )
  const close = useCallback(() => navigate({ pathname: '/', search }, { preventScrollReset: true }), [navigate, search])

  useEffect(() => {
    document.title = open ? `${open.name} — por ${open.artist.name} | Landi` : 'Landi — Piezas hechas a mano'
  }, [open])

  return (
    <>
      <Hero />

      <section id="piezas" className="container-x" aria-label="Piezas">
        <div className="sticky top-0 z-30 -mx-4 mb-8 border-b border-line/70 bg-bg/85 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
          <div className="flex items-center gap-3">
            <div className="no-scrollbar flex flex-1 items-center gap-1 overflow-x-auto" role="group" aria-label="Filtrar por categoría">
              <Chip layoutGroup="cat" active={!category} onClick={() => setParam('categoria', null)}>Todo</Chip>
              {categories.map((c) => (
                <Chip key={c} layoutGroup="cat" active={category === c} onClick={() => setParam('categoria', category === c ? null : c)}>
                  {c}
                </Chip>
              ))}
            </div>
            <div className="flex shrink-0 rounded-full border border-line p-1 text-sm" role="group" aria-label="Vista">
              {(['grilla', 'lienzo'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setParam('vista', v === 'grilla' ? null : v)}
                  className={`min-h-9 rounded-full px-3 capitalize transition-colors ${view === v ? 'bg-ink text-bg' : 'text-muted hover:text-ink'}`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <div className="no-scrollbar mt-2 flex items-center gap-1 overflow-x-auto" role="group" aria-label="Filtrar por artista">
            <span className="eyebrow mr-2 shrink-0">Artistas</span>
            <Chip layoutGroup="artist" active={!artist} onClick={() => setParam('artista', null)}>Todas</Chip>
            {artists.map((a) => (
              <Chip key={a} layoutGroup="artist" active={artist === a} onClick={() => setParam('artista', artist === a ? null : a)}>
                {a}
              </Chip>
            ))}
          </div>
        </div>

        <p className="mb-6 text-sm text-muted" aria-live="polite">
          {items.length} {items.length === 1 ? 'pieza' : 'piezas'}
          {(category || artist) && (
            <button type="button" onClick={() => setParams({}, { replace: true, preventScrollReset: true })} className="ml-3 text-ink underline underline-offset-4">
              Limpiar filtros
            </button>
          )}
        </p>

        {items.length === 0 ? (
          <div className="py-24 text-center">
            <p className="font-display text-3xl font-light">No hay piezas con esos filtros.</p>
            <button type="button" className="mt-4 text-sm underline underline-offset-4" onClick={() => setParams({}, { replace: true })}>
              Ver todo
            </button>
          </div>
        ) : view === 'lienzo' ? (
          <CanvasView items={items} search={search} />
        ) : (
          <Masonry items={items} search={search} />
        )}
      </section>

      <AnimatePresence>
        {open && <ProductPanel key="panel" shared={!!(location.state as { fromGrid?: boolean } | null)?.fromGrid} product={open} onClose={close} onPrev={() => step(-1)} onNext={() => step(1)} />}
      </AnimatePresence>
    </>
  )
}
