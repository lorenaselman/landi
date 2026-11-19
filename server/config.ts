import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')

export const config = {
  root,
  port: Number(process.env.PORT ?? 8787),
  /** PGlite data directory; 'memory://' for an in-memory database (tests). */
  databaseDir: process.env.DATABASE_DIR ?? resolve(root, 'server/data/pgdata'),
  /** Originals and generated variants live here. */
  storageDir: process.env.STORAGE_DIR ?? resolve(root, 'server/storage'),
  /** Public site the catalog is imported from. */
  sourceSite: process.env.SOURCE_SITE ?? 'https://landiamano.com',
  /**
   * Sites allowed to send admin writes besides the API's own host (comma-separated).
   * The Vite dev server proxies /api from :5173, so it's trusted by default in development.
   */
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173,http://127.0.0.1:5173'))
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  /** Public address of the site, used to build invitation links. */
  publicSiteUrl: (process.env.PUBLIC_SITE_URL ?? 'http://localhost:5173').replace(/\/$/, ''),
  /** Public address of the API (for the Mercado Pago webhook). Defaults to the site address. */
  publicApiUrl: (process.env.PUBLIC_API_URL ?? process.env.PUBLIC_SITE_URL ?? 'http://localhost:5173').replace(/\/$/, ''),
  /** WhatsApp number for receipts and questions (digits only). */
  whatsappNumber: (process.env.WHATSAPP_NUMBER ?? '17869740412').replace(/\D/g, ''),
  /** Bank details shown after a transfer order. Private: set them in .env, never in the code. */
  transfer: {
    holder: process.env.TRANSFER_HOLDER ?? '',
    alias: process.env.TRANSFER_ALIAS ?? '',
    cvu: process.env.TRANSFER_CVU ?? '',
    cuit: process.env.TRANSFER_CUIT ?? '',
  },
  /** Mercado Pago Checkout Pro. Use TEST- credentials while testing. */
  mercadoPago: {
    accessToken: process.env.MP_ACCESS_TOKEN ?? '',
    webhookSecret: process.env.MP_WEBHOOK_SECRET ?? '',
    apiUrl: process.env.MP_API_URL ?? 'https://api.mercadopago.com',
  },
  /** Widths we generate; requests snap up to the nearest one. */
  widths: [160, 320, 640, 1024, 1600] as const,
}
