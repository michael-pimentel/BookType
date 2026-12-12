import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getServerUser } from '@/lib/supabase-server'
import TypingClient from './TypingClient'
import { UUID_RE } from '@/lib/api'
import { firstChapter, type Chapter } from '@/lib/chapters'
import { cookies } from 'next/headers'
import { GUEST_COOKIE, parseGuestPositions } from '@/lib/guestProgress'
import { loadReaderSnapshot } from '@/lib/progressionServer'

interface Props {
  params: Promise<{ bookId: string }>
  /** ?chapter=N starts at the Nth chapter (from the book's contents) */
  searchParams: Promise<{ chapter?: string }>
}

const LOOK_BEHIND = 2000
const FIRST_CHUNK = 60000

async function loadBook(bookId: string) {
  if (!UUID_RE.test(bookId)) return null
  const { supabase, user } = await getServerUser()
  const { data: book } = await supabase
    .from('books')
    .select('id, title, author, char_count, is_public, created_by, chapters')
    .eq('id', bookId)
    .maybeSingle()
  return book ? { book, user, supabase } : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { bookId } = await params
  const loaded = await loadBook(bookId)
  if (!loaded) return { title: 'Book not found' }
  return {
    title: `Type ${loaded.book.title}`,
    description: `Type out ${loaded.book.title} by ${loaded.book.author} on BookType.`,
  }
}

export default async function TypingPage({ params, searchParams }: Props) {
  const { bookId } = await params
  const { chapter: chapterParam } = await searchParams
  const loaded = await loadBook(bookId)
  if (!loaded) notFound()
  const { book, user, supabase } = loaded

  const [{ data: progress }, reader] = await Promise.all([
    user
      ? supabase
          .from('progress')
          .select('position, completed, times_completed')
          .eq('user_id', user.id)
          .eq('book_id', bookId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    user ? loadReaderSnapshot(supabase, user.id) : Promise.resolve(null),
  ])

  const chapters = Array.isArray(book.chapters) ? (book.chapters as Chapter[]) : []
  // First visit: pick up where they got to as a guest, else skip the title
  // page and contents and start at Chapter 1. For a signed-in reader the
  // position is only written once they start typing (pendingStart).
  const guestPos = parseGuestPositions((await cookies()).get(GUEST_COOKIE)?.value)[bookId]
  const freshStart = guestPos ?? firstChapter(chapters, book.char_count)?.p ?? 0
  let position: number
  let pendingStart = false
  const picked = chapterParam !== undefined && /^\d{1,4}$/.test(chapterParam) ? chapters[Number(chapterParam)] : undefined
  if (picked && picked.p < book.char_count) {
    // Chosen from the contents: start there. A signed-in reader's place is
    // saved once they type, like a first visit.
    position = picked.p
    pendingStart = !!user && picked.p !== progress?.position
  } else if (progress) position = Math.min(progress.position, book.char_count)
  else if (user) {
    position = freshStart < book.char_count ? freshStart : 0
    pendingStart = position > 0
  } else position = Math.min(freshStart, book.char_count)
  const offset = Math.max(0, position - LOOK_BEHIND)
  const { data: chunk, error } = await supabase.rpc('get_book_chunk', {
    p_book_id: bookId,
    p_from: offset,
    p_length: position - offset + FIRST_CHUNK,
  })
  if (error || typeof chunk !== 'string') {
    throw new Error('Could not load the book text')
  }

  return (
    <TypingClient
      chapters={chapters}
      key={`${bookId}:${position}`}
      book={{ id: book.id, title: book.title, author: book.author, charCount: book.char_count }}
      initialText={chunk}
      offset={offset}
      position={position}
      completedBefore={progress?.completed ?? false}
      timesCompleted={progress?.times_completed ?? 0}
      isGuest={!user}
      pendingStart={pendingStart}
      reader={reader}
    />
  )
}
