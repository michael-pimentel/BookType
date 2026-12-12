// Lemon Squeezy calls this after payments, renewals, cancellations and refunds.
// In the Lemon Squeezy dashboard: Settings -> Webhooks -> add
//   https://<your-site>/api/billing/webhook
// with the events subscription_* and order_*, and put its signing secret in
// LEMONSQUEEZY_WEBHOOK_SECRET.

import { NextResponse } from 'next/server'
import { createServiceSupabase } from '@/lib/supabase-server'
import { membershipFromEvent, verifySignature, type MembershipRow } from '@/lib/billing'

export const runtime = 'nodejs'

const VARIANTS: Partial<Record<string, MembershipRow['plan']>> = Object.fromEntries(
  (
    [
      [process.env.LEMONSQUEEZY_VARIANT_MONTHLY, 'monthly'],
      [process.env.LEMONSQUEEZY_VARIANT_YEARLY, 'yearly'],
      [process.env.LEMONSQUEEZY_VARIANT_LIFETIME, 'lifetime'],
    ] as const
  ).filter(([id]) => !!id)
)

export async function POST(req: Request) {
  const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET ?? ''
  const raw = await req.text()
  if (!verifySignature(raw, req.headers.get('x-signature'), secret)) {
    return NextResponse.json({ error: 'bad signature' }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(raw)
  } catch {
    return NextResponse.json({ error: 'bad json' }, { status: 400 })
  }

  const row = membershipFromEvent(payload, VARIANTS)
  if (!row) return NextResponse.json({ ok: true, ignored: true })

  const admin = createServiceSupabase()
  if (!admin) return NextResponse.json({ error: 'not configured' }, { status: 503 })

  // A lifetime purchase is never downgraded by a later subscription event
  const { data: existing } = await admin.from('memberships').select('plan, status').eq('user_id', row.user_id).maybeSingle()
  if (existing?.plan === 'lifetime' && existing.status === 'lifetime' && row.plan !== 'lifetime') {
    return NextResponse.json({ ok: true, kept: 'lifetime' })
  }

  const { error } = await admin.from('memberships').upsert(row, { onConflict: 'user_id' })
  if (error) {
    console.error('membership upsert failed:', error)
    // 500 makes Lemon Squeezy retry later
    return NextResponse.json({ error: 'save failed' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
