import { useEffect, useState } from 'react'
import type { Product } from './products'

/** A creator as the API returns it (same fields as landiamano.com/creadores). */
export type Creator = {
  slug: string
  name: string
  brand: string
  category: string
  bio: string
  techniques: string
  joinedLabel: string
  image: string
  instagram: string
  pieces: number
  reviews: { count: number; average: number }
}
export type Review = { id: number; rating: number; body: string; author: string; createdAt: string }
export type CreatorProfile = Creator & {
  products: Product[]
  reviewList: Review[]
  breakdown: { rating: number; count: number }[]
}

/** A product's artist slug (older snapshots only carry the store URL, which ends in the slug). */
export const artistSlug = (p: Product) => p.artist.slug || p.artist.store.split('/').filter(Boolean).pop() || ''

let listCache: Creator[] | null = null
const profileCache = new Map<string, CreatorProfile>()

type State<T> = { data: T | null; error: string; loading: boolean; retry: () => void }

function useFetch<T>(url: string | null, cached: () => T | null, store: (v: T) => void): State<T> {
  const [data, setData] = useState<T | null>(cached)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!url) return
    let alive = true
    setError('')
    fetch(url, { headers: { accept: 'application/json' } })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(body.error ?? 'No pudimos cargar los creadores.')
        if (!alive) return
        store(body as T)
        setData(body as T)
      })
      .catch((e) => alive && setError(e instanceof Error && e.message !== 'Failed to fetch' ? e.message : 'No pudimos cargar los creadores. Revisá tu conexión.'))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, attempt])
  return { data, error, loading: !data && !error, retry: () => setAttempt((n) => n + 1) }
}

export function useCreators() {
  return useFetch<Creator[]>('/api/creators', () => listCache, (v) => (listCache = v))
}

export function useCreator(slug: string) {
  const state = useFetch<CreatorProfile>(
    `/api/creators/${encodeURIComponent(slug)}`,
    () => profileCache.get(slug) ?? null,
    (v) => profileCache.set(slug, v),
  )
  // Switching profiles: don't show the previous creator while the next one loads.
  return state.data && state.data.slug !== slug ? { ...state, data: profileCache.get(slug) ?? null, loading: !profileCache.has(slug) } : state
}

/** "Creadora en Landi desde Agosto 2026" → "Creadora en Landi desde agosto 2026" */
export const joinedText = (label: string) => label.replace(/desde ([A-ZÁÉÍÓÚ])/, (_, c: string) => `desde ${c.toLowerCase()}`)
