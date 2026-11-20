// Records a ~18s scroll-through of the UI/UX (home → piece → cart → Explorar) as 1080p MP4.
//
//   VITE_SHOWCASE=1 pnpm dev:web --port 5174   (with the API running: pnpm dev or pnpm dev:api)
//   node scripts/record-scroll.mjs [baseUrl]
import { chromium } from 'playwright-core'
import ffmpeg from 'ffmpeg-static'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const BASE = process.argv[2] ?? 'http://localhost:5174'
const W = 1920
const H = 1080
const root = resolve(import.meta.dirname, '..')
const framesDir = join(root, 'video', 'frames-scroll')
const out = join(root, 'video', 'landi-scroll-tour.mp4')

rmSync(framesDir, { recursive: true, force: true })
mkdirSync(framesDir, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--hide-scrollbars'] })
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, colorScheme: 'light' })
await context.addInitScript(() => {
  try {
    localStorage.setItem('landi-theme', 'light')
    if (!sessionStorage.getItem('tour')) localStorage.removeItem('landi-cart')
  } catch {}
})
const page = await context.newPage()
const wait = (ms) => page.waitForTimeout(ms)

// Warm the cache (home + explorar) so photos are there on camera.
for (const path of ['/', '/explorar']) {
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 900) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)) }
    const urls = [...document.querySelectorAll('img')].map((i) => i.currentSrc || i.src)
    await Promise.all(urls.map((u) => new Promise((r) => { const im = new Image(); im.onload = im.onerror = r; im.src = u })))
  })
}
const products = await (await page.request.get(BASE + '/api/products')).json()
const buyable = new Set(products.filter((p) => p.status === 'Disponible' && /\d/.test(p.price) && !p.price.startsWith('Desde')).map((p) => p.id))

let pos = { x: W * 0.55, y: H * 0.6 }
async function glide(x, y, ms = 700) {
  const from = { ...pos }
  const start = Date.now()
  for (;;) {
    const t = Math.min(1, (Date.now() - start) / ms)
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
    await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e)
    if (t === 1) break
  }
  pos = { x, y }
}
async function wheel(total, ms) {
  const start = Date.now()
  let sent = 0
  for (;;) {
    const t = Math.min(1, (Date.now() - start) / ms)
    const target = total * (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
    if (target - sent !== 0) await page.mouse.wheel(0, target - sent)
    sent = target
    if (t === 1) break
    await wait(25)
  }
}
const center = async (locator) => {
  const b = await locator.boundingBox()
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
const click = async (locator, ms = 550) => {
  const c = await center(locator)
  await glide(c.x, c.y, ms)
  await page.mouse.down()
  await page.mouse.up()
}

// ── Record ───────────────────────────────────────────────────────
const frames = []
const cdp = await context.newCDPSession(page)
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const file = `f${String(frames.length).padStart(5, '0')}.jpg`
  writeFileSync(join(framesDir, file), Buffer.from(data, 'base64'))
  frames.push({ file, t: metadata.timestamp })
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})
await page.evaluate(() => sessionStorage.setItem('tour', '1'))
await page.goto(BASE, { waitUntil: 'commit' })
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 })
await page.mouse.move(pos.x, pos.y)

// 1. Hero, then one long smooth scroll down the grid (cursor drifting over cards).
await wait(900)
const drift = glide(W * 0.4, H * 0.45, 3600)
await wheel(2400, 3600)
await drift
await wait(250)

// 2. Hover and open a piece that can be bought.
const ids = await page.evaluate(() =>
  [...document.querySelectorAll('[data-card]')]
    .filter((el) => { const r = el.getBoundingClientRect(); return r.top > 140 && r.bottom < innerHeight - 40 })
    .map((el) => el.getAttribute('data-card')))
const id = ids.find((x) => buyable.has(x)) ?? ids[0]
await click(page.locator(`[data-card="${id}"]`), 800)
await wait(1400)

// 3. Add to cart: the photo flies to the bag and the sheet opens.
await click(page.getByRole('button', { name: 'Agregar al carrito' }), 600)
await wait(1500)

// 4. "Ver carrito": the cart page, scrolled down to "Sumá algo más".
await click(page.getByRole('link', { name: /Ver carrito/ }), 550)
await page.waitForURL('**/carrito')
await page.evaluate(() => { window.lenis?.scrollTo?.(0, { immediate: true }); window.scrollTo({ top: 0, behavior: 'instant' }) })
await wait(1400)
await glide(W * 0.5, H * 0.55, 300)
await wheel(800, 1300)
await wait(300)

// 5. Explorar: the masonry wall scrolls by.
await wheel(-300, 350)
await click(page.getByRole('link', { name: 'Explorar' }), 450)
await wait(800)
await glide(W * 0.6, H * 0.5, 300)
await wheel(1700, 2300)
await wait(400)

await cdp.send('Page.stopScreencast')
await browser.close()

// ── Encode ───────────────────────────────────────────────────────
const lines = []
for (let i = 0; i < frames.length; i++) {
  const next = frames[i + 1]?.t ?? frames[i].t + 0.5
  lines.push(`file '${frames[i].file}'`, `duration ${Math.max(0.001, next - frames[i].t).toFixed(4)}`)
}
lines.push(`file '${frames.at(-1).file}'`)
writeFileSync(join(framesDir, 'list.txt'), lines.join('\n'))
const total = frames.at(-1).t + 0.5 - frames[0].t
console.log(`${frames.length} frames, ${total.toFixed(1)}s`)

execFileSync(ffmpeg, [
  '-y', '-loglevel', 'error',
  '-f', 'concat', '-safe', '0', '-i', join(framesDir, 'list.txt'),
  '-vf', `scale=${W}:${H}:flags=lanczos,fps=30,fade=t=in:st=0:d=0.4,fade=t=out:st=${(total - 0.5).toFixed(2)}:d=0.5,format=yuv420p`,
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-movflags', '+faststart',
  out,
], { stdio: 'inherit' })
console.log('wrote', out)
