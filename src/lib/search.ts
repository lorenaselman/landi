import { artists, products, type Product } from './products'

/** Lowercase and strip accents one character at a time, so indexes line up with the original string. */
export const fold = (s: string) =>
  s
    .split('')
    .map((c) => c.normalize('NFD')[0].toLowerCase())
    .join('')

export type ArtistHit = { name: string; count: number; image: string }
export type SearchResults = { products: Product[]; artists: ArtistHit[] }

export const artistIndex: ArtistHit[] = artists.map((name) => {
  const own = products.filter((p) => p.artist.name === name)
  return { name, count: own.length, image: own.find((p) => p.artist.image)?.artist.image ?? '' }
})

/** Every word of the query must appear somewhere; name matches rank first. */
export function search(query: string, limit = 6): SearchResults {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return { products: [], artists: [] }

  const scored = products
    .map((p) => {
      const name = fold(p.name)
      const hay = `${name} ${fold(p.artist.name)} ${fold(p.category)} ${fold(p.tags.join(' '))}`
      if (!words.every((w) => hay.includes(w))) return null
      const score = words.reduce((s, w) => s + (name.startsWith(w) ? 3 : name.includes(w) ? 2 : 1), 0)
      return { p, score }
    })
    .filter((x) => x !== null)
    .sort((a, b) => b.score - a.score)

  return {
    products: scored.slice(0, limit).map((x) => x.p),
    artists: artistIndex.filter((a) => words.every((w) => fold(a.name).includes(w))),
  }
}

/** Split text into plain and matched parts for <mark> highlighting. */
export function highlight(text: string, query: string): { text: string; match: boolean }[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return [{ text, match: false }]
  const folded = fold(text)
  const hit = new Array<boolean>(text.length).fill(false)
  for (const w of words) {
    let i = folded.indexOf(w)
    while (i !== -1) {
      hit.fill(true, i, i + w.length)
      i = folded.indexOf(w, i + w.length)
    }
  }
  const parts: { text: string; match: boolean }[] = []
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1]
    if (last && last.match === hit[i]) last.text += text[i]
    else parts.push({ text: text[i], match: hit[i] })
  }
  return parts
}
