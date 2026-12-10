import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { UserAvatar } from '@/components/UserAvatar'
import { getServerUser } from '@/lib/supabase-server'
import { InviteCookie } from './InviteCookie'

interface Props {
  params: Promise<{ username: string }>
}

async function getInviter(username: string) {
  if (!/^[A-Za-z0-9_]{3,30}$/.test(username)) return null
  const { supabase, user } = await getServerUser()
  const { data } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url')
    .ilike('username', username.replace(/_/g, '\\_'))
    .maybeSingle()
  return data ? { inviter: data, user, supabase } : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params
  const res = await getInviter(username)
  const name = res?.inviter.display_name || res?.inviter.username || 'A friend'
  return {
    title: `${name} invited you to BookType`,
    description: `Join ${name} on BookType: type classic books, track your WPM and race on the leaderboard.`,
  }
}

export default async function InvitePage({ params }: Props) {
  const { username } = await params
  const res = await getInviter(username)
  if (!res) notFound()
  const { inviter, user, supabase } = res
  const name = inviter.display_name || inviter.username

  if (user) {
    if (user.id !== inviter.id) {
      await supabase.rpc('accept_invite', { p_inviter_username: inviter.username })
    }
    redirect(`/profile/${inviter.username}`)
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-gradient-to-br from-primary/10 via-background to-primary/5 px-4">
      <InviteCookie username={inviter.username} />
      <Card className="w-full max-w-md text-center shadow-lg">
        <CardContent className="space-y-5 p-8">
          <UserAvatar name={name} url={inviter.avatar_url} className="mx-auto h-20 w-20 text-xl" />
          <div>
            <h1 className="text-2xl font-bold text-foreground">{name} invited you to BookType</h1>
            <p className="mt-2 text-muted-foreground">
              Type your way through classic books, watch your speed climb, and see how you stack up against {name}.
            </p>
          </div>
          <div className="space-y-2">
            <Button asChild size="lg" className="w-full">
              <Link href="/login?mode=signup&next=/library">Join {name}</Link>
            </Button>
            <Button asChild variant="ghost" className="w-full">
              <Link href="/login?next=/library">I already have an account</Link>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">You&apos;ll be friends automatically once you sign up.</p>
        </CardContent>
      </Card>
    </div>
  )
}
