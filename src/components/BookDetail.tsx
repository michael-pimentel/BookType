'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { BookCover, bookPages, readingTime, type BookCardData } from '@/components/BookCard'
import { supabase } from '@/lib/supabase'
import { GENRE_LABELS } from '@/lib/genres'
import { formatNumber, PAGE_CHARS } from '@/lib/text'
import { cn } from '@/lib/utils'
import { Check, X } from 'lucide-react'
import type { Chapter } from '@/lib/chapters'
import { chapterDone, parseChapterMarks, type ChapterMarks } from '@/lib/chapterMarks'

/**
 * Book preview: cover, blurb and length, so you can decide before you start
 * typing. The blurb is fetched when the popup opens.
 */
export function BookDetail({ book, onClose }: { book: BookCardData; onClose: () => void }) {
  const [description, setDescription] = useState<string | null | undefined>(undefined)
  const [chapterList, setChapterList] = useState<Chapter[] | null>(null)
  const [marks, setMarks] = useState<ChapterMarks>({})

  // Your place in each chapter (signed in; nothing if not)
  useEffect(() => {
    if (!book.progress) return
    let cancelled = false
    supabase
      .from('progress')
      .select('chapter_marks')
      .eq('book_id', book.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!cancelled && !error) setMarks(parseChapterMarks((data as { chapter_marks?: unknown } | null)?.chapter_marks))
      })
    return () => {
      cancelled = true
    }
  }, [book.id, book.progress])

  useEffect(() => {
    let cancelled = false
    supabase
      .from('books')
      .select('description, chapters')
      .eq('id', book.id)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return
        const row = data as { description?: string | null; chapters?: unknown } | null
        setDescription(row?.description ?? null)
        setChapterList(Array.isArray(row?.chapters) ? (row!.chapters as Chapter[]) : [])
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
            <h2 id="book-detail-title" className="pr-8 font-display text-2xl font-semibold leading-tight text-foreground sm:text-3xl">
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

            {chapterList && chapterList.length >= 2 && (
              <Contents bookId={book.id} chapters={chapterList} total={book.char_count} position={p?.position ?? null} marks={marks} />
            )}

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

/**
 * The book's contents, like the page at the front of a printed book: each
 * chapter with its length in pages and where you are. Pick one to start
 * typing there, so you can finish a sitting at the end of a chapter.
 */
function Contents({ bookId, chapters, total, position, marks }: { bookId: string; chapters: Chapter[]; total: number; position: number | null; marks: ChapterMarks }) {
  let current = -1
  if (position !== null) chapters.forEach((c, i) => { if (c.p <= position) current = i })
  return (
    <section className="mt-6 border-t pt-5" aria-labelledby="contents-title">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="contents-title" className="font-display text-lg font-semibold">Contents</h3>
        <span className="text-xs text-muted-foreground">Pick one to carry on where you left off</span>
      </div>
      <ol className="mt-3 max-h-72 overflow-y-auto pr-1">
        {chapters.map((c, i) => {
          const end = i + 1 < chapters.length ? chapters[i + 1].p : total
          const pages = Math.max(1, Math.round((end - c.p) / PAGE_CHARS))
          const typed = chapterDone(marks, c.p, end)
          // Done if typed to its end; with no marks yet, if your place is past it
          const done = typed >= 0.995 || (Object.keys(marks).length === 0 && position !== null && position >= end)
          const here = i === current && !done
          const title = c.t.length > 70 ? `${c.t.slice(0, 70)}…` : c.t
          return (
            <li key={c.p}>
              <Link
                // Your current chapter continues where you are, not at its start
                href={here ? `/type/${bookId}` : `/type/${bookId}?chapter=${i}`}
                className={cn(
                  'group flex items-baseline gap-2 rounded-md px-2 py-2 text-sm transition-colors hover:bg-secondary',
                  here && 'bg-secondary/70'
                )}
              >
                <span className={cn('min-w-0 truncate', done ? 'text-muted-foreground' : 'text-foreground')}>{title}</span>
                <span aria-hidden="true" className="mx-1 min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-muted-foreground/40" />
                {done ? (
                  <span className="flex shrink-0 items-center gap-1 text-xs text-success"><Check className="h-3.5 w-3.5" /> Done</span>
                ) : here ? (
                  <span className="shrink-0 rounded-full bg-gilt px-2 py-0.5 text-xs font-medium text-gilt-foreground">You’re here</span>
                ) : typed > 0 ? (
                  <span className="shrink-0 text-xs tabular-nums text-gilt-ink">{Math.round(typed * 100)}% typed</span>
                ) : (
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{pages} {pages === 1 ? 'page' : 'pages'}</span>
                )}
              </Link>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
