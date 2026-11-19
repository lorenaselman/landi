import { mkdtempSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

export const tempDir = () => mkdtempSync(join(tmpdir(), 'landi-test-'))

/** A 1200×1600 JPEG with a solid color, like a product photo. */
export const samplePhoto = (color = { r: 140, g: 59, b: 23 }) =>
  sharp({ create: { width: 1200, height: 1600, channels: 3, background: color } }).jpeg().toBuffer()

/** Tiny local origin server. `routes` maps a path to a body (or a status code). */
export async function origin(routes: Record<string, Buffer | string | number>) {
  const hits: Record<string, number> = {}
  const server: Server = createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0]
    hits[path] = (hits[path] ?? 0) + 1
    const body = routes[path]
    if (body === undefined) return res.writeHead(404).end()
    if (typeof body === 'number') return res.writeHead(body).end()
    res.writeHead(200, { 'content-type': typeof body === 'string' ? 'text/html; charset=utf-8' : 'image/jpeg' }).end(body)
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return { url, hits, close: () => new Promise<void>((r) => server.close(() => r())) }
}
