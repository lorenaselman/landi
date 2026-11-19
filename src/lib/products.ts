import raw from '../data/products.json'
import conceptImages from '../data/concept-images.json'
import { CONCEPT, DEMO_HREF } from './concept'

export const TODO = 'TODO: confirm with artist'
export const LIVE_SITE = CONCEPT ? DEMO_HREF : 'https://landicreators.me'
export const WHATSAPP = CONCEPT ? DEMO_HREF : 'https://wa.me/17869740412'

export type Artist = {
  name: string
  bio: string
  image: string
  /** Artist's store on the live site, e.g. https://landicreators.me/clarita */
  store: string
  /** Instagram username without the @ */
  instagram: string
}

export type Product = {
  id: string
  name: string
  price: string
  images: string[]
  category: string
  tags: string[]
  status: string
  description: string
  inspiration: string
  /** Product page on the live site, where the cart and checkout live */
  url: string
  /** Natural width / height of the first image */
  ratio: number
  artist: Artist
}

const localImages = conceptImages as Record<string, string>

/** In the concept build: local photos only, no live links, placeholder artist details. */
const toConcept = (p: Product): Product => ({
  ...p,
  images: p.images.map((u) => localImages[u] ?? u).filter((u) => u.startsWith('img/')),
  inspiration: 'Texto de ejemplo: acá va lo que inspiró a la artista a crear esta pieza.',
  url: DEMO_HREF,
  artist: {
    name: p.artist.name,
    bio: 'Bio de ejemplo. En la versión final, acá va la historia de la artista, su taller y su forma de trabajar.',
    image: '',
    store: '',
    instagram: 'usuario',
  },
})

/**
 * Showcase mode (VITE_SHOWCASE=1, used for the promo video): only products whose
 * photos still load. The old image storage behind the other photos was removed.
 */
const SHOWCASE = import.meta.env.VITE_SHOWCASE === '1'
const toShowcase = (list: Product[]) => {
  const ok = list
    .map((p) => ({ ...p, images: p.images.filter((u) => !u.includes('supabase.co')) }))
    .filter((p) => p.images.length > 0)
  // Alternate artists so the first rows show the range of the catalog.
  const byArtist = new Map<string, Product[]>()
  for (const p of ok) byArtist.set(p.artist.name, [...(byArtist.get(p.artist.name) ?? []), p])
  const queues = [...byArtist.values()]
  const mixed: Product[] = []
  while (mixed.length < ok.length) for (const q of queues) if (q.length) mixed.push(q.shift()!)
  return mixed
}

const base = CONCEPT ? (raw as Product[]).map(toConcept) : (raw as Product[])
export const products = SHOWCASE ? toShowcase(base) : base

export const isTodo = (value: string) => !value || value.startsWith('TODO')

/** Grid crops cycle through these so the masonry reads as mixed, editorial shapes. */
const CROPS = [0.75, 1, 0.68, 0.8, 0.75, 1.15, 0.68, 0.9]
const indexById = new Map(products.map((p, i) => [p.id, i]))
export const cropFor = (id: string) => CROPS[(indexById.get(id) ?? 0) % CROPS.length]

const unique = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.localeCompare(b, 'es'))
export const categories = unique(products.flatMap((p) => [p.category, ...p.tags]).filter((c) => c && c !== 'Otro'))
export const artists = unique(products.map((p) => p.artist.name))

export type Filter = { category: string | null; artist: string | null }

export function filterProducts({ category, artist }: Filter) {
  return products.filter(
    (p) =>
      (!category || p.category === category || p.tags.includes(category)) &&
      (!artist || p.artist.name === artist),
  )
}

export function whatsappLink(p: Product) {
  const text = `Hola, quiero consultar la entrega de ${p.name} de ${p.artist.name}.`
  return `${WHATSAPP}?text=${encodeURIComponent(text)}`
}
