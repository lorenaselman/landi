import { useRef, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { motion, useMotionValue, useScroll, useSpring, useTransform } from 'framer-motion'
import type { Product } from '../lib/products'
import { ProductImage } from './ProductImage'
import { useFinePointer, useReducedMotion } from '../hooks/useMedia'

/** Height reserved under each image for the caption on touch devices. */
export const TOUCH_CAPTION = 64

export function ProductCard({
  product,
  crop,
  search,
  basePath = '',
  onKeyDown,
}: {
  product: Product
  crop: number
  search: string
  /** Route prefix for the detail view, e.g. '' (home) or '/explorar' */
  basePath?: string
  onKeyDown?: (e: KeyboardEvent<HTMLAnchorElement>) => void
}) {
  const fine = useFinePointer()
  const reduced = useReducedMotion()
  const interactive = fine && !reduced
  const ref = useRef<HTMLAnchorElement>(null)

  // Tilt follows the pointer; springs keep it soft.
  const px = useMotionValue(0.5)
  const py = useMotionValue(0.5)
  const rotateX = useSpring(useTransform(py, [0, 1], [5, -5]), { stiffness: 220, damping: 22 })
  const rotateY = useSpring(useTransform(px, [0, 1], [-6, 6]), { stiffness: 220, damping: 22 })
  const glareX = useTransform(px, (v) => `${v * 100}%`)
  const glareY = useTransform(py, (v) => `${v * 100}%`)
  const glare = useTransform([glareX, glareY], ([x, y]) => `radial-gradient(circle at ${x} ${y}, rgb(255 255 255 / 0.18), transparent 55%)`)

  // Subtle parallax: the photo drifts inside its frame while the card crosses the viewport.
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const drift = useTransform(scrollYProgress, [0, 1], reduced ? ['0%', '0%'] : ['-5%', '5%'])

  const onMove = (e: React.PointerEvent) => {
    if (!interactive || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    px.set((e.clientX - r.left) / r.width)
    py.set((e.clientY - r.top) / r.height)
  }
  const onLeave = () => {
    px.set(0.5)
    py.set(0.5)
  }

  const cover = product.images[0]
  const soldToOrder = product.status === 'Por encargo'

  return (
    <Link
      ref={ref}
      to={{ pathname: `${basePath}/pieza/${product.id}`, search }}
      state={{ fromGrid: true }}
      data-cursor="ver"
      data-card={product.id}
      onKeyDown={onKeyDown}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className="group block rounded-card [perspective:900px] focus-visible:outline-offset-4"
      aria-label={`${product.name}, por ${product.artist.name}, ${product.price}`}
    >
      <motion.div
        style={interactive ? { rotateX, rotateY, transformStyle: 'preserve-3d' } : undefined}
        className="relative"
      >
        <motion.div
          layoutId={`media-${product.id}`}
          className="relative overflow-hidden rounded-card bg-ink/10"
          style={{ aspectRatio: crop, borderRadius: 18 }}
        >
          {/* parallax layer (taller than the frame) → hover zoom layer → photo */}
          <motion.div className="absolute inset-x-0 -inset-y-[6%]" style={{ y: drift }}>
            <div className="h-full w-full transition-transform duration-[900ms] ease-out group-hover:scale-[1.07]">
              <ProductImage
                name={product.name}
                layout
                src={cover}
                media={product.media?.[0]}
                sizes="(max-width: 639px) 50vw, (max-width: 1023px) 33vw, (max-width: 1399px) 25vw, 20vw"
                alt={product.name}
                loading="lazy"
                draggable={false}
                className="h-full w-full object-cover"
              />
            </div>
          </motion.div>
          {interactive && (
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
              style={{ background: glare }}
            />
          )}
          {/* Hover reveal (mouse) */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 hidden translate-y-3 bg-gradient-to-t from-black/65 via-black/25 to-transparent p-4 pt-16 text-white opacity-0 transition-all duration-500 ease-out group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 [@media(hover:hover)]:block"
          >
            <p className="text-[11px] uppercase tracking-[0.16em] text-white/80">por {product.artist.name}</p>
            <p className="mt-1 font-display text-lg font-medium leading-tight">{product.name}</p>
            <p className="mt-1 text-sm text-white/85">{product.price}</p>
          </div>
          {soldToOrder && (
            <span className="absolute left-3 top-3 glass rounded-full px-2.5 py-1 text-[11px] font-semibold text-ink">
              Por encargo
            </span>
          )}
        </motion.div>
      </motion.div>
      {/* Always-visible caption (touch) */}
      <div className="px-1 pt-2.5 [@media(hover:hover)]:hidden" style={{ height: TOUCH_CAPTION }}>
        <p className="truncate text-sm font-medium leading-snug">{product.name}</p>
        <p className="truncate text-xs text-muted">
          {product.artist.name} · {product.price}
        </p>
      </div>
    </Link>
  )
}
