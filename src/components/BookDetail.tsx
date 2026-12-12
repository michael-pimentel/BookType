'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { BookCover, bookPages, readingTime, type BookCardData } from '@/components/BookCard'
import { supabase } from '@/lib/supabase'
import { GENRE_LABELS } from '@/lib/genres'
import { formatNumber } from '@/lib/text'
import { X } from 'lucide-react'

/**
 * Book preview: cover, blurb and length, so you can decide before you start
 * typing. The blurb is fetched when the popup opens.
 */
export function BookDetail({ book, onClose }: { book: BookCardData; onClose: () => void }) {
  const [description, setDescription] = useState<string | null | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    supabase
      .from('books')
      .select('description')
      .eq('id', book.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setDescription((data as { description?: string | null } | null)?.description ?? null)
      })
    return () => {
      cancelled = true
    }
  }, [book.id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  const p = book.progress
  const pct = p ? Math.min(100, (p.position / Math.max(1, book.char_count)) * 100) : 0
  const inProgress = !!p && p.position > 0 && p.position < book.char_count
  const words = Math.round(book.char_count / 5)
  const chapters = book.chapter_count ?? 0
  const genres = (book.genres ?? []).filter((g) => GENRE_LABELS[g]).slice(0, 3)
  const facts = [
    `${formatNumber(bookPages(book.char_count))} pages · ${formatNumber(words)} words`,
    `about ${readingTime(words)} to type`,
    chapters >= 2 ? `${chapters} chapters of ~${readingTime(words / chapters)}` : null,
  ].filter(Boolean)

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-detail-title"
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[92vh] w-full max-w-2xl animate-fade-in overflow-y-auto rounded-t-xl border bg-card shadow-xl sm:rounded-xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col gap-6 p-6 sm:flex-row sm:p-8">
          <div className="mx-auto w-36 shrink-0 sm:mx-0 sm:w-44">
            <BookCover title={book.title} author={book.author} coverUrl={book.cover_url} eager />
          </div>

          <div className="min-w-0 flex-1">
            <h2 id="book-detail-title" className="pr-8 font-book text-2xl font-semibold leading-tight text-foreground sm:text-3xl">
              {book.title}
            </h2>
            <p className="mt-1 text-muted-foreground">{book.author}</p>

            <p className="mt-4 text-sm text-muted-foreground">{facts.join(' · ')}</p>
            {genres.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {genres.map((g) => (
                  <span key={g} className="rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground">
                    {GENRE_LABELS[g]}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-5 min-h-[4rem] border-t pt-5 text-[15px] leading-relaxed text-foreground/85">
              {description === undefined ? (
                <div className="space-y-2" aria-label="Loading description">
                  <div className="h-3 w-full animate-pulse rounded bg-muted" />
                  <div className="h-3 w-11/12 animate-pulse rounded bg-muted" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
                </div>
              ) : description ? (
                <p>{description}</p>
              ) : (
                <p className="text-muted-foreground">No description yet.</p>
              )}
            </div>

            {inProgress && (
              <div className="mt-5">
                <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                  <span>Your progress</span>
                  <span>{pct < 10 ? pct.toFixed(1) : Math.round(pct)}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(pct, 2)}%` }} />
                </div>
              </div>
            )}

            <div className="mt-6 flex gap-2">
              <Button asChild>
                <Link href={`/type/${book.id}`} autoFocus>
                  {inProgress ? 'Continue typing' : p?.completed ? 'Type it again' : 'Start typing'}
                </Link>
              </Button>
              <Button variant="ghost" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
