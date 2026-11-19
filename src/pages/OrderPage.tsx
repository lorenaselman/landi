import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { cart } from '../lib/cart'
import { formatArs } from '../lib/pricing'
import { buttonClass } from '../components/Button'

type Order = {
  number: number
  status: 'awaiting_transfer' | 'awaiting_payment' | 'paid' | 'payment_failed' | 'cancelled'
  paymentMethod: 'transferencia' | 'mercadopago'
  firstName: string
  email: string
  subtotal: number
  discountType: string
  discountAmount: number
  coupon: string | null
  shippingMode: 'cordoba' | 'coordinar'
  shippingCost: number
  total: number
  items: { productId: string; name: string; artist: string; unitPrice: number; quantity: number }[]
  transfer: { holder: string; alias: string; cvu: string; cuit: string } | null
  whatsapp: string
}

const ease = [0.22, 1, 0.36, 1] as const

/** The buyer's private order page (link with an unguessable token). */
export default function OrderPage() {
  const { token = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const [order, setOrder] = useState<Order | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Tu pedido — Landi'
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  useEffect(() => {
    // Back from Mercado Pago: the server checks the payment with their API.
    const paymentId = params.get('payment_id')
    fetch(`/api/orders/${encodeURIComponent(token)}${paymentId ? `?payment_id=${encodeURIComponent(paymentId)}` : ''}`)
      .then(async (r) => {
        const data = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(data.error ?? 'No pudimos cargar tu pedido.')
        setOrder(data)
        if (data.status === 'paid' && data.paymentMethod === 'mercadopago') cart.clear()
        if (paymentId) setParams({}, { replace: true })
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'No pudimos cargar tu pedido.'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  if (error) {
    return (
      <div className="container-x pb-10 pt-36">
        <div className="glass-strong mx-auto max-w-lg rounded-[28px] border border-line p-8 text-center">
          <h1 className="text-3xl font-light">No encontramos ese pedido</h1>
          <p className="mt-3 text-muted">{error} Revisá el enlace o escribinos por WhatsApp.</p>
          <Link to="/" className={buttonClass('secondary', 'mt-6')}>Volver a la tienda</Link>
        </div>
      </div>
    )
  }
  if (!order) return <div className="min-h-screen" />

  const wa = (text: string) => `https://wa.me/${order.whatsapp}?text=${encodeURIComponent(text)}`
  const head = {
    awaiting_transfer: { title: '¡Gracias por tu compra!', text: 'Transferí el total y envianos el comprobante para confirmar tu compra.' },
    paid: { title: '¡Pago confirmado!', text: 'Ya recibimos tu pago. Coordinamos el envío con la artista y te escribimos.' },
    awaiting_payment: { title: 'Tu pago está en proceso', text: 'Mercado Pago todavía no lo confirmó. Te avisamos apenas se acredite.' },
    payment_failed: { title: 'No se pudo completar el pago', text: 'Tu tarjeta no fue cobrada. Podés volver al carrito e intentar de nuevo o pagar por transferencia.' },
    cancelled: { title: 'Este pedido fue cancelado', text: 'Si creés que es un error, escribinos por WhatsApp.' },
  }[order.status]

  return (
    <div className="container-x pb-10 pt-32 md:pt-40">
      <motion.div
        className="glass-strong mx-auto max-w-2xl rounded-[28px] border border-line p-6 sm:p-10"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease }}
      >
        <div className="text-center">
          {(order.status === 'awaiting_transfer' || order.status === 'paid') && (
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-accent/15 text-accent">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.3 }} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          )}
          <h1 className="mt-4 text-4xl font-light">{head.title}</h1>
          {order.status === 'awaiting_transfer' && <p className="mt-2">Estás apoyando a artistas y creadores locales.</p>}
          <p className="mt-4 text-2xl font-light">Pedido #{order.number}</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">{head.text}</p>
        </div>

        <ul className="mt-8 divide-y divide-line border-y border-line text-sm">
          {order.items.map((i) => (
            <li key={i.productId} className="flex justify-between gap-4 py-3">
              <span className="min-w-0">
                {i.quantity} × {i.name} <span className="text-muted">· {i.artist}</span>
              </span>
              <span className="tabular-nums">{formatArs(i.unitPrice * i.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
          <dt>Productos</dt>
          <dd className="tabular-nums">{formatArs(order.subtotal)}</dd>
          {order.discountAmount > 0 && (
            <>
              <dt>{order.discountType === 'coupon' ? `Código ${order.coupon}` : 'Descuento por transferencia (5%)'}</dt>
              <dd className="tabular-nums">−{formatArs(order.discountAmount)}</dd>
            </>
          )}
          <dt>Envío</dt>
          <dd className="tabular-nums">{order.shippingMode === 'cordoba' ? formatArs(order.shippingCost) : 'A coordinar'}</dd>
        </dl>

        {order.status === 'awaiting_transfer' ? (
          <div className="mt-6 overflow-hidden rounded-2xl border border-line">
            <div className="flex items-center justify-between gap-3 bg-ink/[0.05] p-4">
              <span className="text-sm text-muted">Total a transferir</span>
              <strong className="text-2xl font-semibold tabular-nums">{formatArs(order.total)}</strong>
            </div>
            {order.transfer ? (
              (
                [
                  ['Titular', order.transfer.holder],
                  ['Alias', order.transfer.alias],
                  ['CVU', order.transfer.cvu],
                  ['CUIT/CUIL', order.transfer.cuit],
                ] as const
              )
                .filter(([, v]) => v)
                .map(([label, value]) => <CopyRow key={label} label={label} value={value} />)
            ) : (
              <p className="p-4 text-sm text-muted">Te mandamos los datos para transferir por WhatsApp. Escribinos con tu número de pedido.</p>
            )}
          </div>
        ) : (
          <div className="mt-6 flex items-center justify-between rounded-2xl bg-ink/[0.05] p-4">
            <span className="text-sm text-muted">Total</span>
            <strong className="text-2xl font-semibold tabular-nums">{formatArs(order.total)}</strong>
          </div>
        )}

        <div className="mt-6 grid gap-2.5">
          {order.status === 'awaiting_transfer' && (
            <a
              href={wa(`Hola Landi, te envío el comprobante de la transferencia del pedido #${order.number} por ${formatArs(order.total)}.`)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass('primary')}
            >
              Enviar comprobante por WhatsApp
            </a>
          )}
          {order.status === 'payment_failed' && <Link to="/carrito" className={buttonClass('primary')}>Volver al carrito</Link>}
          <a href={wa(`Hola Landi! Tengo una consulta sobre el pedido #${order.number}.`)} target="_blank" rel="noopener noreferrer" className={buttonClass('secondary')}>
            Consultar por WhatsApp
          </a>
          <Link to="/" className={buttonClass('ghost')}>Seguir mirando piezas</Link>
        </div>
        <p className="mt-6 text-center text-xs text-muted">Guardá este enlace: acá vas a ver el estado de tu pedido.</p>
      </motion.div>
    </div>
  )
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setState('ok')
    } catch {
      setState('fail')
    }
    window.setTimeout(() => setState('idle'), 2500)
  }
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line p-4">
      <div className="min-w-0">
        <p className="text-xs text-muted">{label}</p>
        <p className="select-all break-all font-medium tabular-nums">{value}</p>
        {state === 'fail' && <p className="text-xs text-accent">No pudimos copiarlo. Mantené apretado el dato para copiarlo.</p>}
      </div>
      <button type="button" onClick={copy} className="shrink-0 rounded-full border border-line px-4 py-2 text-sm font-medium hover:bg-ink/5" aria-label={`Copiar ${label}`}>
        {state === 'ok' ? 'Copiado' : 'Copiar'}
      </button>
    </div>
  )
}
