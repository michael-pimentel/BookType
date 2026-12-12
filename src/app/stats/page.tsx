import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getServerUser } from '@/lib/supabase-server'
import type { ActivityDay, UserBook, UserStats } from '@/types'
import type { KeyCounts } from '@/lib/keyStats'
import StatsClient from './StatsClient'

export const metadata: Metadata = { title: 'Your typing analysis' }

export default async function StatsPage() {
  const { supabase, user } = await getServerUser()
  if (!user) redirect('/login?next=/stats')

  const [keys, activity, books, stats] = await Promise.all([
    supabase.rpc('get_key_stats', { p_days: 90 }),
    supabase.rpc('get_user_activity', { p_user_id: user.id, p_days: 90, p_tz: 'UTC' }),
    supabase.rpc('get_user_books', { p_user_id: user.id }),
    supabase.rpc('get_user_stats', { p_user_id: user.id }).single(),
  ])

  return (
    <StatsClient
      keys={(keys.error ? {} : (keys.data ?? {})) as KeyCounts}
      keysReady={!keys.error}
      activity={(activity.data ?? []) as ActivityDay[]}
      books={(books.data ?? []) as UserBook[]}
      stats={(stats.data ?? null) as UserStats | null}
    />
  )
}
