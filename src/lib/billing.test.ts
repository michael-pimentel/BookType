import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { isActive, membershipFromEvent, verifySignature } from './billing'

const USER = '11111111-2222-3333-4444-555555555555'
const variants = { '100': 'monthly' as const, '200': 'yearly' as const, '300': 'lifetime' as const }
const now = new Date('2026-12-12T00:00:00Z')

describe('webhook signature', () => {
  it('accepts the right signature only', () => {
    const body = '{"a":1}'
    const sig = createHmac('sha256', 'secret').update(body).digest('hex')
    expect(verifySignature(body, sig, 'secret')).toBe(true)
    expect(verifySignature(body, sig, 'other')).toBe(false)
    expect(verifySignature(body + ' ', sig, 'secret')).toBe(false)
    expect(verifySignature(body, null, 'secret')).toBe(false)
  })
})

describe('membership from events', () => {
  const sub = (event: string, attrs: Record<string, unknown>) => ({
    meta: { event_name: event, custom_data: { user_id: USER } },
    data: { id: 77, attributes: { customer_id: 9, variant_id: 100, urls: { customer_portal: 'https://x/portal' }, ...attrs } },
  })

  it('a new subscription is active until it renews', () => {
    const m = membershipFromEvent(sub('subscription_created', { status: 'active', renews_at: '2027-01-12T00:00:00Z' }), variants, now)!
    expect(m).toMatchObject({ user_id: USER, status: 'active', plan: 'monthly', subscription_id: '77', portal_url: 'https://x/portal' })
    expect(isActive(m, now)).toBe(true)
  })

  it('a cancelled subscription stays premium until the period ends', () => {
    const m = membershipFromEvent(sub('subscription_cancelled', { status: 'cancelled', ends_at: '2026-12-20T00:00:00Z', renews_at: '2026-12-20T00:00:00Z' }), variants, now)!
    expect(isActive(m, now)).toBe(true)
    expect(isActive(m, new Date('2026-12-21T00:00:00Z'))).toBe(false)
  })

  it('an expired subscription is not premium', () => {
    const m = membershipFromEvent(sub('subscription_expired', { status: 'expired', ends_at: '2026-12-01T00:00:00Z' }), variants, now)!
    expect(isActive(m, now)).toBe(false)
  })

  it('a lifetime order is premium for good, and a refund takes it away', () => {
    const order = (event: string, attrs: Record<string, unknown>) => ({
      meta: { event_name: event, custom_data: { user_id: USER } },
      data: { id: 5, attributes: { customer_id: 9, status: 'paid', first_order_item: { variant_id: 300 }, ...attrs } },
    })
    const m = membershipFromEvent(order('order_created', {}), variants, now)!
    expect(m).toMatchObject({ status: 'lifetime', plan: 'lifetime' })
    expect(isActive(m, new Date('2040-01-01'))).toBe(true)
    expect(isActive(membershipFromEvent(order('order_refunded', { refunded: true }), variants, now), now)).toBe(false)
  })

  it('ignores events for other things, or without a valid user', () => {
    expect(membershipFromEvent({ meta: { event_name: 'order_created', custom_data: { user_id: USER } }, data: { attributes: { first_order_item: { variant_id: 100 } } } }, variants)).toBeNull()
    expect(membershipFromEvent(sub('license_key_created', {}), variants)).toBeNull()
    expect(membershipFromEvent({ meta: { event_name: 'subscription_created', custom_data: { user_id: 'nope' } } }, variants)).toBeNull()
  })
})
