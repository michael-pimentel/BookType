import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getServerUser } from '@/lib/supabase-server'
import TypingClient from './TypingClient'
import { UUID_RE } from '@/lib/api'
import type { Chapter } from '@/lib/chapters'

interface Props {
  params: Promise<{ bookId: string }>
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

export default async function TypingPage({ params }: Props) {
  const { bookId } = await params
  const loaded = await loadBook(bookId)
  if (!loaded) notFound()
  const { book, user, supabase } = loaded

  const { data: progress } = user
    ? await supabase
        .from('progress')
        .select('position, completed, times_completed')
        .eq('user_id', user.id)
        .eq('book_id', bookId)
        .maybeSingle()
    : { data: null }

  const position = Math.min(progress?.position ?? 0, book.char_count)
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
      chapters={Array.isArray(book.chapters) ? (book.chapters as Chapter[]) : []}
      key={`${bookId}:${position}`}
      book={{ id: book.id, title: book.title, author: book.author, charCount: book.char_count }}
      initialText={chunk}
      offset={offset}
      position={position}
      completedBefore={progress?.completed ?? false}
      timesCompleted={progress?.times_completed ?? 0}
      isGuest={!user}
    />
  )
}
