import type { Metadata } from 'next'
import { getServerUser } from '@/lib/supabase-server'
import type { LeaderboardRow } from '@/types'
import LeaderboardClient from './LeaderboardClient'

export const metadata: Metadata = { title: 'Leaderboard' }

export default async function LeaderboardPage() {
  const { supabase, user } = await getServerUser()
  const { data } = await supabase.rpc('get_leaderboard', {
    p_metric: 'words',
    p_range: 'all',
    p_friends_only: false,
    p_limit: 50,
  })
  return (
    <LeaderboardClient
      initialRows={(data ?? []) as LeaderboardRow[]}
      currentUserId={user?.id ?? null}
    />
  )
}
