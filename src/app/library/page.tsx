import type { Metadata } from 'next'
import { unstable_cache } from 'next/cache'
import { createAnonSupabase, getServerUser } from '@/lib/supabase-server'
import type { BookSummary, ProgressRow } from '@/types'
import { BOOK_COLUMNS, PAGE_SIZE } from '@/lib/books'
import LibraryClient, { type ContinueItem } from './LibraryClient'

export const metadata: Metadata = { title: 'Library' }


// Public catalogue: same for everyone, cached briefly.
const getFirstPage = unstable_cache(
  async () => {
    const db = createAnonSupabase()
    const { data, count } = await db
      .from('books')
      .select(BOOK_COLUMNS, { count: 'exact' })
      .eq('is_public', true)
      .order('title')
      .range(0, PAGE_SIZE - 1)
    return { books: (data ?? []) as BookSummary[], count: count ?? 0 }
  },
  ['library-first-page'],
  { revalidate: 120, tags: ['books'] }
)

export default async function LibraryPage() {
  const [{ supabase, user }, catalogue] = await Promise.all([getServerUser(), getFirstPage()])

  let progress: (ProgressRow & { book: BookSummary | null })[] = []
  let myBooks: BookSummary[] = []

  if (user) {
    const [p, mine] = await Promise.all([
      supabase
        .from('progress')
        .select(`book_id, position, completed, times_completed, updated_at, book:books(${BOOK_COLUMNS})`)
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(200),
      supabase.from('books').select(BOOK_COLUMNS).eq('created_by', user.id).eq('is_public', false).order('created_at', { ascending: false }),
    ])
    progress = (p.data ?? []) as unknown as typeof progress
    myBooks = (mine.data ?? []) as BookSummary[]
  }

  const continueItems: ContinueItem[] = progress
    .filter((p) => p.book)
    .map((p) => ({
      ...p.book!,
      progress: { position: p.position, completed: p.completed, times_completed: p.times_completed },
      updated_at: p.updated_at,
    }))

  return (
    <LibraryClient
      signedIn={!!user}
      initialBooks={catalogue.books}
      totalCount={catalogue.count}
      continueItems={continueItems}
      myBooks={myBooks}
    />
  )
}
