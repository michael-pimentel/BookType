import type { Metadata } from 'next'
import { unstable_cache } from 'next/cache'
import { cookies } from 'next/headers'
import { GUEST_COOKIE, parseGuestPositions } from '@/lib/guestProgress'
import { createAnonSupabase, getServerUser } from '@/lib/supabase-server'
import type { BookSummary, ProgressRow } from '@/types'
import { BOOK_COLUMNS, PAGE_SIZE } from '@/lib/books'
import { loadReaderSnapshot } from '@/lib/progressionServer'
import type { ReaderSnapshot } from '@/lib/progression'
import LibraryClient, { type ContinueItem, type Shelf } from './LibraryClient'

export const metadata: Metadata = { title: 'Library' }

const SHELF_SIZE = 18
const GENRE_SHELVES: { genre: string; title: string; subtitle: string }[] = [
  { genre: 'mystery', title: 'Mysteries & detectives', subtitle: 'Holmes, Poirot’s ancestors and other puzzles' },
  { genre: 'adventure', title: 'Adventure', subtitle: 'Shipwrecks, treasure and far-off places' },
  { genre: 'horror', title: 'Gothic & horror', subtitle: 'Ghosts, vampires and things in the dark' },
  { genre: 'scifi', title: 'Science fiction', subtitle: 'Where the genre began' },
  { genre: 'romance', title: 'Romance', subtitle: 'Courtships, scandals and happy endings' },
  { genre: 'children', title: 'Children’s classics', subtitle: 'Short, fun and easy to type' },
]

// Public catalogue: the same for everyone, cached briefly.
const getCatalogue = unstable_cache(
  async () => {
    const db = createAnonSupabase()
    const books = () => db.from('books').select(BOOK_COLUMNS).eq('is_public', true)
    const [first, popular, quick, ...genres] = await Promise.all([
      db
        .from('books')
        .select(BOOK_COLUMNS, { count: 'exact' })
        .eq('is_public', true)
        .order('downloads', { ascending: false })
        .order('title')
        .range(0, PAGE_SIZE - 1),
      books().order('downloads', { ascending: false }).limit(SHELF_SIZE),
      books().lt('char_count', 100_000).order('downloads', { ascending: false }).limit(SHELF_SIZE),
      ...GENRE_SHELVES.map((g) => books().contains('genres', [g.genre]).order('downloads', { ascending: false }).limit(SHELF_SIZE)),
    ])
    const shelves: Shelf[] = [
      { id: 'popular', title: 'Most loved classics', subtitle: 'The books readers download most', books: (popular.data ?? []) as BookSummary[], sort: 'popular' as const },
      { id: 'quick', title: 'Quick reads', subtitle: 'Under 20,000 words: finish one in a few sittings', books: (quick.data ?? []) as BookSummary[], length: 'short' as const },
      ...GENRE_SHELVES.map((g, i) => ({
        id: g.genre,
        title: g.title,
        subtitle: g.subtitle,
        books: (genres[i].data ?? []) as BookSummary[],
        genre: g.genre,
      })),
    ].filter((s) => s.books.length >= 4)
    return {
      books: (first.data ?? []) as BookSummary[],
      count: first.count ?? 0,
      shelves,
      error: first.error?.message ?? null,
    }
  },
  ['library-catalogue-v3'],
  { revalidate: 120, tags: ['books'] }
)

export default async function LibraryPage() {
  const [{ supabase, user }, catalogue] = await Promise.all([getServerUser(), getCatalogue()])

  let progress: (ProgressRow & { book: BookSummary | null })[] = []
  let myBooks: BookSummary[] = []
  let reader: ReaderSnapshot | null = null
  // Books started as a guest on this device (newest last)
  const guest = parseGuestPositions((await cookies()).get(GUEST_COOKIE)?.value)
  const guestIds = Object.keys(guest).filter((id) => guest[id] > 0)

  if (user) {
    const loadProgress = async () => {
      const q = (cols: string) =>
        supabase.from('progress').select(cols).eq('user_id', user.id).order('updated_at', { ascending: false }).limit(200)
      // `hidden` comes with migration 007; without it, load the rest
      const withHidden = await q(`book_id, position, completed, times_completed, updated_at, hidden, book:books(${BOOK_COLUMNS})`)
      return withHidden.error ? q(`book_id, position, completed, times_completed, updated_at, book:books(${BOOK_COLUMNS})`) : withHidden
    }
    const [p, mine, snapshot] = await Promise.all([
      loadProgress(),
      supabase.from('books').select(BOOK_COLUMNS).eq('created_by', user.id).eq('is_public', false).order('created_at', { ascending: false }),
      loadReaderSnapshot(supabase, user.id),
    ])
    reader = snapshot
    progress = (p.data ?? []) as unknown as typeof progress
    myBooks = (mine.data ?? []) as BookSummary[]

    // Just signed up? Move the places they reached as a guest into the account.
    const started = new Set(progress.map((r) => r.book_id))
    const toMove = guestIds.filter((id) => !started.has(id))
    if (toMove.length) {
      await Promise.all(toMove.map((id) => supabase.rpc('set_book_position', { p_book_id: id, p_position: guest[id] })))
      progress = ((await loadProgress()).data ?? []) as unknown as typeof progress
    }
  } else if (guestIds.length) {
    const { data } = await supabase.from('books').select(BOOK_COLUMNS).eq('is_public', true).in('id', guestIds)
    const byId = new Map(((data ?? []) as BookSummary[]).map((b) => [b.id, b]))
    progress = guestIds
      .reverse()
      .filter((id) => byId.has(id))
      .map((id) => {
        const book = byId.get(id)!
        const position = Math.min(guest[id], book.char_count)
        return {
          book_id: id,
          position,
          completed: position >= book.char_count,
          times_completed: position >= book.char_count ? 1 : 0,
          updated_at: '',
          book,
        } as ProgressRow & { book: BookSummary }
      })
  }

  const continueItems: ContinueItem[] = progress
    .filter((p) => p.book)
    .map((p) => ({
      ...p.book!,
      progress: { position: p.position, completed: p.completed, times_completed: p.times_completed },
      updated_at: p.updated_at,
      hidden: !!(p as { hidden?: boolean }).hidden,
    }))

  return (
    <LibraryClient
      signedIn={!!user}
      initialBooks={catalogue.books}
      totalCount={catalogue.count}
      shelves={catalogue.shelves}
      continueItems={continueItems}
      myBooks={myBooks}
      reader={reader}
    />
  )
}
