import { Link } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, type PanInfo } from 'framer-motion'
import { isTodo, whatsappLink, type Product } from '../lib/products'
import { Button, ButtonLink } from './Button'
import { canBuy, cart, flyToCart } from '../lib/cart'
import { artistSlug } from '../lib/creators'
import { Avatar } from './Avatar'
import { ProductImage } from './ProductImage'
import { CONCEPT } from '../lib/concept'
import { useLenis } from './SmoothScroll'
import { useReducedMotion } from '../hooks/useMedia'

const ease = [0.22, 1, 0.36, 1] as const

function Placeholder({ children }: { children: string }) {
  return (
    <p className="rounded-xl border border-dashed border-line px-4 py-3 text-sm italic text-muted">
      {children}
    </p>
  )
}

/**
 * Product detail overlay. The cover image shares a layoutId with its grid card,
 * so it grows out of the grid. Esc closes; ← → move between products; swipe
 * changes photos on touch; drag down closes on mobile.
 */
export function ProductPanel({
  product,
  onClose,
  onPrev,
  onNext,
  shared,
}: {
  product: Product
  /** Link the cover to its grid card (only when opened from the grid, so the grid card isn't the newer element). */
  shared: boolean
  onClose: () => void
  onPrev: () => void
  onNext: () => void
}) {
  const reduced = useReducedMotion()
  const lenis = useLenis()
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState(0)
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const images = product.images

  // Reset gallery when the product changes.
  useEffect(() => {
    setIndex(0)
    dialogRef.current?.querySelectorAll('[data-scroll]').forEach((el) => el.scrollTo({ top: 0 }))
  }, [product.id])

  // Lock page scroll, restore focus on close.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    lenis?.stop()
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus({ preventScroll: true })
    return () => {
      lenis?.start()
      document.body.style.overflow = ''
      previous?.focus?.({ preventScroll: true })
    }
  }, [lenis])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The "added to cart" sheet sits on top and handles its own keys.
      if (document.querySelector('[aria-labelledby="added-title"]')) return
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') onNext()
      else if (e.key === 'ArrowLeft') onPrev()
      else if (e.key === 'Tab' && dialogRef.current) {
        // Keep focus inside the dialog.
        const f = dialogRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
        const first = f[0]
        const last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, onNext, onPrev])

  const go = (d: number) => {
    const next = index + d
    if (next < 0) return onPrev()
    if (next >= images.length) return onNext()
    setDirection(d)
    setIndex(next)
  }

  const onSwipe = (_: unknown, info: PanInfo) => {
    if (Math.abs(info.offset.y) > Math.abs(info.offset.x)) {
      if (info.offset.y > 120 || info.velocity.y > 600) onClose()
      return
    }
    if (info.offset.x < -60 || info.velocity.x < -400) go(1)
    else if (info.offset.x > 60 || info.velocity.x > 400) go(-1)
  }

  const ig = product.artist.instagram.replace(/^@/, '')

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="panel-title" ref={dialogRef}>
      <motion.div
        className="absolute inset-0 bg-bg/70 backdrop-blur-xl"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.35 }}
        onClick={onClose}
      />

      <div
        data-scroll
        data-lenis-prevent
        className="relative flex h-full flex-col overflow-y-auto overscroll-contain lg:pointer-events-none lg:flex-row lg:overflow-hidden"
      >
        {/* Media stage */}
        <div className="pointer-events-auto relative flex h-[62svh] shrink-0 items-center justify-center px-4 pb-3 pt-16 lg:h-full lg:flex-1 lg:p-12">
          <motion.div
            layoutId={shared && index === 0 ? `media-${product.id}` : undefined}
            data-panel-media
            className="relative h-full w-full overflow-hidden"
            style={{ borderRadius: 18 }}
            drag={reduced ? false : true}
            dragSnapToOrigin
            dragElastic={0.25}
            dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
            onDragEnd={onSwipe}
            transition={{ type: 'spring', stiffness: 260, damping: 32 }}
          >
            <AnimatePresence initial={false} custom={direction} mode="popLayout">
              <ProductImage
                name={product.name}
                key={images[index]}
                layout
                src={images[index]}
                media={product.media?.[index]}
                sizes="(min-width: 1024px) 58vw, 100vw"
                alt={`${product.name}, foto ${index + 1} de ${images.length}`}
                draggable={false}
                custom={direction}
                initial={index === 0 && direction === 0 ? false : { opacity: 0, x: direction * 60 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -60 }}
                transition={{ duration: 0.45, ease }}
                className="h-full w-full select-none object-contain"
              />
            </AnimatePresence>
          </motion.div>

          {images.length > 1 && (
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 lg:bottom-6">
              {images.map((src, i) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => {
                    setDirection(i > index ? 1 : -1)
                    setIndex(i)
                  }}
                  aria-label={`Ver foto ${i + 1}`}
                  aria-current={i === index}
                  className="grid h-8 w-8 place-items-center"
                >
                  <span className={`block h-1.5 rounded-full transition-all duration-300 ${i === index ? 'w-6 bg-ink' : 'w-1.5 bg-ink/30'}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info column */}
        <motion.aside
          data-scroll
          className="pointer-events-auto relative flex-1 rounded-t-[28px] border-t border-line glass-strong lg:w-[min(520px,42vw)] lg:flex-none lg:overflow-y-auto lg:overscroll-contain lg:rounded-none lg:border-l lg:border-t-0"
          initial={{ opacity: 0, x: reduced ? 0 : 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: reduced ? 0 : 40 }}
          transition={{ duration: 0.5, ease }}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-surface/50 px-6 py-4 backdrop-blur-md lg:px-10 lg:pt-8">
            <div className="flex gap-1">
              <button type="button" onClick={onPrev} aria-label="Pieza anterior" className="grid h-10 w-10 place-items-center rounded-full border border-line transition-colors hover:bg-ink hover:text-bg">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
              </button>
              <button type="button" onClick={onNext} aria-label="Pieza siguiente" className="grid h-10 w-10 place-items-center rounded-full border border-line transition-colors hover:bg-ink hover:text-bg">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
              </button>
            </div>
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Cerrar" className="flex h-10 items-center gap-2 rounded-full border border-line pl-4 pr-3 text-sm transition-colors hover:bg-ink hover:text-bg">
              Cerrar
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>

          <motion.div
            key={product.id}
            className="px-6 pb-16 lg:px-10"
            initial="hidden"
            animate="show"
            variants={{ show: { transition: { staggerChildren: 0.06, delayChildren: 0.1 } } }}
          >
            {[
              <div key="head" className="pt-2">
                <p className="eyebrow">
                  {product.category}
                  {product.status && ` · ${product.status}`}
                </p>
                <h2 id="panel-title" className="mt-3 font-display text-4xl font-light leading-[1.05] lg:text-5xl">
                  {product.name}
                </h2>
                <p className="mt-2 text-muted">por {product.artist.name}</p>
                <p className="mt-6 font-display text-3xl">{product.price}</p>
              </div>,

              <div key="cta" className="mt-6 flex flex-col gap-2.5">
                {CONCEPT ? (
                  <ButtonLink href={product.url}>Agregar al carrito</ButtonLink>
                ) : canBuy(product) ? (
                  <Button
                    type="button"
                    onClick={() => {
                      flyToCart(dialogRef.current?.querySelector<HTMLImageElement>('[data-panel-media] img') ?? null)
                      cart.add(product.id)
                    }}
                  >
                    Agregar al carrito
                  </Button>
                ) : product.status === 'Agotado' ? (
                  <Button type="button" disabled>Agotado</Button>
                ) : (
                  <ButtonLink href={whatsappLink(product)} external>Encargar por WhatsApp</ButtonLink>
                )}
                <ButtonLink href={whatsappLink(product)} variant="secondary" external>
                  ¿Querés algo distinto? Consultá por WhatsApp
                </ButtonLink>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Coordinamos el envío con la artista · Pagás con Mercado Pago o transferencia · Pieza hecha a mano por su artista
                </p>
                <p className="text-xs leading-relaxed text-muted">
                  Si pagás por transferencia tenés 5% off, se aplica solo al finalizar la compra, sin código. No aplica a encargos por WhatsApp.
                </p>
              </div>,

              product.description && (
                <section key="desc" className="mt-12">
                  <h3 className="eyebrow">Descripción</h3>
                  <p className="mt-3 whitespace-pre-line leading-relaxed">{product.description}</p>
                </section>
              ),

              <section key="envios" className="mt-12">
                <h3 className="eyebrow">Envíos y pagos</h3>
                <p className="mt-3 leading-relaxed">
                  Coordinamos el envío y el retiro con {product.artist.name}. Escribinos por WhatsApp y te confirmamos costo y fecha.
                </p>
                <p className="mt-2 leading-relaxed text-muted">Mercado Pago o transferencia bancaria. Córdoba capital: $15.000 de envío; otras zonas, a coordinar.</p>
              </section>,

              <section key="insp" className="mt-12">
                <h3 className="font-display text-2xl font-light">Lo que inspiró esta pieza</h3>
                <div className="mt-3">
                  {isTodo(product.inspiration) ? <Placeholder>{product.inspiration}</Placeholder> : <p className="leading-relaxed">{product.inspiration}</p>}
                </div>
              </section>,

              <section key="artist" className="mt-12 border-t border-line pt-10">
                <div className="flex items-center gap-4">
                  <Avatar src={product.artist.image} name={product.artist.name} className="h-14 w-14 text-lg" />
                  <div>
                    <p className="eyebrow">Sobre el artista</p>
                    <h3 className="font-display text-2xl">{product.artist.name}</h3>
                  </div>
                </div>
                <div className="mt-4">
                  {isTodo(product.artist.bio) ? (
                    <Placeholder>{product.artist.bio}</Placeholder>
                  ) : (
                    <p className="whitespace-pre-line leading-relaxed text-ink/85">{product.artist.bio}</p>
                  )}
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
                  {CONCEPT ? (
                    <span className="text-muted">@usuario · ejemplo</span>
                  ) : isTodo(product.artist.instagram) ? (
                    <span className="italic text-muted">Instagram: {product.artist.instagram}</span>
                  ) : (
                    <a href={`https://instagram.com/${ig}`} target="_blank" rel="noopener noreferrer" className="font-medium underline-offset-4 hover:underline">
                      @{ig}
                    </a>
                  )}
                  {!CONCEPT && artistSlug(product) && (
                    <Link to={`/creadores/${artistSlug(product)}`} className="group inline-flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline">
                      Ver su perfil
                      <span className="transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden>→</span>
                    </Link>
                  )}
                </div>
              </section>,
            ]
              .filter(Boolean)
              .map((node, i) => (
                <motion.div
                  key={i}
                  variants={{ hidden: { opacity: 0, y: reduced ? 0 : 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease } } }}
                >
                  {node}
                </motion.div>
              ))}
          </motion.div>
        </motion.aside>
      </div>
    </div>
  )
}
