import { useSyncExternalStore } from 'react'
import { CONCEPT } from './concept'
import { bundledProducts, prepareProducts, type Product } from './products'
import { fold } from './search'

/**
 * The catalog the UI renders. It starts with the snapshot bundled at build time
 * (instant first paint, works offline), then swaps in fresh data from /api/products.
 */
export type ArtistHit = { name: string; count: number; image: string }
export type CatalogSource = 'bundled' | 'live'

const CROPS = [0.75, 1, 0.68, 0.8, 0.75, 1.15, 0.68, 0.9]
const unique = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, 'es'))

function derive(products: Product[], source: CatalogSource) {
  const indexById = new Map(products.map((p, i) => [p.id, i]))
  const artists = unique(products.map((p) => p.artist.name))
  return {
    source,
    products,
    byId: (id: string) => products[indexById.get(id) ?? -1],
    /** Grid crops cycle so the masonry reads as mixed, editorial shapes. */
    cropFor: (id: string) => CROPS[(indexById.get(id) ?? 0) % CROPS.length],
    categories: unique(products.flatMap((p) => [p.category, ...p.tags]).filter((c) => c && c !== 'Otro')),
    artists,
    artistIndex: artists.map((name): ArtistHit => {
      const own = products.filter((p) => p.artist.name === name)
      return { name, count: own.length, image: own.find((p) => p.artist.image)?.artist.image ?? '' }
    }),
    filterProducts: ({ category, artist }: { category: string | null; artist: string | null }) =>
      products.filter((p) => (!category || p.category === category || p.tags.includes(category)) && (!artist || p.artist.name === artist)),
  }
}
export type Catalog = ReturnType<typeof derive>

let current: Catalog = derive(bundledProducts, 'bundled')
const listeners = new Set<() => void>()

export function useCatalog(): Catalog {
  return useSyncExternalStore(
    (fn) => (listeners.add(fn), () => listeners.delete(fn)),
    () => current,
    () => current,
  )
}

let started = false
/** Fetch the live catalog once. Keeps the bundled snapshot if the API isn't reachable. */
export async function loadLiveCatalog() {
  if (started || CONCEPT) return
  started = true
  try {
    const res = await fetch('/api/products', { headers: { accept: 'application/json' } })
    if (!res.ok) return
    const fresh = prepareProducts((await res.json()) as Product[])
    if (fresh.length) {
      current = derive(fresh, 'live')
      listeners.forEach((fn) => fn())
    }
  } catch {
    /* offline or no API: the bundled catalog stays */
  }
}

/** Local search over the loaded catalog: instant, accent-insensitive substring match. */
export function searchLocal(catalog: Catalog, query: string, limit = 6) {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return { products: [] as Product[], artists: [] as ArtistHit[] }
  const scored = catalog.products
    .map((p) => {
      const name = fold(p.name)
      const hay = `${name} ${fold(p.artist.name)} ${fold(p.category)} ${fold(p.tags.join(' '))}`
      if (!words.every((w) => hay.includes(w))) return null
      return { p, score: words.reduce((s, w) => s + (name.startsWith(w) ? 3 : name.includes(w) ? 2 : 1), 0) }
    })
    .filter((x) => x !== null)
    .sort((a, b) => b.score - a.score)
  return {
    products: scored.slice(0, limit).map((x) => x.p),
    artists: catalog.artistIndex.filter((a) => words.every((w) => fold(a.name).includes(w))),
  }
}

/**
 * Server search (typo-tolerant). Returns null when the API can't answer,
 * so callers keep showing the local results.
 */
export async function searchServer(catalog: Catalog, query: string, signal: AbortSignal, limit = 6) {
  if (CONCEPT) return null
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}&limit=${limit}`, { signal })
    if (!res.ok) return null
    const data = (await res.json()) as { products: Product[]; artists: { name: string; count: number; image: string }[] }
    return {
      products: prepareProducts(data.products),
      artists: data.artists.map((a): ArtistHit => catalog.artistIndex.find((x) => x.name === a.name) ?? a),
    }
  } catch {
    return null
  }
}
