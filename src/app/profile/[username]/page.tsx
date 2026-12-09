import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getServerUser } from '@/lib/supabase-server'
import type { ActivityDay, FriendRow, Profile, UserBook, UserStats } from '@/types'
import ProfileClient from './ProfileClient'

interface Props {
  params: Promise<{ username: string }>
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => '\\' + c)

async function loadProfile(username: string) {
  const { supabase, user } = await getServerUser()
  if (!/^[A-Za-z0-9_]{3,30}$/.test(username)) return null
  const { data } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, bio, created_at')
    .ilike('username', escapeLike(username))
    .maybeSingle()
  return data ? { profile: data as Profile, supabase, user } : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params
  const loaded = await loadProfile(decodeURIComponent(username))
  if (!loaded) return { title: 'Profile not found' }
  const name = loaded.profile.display_name || loaded.profile.username
  return { title: `${name} (@${loaded.profile.username})`, description: `${name}'s typing stats on BookType.` }
}

/** Consecutive days (ending today or yesterday) with typing */
function streak(days: string[]): number {
  if (days.length === 0) return 0
  const set = new Set(days)
  const d = new Date()
  const iso = (x: Date) => x.toISOString().slice(0, 10)
  if (!set.has(iso(d))) d.setUTCDate(d.getUTCDate() - 1)
  let n = 0
  while (set.has(iso(d))) {
    n++
    d.setUTCDate(d.getUTCDate() - 1)
  }
  return n
}

export default async function ProfilePage({ params }: Props) {
  const { username } = await params
  const loaded = await loadProfile(decodeURIComponent(username))
  if (!loaded) notFound()
  const { profile, supabase, user } = loaded

  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString()
  const [allTime, week, books, activity, activeDays, friendsCount, friendship] = await Promise.all([
    supabase.rpc('get_user_stats', { p_user_id: profile.id }).single(),
    supabase.rpc('get_user_stats', { p_user_id: profile.id, p_since: weekAgo }).single(),
    supabase.rpc('get_user_books', { p_user_id: profile.id }),
    supabase.rpc('get_user_activity', { p_user_id: profile.id, p_days: 30, p_tz: 'UTC' }),
    supabase.rpc('get_user_active_days', { p_user_id: profile.id, p_tz: 'UTC' }),
    supabase
      .from('friends')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'accepted')
      .or(`user_id.eq.${profile.id},friend_id.eq.${profile.id}`),
    user && user.id !== profile.id
      ? supabase
          .from('friends')
          .select('id, user_id, friend_id, status, created_at')
          .or(`and(user_id.eq.${user.id},friend_id.eq.${profile.id}),and(user_id.eq.${profile.id},friend_id.eq.${user.id})`)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  return (
    <ProfileClient
      profile={profile}
      stats={(allTime.data ?? null) as UserStats | null}
      weekStats={(week.data ?? null) as UserStats | null}
      books={(books.data ?? []) as UserBook[]}
      activity={(activity.data ?? []) as ActivityDay[]}
      streak={streak(((activeDays.data ?? []) as { day: string }[]).map((d) => d.day))}
      friendsCount={friendsCount.count ?? 0}
      friendship={(friendship.data ?? null) as FriendRow | null}
      viewerId={user?.id ?? null}
    />
  )
}
