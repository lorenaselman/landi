import { useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { cart, suggestions, useCart } from '../lib/cart'
import { useCatalog } from '../lib/catalog'
import { useMedia } from '../hooks/useMedia'
import { buttonClass } from './Button'
import { ProductImage } from './ProductImage'

const ease = [0.22, 1, 0.36, 1] as const

/** "Se agregó al carrito" — same information as the live shop, in the redesign's style. */
export function CartAddedSheet() {
  const { added, lines, count } = useCart()
  const { byId, products } = useCatalog()
  const product = added ? byId(added) : undefined
  const mobile = useMedia('(max-width: 639px)')
  const closeRef = useRef<HTMLButtonElement>(null)
  const more = useMemo(() => suggestions(products, new Set(lines.map((l) => l.productId)), product), [products, lines, product])

  useEffect(() => {
    if (!product) return
    closeRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        cart.closeAdded()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [product])

  return (
    <AnimatePresence>
      {product && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="added-title">
          <motion.div className="absolute inset-0 bg-ink/25 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={cart.closeAdded} />
          <motion.div
            className="glass-strong relative w-full max-w-2xl rounded-t-[28px] border border-line p-6 shadow-2xl sm:mx-4 sm:rounded-[28px] sm:p-8"
            style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
            initial={mobile ? { y: '100%' } : { opacity: 0, y: 24, scale: 0.97 }}
            animate={mobile ? { y: 0 } : { opacity: 1, y: 0, scale: 1 }}
            exit={mobile ? { y: '100%' } : { opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.45, ease }}
            data-lenis-prevent
          >
            <button
              ref={closeRef}
              type="button"
              onClick={cart.closeAdded}
              aria-label="Cerrar"
              className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-ink/10 hover:text-ink"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>

            <h2 id="added-title" className="flex items-center gap-2 text-2xl font-light">
              <motion.svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="text-accent" aria-hidden>
                <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.15 }} strokeLinecap="round" strokeLinejoin="round" />
              </motion.svg>
              Se agregó al carrito
            </h2>

            <div className="mt-5 flex items-center gap-4">
              <ProductImage name={product.name} src={product.images[0]} media={product.media?.[0]} sizes="80px" alt="" className="h-20 w-20 shrink-0 rounded-2xl object-cover" />
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold">{product.name}</p>
                <p className="text-sm text-muted">por {product.artist.name}</p>
                <p className="mt-1 tabular-nums">{product.price}</p>
              </div>
            </div>

            <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
              <Link to="/carrito" onClick={cart.closeAdded} className={buttonClass('primary')}>
                Ver carrito ({count})
              </Link>
              <button type="button" onClick={cart.closeAdded} className={buttonClass('secondary')}>
                Seguir comprando
              </button>
            </div>

            {more.length > 0 && (
              <div className="mt-8">
                <p className="eyebrow">También te puede gustar</p>
                <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {more.map((p, i) => (
                    <motion.li key={p.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.05, duration: 0.4, ease }}>
                      <Link to={`/pieza/${p.id}`} onClick={cart.closeAdded} className="group block" data-cursor="ver">
                        <span className="block overflow-hidden rounded-2xl bg-ink/10">
                          <ProductImage name={p.name} src={p.images[0]} media={p.media?.[0]} sizes="(max-width: 639px) 45vw, 150px" alt={p.name} loading="lazy" className="aspect-square w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                        </span>
                        <span className="mt-2 block truncate text-sm font-medium">{p.name}</span>
                        <span className="block text-sm tabular-nums text-muted">{p.price}</span>
                      </Link>
                    </motion.li>
                  ))}
                </ul>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
