import type { Metadata } from 'next'
import PremiumClient from './PremiumClient'

export const metadata: Metadata = {
  title: 'Premium',
  description: 'Mistake analysis, weak-key drills, streak freezes, themes and sounds. Everything else stays free.',
}

export default function PremiumPage() {
  return <PremiumClient />
}
