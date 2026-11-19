/** Lowercase and strip accents one character at a time, so indexes line up with the original string. */
export const fold = (s: string) =>
  s
    .split('')
    .map((c) => c.normalize('NFD')[0].toLowerCase())
    .join('')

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
