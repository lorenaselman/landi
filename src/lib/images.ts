import { CONCEPT } from './concept'

/** Per-photo metadata exported by the image API (server/catalog.ts). */
export type Media = { id: string; width: number | null; height: number | null; color: string | null; blur: string | null }

/** The static concept build has no server, so it uses its bundled files directly. */
export const IMAGE_API = !CONCEPT && import.meta.env.VITE_IMAGE_API !== '0'

/** Must match the widths the server generates (server/config.ts). */
const WIDTHS = [160, 320, 640, 1024, 1600]

/** `retry` changes the URL so a failed request isn't served from the browser's error cache. */
export const imageUrl = (id: string, width: number, retry = 0) => `/api/images/${id}?w=${width}${retry ? `&r=${retry}` : ''}`

export const imageSrcSet = (id: string, retry = 0) => WIDTHS.map((w) => `${imageUrl(id, w, retry)} ${w}w`).join(', ')
