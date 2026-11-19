import { useMemo, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { motion, useScroll, useTransform, type MotionValue } from 'framer-motion'
import { LIVE_SITE } from '../lib/products'
import { useCatalog } from '../lib/catalog'
import { Masonry } from '../components/Masonry'
import { CanvasView } from '../components/CanvasView'
import { ProductOverlay } from '../components/ProductOverlay'
import { SearchBox } from '../components/SearchBox'
import { Chip } from '../components/Chip'
import { useReducedMotion } from '../hooks/useMedia'
import { ProductImage } from '../components/ProductImage'
import type { Product } from '../lib/products'
import { BRAND, CONCEPT } from '../lib/concept'

const ease = [0.22, 1, 0.36, 1] as const
const HERO_IDS = ['collar-perlas-barrocas', 'espejo-noche-estrellada', 'escultura-en-ceramica-descanso', 'taza-personalizada-calada-pedi-tu-frase']
// Floating photos around the centered hero (desktop): position + how far each drifts as you scroll.
const FLOATERS = [
  { className: 'left-[3%] top-[14%] w-[15vw] max-w-[220px] -rotate-[5deg]', speed: -260 },
  { className: 'right-[4%] top-[10%] w-[17vw] max-w-[250px] rotate-[4deg]', speed: -340 },
  { className: 'left-[9%] bottom-[6%] w-[12vw] max-w-[180px] rotate-[3deg]', speed: -150 },
  { className: 'right-[10%] bottom-[4%] w-[13vw] max-w-[190px] -rotate-[4deg]', speed: -200 },
]

function Floater({ product, className, progress, speed, index }: { product: Product; className: string; progress: MotionValue<number>; speed: number; index: number }) {
  const reduced = useReducedMotion()
  const y = useTransform(progress, [0, 1], [0, reduced ? 0 : speed])
  return (
    <motion.div className={`absolute ${className}`} style={{ y }}>
      <ProductImage
        name={product.name}
        src={product.images[0]}
        media={product.media?.[0]}
        sizes="(min-width: 1024px) 17vw, 0px"
        alt=""
        className="aspect-[3/4] w-full rounded-card object-cover shadow-[0_30px_60px_-25px_rgb(0_0_0/0.45)]"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.2, ease, delay: 0.3 + index * 0.1 }}
      />
    </motion.div>
  )
}

function Hero() {
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const reduced = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  // The hero recedes (shrinks, fades, lifts) while the grid slides up over it.
  const scale = useTransform(scrollYProgress, [0, 1], [1, reduced ? 1 : 0.84])
  const opacity = useTransform(scrollYProgress, [0, 0.7], [1, 0])
  const y = useTransform(scrollYProgress, [0, 1], [0, reduced ? 0 : -80])
  // Stay above the grid while the search is usable, then step behind it.
  const zIndex = useTransform(scrollYProgress, (v) => (v < 0.35 ? 20 : 0))
  const visibility = useTransform(scrollYProgress, (v) => (v > 0.72 ? 'hidden' : 'visible'))
  const { byId } = useCatalog()
  const heroItems = HERO_IDS.map((id) => byId(id)).filter((p) => p !== undefined)

  return (
    <div ref={ref} className="relative h-[118svh]">
      <motion.section
        className="sticky top-0 flex h-[100svh] flex-col items-center justify-center px-4 pb-10 pt-24 text-center"
        style={{ scale, opacity, y, zIndex, visibility }}
      >
        <div className="pointer-events-none absolute inset-0 hidden lg:block" aria-hidden>
          {heroItems.map((p, i) => (
            <Floater key={p.id} product={p} index={i} progress={scrollYProgress} {...FLOATERS[i]} />
          ))}
        </div>

        {CONCEPT ? (
        <motion.p
            className="glass relative inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-xs font-medium text-muted"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
            Nuevas piezas cada semana
          </motion.p>
        ) : (
        <motion.a
            href={`${LIVE_SITE}/dia-de-la-madre`}
            className="glass relative inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-ink/40 hover:text-ink"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
            Día de la Madre · 18 de octubre — Encontrá su regalo
          </motion.a>
        )}

        <h1 className="relative mt-7 text-[clamp(3.1rem,9.5vw,8.5rem)] font-light leading-[0.92]">
          {['Piezas hechas', 'a mano'].map((line, i) => (
            <span key={line} className="block overflow-hidden pb-[0.06em]">
              <motion.span className="block" initial={{ y: reduced ? 0 : '105%' }} animate={{ y: 0 }} transition={{ duration: 1, ease, delay: 0.1 + i * 0.1 }}>
                {line}
              </motion.span>
            </span>
          ))}
        </h1>

        <motion.p
          className="relative mx-auto mt-6 max-w-md text-lg leading-relaxed text-muted"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.45 }}
        >
          Piezas con historia, compra simple. Conocé quién hizo cada pieza, pagá online y seguí tu pedido desde tu cuenta.
        </motion.p>

        <motion.div
          className="relative mt-9 flex w-full justify-center"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease, delay: 0.55 }}
        >
          <SearchBox
            onProduct={(p) => navigate(`/pieza/${p.id}`)}
            onArtist={(name) => navigate(`/explorar?artista=${encodeURIComponent(name)}`)}
          />
        </motion.div>

        <motion.a
          href="#piezas"
          className="relative mt-10 flex flex-col items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted hover:text-ink"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1 }}
        >
          Ver piezas
          <motion.span aria-hidden animate={reduced ? undefined : { y: [0, 6, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}>
            ↓
          </motion.span>
        </motion.a>
      </motion.section>
    </div>
  )
}

export function ShopPage() {
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const category = params.get('categoria')
  const artist = params.get('artista')
  const view = params.get('vista') === 'lienzo' ? 'lienzo' : 'grilla'
  const { artists, categories, filterProducts } = useCatalog()
  const items = useMemo(() => filterProducts({ category, artist }), [filterProducts, category, artist])
  const search = location.search

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true, preventScrollReset: true })
  }

  return (
    <>
      <Hero />

      <section id="piezas" className="container-x relative z-10 -mt-[14svh]" aria-label="Piezas">
        <div className="glass sticky top-0 z-30 -mx-4 mb-8 rounded-b-[22px] border-b border-line px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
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
                  className={`min-h-9 rounded-full px-3 font-medium capitalize transition-colors ${view === v ? 'bg-ink text-bg' : 'text-muted hover:text-ink'}`}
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

        <p className="mb-6 text-sm font-medium text-muted" aria-live="polite">
          {items.length} {items.length === 1 ? 'pieza' : 'piezas'}
          {(category || artist) && (
            <button type="button" onClick={() => setParams({}, { replace: true, preventScrollReset: true })} className="ml-3 text-ink underline underline-offset-4">
              Limpiar filtros
            </button>
          )}
        </p>

        {items.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-3xl font-light">No hay piezas con esos filtros.</p>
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

      <ProductOverlay basePath="" items={items} title={`${BRAND} — Piezas hechas a mano`} />
    </>
  )
}
