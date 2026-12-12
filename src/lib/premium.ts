// Premium: what it includes and where to buy it. Shared by client and server.

export const PRICES = {
  monthly: { label: 'Monthly', price: '$3.99', per: 'month', note: 'Cancel anytime' },
  yearly: { label: 'Yearly', price: '$29', per: 'year', note: 'About $2.42 a month, save 40%' },
  lifetime: { label: 'Lifetime', price: '$49', per: 'once', note: 'Early supporter, pay once' },
} as const

export type Plan = keyof typeof PRICES

/** Lemon Squeezy checkout links, set in Vercel. Premium can't be bought until they are. */
export const CHECKOUT_URLS: Record<Plan, string> = {
  monthly: process.env.NEXT_PUBLIC_CHECKOUT_MONTHLY ?? '',
  yearly: process.env.NEXT_PUBLIC_CHECKOUT_YEARLY ?? '',
  lifetime: process.env.NEXT_PUBLIC_CHECKOUT_LIFETIME ?? '',
}

export const billingReady = () => Object.values(CHECKOUT_URLS).some(Boolean)

/** A checkout link that tells the webhook which account paid */
export function checkoutUrl(plan: Plan, userId: string, email?: string | null): string | null {
  const base = CHECKOUT_URLS[plan]
  if (!base) return null
  const u = new URL(base)
  u.searchParams.set('checkout[custom][user_id]', userId)
  if (email) u.searchParams.set('checkout[email]', email)
  return u.toString()
}

export const FEATURES: { title: string; text: string }[] = [
  { title: 'No ads', text: 'Nothing between you and the page, once the free site shows ads.' },
  { title: 'Mistake analysis', text: 'A keyboard heatmap of the keys you miss, your weakest keys, and your speed over months.' },
  { title: 'Weak-key drills', text: 'Short practice built from real sentences full of the letters you keep getting wrong.' },
  { title: 'Streak freezes', text: 'Miss a day without losing your streak: two freezes every 30 days, used automatically.' },
  { title: 'Themes, fonts and sounds', text: 'Sepia, midnight and more, extra reading fonts, keyboard sounds, caret styles and focus mode.' },
  { title: 'A premium badge', text: 'Shown on your profile and on the leaderboards. You’re keeping the site going.' },
]

/** Everything free stays free */
export const FREE_FEATURES = [
  'Every book, chapter and page',
  'Races, the daily challenge and leaderboards',
  'Levels, badges, streaks and friends',
]
