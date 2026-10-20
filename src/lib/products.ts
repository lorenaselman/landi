import raw from '../data/products.json'

export const TODO = 'TODO: confirm with artist'
export const LIVE_SITE = 'https://landicreators.me'
export const WHATSAPP = 'https://wa.me/17869740412'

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

export const products = raw as Product[]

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
