'use client'

import Link from 'next/link'
import { BarChart3, Check, Crown, Flame, Keyboard, Megaphone, Palette, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import { billingReady, checkoutUrl, FEATURES, FREE_FEATURES, PRICES, type Plan } from '@/lib/premium'

const ICONS = [Megaphone, BarChart3, Keyboard, Flame, Palette, Crown]

const FAQ: [string, string][] = [
  ['What stays free?', 'Everything you can do today: every book, chapters and pages, races, the daily challenge, leaderboards, friends, levels, badges and streaks. Premium adds extras on top.'],
  ['Can I cancel?', 'Yes, any time, from “Manage subscription” on this page. You keep Premium until the end of the period you paid for.'],
  ['Who handles payment?', 'Lemon Squeezy, which takes care of cards, PayPal, receipts and sales tax. We never see your card details.'],
  ['Is there a refund?', 'If Premium isn’t for you, email us within 14 days of paying and we’ll refund you.'],
]

export default function PremiumClient() {
  const { user, premium, membership } = useAuth()
  const ready = billingReady()

  const buy = (plan: Plan) => {
    if (!user) {
      window.location.href = `/login?mode=signup&next=${encodeURIComponent('/premium')}`
      return
    }
    const url = checkoutUrl(plan, user.id, user.email)
    if (url) window.location.href = url
  }

  return (
    <div className="container mx-auto max-w-5xl px-4 py-10">
      <div className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
          <Sparkles className="h-3.5 w-3.5" /> Premium
        </span>
        <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">Type smarter, not just more</h1>
        <p className="mx-auto mt-3 max-w-xl text-lg text-muted-foreground">
          See exactly which keys slow you down, drill them with real sentences, and make the page look the way you like.
        </p>
      </div>

      {premium && (
        <div className="mx-auto mt-8 max-w-xl rounded-xl border border-amber-400/40 bg-amber-50 p-4 text-center text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <p className="font-medium">You’re a Premium member. Thank you!</p>
          <p className="mt-1">
            {membership?.plan === 'lifetime'
              ? 'Lifetime: it’s yours for good.'
              : membership?.current_period_end
              ? `${membership.status === 'cancelled' ? 'Ends' : 'Renews'} on ${new Date(membership.current_period_end).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.`
              : null}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Button asChild size="sm"><Link href="/stats">Your mistake analysis</Link></Button>
            {membership?.portal_url && (
              <Button asChild size="sm" variant="outline"><a href={membership.portal_url}>Manage subscription</a></Button>
            )}
          </div>
        </div>
      )}

      {/* Plans */}
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {(Object.keys(PRICES) as Plan[]).map((plan) => {
          const p = PRICES[plan]
          const best = plan === 'yearly'
          return (
            <div
              key={plan}
              className={cn('relative flex flex-col rounded-2xl border bg-card p-6 shadow-sm', best && 'border-primary ring-2 ring-primary/20')}
            >
              {best && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-0.5 text-xs font-semibold text-primary-foreground">
                  Best value
                </span>
              )}
              <p className="text-sm font-medium text-muted-foreground">{p.label}</p>
              <p className="mt-2">
                <span className="text-4xl font-semibold tabular-nums text-foreground">{p.price}</span>
                <span className="ml-1 text-sm text-muted-foreground">{p.per === 'once' ? 'one time' : `/ ${p.per}`}</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{p.note}</p>
              <Button
                className="mt-6"
                variant={best ? 'default' : 'outline'}
                disabled={!ready || premium}
                onClick={() => buy(plan)}
              >
                {premium ? 'You have Premium' : !ready ? 'Coming soon' : user ? `Get ${p.label}` : 'Sign up to get Premium'}
              </Button>
            </div>
          )
        })}
      </div>
      {!ready && (
        <p className="mt-3 text-center text-sm text-muted-foreground">Payments open soon. Everything below is already built.</p>
      )}

      {/* Features */}
      <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => {
          const Icon = ICONS[i] ?? Sparkles
          return (
            <div key={f.title} className="rounded-xl border bg-card p-5">
              <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-4 w-4" />
              </span>
              <h2 className="font-semibold text-foreground">{f.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
            </div>
          )
        })}
      </div>

      <div className="mt-10 rounded-xl border bg-muted/30 p-6 text-center">
        <h2 className="font-semibold text-foreground">Free stays free</h2>
        <ul className="mt-3 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          {FREE_FEATURES.map((f) => (
            <li key={f} className="flex items-center gap-1.5"><Check className="h-4 w-4 text-primary" /> {f}</li>
          ))}
        </ul>
      </div>

      {/* FAQ */}
      <div className="mx-auto mt-14 max-w-2xl">
        <h2 className="text-center font-display text-2xl font-semibold text-foreground">Questions</h2>
        <dl className="mt-6 space-y-5">
          {FAQ.map(([q, a]) => (
            <div key={q}>
              <dt className="font-medium text-foreground">{q}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">{a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}
