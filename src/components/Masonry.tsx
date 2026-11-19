import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import type { Product } from '../lib/products'
import { useCatalog } from '../lib/catalog'
import { ProductCard, TOUCH_CAPTION } from './ProductCard'
import { useFinePointer, useReducedMotion } from '../hooks/useMedia'

const columnsFor = (w: number) => (w < 640 ? 2 : w < 1024 ? 3 : w < 1400 ? 4 : 5)
const gapFor = (w: number) => (w < 640 ? 12 : w < 1024 ? 18 : 24)

/**
 * Absolutely-positioned masonry. Each card is placed in the shortest column,
 * so filtering animates every card to its new slot (framer `layout`).
 */
export function Masonry({ items, search, basePath = '' }: { items: Product[]; search: string; basePath?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const fine = useFinePointer()
  const reduced = useReducedMotion()
  const { cropFor } = useCatalog()

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    setWidth(el.getBoundingClientRect().width)
    return () => ro.disconnect()
  }, [])

  const { slots, height, cols } = useMemo(() => {
    const cols = columnsFor(width)
    const gap = gapFor(width)
    const colW = width ? (width - gap * (cols - 1)) / cols : 0
    const heights = Array(cols).fill(0)
    const caption = fine ? 0 : TOUCH_CAPTION
    const slots = items.map((p) => {
      const c = heights.indexOf(Math.min(...heights))
      const h = colW / cropFor(p.id) + caption
      const slot = { id: p.id, x: c * (colW + gap), y: heights[c], w: colW, col: c }
      heights[c] += h + gap
      return slot
    })
    return { slots, height: Math.max(0, ...heights), cols }
  }, [items, width, fine, cropFor])

  // Arrow keys move focus between cards in reading order.
  const onKeyDown = (index: number) => (e: KeyboardEvent<HTMLAnchorElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]
    if (!step) return
    const next = items[Math.min(items.length - 1, Math.max(0, index + step))]
    const el = ref.current?.querySelector<HTMLElement>(`[data-card="${next.id}"]`)
    if (el) {
      e.preventDefault()
      el.focus()
      el.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' })
    }
  }

  return (
    <div ref={ref} className="relative w-full" style={{ height }} role="list">
      <AnimatePresence initial={!reduced}>
        {width > 0 &&
          items.map((p, i) => {
            const s = slots[i]
            return (
              <motion.div
                key={p.id}
                role="listitem"
                layout={!reduced}
                className="absolute"
                style={{ left: s.x, top: s.y, width: s.w }}
                // Reveal on scroll: fade + rise, staggered across columns.
                initial={{ opacity: 0, y: 48 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '0px 0px -8% 0px' }}
                exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.2 } }}
                transition={{
                  layout: { type: 'spring', stiffness: 260, damping: 32 },
                  default: { duration: 0.8, ease: [0.22, 1, 0.36, 1], delay: s.col * 0.07 },
                }}
              >
                <ProductCard product={p} crop={cropFor(p.id)} search={search} basePath={basePath} onKeyDown={onKeyDown(i)} />
              </motion.div>
            )
          })}
      </AnimatePresence>
    </div>
  )
}
