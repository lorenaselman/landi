import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import type { CartLine } from '../lib/cart'
import { cart } from '../lib/cart'
import { formatArs, type PaymentMethod, type Quote } from '../lib/pricing'
import { useMedia } from '../hooks/useMedia'
import { useLenis } from './SmoothScroll'
import { Button } from './Button'

const ease = [0.22, 1, 0.36, 1] as const
type QuoteResponse = { lines: { productId: string; name: string; artistName: string; unitPrice: number; quantity: number; lineTotal: number }[]; unavailable: string[]; subtotal: number; quote: Quote }
type Fields = { name: string; email: string; phone: string; address: string; city: string; province: string; postalCode: string; coupon: string; notes: string }
const EMPTY: Fields = { name: '', email: '', phone: '', address: '', city: '', province: '', postalCode: '', coupon: '', notes: '' }

/** "Finalizar compra": the live shop's checkout, in the redesign's style. Prices always come from the server. */
export function CheckoutSheet({ open, onClose, lines }: { open: boolean; onClose: () => void; lines: CartLine[] }) {
  const navigate = useNavigate()
  const lenis = useLenis()
  const mobile = useMedia('(max-width: 767px)')
  const [f, setF] = useState<Fields>(EMPTY)
  const [couponOn, setCouponOn] = useState(false)
  const [notesOn, setNotesOn] = useState(false)
  const [newsletter, setNewsletter] = useState(false)
  const [payment, setPayment] = useState<PaymentMethod>('transferencia')
  const [website, setWebsite] = useState('') // honeypot
  const [mpEnabled, setMpEnabled] = useState(false)
  const [whatsapp, setWhatsapp] = useState('17869740412')
  const [q, setQ] = useState<QuoteResponse | null>(null)
  const [summaryOpen, setSummaryOpen] = useState(!mobile)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const count = lines.reduce((n, l) => n + l.quantity, 0)

  useEffect(() => {
    if (!open) return
    lenis?.stop()
    document.body.style.overflow = 'hidden'
    fetch('/api/shop/config')
      .then((r) => r.json())
      .then((c: { mercadoPago: boolean; whatsapp: string }) => {
        setMpEnabled(c.mercadoPago)
        setWhatsapp(c.whatsapp)
      })
      .catch(() => {})
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      lenis?.start()
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [open, lenis, onClose, busy])

  // Live totals from the server (payment method, postal code and coupon change them).
  const coupon = couponOn ? f.coupon : ''
  useEffect(() => {
    if (!open || !lines.length) return
    const ctl = new AbortController()
    const t = window.setTimeout(() => {
      fetch('/api/cart/quote', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ items: lines, payment, postalCode: f.postalCode, coupon }),
        signal: ctl.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => data && setQ(data))
        .catch(() => {})
    }, 250)
    return () => (window.clearTimeout(t), ctl.abort())
  }, [open, lines, payment, f.postalCode, coupon])

  const set = (k: keyof Fields) => (e: { target: { value: string } }) => {
    setF((prev) => ({ ...prev, [k]: e.target.value }))
    if (errors[k]) setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([key]) => key !== k)))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setFormError('')
    setErrors({})
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ items: lines, payment, ...f, coupon, notes: notesOn ? f.notes : '', newsletter, website }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setErrors(data.fields ?? {})
        setFormError(data.error ?? 'Revisá que los datos estén completos.')
        window.setTimeout(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0)
        return
      }
      if (data.paymentUrl) {
        // The cart stays until Mercado Pago confirms the payment.
        window.location.href = data.paymentUrl
        return
      }
      cart.clear()
      onClose()
      navigate(`/pedido/${data.token}`)
    } catch {
      setFormError('No pudimos enviar el pedido. Revisá tu conexión y probá de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  const quote = q?.quote
  const total = quote?.total ?? 0
  const waShipping = `https://wa.me/${whatsapp}?text=${encodeURIComponent('Hola Landi! Quiero comprar un producto y consultar el costo de envío a mi zona.')}`

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex justify-end" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
          <motion.div className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !busy && onClose()} />
          <motion.form
            ref={formRef}
            onSubmit={submit}
            noValidate
            data-lenis-prevent
            className="glass-strong relative flex h-full w-full max-w-xl flex-col overflow-y-auto overscroll-contain border-l border-line"
            initial={mobile ? { y: '100%' } : { x: '100%' }}
            animate={mobile ? { y: 0 } : { x: 0 }}
            exit={mobile ? { y: '100%' } : { x: '100%' }}
            transition={{ duration: 0.5, ease }}
          >
            <header className="glass-strong sticky top-0 z-10 flex items-center justify-between border-b border-line px-6 py-4">
              <h2 id="checkout-title" className="text-2xl font-light">Finalizar compra <span className="text-muted">({count} {count === 1 ? 'producto' : 'productos'})</span></h2>
              <button type="button" onClick={onClose} disabled={busy} aria-label="Cerrar" className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-ink/10 hover:text-ink">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </header>

            <div className="grid gap-7 px-6 py-6">
              {/* Summary */}
              <section className="rounded-2xl border border-line bg-surface/40">
                <button type="button" onClick={() => setSummaryOpen((o) => !o)} aria-expanded={summaryOpen} className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left">
                  <span className="font-semibold">Resumen del pedido · {count} {count === 1 ? 'producto' : 'productos'}</span>
                  <span className="flex items-center gap-2 font-semibold tabular-nums">
                    {quote ? formatArs(total) : '…'}
                    <motion.svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" animate={{ rotate: summaryOpen ? 180 : 0 }} aria-hidden><path d="M6 9l6 6 6-6" /></motion.svg>
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {summaryOpen && (
                    <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.3, ease }} className="overflow-hidden">
                      <div className="border-t border-line px-4 py-3 text-sm">
                        <ul className="space-y-1.5">
                          {(q?.lines ?? []).map((l) => (
                            <li key={l.productId} className="flex justify-between gap-3">
                              <span className="min-w-0">{l.quantity} × {l.name}</span>
                              <span className="tabular-nums">{formatArs(l.lineTotal)}</span>
                            </li>
                          ))}
                        </ul>
                        {quote && (
                          <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1.5 border-t border-line pt-3">
                            <dt>Productos</dt>
                            <dd className="tabular-nums">{formatArs(quote.subtotal)}</dd>
                            {quote.discountAmount > 0 && (
                              <>
                                <dt>{quote.discountType === 'coupon' ? `Código ${quote.coupon} (${Math.round(quote.discountPercent * 100)}%)` : 'Descuento por transferencia (5%)'}</dt>
                                <dd className="tabular-nums">−{formatArs(quote.discountAmount)}</dd>
                              </>
                            )}
                            <dt>Envío</dt>
                            <dd className="tabular-nums">{quote.shippingMode === 'cordoba' ? formatArs(quote.shippingCost) : quote.shippingMode === 'coordinar' ? 'A coordinar' : 'Ingresá tu CP'}</dd>
                            <dt className="text-base font-semibold">Total</dt>
                            <dd className="text-base font-semibold tabular-nums">{formatArs(quote.total)}</dd>
                          </dl>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>

              {/* Buyer */}
              <section className="grid gap-4 sm:grid-cols-2">
                <Field id="co-name" label="Nombre completo" error={errors.name} className="sm:col-span-2">
                  <input id="co-name" autoComplete="name" maxLength={120} value={f.name} onChange={set('name')} aria-invalid={!!errors.name} className="field" />
                </Field>
                <Field id="co-email" label="Email" error={errors.email}>
                  <input id="co-email" type="email" autoComplete="email" maxLength={255} value={f.email} onChange={set('email')} aria-invalid={!!errors.email} className="field" />
                </Field>
                <Field id="co-phone" label="Teléfono" error={errors.phone}>
                  <input id="co-phone" type="tel" autoComplete="tel" maxLength={40} value={f.phone} onChange={set('phone')} aria-invalid={!!errors.phone} className="field" />
                </Field>
                <Field id="co-address" label="Dirección" error={errors.address} className="sm:col-span-2">
                  <input id="co-address" autoComplete="street-address" maxLength={300} value={f.address} onChange={set('address')} aria-invalid={!!errors.address} className="field" />
                </Field>
                <Field id="co-city" label="Ciudad" error={errors.city}>
                  <input id="co-city" autoComplete="address-level2" maxLength={120} value={f.city} onChange={set('city')} aria-invalid={!!errors.city} className="field" />
                </Field>
                <Field id="co-province" label="Provincia" error={errors.province}>
                  <input id="co-province" autoComplete="address-level1" maxLength={120} value={f.province} onChange={set('province')} aria-invalid={!!errors.province} className="field" />
                </Field>
                <Field id="co-cp" label="Código postal" error={errors.postalCode}>
                  <input id="co-cp" autoComplete="postal-code" inputMode="numeric" maxLength={20} placeholder="Ej: 5000" value={f.postalCode} onChange={set('postalCode')} aria-invalid={!!errors.postalCode} className="field" />
                </Field>
                {/* Honeypot: hidden from people, bots fill it in. */}
                <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} className="hidden" aria-hidden />
              </section>

              {/* Extras */}
              <section className="grid gap-3 rounded-2xl border border-line px-4 py-3">
                <Toggle id="co-coupon-toggle" label="¿Tenés un código de descuento?" checked={couponOn} onChange={setCouponOn} />
                {couponOn && (
                  <div>
                    <input aria-label="Código de descuento" maxLength={40} placeholder="AMOR-AL-ARTE-10" value={f.coupon} onChange={set('coupon')} aria-invalid={!!(errors.coupon || quote?.couponInvalid)} className="field uppercase" />
                    {(errors.coupon || (quote?.couponInvalid && f.coupon.trim())) && <p className="mt-1 text-xs text-accent">Ese código no es válido. Revisalo o dejalo vacío.</p>}
                  </div>
                )}
                <Toggle id="co-notes-toggle" label="¿Notas sobre el pedido?" checked={notesOn} onChange={setNotesOn} />
                {notesOn && (
                  <textarea aria-label="Notas sobre el pedido" maxLength={1000} rows={3} placeholder="Contanos si querés personalizar algo" value={f.notes} onChange={set('notes')} className="field resize-y" />
                )}
              </section>

              {quote?.shippingMode === 'coordinar' && (
                <p className="rounded-2xl bg-ink/[0.06] px-4 py-3 text-sm leading-relaxed">
                  El envío a tu zona queda <strong>pendiente de coordinar</strong>: te contactamos después del pago para acordar el costo.{' '}
                  ¿Preferís consultarlo antes? <a href={waShipping} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">Escribinos por WhatsApp</a>
                </p>
              )}

              <label className="flex items-start gap-3 rounded-2xl border border-line px-4 py-3 text-sm">
                <input type="checkbox" checked={newsletter} onChange={(e) => setNewsletter(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[rgb(var(--accent))]" />
                Quiero recibir novedades sobre artistas y piezas únicas en mi casilla de correo.
              </label>

              {/* Payment */}
              <fieldset>
                <legend className="eyebrow">Medio de pago</legend>
                <div className="mt-3 grid gap-2.5">
                  <PaymentOption value="transferencia" current={payment} onChange={setPayment} title="Transferencia bancaria" text="Te mostramos los datos y enviás el comprobante." badge="5% off" />
                  <PaymentOption
                    value="mercadopago"
                    current={payment}
                    onChange={setPayment}
                    disabled={!mpEnabled}
                    title="Mercado Pago"
                    text={mpEnabled ? 'Tarjetas, cuotas o dinero en cuenta.' : 'Todavía no está disponible. Elegí transferencia.'}
                  />
                </div>
                {errors.payment && <p className="mt-1 text-xs text-accent">{errors.payment}</p>}
              </fieldset>
            </div>

            <footer className="glass-strong sticky bottom-0 mt-auto border-t border-line px-6 py-4" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
              {formError && <p role="alert" className="mb-3 text-sm text-accent">{formError}</p>}
              <Button type="submit" disabled={busy || !lines.length} className="w-full">
                {busy ? 'Preparando pedido…' : payment === 'transferencia' ? 'Confirmar pedido' : 'Pagar con Mercado Pago'}
              </Button>
              <p className="mt-2 text-center text-xs text-muted">
                {payment === 'transferencia' ? 'El pedido queda pendiente hasta que confirmemos el ingreso.' : 'Pagás seguro en Mercado Pago.'}
              </p>
            </footer>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  )
}

function Field({ id, label, error, className = '', children }: { id: string; label: string; error?: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-muted">{label}</label>
      {children}
      {error && <p className="mt-1 text-xs text-accent">{error}</p>}
    </div>
  )
}

function Toggle({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center justify-between gap-4 text-sm">
      {label}
      <span className="relative">
        <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="block h-6 w-10 rounded-full bg-ink/20 transition-colors peer-checked:bg-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-bg shadow transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  )
}

function PaymentOption({ value, current, onChange, title, text, badge, disabled }: {
  value: PaymentMethod; current: PaymentMethod; onChange: (v: PaymentMethod) => void; title: string; text: string; badge?: string; disabled?: boolean
}) {
  const on = current === value
  return (
    <label className={`flex min-h-14 items-center gap-3 rounded-2xl border p-4 transition-colors ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} ${on ? 'border-ink/60 bg-ink/[0.05]' : 'border-line hover:border-ink/30'}`}>
      <input type="radio" name="payment" value={value} checked={on} disabled={disabled} onChange={() => onChange(value)} className="h-4 w-4 accent-[rgb(var(--accent))]" />
      <span className="min-w-0 flex-1">
        <strong className="block text-sm">{title}</strong>
        <span className="text-xs text-muted">{text}</span>
      </span>
      {badge && <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-on-accent">{badge}</span>}
    </label>
  )
}
