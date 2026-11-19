import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { canBuy, cart, parseShared, priceValue, shareText, suggestions, useCart } from '../lib/cart'
import { useCatalog } from '../lib/catalog'
import { formatArs, TRANSFER_DISCOUNT } from '../lib/pricing'
import { Button, buttonClass } from '../components/Button'
import { ProductImage } from '../components/ProductImage'
import { CheckoutSheet } from '../components/CheckoutSheet'

const ease = [0.22, 1, 0.36, 1] as const

export default function CartPage() {
  const { lines, count } = useCart()
  const { byId, products } = useCatalog()
  const [params, setParams] = useSearchParams()
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [checkout, setCheckout] = useState(false)
  const toastTimer = useRef(0)

  useEffect(() => {
    document.title = count ? `Tu carrito (${count}) — Landi` : 'Tu carrito — Landi'
  }, [count])

  // A shared cart link (?items=id:qty,...) adds its pieces to this cart.
  useEffect(() => {
    const shared = parseShared(params.get('items')).filter((l) => byId(l.productId))
    if (!params.get('items')) return
    const n = shared.length ? cart.merge(shared) : 0
    setParams({}, { replace: true })
    show(n ? `Sumamos ${n} ${n === 1 ? 'pieza' : 'piezas'} del carrito compartido.` : 'Ese carrito compartido ya no tiene piezas disponibles.')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function show(text: string, undo?: () => void) {
    window.clearTimeout(toastTimer.current)
    setToast({ text, undo })
    toastTimer.current = window.setTimeout(() => setToast(null), 5000)
  }

  const rows = lines.map((l) => ({ line: l, product: byId(l.productId) }))
  const buyable = rows.filter((r) => r.product && canBuy(r.product))
  const subtotal = buyable.reduce((s, r) => s + priceValue(r.product!) * r.line.quantity, 0)
  const blocked = rows.length - buyable.length
  const more = useMemo(() => suggestions(products, new Set(lines.map((l) => l.productId)), buyable[0]?.product), [products, lines, buyable])

  const copyLink = async () => {
    const text = shareText(lines)
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      /* shown below so it can be copied by hand */
    }
    setCopied(text)
    window.setTimeout(() => setCopied((c) => (c === text ? null : c)), 6000)
  }

  return (
    <div className="container-x pb-10 pt-32 md:pt-40">
      <h1 className="text-5xl font-light md:text-6xl">Tu carrito</h1>

      {rows.length === 0 ? (
        <div className="glass mt-10 rounded-[28px] border border-line px-6 py-16 text-center">
          <p className="text-3xl font-light">Tu carrito está vacío</p>
          <p className="mx-auto mt-3 max-w-sm text-muted">Cada pieza es única. Cuando una te guste, agregala y la vas a encontrar acá.</p>
          <Link to="/" className={buttonClass('primary', 'mt-8')}>Ver las piezas</Link>
        </div>
      ) : (
        <div className="mt-10 grid items-start gap-8 lg:grid-cols-[1fr_380px]">
          <ul className="grid gap-4" aria-label="Piezas en tu carrito">
            <AnimatePresence initial={false}>
              {rows.map(({ line, product }) => (
                <motion.li
                  key={line.productId}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -30, transition: { duration: 0.25 } }}
                  transition={{ duration: 0.4, ease }}
                  className="glass flex gap-4 rounded-card border border-line p-4 sm:p-5"
                >
                  {product ? (
                    <Link to={`/pieza/${product.id}`} className="shrink-0" data-cursor="ver">
                      <ProductImage name={product.name} src={product.images[0]} media={product.media?.[0]} sizes="110px" alt={product.name} className="h-24 w-24 rounded-2xl object-cover sm:h-28 sm:w-28" />
                    </Link>
                  ) : (
                    <span className="grid h-24 w-24 shrink-0 place-items-center rounded-2xl bg-ink/10 text-xs text-muted sm:h-28 sm:w-28">Sin foto</span>
                  )}
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link to={product ? `/pieza/${product.id}` : '/'} className="block truncate text-lg font-semibold hover:underline">
                          {product?.name ?? 'Pieza que ya no está en la tienda'}
                        </Link>
                        {product && <p className="text-sm text-muted">por {product.artist.name}</p>}
                        {product && <p className="mt-1 text-sm tabular-nums">{product.price}</p>}
                      </div>
                      {product && canBuy(product) && (
                        <p className="shrink-0 text-lg font-semibold tabular-nums">{formatArs(priceValue(product) * line.quantity)}</p>
                      )}
                    </div>
                    {product && !canBuy(product) && (
                      <p className="mt-2 text-sm text-accent">
                        {product.status === 'Agotado' ? 'Se agotó.' : 'Esta pieza es por encargo: se pide por WhatsApp.'} Quitala para seguir con el pedido.
                      </p>
                    )}
                    <div className="mt-auto flex items-center gap-2 pt-3">
                      {product && canBuy(product) && (
                        <div className="flex items-center rounded-full border border-line" role="group" aria-label={`Cantidad de ${product.name}`}>
                          <button type="button" onClick={() => cart.setQuantity(line.productId, line.quantity - 1)} disabled={line.quantity <= 1} aria-label="Una menos" className="grid h-10 w-10 place-items-center rounded-full text-lg disabled:opacity-30">−</button>
                          <span className="w-6 text-center tabular-nums" aria-live="polite">{line.quantity}</span>
                          <button type="button" onClick={() => cart.setQuantity(line.productId, line.quantity + 1)} disabled={line.quantity >= 10} aria-label="Una más" className="grid h-10 w-10 place-items-center rounded-full text-lg disabled:opacity-30">+</button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const undo = cart.remove(line.productId)
                          show(`Quitaste ${product?.name ?? 'la pieza'}.`, undo)
                        }}
                        className="min-h-10 rounded-full px-3 text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>

          <aside className="glass-strong rounded-[28px] border border-line p-6 lg:sticky lg:top-32" aria-label="Resumen">
            <h2 className="text-2xl font-light">Resumen</h2>
            <dl className="mt-5 grid grid-cols-[1fr_auto] gap-y-2 text-[15px]">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{formatArs(subtotal)}</dd>
              <dt>Envío</dt>
              <dd className="text-muted">Se calcula con tu CP</dd>
            </dl>
            <p className="mt-3 text-xs text-muted">Córdoba capital: $15.000. Otras zonas: a coordinar.</p>
            <p className="mt-4 rounded-2xl bg-ink/[0.06] px-4 py-3 text-sm">
              Pagando por transferencia: <strong className="tabular-nums">{formatArs(subtotal - Math.round(subtotal * TRANSFER_DISCOUNT))}</strong> (5% off)
            </p>
            {blocked > 0 && <p className="mt-3 text-sm text-accent">Quitá las piezas marcadas para hacer el pedido.</p>}
            <div className="mt-5 grid gap-2.5">
              <Button type="button" onClick={() => setCheckout(true)} disabled={!buyable.length || blocked > 0}>Hacer el pedido</Button>
              <Button type="button" variant="secondary" onClick={copyLink}>{copied ? '¡Copiado!' : 'Copiar link para compartir'}</Button>
              <Link to="/" className={buttonClass('ghost')}>Seguir comprando</Link>
            </div>
            {copied && (
              <label className="mt-3 block text-xs text-muted">
                Esto es lo que se copió
                <textarea readOnly value={copied} rows={3} onFocus={(e) => e.currentTarget.select()} className="field mt-1 resize-none text-xs" />
              </label>
            )}
          </aside>
        </div>
      )}

      {more.length > 0 && (
        <section className="mt-20" aria-labelledby="more-title">
          <h2 id="more-title" className="text-3xl font-light">Sumá algo más</h2>
          <ul className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            {more.map((p) => (
              <li key={p.id}>
                <Link to={`/pieza/${p.id}`} className="group block" data-cursor="ver">
                  <span className="block overflow-hidden rounded-card bg-ink/10">
                    <ProductImage name={p.name} src={p.images[0]} media={p.media?.[0]} sizes="(max-width: 767px) 50vw, 25vw" alt={p.name} loading="lazy" className="aspect-[4/5] w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                  </span>
                  <span className="mt-2 block truncate font-medium">{p.name}</span>
                  <span className="block text-sm tabular-nums text-muted">{p.price}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 whitespace-nowrap rounded-full bg-ink py-2.5 pl-5 pr-2.5 text-sm text-bg shadow-xl"
          >
            {toast.text}
            {toast.undo && (
              <button type="button" onClick={() => (toast.undo?.(), setToast(null))} className="rounded-full bg-bg/15 px-3 py-1.5 font-semibold hover:bg-bg/25">
                Deshacer
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <CheckoutSheet open={checkout} onClose={() => setCheckout(false)} lines={buyable.map((r) => r.line)} />
    </div>
  )
}
