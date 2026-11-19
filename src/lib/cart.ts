import { useSyncExternalStore } from 'react'
import { MAX_LINES, MAX_QUANTITY } from './pricing'
import type { Product } from './products'

/**
 * The cart lives in the browser (like the live shop). Only ids and quantities are
 * stored; names and prices always come from the current catalog, and the server
 * reprices everything when the order is placed.
 */
export type CartLine = { productId: string; quantity: number }
type State = { lines: CartLine[]; added: string | null }

const KEY = 'landi-cart'
const read = (): CartLine[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((l) => typeof l?.productId === 'string' && l.quantity > 0) : []
  } catch {
    return []
  }
}

let state: State = { lines: read(), added: null }
const listeners = new Set<() => void>()
/** `persist: false` when the change comes from another tab: writing it back would race with that tab. */
function set(next: Partial<State>, persist = true) {
  state = { ...state, ...next }
  if (next.lines && persist) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state.lines))
    } catch {
      /* storage unavailable: the cart lasts for this visit */
    }
  }
  listeners.forEach((fn) => fn())
}

// Keep tabs in sync.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => e.key === KEY && set({ lines: read() }, false))
}

export function useCart() {
  const s = useSyncExternalStore(
    (fn) => (listeners.add(fn), () => listeners.delete(fn)),
    () => state,
    () => state,
  )
  return { lines: s.lines, added: s.added, count: s.lines.reduce((n, l) => n + l.quantity, 0) }
}

export const cart = {
  add(productId: string, quantity = 1) {
    const existing = state.lines.find((l) => l.productId === productId)
    const lines = existing
      ? state.lines.map((l) => (l.productId === productId ? { ...l, quantity: Math.min(MAX_QUANTITY, l.quantity + quantity) } : l))
      : [...state.lines, { productId, quantity: Math.min(MAX_QUANTITY, quantity) }].slice(-MAX_LINES)
    set({ lines, added: productId })
  },
  setQuantity(productId: string, quantity: number) {
    set({ lines: state.lines.map((l) => (l.productId === productId ? { ...l, quantity: Math.max(1, Math.min(MAX_QUANTITY, quantity)) } : l)) })
  },
  /** Removes a line and returns a function that puts it back in place (for "Deshacer"). */
  remove(productId: string) {
    const index = state.lines.findIndex((l) => l.productId === productId)
    const line = state.lines[index]
    set({ lines: state.lines.filter((l) => l.productId !== productId) })
    return () => {
      if (!line || state.lines.some((l) => l.productId === productId)) return
      const lines = [...state.lines]
      lines.splice(index, 0, line)
      set({ lines })
    }
  },
  /** Adds the lines from a shared link; returns how many pieces were added. */
  merge(lines: CartLine[]) {
    let n = 0
    for (const l of lines) {
      cart.add(l.productId, l.quantity)
      n += l.quantity
    }
    set({ added: null })
    return n
  },
  clear() {
    set({ lines: [], added: null })
  },
  closeAdded() {
    set({ added: null })
  },
}

/** Only pieces that are available with a fixed price can be bought online. */
export const canBuy = (p: Product) => p.status === 'Disponible' && !p.price.startsWith('Desde') && /\d/.test(p.price)
export const priceValue = (p: Product) => Number(p.price.replace(/\D/g, '')) || 0

/** Share link: /carrito?items=id:qty,id:qty (same idea as the live shop). */
export const shareUrl = (lines: CartLine[]) =>
  `${window.location.origin}/carrito?items=${encodeURIComponent(lines.map((l) => `${l.productId}:${l.quantity}`).join(','))}`
export const shareText = (lines: CartLine[]) => `¡Hola! Te comparto mi carrito en Landi:\n${shareUrl(lines)}`
export function parseShared(param: string | null): CartLine[] {
  if (!param) return []
  return param
    .split(',')
    .map((part) => {
      const [productId, qty] = part.split(':')
      return { productId: productId?.trim() ?? '', quantity: Math.max(1, Math.min(MAX_QUANTITY, parseInt(qty ?? '1', 10) || 1)) }
    })
    .filter((l) => /^[a-z0-9-]{1,120}$/.test(l.productId))
    .slice(0, MAX_LINES)
}

/** The photo flies from where it is to the cart icon in the header. */
export function flyToCart(img: HTMLImageElement | null) {
  const target = document.querySelector<HTMLElement>('[data-cart-icon]')
  if (!img || !target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const from = img.getBoundingClientRect()
  const to = target.getBoundingClientRect()
  if (!from.width) return
  const ghost = img.cloneNode() as HTMLImageElement
  Object.assign(ghost.style, {
    position: 'fixed', left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`,
    objectFit: 'cover', borderRadius: '18px', zIndex: '90', pointerEvents: 'none', margin: '0',
  })
  document.body.appendChild(ghost)
  const dx = to.left + to.width / 2 - (from.left + from.width / 2)
  const dy = to.top + to.height / 2 - (from.top + from.height / 2)
  const scale = 28 / Math.max(from.width, from.height)
  ghost
    .animate(
      [
        { transform: 'translate(0, 0) scale(1)', opacity: 1, borderRadius: '18px' },
        { transform: `translate(${dx * 0.6}px, ${dy * 0.35}px) scale(${Math.max(scale * 3, 0.35)})`, opacity: 0.95, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0.2, borderRadius: '999px' },
      ],
      { duration: 700, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
    .finished.finally(() => ghost.remove())
}

/** Four pieces to suggest: same artist or category first, available to buy, not already in the cart. */
export function suggestions(products: Product[], inCart: Set<string>, base?: Product, n = 4) {
  const pool = products.filter((p) => !inCart.has(p.id) && canBuy(p))
  const score = (p: Product) => (base ? (p.artist.name === base.artist.name ? 2 : 0) + (p.category === base.category ? 1 : 0) : 0)
  return pool.map((p, i) => ({ p, s: score(p) * 100 - i })).sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.p)
}
