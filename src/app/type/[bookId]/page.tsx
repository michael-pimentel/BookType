import { getServerUser } from '@/lib/supabase-server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import TypingClient from './TypingClient'

interface Props {
  params: Promise<{ bookId: string }>
}

export default async function TypingPage({ params }: Props) {
  const { bookId } = await params
  const { supabase, user } = await getServerUser()

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle>Sign In Required</CardTitle>
            <CardDescription>Please sign in to start typing</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/"><Button className="w-full">Go to Home</Button></Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Fetch book + user progress in parallel, server-side
  const [{ data: book, error }, { data: progressData }] = await Promise.all([
    supabase.from('books').select('*').eq('id', bookId).single(),
    supabase.from('progress').select('*').eq('book_id', bookId).eq('user_id', user.id).maybeSingle(),
  ])

  if (error || !book) notFound()

  return (
    <TypingClient
      book={book}
      initialProgress={progressData}
      userId={user.id}
    />
  )
}
