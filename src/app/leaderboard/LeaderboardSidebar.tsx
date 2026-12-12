'use client'

// The column beside the leaderboard: how to climb, friends, your race best.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Flag, TrendingUp, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AdSlot } from '@/components/AdSlot'
import { AD_SLOTS } from '@/lib/site'
import { readRaceSaved } from '@/lib/raceStore'

function Panel({ icon: Icon, title, children }: { icon: typeof Flag; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-5 shadow-sm">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Icon className="h-4 w-4 text-primary" aria-hidden="true" /> {title}
      </h2>
      {children}
    </section>
  )
}

export function LeaderboardSidebar({ signedIn, players }: { signedIn: boolean; players: number }) {
  const [raceBest, setRaceBest] = useState(0)
  useEffect(() => setRaceBest(readRaceSaved().best), [])

  return (
    <aside className="space-y-4">
      <Panel icon={TrendingUp} title="How to climb">
        <ul className="space-y-1.5 text-sm text-muted-foreground">
          <li><strong className="text-foreground">Words</strong>: every word you type in a book counts.</li>
          <li><strong className="text-foreground">Speed</strong>: your average, once you&apos;ve typed 200 words in the period.</li>
          <li><strong className="text-foreground">Books</strong>: books typed to the very last page.</li>
        </ul>
        {players < 20 && (
          <p className="mt-3 rounded-md bg-primary/10 p-2.5 text-sm text-foreground">
            The board is still young: a few hundred words this week could put you in the top 10.
          </p>
        )}
        <div className="mt-4 flex gap-2">
          {signedIn ? (
            <Button asChild size="sm"><Link href="/library">Start typing</Link></Button>
          ) : (
            <Button asChild size="sm"><Link href="/login?mode=signup&next=/leaderboard">Sign up free</Link></Button>
          )}
          <Button asChild size="sm" variant="outline"><Link href="/race">Race</Link></Button>
        </div>
      </Panel>

      <Panel icon={Users} title="Better with friends">
        <p className="text-sm text-muted-foreground">
          Switch to <em>Friends</em> to see just the people you know. Anyone who joins through your invite link is added
          automatically.
        </p>
        <Button asChild size="sm" variant="outline" className="mt-3">
          <Link href={signedIn ? '/friends' : '/login?mode=signup&next=/friends'}>Invite friends</Link>
        </Button>
      </Panel>

      <Panel icon={Flag} title="Your race best">
        {raceBest > 0 ? (
          <p className="text-sm text-muted-foreground">
            <strong className="text-2xl font-semibold tabular-nums text-foreground">{raceBest}</strong> wpm on this device.{' '}
            <Link href="/race" className="text-primary hover:underline">Try to beat it</Link>.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Race a famous passage against three pacers.{' '}
            <Link href="/race" className="text-primary hover:underline">Start a race</Link>.
          </p>
        )}
      </Panel>

      <AdSlot slot={AD_SLOTS.sidebar} />
    </aside>
  )
}
