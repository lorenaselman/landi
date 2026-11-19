import { useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, useDragControls, useMotionValue, useTransform, animate } from 'framer-motion'
import type { Product } from '../lib/products'
import { useCatalog } from '../lib/catalog'
import { ProductImage } from './ProductImage'

const CELL_W = 260
const CELL_H = 360

/**
 * Infinite, draggable canvas: the product set is tiled 2×2 and the offset
 * wraps around, so you can drag forever in any direction.
 */
export function CanvasView({ items, search }: { items: Product[]; search: string }) {
  const navigate = useNavigate()
  const { cropFor } = useCatalog()
  const moved = useRef(false)
  const controls = useDragControls()
  const cols = Math.max(3, Math.ceil(Math.sqrt(items.length * 1.4)))
  const rows = Math.max(2, Math.ceil(items.length / cols))
  const tileW = cols * CELL_W
  const tileH = rows * CELL_H

  const x = useMotionValue(-tileW / 4)
  const y = useMotionValue(-tileH / 4)
  const wrap = (v: number, size: number) => -(((-v % size) + size) % size)
  const wx = useTransform(x, (v) => wrap(v, tileW))
  const wy = useTransform(y, (v) => wrap(v, tileH))

  const placed = useMemo(
    () =>
      items.map((p, i) => {
        const c = i % cols
        const r = Math.floor(i / cols)
        // Deterministic jitter keeps the canvas organic without randomness on every render.
        const jx = ((i * 37) % 50) - 25
        const jy = ((i * 53) % 70) - 35 + (c % 2 ? CELL_H * 0.35 : 0)
        const w = 170 + ((i * 29) % 60)
        return { p, left: c * CELL_W + 40 + jx, top: r * CELL_H + 30 + jy, w }
      }),
    [items, cols],
  )

  const nudge = (dx: number, dy: number) => {
    animate(x, x.get() + dx, { type: 'spring', stiffness: 200, damping: 30 })
    animate(y, y.get() + dy, { type: 'spring', stiffness: 200, damping: 30 })
  }

  return (
    <div
      className="relative h-[calc(100svh-9rem)] min-h-[480px] touch-none overflow-hidden rounded-card border border-line bg-surface/25 outline-none"
      tabIndex={0}
      aria-label="Lienzo de piezas. Arrastrá para explorar o usá las flechas."
      data-cursor="arrastrá"
      onKeyDown={(e) => {
        const d = { ArrowLeft: [CELL_W, 0], ArrowRight: [-CELL_W, 0], ArrowUp: [0, CELL_H], ArrowDown: [0, -CELL_H] }[e.key]
        if (d) {
          e.preventDefault()
          nudge(d[0], d[1])
        }
      }}
    >
      <motion.div
        className="absolute left-0 top-0 cursor-grab active:cursor-grabbing"
        style={{ x, y, width: 1, height: 1 }}
        drag
        dragControls={controls}
        dragListener={false}
        dragMomentum
        dragTransition={{ power: 0.25, timeConstant: 260 }}
        onDragStart={() => (moved.current = true)}
        onDragEnd={() => setTimeout(() => (moved.current = false), 0)}
      />
      {/* An invisible layer owns the drag offset; tiles render from the wrapped value. */}
      <motion.div
        className="absolute inset-0"
        onPointerDown={(e) => controls.start(e)}
      >
      <motion.div className="absolute left-0 top-0" style={{ x: wx, y: wy }}>
        {[0, 1].flatMap((ty) =>
          [0, 1].map((tx) => (
            <div key={`${tx}-${ty}`} className="absolute" style={{ left: tx * tileW, top: ty * tileH, width: tileW, height: tileH }}>
              {placed.map(({ p, left, top, w }) => (
                <button
                  key={p.id}
                  type="button"
                  tabIndex={tx === 0 && ty === 0 ? 0 : -1}
                  aria-hidden={tx !== 0 || ty !== 0}
                  data-cursor="ver"
                  onClick={() => !moved.current && navigate({ pathname: `/pieza/${p.id}`, search })}
                  className="group absolute block text-left"
                  style={{ left, top, width: w }}
                  aria-label={`${p.name}, por ${p.artist.name}`}
                >
                  <div className="overflow-hidden rounded-xl bg-line/60 shadow-sm transition-transform duration-500 ease-out group-hover:-translate-y-1 group-hover:shadow-xl" style={{ aspectRatio: cropFor(p.id) }}>
                    <ProductImage name={p.name} src={p.images[0]} media={p.media?.[0]} sizes="230px" alt="" loading="lazy" draggable={false} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                  </div>
                  <p className="mt-2 truncate text-xs text-muted opacity-0 transition-opacity group-hover:opacity-100">
                    {p.name} · {p.artist.name}
                  </p>
                </button>
              ))}
            </div>
          )),
        )}
      </motion.div>
      </motion.div>
      <p className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 glass rounded-full px-4 py-2 text-xs text-muted">
        Arrastrá para explorar
      </p>
    </div>
  )
}
