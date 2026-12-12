'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { newRoomCode } from '@/lib/liveRace'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { UserAvatar } from '@/components/UserAvatar'
import { InviteLink } from '@/components/InviteLink'
import { supabase } from '@/lib/supabase'
import { useToast } from '@/hooks/use-toast'
import { Check, Flag, Loader2, Search, UserMinus, UserPlus, X } from 'lucide-react'

export interface FriendEntry {
  id: string
  status: 'pending' | 'accepted'
  direction: 'incoming' | 'outgoing'
  createdAt: string
  profile: { id: string; username: string; display_name: string | null; avatar_url: string | null }
}

type SearchHit = FriendEntry['profile']

export default function FriendsClient({ userId, username, entries }: { userId: string; username: string; entries: FriendEntry[] }) {
  const router = useRouter()
  const { toast } = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [searching, setSearching] = useState(false)
  const reqId = useRef(0)

  const friends = entries.filter((e) => e.status === 'accepted')
  const incoming = entries.filter((e) => e.status === 'pending' && e.direction === 'incoming')
  const outgoing = entries.filter((e) => e.status === 'pending' && e.direction === 'outgoing')
  const relatedIds = new Set(entries.map((e) => e.profile.id))

  useEffect(() => {
    const q = query.trim().replace(/[^A-Za-z0-9_ ]/g, '')
    if (q.length < 2) {
      setHits([])
      return
    }
    const id = ++reqId.current
    setSearching(true)
    const t = setTimeout(async () => {
      const pattern = `%${q}%`
      const { data } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .or(`username.ilike."${pattern}",display_name.ilike."${pattern}"`)
        .neq('id', userId)
        .limit(10)
      if (id !== reqId.current) return
      setHits((data ?? []) as SearchHit[])
      setSearching(false)
    }, 250)
    return () => clearTimeout(t)
  }, [query, userId])

  const act = async (key: string, fn: () => PromiseLike<{ error: { message: string } | null }>, success?: string) => {
    setBusy(key)
    const { error } = await fn()
    setBusy(null)
    if (error) {
      toast({ title: 'Something went wrong', description: error.message, variant: 'destructive' })
      return
    }
    if (success) toast({ title: success })
    router.refresh()
  }

  const sendRequest = (p: SearchHit) =>
    act(p.id, () => supabase.from('friends').insert({ user_id: userId, friend_id: p.id }), `Friend request sent to ${p.display_name || p.username}`)
  const accept = (e: FriendEntry) =>
    act(e.id, () => supabase.from('friends').update({ status: 'accepted' }).eq('id', e.id), `You and ${e.profile.display_name || e.profile.username} are now friends`)
  const remove = (e: FriendEntry) => act(e.id, () => supabase.from('friends').delete().eq('id', e.id))

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="container mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="font-display font-semibold text-3xl tracking-tight text-foreground sm:text-4xl">Friends</h1>
          <Button onClick={() => router.push(`/race/live/${newRoomCode()}`)}>
            <Flag className="h-4 w-4" /> Race your friends
          </Button>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Invite friends</CardTitle>
            <CardDescription>Send this link. Anyone who signs up with it becomes your friend automatically.</CardDescription>
          </CardHeader>
          <CardContent>{username && <InviteLink username={username} />}</CardContent>
        </Card>

        {incoming.length > 0 && (
          <Card className="border-primary/30">
            <CardHeader className="pb-2"><CardTitle className="text-base">Friend requests ({incoming.length})</CardTitle></CardHeader>
            <CardContent className="divide-y">
              {incoming.map((e) => (
                <PersonRow key={e.id} p={e.profile}>
                  <Button size="sm" onClick={() => accept(e)} disabled={busy === e.id}>
                    {busy === e.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Accept
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(e)} disabled={busy === e.id} aria-label="Decline">
                    <X className="h-4 w-4" />
                  </Button>
                </PersonRow>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Find people</CardTitle></CardHeader>
          <CardContent>
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by username or name" className="pl-10" />
              {searching && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
            </div>
            <div className="divide-y">
              {hits.map((p) => (
                <PersonRow key={p.id} p={p}>
                  {relatedIds.has(p.id) ? (
                    <span className="text-xs text-muted-foreground">
                      {friends.some((f) => f.profile.id === p.id) ? 'Friends' : 'Pending'}
                    </span>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => sendRequest(p)} disabled={busy === p.id}>
                      {busy === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />} Add
                    </Button>
                  )}
                </PersonRow>
              ))}
              {query.trim().length >= 2 && !searching && hits.length === 0 && (
                <p className="py-4 text-center text-sm text-muted-foreground">Nobody found. Send them your invite link instead.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Your friends ({friends.length})</CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            {friends.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No friends yet. Share your invite link above.</p>
            ) : (
              friends.map((e) => (
                <PersonRow key={e.id} p={e.profile}>
                  <Button size="sm" variant="ghost" onClick={() => remove(e)} disabled={busy === e.id} title="Remove friend">
                    {busy === e.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserMinus className="h-4 w-4" />}
                  </Button>
                </PersonRow>
              ))
            )}
            {friends.length > 0 && (
              <div className="pt-3 text-center">
                <Button asChild variant="link"><Link href="/leaderboard">Compare on the leaderboard →</Link></Button>
              </div>
            )}
          </CardContent>
        </Card>

        {outgoing.length > 0 && (
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Sent requests</CardTitle></CardHeader>
            <CardContent className="divide-y">
              {outgoing.map((e) => (
                <PersonRow key={e.id} p={e.profile}>
                  <Button size="sm" variant="ghost" onClick={() => remove(e)} disabled={busy === e.id}>Cancel</Button>
                </PersonRow>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}

function PersonRow({ p, children }: { p: SearchHit; children: React.ReactNode }) {
  const name = p.display_name || p.username
  return (
    <div className="flex items-center gap-3 py-3">
      <UserAvatar name={name} url={p.avatar_url} />
      <Link href={`/profile/${p.username}`} className="min-w-0 flex-1 hover:underline">
        <p className="truncate font-medium text-foreground">{name}</p>
        <p className="truncate text-xs text-muted-foreground">@{p.username}</p>
      </Link>
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </div>
  )
}
