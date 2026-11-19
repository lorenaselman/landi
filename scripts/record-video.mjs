// Records a ~19s UI/UX tour of the site as a 1080p MP4 (for Canva).
//
//   VITE_SHOWCASE=1 pnpm dev --port 5174      (in another terminal)
//   node scripts/record-video.mjs [baseUrl]
//
// Drives the installed Google Chrome, captures every painted frame through the
// DevTools screencast (with timestamps), then encodes a constant 30fps H.264 file.
import { chromium } from 'playwright-core'
import ffmpeg from 'ffmpeg-static'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const BASE = process.argv[2] ?? 'http://localhost:5174'
const W = 1920
const H = 1080
const root = resolve(import.meta.dirname, '..')
const framesDir = join(root, 'video', 'frames')
const out = join(root, 'video', 'landi-ui-tour.mp4')

rmSync(framesDir, { recursive: true, force: true })
mkdirSync(framesDir, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--hide-scrollbars'] })
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, colorScheme: 'light' })
await context.addInitScript(() => {
  try {
    if (!sessionStorage.getItem('tour')) localStorage.setItem('landi-theme', 'light')
  } catch {}
})
const page = await context.newPage()
const wait = (ms) => page.waitForTimeout(ms)

// Warm the cache so photos appear instantly on camera.
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.evaluate(async () => {
  const urls = [...document.querySelectorAll('img')].map((i) => i.src)
  await Promise.all(urls.map((u) => new Promise((r) => { const im = new Image(); im.onload = im.onerror = r; im.src = u })))
})
console.log('pointer media:', await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches))

// Smooth pointer path, so the custom cursor glides.
let pos = { x: W * 0.55, y: H * 0.62 }
// Both helpers are time-based: they finish in `ms` of real time however slow each event is.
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
    const target = total * t
    if (target - sent !== 0) await page.mouse.wheel(0, target - sent)
    sent = target
    if (t === 1) break
    await wait(30)
  }
}
const center = async (locator) => {
  const b = await locator.boundingBox()
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

// ── Start recording ──────────────────────────────────────────────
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

// 1. Hero: headline rises in, photos float.
await wait(700)
await glide(W * 0.62, H * 0.56, 1100)

// 2. Scroll: the hero recedes while the grid slides up over it.
await wheel(1250, 2000)
await wait(300)

// 3. Hover a card: custom "ver" cursor, tilt, artist name.
const card = page.locator('[data-card]').nth(1)
let c = await center(card)
await glide(c.x, c.y, 800)
await glide(c.x + 40, c.y - 30, 600)
await wait(300)

// 4. Open it: the photo expands into the detail view.
await page.mouse.down()
await page.mouse.up()
await wait(1500)
await glide(W * 0.82, H * 0.5, 500)
await page.keyboard.press('ArrowRight')
await wait(1100)
await page.keyboard.press('Escape')
await wait(500)

// 5. Theme: bring the header back and switch to dark paper.
await wheel(-220, 400)
await wait(400)
const toggle = page.getByRole('button', { name: /Cambiar a modo/ })
c = await center(toggle)
await glide(c.x, c.y, 600)
await page.mouse.down()
await page.mouse.up()
await wait(1000)

// 6. Explorar: live search, then the Artistas drawer and a filter.
c = await center(page.getByRole('link', { name: 'Explorar' }))
await glide(c.x, c.y, 500)
await page.mouse.down()
await page.mouse.up()
await wait(900)
c = await center(page.getByRole('combobox'))
await glide(c.x - 500, c.y, 500)
await page.mouse.down()
await page.mouse.up()
await page.keyboard.type('cer', { delay: 140 })
await wait(900)
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
c = await center(page.locator('button[aria-controls="artistas-panel"]'))
await glide(c.x, c.y, 500)
await page.mouse.down()
await page.mouse.up()
await wait(800)
c = await center(page.locator('#artistas-panel button[aria-pressed]', { hasText: 'Maru' }))
await glide(c.x, c.y, 500)
await page.mouse.down()
await page.mouse.up()
await wait(1800)

await cdp.send('Page.stopScreencast')
await browser.close()

// ── Encode ───────────────────────────────────────────────────────
// Each frame lasts until the next one; the screencast only sends frames on change.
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
