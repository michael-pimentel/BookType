import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getServerUser } from '@/lib/supabase-server'
import FriendsClient, { type FriendEntry } from './FriendsClient'

export const metadata: Metadata = { title: 'Friends' }

type MiniProfile = { id: string; username: string; display_name: string | null; avatar_url: string | null }

export default async function FriendsPage() {
  const { supabase, user } = await getServerUser()
  if (!user) redirect('/login?next=/friends')

  const [{ data: rows }, { data: me }] = await Promise.all([
    supabase
      .from('friends')
      .select(
        'id, user_id, friend_id, status, created_at, requester:profiles!friends_user_id_fkey(id, username, display_name, avatar_url), recipient:profiles!friends_friend_id_fkey(id, username, display_name, avatar_url)'
      )
      .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`)
      .order('created_at', { ascending: false }),
    supabase.from('profiles').select('username').eq('id', user.id).single(),
  ])

  const entries: FriendEntry[] = ((rows ?? []) as unknown as {
    id: string; user_id: string; friend_id: string; status: 'pending' | 'accepted'; created_at: string
    requester: MiniProfile | null; recipient: MiniProfile | null
  }[])
    .map((r) => {
      const other = r.user_id === user.id ? r.recipient : r.requester
      if (!other) return null
      return {
        id: r.id,
        status: r.status,
        direction: r.user_id === user.id ? 'outgoing' : 'incoming',
        createdAt: r.created_at,
        profile: other,
      } as FriendEntry
    })
    .filter((e): e is FriendEntry => e !== null)

  return <FriendsClient userId={user.id} username={me?.username ?? ''} entries={entries} />
}
