// Lemon Squeezy webhooks: check the signature and turn an event into the
// membership row to save. Pure, so it can be tested without a real payment.

import { createHmac, timingSafeEqual } from 'node:crypto'

export interface MembershipRow {
  user_id: string
  status: string
  plan: 'monthly' | 'yearly' | 'lifetime' | null
  current_period_end: string | null
  provider: 'lemonsqueezy'
  customer_id: string | null
  subscription_id: string | null
  portal_url: string | null
  updated_at: string
}

/** Lemon Squeezy signs the raw body with HMAC-SHA256 (hex) in X-Signature */
export function verifySignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(signature, 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const str = (v: unknown) => (v === null || v === undefined ? null : String(v))

/**
 * The membership row for a webhook event, or null if the event doesn't change
 * anyone's membership. `variants` maps Lemon Squeezy variant ids to plans.
 */
export function membershipFromEvent(
  payload: unknown,
  variants: Partial<Record<string, MembershipRow['plan']>>,
  now = new Date()
): MembershipRow | null {
  const p = payload as {
    meta?: { event_name?: string; custom_data?: { user_id?: string } }
    data?: { id?: string | number; attributes?: Record<string, unknown> }
  }
  const event = p?.meta?.event_name ?? ''
  const userId = p?.meta?.custom_data?.user_id ?? ''
  const a = p?.data?.attributes ?? {}
  if (!UUID.test(userId)) return null

  const base = {
    user_id: userId,
    provider: 'lemonsqueezy' as const,
    customer_id: str(a.customer_id),
    updated_at: now.toISOString(),
  }

  // A one-off purchase (the lifetime plan)
  if (event === 'order_created' || event === 'order_refunded') {
    const item = a.first_order_item as { variant_id?: string | number } | undefined
    const plan = variants[String(item?.variant_id ?? '')]
    if (plan !== 'lifetime') return null // subscriptions are handled by their own events
    const paid = event === 'order_created' && a.status === 'paid' && !a.refunded
    return {
      ...base,
      status: paid ? 'lifetime' : 'refunded',
      plan: 'lifetime',
      current_period_end: null,
      subscription_id: null,
      portal_url: null,
    }
  }

  if (!event.startsWith('subscription_')) return null
  const urls = (a.urls ?? {}) as { customer_portal?: string }
  const status = String(a.status ?? 'inactive')
  // Cancelled: premium until the paid period ends. Otherwise: until renewal.
  const end = status === 'cancelled' || status === 'expired' ? a.ends_at : a.renews_at ?? a.ends_at
  return {
    ...base,
    status,
    plan: variants[String(a.variant_id ?? '')] ?? null,
    current_period_end: str(end),
    subscription_id: str(p.data?.id),
    portal_url: str(urls.customer_portal),
  }
}

export { isActive } from '@/lib/premiumStatus'
