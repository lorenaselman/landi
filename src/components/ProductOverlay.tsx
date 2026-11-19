import { useCallback, useEffect } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import type { Product } from '../lib/products'
import { useCatalog } from '../lib/catalog'
import { ProductPanel } from './ProductPanel'
import { BRAND } from '../lib/concept'

/**
 * Renders the detail panel for `${basePath}/pieza/:id` on top of a page that
 * stays mounted underneath. Prev/next walk `items` (the page's filtered list).
 */
export function ProductOverlay({ basePath, items, title }: { basePath: string; items: Product[]; title: string }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const search = location.search
  const { products, byId } = useCatalog()
  const open = id ? byId(id) : undefined

  const list = open && items.some((p) => p.id === open.id) ? items : products
  const step = useCallback(
    (d: number) => {
      if (!open) return
      const i = list.findIndex((p) => p.id === open.id)
      const next = list[(i + d + list.length) % list.length]
      navigate({ pathname: `${basePath}/pieza/${next.id}`, search }, { replace: true, preventScrollReset: true })
    },
    [open, list, navigate, search, basePath],
  )
  const close = useCallback(
    () => navigate({ pathname: basePath || '/', search }, { preventScrollReset: true }),
    [navigate, search, basePath],
  )

  useEffect(() => {
    document.title = open ? `${open.name} — por ${open.artist.name} | ${BRAND}` : title
  }, [open, title])

  const shared = !!(location.state as { fromGrid?: boolean } | null)?.fromGrid

  return (
    <AnimatePresence>
      {open && <ProductPanel key="panel" shared={shared} product={open} onClose={close} onPrev={() => step(-1)} onNext={() => step(1)} />}
    </AnimatePresence>
  )
}
