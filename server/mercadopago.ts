import { createHmac, timingSafeEqual } from 'node:crypto'
import { config } from './config'
import { fetchWithRetry } from './http'

export const mercadoPagoEnabled = () => !!config.mercadoPago.accessToken

type PreferenceInput = { token: string; number: number; total: number; email: string; name: string; items: { name: string; quantity: number }[] }

/**
 * Checkout Pro: one line for the whole order (total already includes discount and
 * shipping, and Mercado Pago doesn't accept negative lines). Returns the URL to pay.
 */
export async function createPreference(order: PreferenceInput) {
  const site = config.publicSiteUrl
  const api = config.publicApiUrl
  const back = `${site}/pedido/${order.token}`
  const body = {
    items: [
      {
        id: `pedido-${order.number}`,
        title: `Pedido #${order.number} — Landi`,
        description: order.items.map((i) => `${i.quantity} × ${i.name}`).join(', ').slice(0, 250),
        quantity: 1,
        unit_price: order.total,
        currency_id: 'ARS',
      },
    ],
    payer: { email: order.email, name: order.name },
    external_reference: order.token,
    back_urls: { success: back, pending: back, failure: back },
    // Mercado Pago only redirects automatically to https addresses.
    ...(back.startsWith('https://') ? { auto_return: 'approved' } : {}),
    // The webhook can't reach a local computer; there we verify on the return page instead.
    ...(api.startsWith('https://') ? { notification_url: `${api}/api/payments/mercadopago/webhook` } : {}),
    statement_descriptor: 'LANDI',
  }
  const res = await fetchWithRetry(`${config.mercadoPago.apiUrl}/checkout/preferences`, {
    method: 'POST',
    headers: { authorization: `Bearer ${config.mercadoPago.accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    retries: 1,
  })
  const data = (await res.json().catch(() => ({}))) as { id?: string; init_point?: string; sandbox_init_point?: string; message?: string }
  if (!res.ok || !data.id) throw new Error(`Mercado Pago: ${data.message ?? `HTTP ${res.status}`}`)
  const testMode = config.mercadoPago.accessToken.startsWith('TEST-')
  return { preferenceId: data.id, url: (testMode ? data.sandbox_init_point : data.init_point) ?? data.init_point ?? '' }
}

export type PaymentInfo = { id: string; status: string; externalReference: string; amount: number }

/** The payment as Mercado Pago reports it (never trust the query string). */
export async function fetchPayment(paymentId: string): Promise<PaymentInfo | null> {
  if (!/^\d{1,20}$/.test(paymentId)) return null
  const res = await fetchWithRetry(`${config.mercadoPago.apiUrl}/v1/payments/${paymentId}`, {
    headers: { authorization: `Bearer ${config.mercadoPago.accessToken}` },
    retries: 1,
  })
  if (!res.ok) return null
  const p = (await res.json()) as { id: number; status: string; external_reference: string; transaction_amount: number }
  return { id: String(p.id), status: p.status, externalReference: p.external_reference, amount: p.transaction_amount }
}

/** Validates the x-signature header Mercado Pago sends with webhooks (when a secret is configured). */
export function validWebhookSignature(signature: string | undefined, requestId: string | undefined, dataId: string) {
  const secret = config.mercadoPago.webhookSecret
  if (!secret) return true
  if (!signature) return false
  const parts = Object.fromEntries(signature.split(',').map((kv) => kv.trim().split('=') as [string, string]))
  if (!parts.ts || !parts.v1) return false
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId ?? ''};ts:${parts.ts};`
  const expected = createHmac('sha256', secret).update(manifest).digest('hex')
  return expected.length === parts.v1.length && timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1))
}

/** Our status for a Mercado Pago payment status. */
export function statusFromPayment(status: string): 'paid' | 'payment_failed' | 'awaiting_payment' {
  if (status === 'approved') return 'paid'
  if (['rejected', 'cancelled', 'refunded', 'charged_back'].includes(status)) return 'payment_failed'
  return 'awaiting_payment'
}
