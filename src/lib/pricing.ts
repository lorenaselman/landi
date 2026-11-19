/**
 * Cart pricing rules, shared by the browser (instant display) and the server
 * (the source of truth for every order). Same rules as the live shop:
 *  - Transferencia: 5% off, applied automatically.
 *  - A valid coupon replaces the transfer discount (they don't add up).
 *  - Córdoba capital (CP 5000–5023): $15.000 shipping; other zones: "a coordinar".
 */
export type PaymentMethod = 'transferencia' | 'mercadopago'
export type ShippingMode = 'cordoba' | 'coordinar' | 'pendiente'
export type DiscountType = 'none' | 'transfer' | 'coupon'

export const TRANSFER_DISCOUNT = 0.05
export const CORDOBA_SHIPPING = 15000
export const MAX_QUANTITY = 10
export const MAX_LINES = 20

export function shippingFor(postalCode: string): { mode: ShippingMode; cost: number } {
  const digits = postalCode.trim()
  if (!digits) return { mode: 'pendiente', cost: 0 }
  const n = parseInt(digits.replace(/^[a-z]/i, ''), 10)
  return Number.isFinite(n) && n >= 5000 && n <= 5023 ? { mode: 'cordoba', cost: CORDOBA_SHIPPING } : { mode: 'coordinar', cost: 0 }
}

export type Quote = {
  subtotal: number
  discountType: DiscountType
  discountPercent: number
  discountAmount: number
  coupon: string | null
  couponInvalid: boolean
  shippingMode: ShippingMode
  shippingCost: number
  total: number
}

/** `couponPercent`: percent of a valid coupon, null if the code isn't valid, undefined if no code was entered. */
export function quote(subtotal: number, payment: PaymentMethod, postalCode: string, coupon?: { code: string; percent: number | null }): Quote {
  const code = coupon?.code.trim().toUpperCase() || ''
  let discountType: DiscountType = 'none'
  let discountPercent = 0
  let couponInvalid = false
  if (code) {
    if (coupon?.percent) {
      discountType = 'coupon'
      discountPercent = coupon.percent / 100
    } else couponInvalid = true
  } else if (payment === 'transferencia') {
    discountType = 'transfer'
    discountPercent = TRANSFER_DISCOUNT
  }
  const discountAmount = Math.round(subtotal * discountPercent)
  const shipping = shippingFor(postalCode)
  return {
    subtotal,
    discountType,
    discountPercent,
    discountAmount,
    coupon: discountType === 'coupon' ? code : null,
    couponInvalid,
    shippingMode: shipping.mode,
    shippingCost: shipping.cost,
    total: subtotal - discountAmount + shipping.cost,
  }
}

export const formatArs = (n: number) => '$' + Math.round(n).toLocaleString('es-AR')
