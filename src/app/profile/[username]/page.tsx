import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { getServerUser, createServerSupabase } from '@/lib/supabase-server'
import { getProfileByUsername, getProfileWithStats } from '@/lib/db/profiles'
import ProfileClient, { BookWithProgress } from './ProfileClient'

interface Props {
  params: Promise<{ username: string }>
}

export default async function ProfilePage({ params }: Props) {
  const { username } = await params
  const { user } = await getServerUser()

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle>Sign In Required</CardTitle>
            <CardDescription>Please sign in to view profiles</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/"><Button className="w-full">Go to Home</Button></Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  const profile = await getProfileByUsername(username)

  if (!profile) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle>Profile Not Found</CardTitle>
            <CardDescription>No user found with username &quot;{username}&quot;</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/"><Button className="w-full">Go to Home</Button></Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Fetch stats + this profile's books/progress in parallel, server-side
  const supabase = await createServerSupabase()
  const [stats, { data: progressData }] = await Promise.all([
    getProfileWithStats(profile.id),
    supabase.from('progress').select('*, books(id, title, author, content)').eq('user_id', profile.id),
  ])

  const books: BookWithProgress[] = ((progressData || []) as any[])
    .filter((p) => p.books)
    .map((p) => ({
      id: p.books.id,
      title: p.books.title,
      author: p.books.author,
      contentLength: p.books.content?.length || 0,
      charsTyped: p.chars_typed,
      completed: p.completed,
    }))

  return (
    <ProfileClient
      profile={profile}
      leaderboard={stats?.leaderboard ?? null}
      books={books}
      currentUserId={user.id}
    />
  )
}
