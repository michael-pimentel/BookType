'use client'

import { useState } from 'react'
import { formatNumber, PAGE_CHARS } from '@/lib/text'
import { GENRE_LABELS } from '@/lib/genres'
import { cn } from '@/lib/utils'
import { BookDetail } from '@/components/BookDetail'
import { BookMenu } from '@/components/BookMenu'
import { Check, Lock } from 'lucide-react'

export interface BookCardData {
  id: string
  title: string
  author: string
  char_count: number
  is_public?: boolean
  genres?: string[]
  chapter_count?: number
  cover_url?: string | null
  progress?: { position: number; completed: boolean; times_completed: number } | null
}

/** Relaxed pace used for time estimates */
const WPM = 40

export function readingTime(words: number): string {
  const min = words / WPM
  if (min < 60) return `${Math.max(1, Math.round(min / 5) * 5 || 1)} min`
  const h = min / 60
  return `${h < 10 ? h.toFixed(1).replace(/\.0$/, '') : Math.round(h)} h`
}

/** Roughly how many typing pages a book has (pages are split per chapter) */
export function bookPages(charCount: number): number {
  return Math.max(1, Math.round(charCount / PAGE_CHARS))
}

/** "24 chapters · 180 pages" or "40 pages · ~1.5 h" */
export function lengthLabel(charCount: number, chapters?: number): string {
  const pages = bookPages(charCount)
  const p = `${pages.toLocaleString('en-US')} ${pages === 1 ? 'page' : 'pages'}`
  if (chapters && chapters >= 2) return `${chapters} chapters · ${p}`
  return `${p} · ~${readingTime(charCount / 5)}`
}

// Muted cloth-binding colours for books without cover art, picked by a hash of the title
const CLOTH = ['158 28% 24%', '215 30% 26%', '350 32% 28%', '28 34% 28%', '200 18% 26%', '40 30% 32%', '265 16% 28%', '10 30% 30%']

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export function BookCover({
  title, author, coverUrl, className, compact, eager,
}: {
  title: string; author: string; coverUrl?: string | null; className?: string; compact?: boolean; eager?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const frame = cn(
    'relative aspect-[2/3] overflow-hidden rounded-[3px] shadow-[0_1px_2px_rgba(0,0,0,0.15),0_6px_14px_-6px_rgba(0,0,0,0.35)]',
    className
  )

  if (coverUrl && !failed) {
    return (
      <div className={cn(frame, 'bg-muted')}>
        {/* eslint-disable-next-line @next/next/no-img-element -- covers come from our storage bucket */}
        <img
          src={coverUrl}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    )
  }

  const cloth = CLOTH[hash(title + author) % CLOTH.length]
  const short = title.length > 60 ? `${title.slice(0, 57)}…` : title
  return (
    <div className={cn(frame, 'flex flex-col text-[hsl(40_30%_90%)]')} style={{ backgroundColor: `hsl(${cloth})` }} aria-hidden="true">
      <div className="absolute inset-[7%] border border-[hsl(40_30%_90%/0.3)]" />
      <div className={cn('relative flex flex-1 flex-col items-center px-[14%] text-center', compact ? 'pt-[22%]' : 'pt-[24%]')}>
        <p className={cn('font-book font-semibold leading-[1.2]', compact ? 'line-clamp-5 text-[13px]' : 'line-clamp-6 text-[15px] sm:text-base')}>
          {short}
        </p>
        <div className="my-3 h-px w-8 bg-[hsl(40_30%_90%/0.45)]" />
        <p className={cn('line-clamp-2 uppercase tracking-[0.14em] text-[hsl(40_30%_90%/0.75)]', compact ? 'text-[9px]' : 'text-[10px]')}>
          {author}
        </p>
      </div>
    </div>
  )
}

export function BookCard({ book, compact, eager }: { book: BookCardData; compact?: boolean; eager?: boolean }) {
  const [open, setOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const p = book.progress
  const pct = p ? Math.min(100, (p.position / Math.max(1, book.char_count)) * 100) : 0
  const inProgress = !!p && p.position > 0 && p.position < book.char_count
  const genre = book.genres?.[0]

  return (
    <div
      className={cn('group/card relative', compact && 'w-[136px] shrink-0 snap-start sm:w-[150px]')}
      // Right-click opens the book menu
      onContextMenu={(e) => {
        e.preventDefault()
        setMenuOpen(true)
      }}
    >
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${book.title} by ${book.author}`}
        className={cn(
          'group block w-full rounded-md text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background'
        )}
      >
        <div className="relative transition-transform duration-200 ease-out group-hover:-translate-y-1">
          <BookCover title={book.title} author={book.author} coverUrl={book.cover_url} compact={compact} eager={eager} />
          {inProgress && (
            <div className="absolute inset-x-2 bottom-2 h-1.5 overflow-hidden rounded-full bg-black/40">
              <div className="h-full rounded-full bg-white/90" style={{ width: `${Math.max(pct, 4)}%` }} />
            </div>
          )}
          {p?.completed && (
            <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow" title="Finished">
              <Check className="h-3.5 w-3.5" aria-label="Finished" />
            </span>
          )}
          {book.is_public === false && (
            <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/45 text-white" title="Only you can see this">
              <Lock className="h-3 w-3" aria-label="Private" />
            </span>
          )}
        </div>
        <div className="mt-2.5 space-y-0.5 px-0.5">
          <h3 className="line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:text-primary">{book.title}</h3>
          <p className="truncate text-xs text-muted-foreground">{book.author}</p>
          <p className="truncate text-[11px] text-muted-foreground/90">
            {inProgress
              ? `${pct < 10 ? pct.toFixed(1) : Math.round(pct)}% typed`
              : `${formatNumber(Math.round(book.char_count / 5))} words${genre && !compact ? ` · ${GENRE_LABELS[genre] ?? ''}` : ''}`}
          </p>
        </div>
      </button>
      <BookMenu book={book} open={menuOpen} onOpenChange={setMenuOpen} onDetails={() => setOpen(true)} className="absolute left-2 top-2 z-10" />
      {open && <BookDetail book={book} onClose={() => setOpen(false)} />}
    </div>
  )
}

export const GRID = 'grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'

export function BookGridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className={GRID}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i}>
          <div className="aspect-[2/3] animate-pulse rounded-[3px] bg-muted" />
          <div className="mt-2.5 h-3.5 w-4/5 animate-pulse rounded bg-muted" />
          <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  )
}
