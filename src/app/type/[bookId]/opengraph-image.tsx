import { ImageResponse } from 'next/og'
import { createAnonSupabase } from '@/lib/supabase-server'
import { UUID_RE } from '@/lib/api'
import { withDisplayFont, OG, OG_SIZE, OgFrame } from '@/lib/ogImage'

export const alt = 'Type this book on BookType'
export const size = OG_SIZE
export const contentType = 'image/png'

/** A book's share card: its cover, title and how long it is */
export default async function Image({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = await params
  const { data: book } = UUID_RE.test(bookId)
    ? await createAnonSupabase().from('books').select('title, author, cover_url, char_count, chapter_count').eq('id', bookId).eq('is_public', true).maybeSingle()
    : { data: null }
  if (!book) return new ImageResponse(<OgFrame footer="Type your way through great books">{null}</OgFrame>, size)
  const title = book.title.length > 60 ? `${book.title.slice(0, 58)}…` : book.title
  const pages = Math.max(1, Math.round(book.char_count / 1300))
  const facts = [`${pages.toLocaleString('en-US')} pages`, book.chapter_count >= 2 ? `${book.chapter_count} chapters` : null].filter(Boolean).join(' · ')
  return new ImageResponse(
    (
      <OgFrame footer="Type it one page at a time. Free, no account needed.">
        <div style={{ display: 'flex', alignItems: 'center', gap: 48 }}>
          {book.cover_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={book.cover_url} width={220} height={320} style={{ objectFit: 'cover', borderRadius: 8, boxShadow: '0 20px 40px rgba(60,40,20,0.3)' }} alt="" />
          ) : null}
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
            <div style={{ display: 'flex', fontSize: 26, letterSpacing: 4, textTransform: 'uppercase', color: OG.walnut, fontFamily: 'sans-serif' }}>Type the book</div>
            <div style={{ display: 'flex', fontSize: title.length > 30 ? 56 : 72, lineHeight: 1.1, marginTop: 12 }}>{title}</div>
            <div style={{ display: 'flex', fontSize: 32, color: OG.walnut, marginTop: 12, fontFamily: 'sans-serif' }}>{book.author}</div>
            <div style={{ display: 'flex', fontSize: 28, color: OG.oxblood, marginTop: 24, fontFamily: 'sans-serif' }}>{facts}</div>
          </div>
        </div>
      </OgFrame>
    ),
    { ...size, ...(await withDisplayFont(`BookType${title}`)) }
  )
}
