import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useCatalog } from '../lib/catalog'
import { Masonry } from '../components/Masonry'
import { ProductOverlay } from '../components/ProductOverlay'
import { SearchBox } from '../components/SearchBox'
import { ArtistDrawer, ArtistsTrigger } from '../components/ArtistDrawer'
import { Chip } from '../components/Chip'
import { BRAND } from '../lib/concept'

const ease = [0.22, 1, 0.36, 1] as const
const DRAWER_ID = 'artistas-panel'

/** Buyer dashboard: fixed search on top, artists drawer, filterable grid. */
export default function ExplorePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const category = params.get('categoria')
  const artist = params.get('artista')
  const [drawer, setDrawer] = useState(false)
  const { categories, filterProducts } = useCatalog()
  const items = useMemo(() => filterProducts({ category, artist }), [filterProducts, category, artist])

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true, preventScrollReset: true })
  }

  // Coming from home search with ?artista=… : show the result, not the drawer.
  useEffect(() => setDrawer(false), [artist])

  return (
    <>
      <div className="glass sticky top-24 z-30 border-b border-line md:top-28">
        <div className="container-x py-3">
          <SearchBox
            variant="bar"
            placeholder="Buscá piezas, categorías o artistas"
            onProduct={(p) => navigate({ pathname: `/explorar/pieza/${p.id}`, search: location.search })}
            onArtist={(name) => setParam('artista', name)}
          />
          <div className="mt-3 flex items-center gap-2">
            <ArtistsTrigger open={drawer} selected={artist} onToggle={() => setDrawer((o) => !o)} controls={DRAWER_ID} />
            <span className="mx-1 h-6 w-px shrink-0 bg-line" aria-hidden />
            <div className="no-scrollbar flex flex-1 items-center gap-1 overflow-x-auto" role="group" aria-label="Filtrar por categoría">
              <Chip layoutGroup="explore-cat" active={!category} onClick={() => setParam('categoria', null)}>Todo</Chip>
              {categories.map((c) => (
                <Chip key={c} layoutGroup="explore-cat" active={category === c} onClick={() => setParam('categoria', category === c ? null : c)}>
                  {c}
                </Chip>
              ))}
            </div>
          </div>
          <ArtistDrawer
            id={DRAWER_ID}
            open={drawer}
            selected={artist}
            onClose={() => setDrawer(false)}
            onSelect={(name) => {
              setParam('artista', name)
              setDrawer(false)
            }}
          />
        </div>
      </div>

      <section className="container-x pt-10" aria-label="Piezas">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Explorar</p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.h1
                key={artist ?? 'todas'}
                className="mt-2 text-5xl font-light leading-none md:text-6xl"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.35, ease }}
              >
                {artist ? `Piezas de ${artist}` : 'Todas las piezas'}
              </motion.h1>
            </AnimatePresence>
          </div>
          <div className="flex items-center gap-3 text-sm font-medium text-muted" aria-live="polite">
            {items.length} {items.length === 1 ? 'pieza' : 'piezas'}
            {artist && (
              <button
                type="button"
                onClick={() => setParam('artista', null)}
                className="flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-bg transition-transform hover:scale-[1.03]"
                aria-label={`Quitar filtro de ${artist}`}
              >
                {artist}
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            )}
            {(category || artist) && (
              <button type="button" onClick={() => setParams({}, { replace: true, preventScrollReset: true })} className="text-ink underline underline-offset-4">
                Limpiar filtros
              </button>
            )}
          </div>
        </div>

        {items.length === 0 ? (
          <div className="glass rounded-card border border-line py-24 text-center">
            <p className="text-3xl font-light">No hay piezas con esos filtros.</p>
            <p className="mt-2 text-muted">Probá otra categoría o elegí otra artista.</p>
            <button type="button" className="mt-5 text-sm font-semibold underline underline-offset-4" onClick={() => setParams({}, { replace: true })}>
              Ver todo
            </button>
          </div>
        ) : (
          <Masonry items={items} search={location.search} basePath="/explorar" />
        )}
      </section>

      <ProductOverlay basePath="/explorar" items={items} title={`Explorar — ${BRAND}`} />
    </>
  )
}
