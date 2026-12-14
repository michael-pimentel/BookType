'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DailyGoal, LevelProgress } from '@/components/Progression'
import { xpFrom, type ReaderSnapshot } from '@/lib/progression'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { BookCard, BookGridSkeleton, GRID, type BookCardData } from '@/components/BookCard'
import { AddBookModal } from '@/components/AddBookModal'
import { supabase } from '@/lib/supabase'
import { BOOK_COLUMNS, LENGTHS, PAGE_SIZE, likePattern, type LengthId } from '@/lib/books'
import { GENRES } from '@/lib/genres'
import { cn } from '@/lib/utils'
import type { BookSummary } from '@/types'
import { ChevronRight, Dices, Loader2, Plus, Search, X } from 'lucide-react'

export interface ContinueItem extends BookSummary {
  progress: { position: number; completed: boolean; times_completed: number }
  updated_at: string
  /** Taken off the Continue typing shelf (book menu) */
  hidden?: boolean
}

type Sort = 'popular' | 'title' | 'short' | 'long' | 'new'

export interface Shelf {
  id: string
  title: string
  subtitle?: string
  books: BookSummary[]
  /** What "See all" filters to */
  genre?: string
  length?: LengthId
  sort?: Sort
}

interface Props {
  signedIn: boolean
  initialBooks: BookSummary[]
  totalCount: number
  shelves: Shelf[]
  continueItems: ContinueItem[]
  myBooks: BookSummary[]
  reader: ReaderSnapshot | null
}

const SORTS: { id: Sort; label: string }[] = [
  { id: 'popular', label: 'Most popular' },
  { id: 'title', label: 'Title A–Z' },
  { id: 'short', label: 'Shortest first' },
  { id: 'long', label: 'Longest first' },
  { id: 'new', label: 'Recently added' },
]

export default function LibraryClient({ signedIn, initialBooks, totalCount, shelves, continueItems, myBooks, reader }: Props) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState<string | null>(null)
  const [length, setLength] = useState<LengthId | null>(null)
  const [sort, setSort] = useState<Sort>('popular')
  const [books, setBooks] = useState<BookSummary[]>(initialBooks)
  const [count, setCount] = useState(totalCount)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [surprising, setSurprising] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const reqId = useRef(0)
  const firstRun = useRef(true)
  const resultsRef = useRef<HTMLDivElement>(null)

  const filtering = !!query.trim() || !!genre || !!length

  const progressById = useMemo(() => new Map(continueItems.map((c) => [c.id, c.progress])), [continueItems])
  const withProgress = (b: BookSummary): BookCardData => ({ ...b, progress: progressById.get(b.id) ?? null })

  const inProgress = continueItems.filter((c) => !c.hidden && c.progress.position > 0 && c.progress.position < c.char_count)
  const finished = continueItems.filter(
    (c) => c.progress.completed && !(c.progress.position > 0 && c.progress.position < c.char_count)
  )

  const buildQuery = useCallback(
    (head = false) => {
      let q = supabase.from('books').select(BOOK_COLUMNS, { count: 'exact', head }).eq('is_public', true)
      if (query.trim()) q = q.ilike('search_text', likePattern(query))
      if (genre) q = q.contains('genres', [genre])
      const len = LENGTHS.find((l) => l.id === length)
      if (len) {
        q = q.gte('char_count', len.min)
        if (len.max !== null) q = q.lt('char_count', len.max)
      }
      return q
    },
    [query, genre, length]
  )

  const fetchPage = useCallback(
    async (from: number) => {
      let q = buildQuery()
      q =
        sort === 'short' ? q.order('char_count', { ascending: true })
        : sort === 'long' ? q.order('char_count', { ascending: false })
        : sort === 'new' ? q.order('created_at', { ascending: false })
        : sort === 'title' ? q.order('title')
        : q.order('downloads', { ascending: false }).order('title')
      const { data, count } = await q.range(from, from + PAGE_SIZE - 1)
      return { data: (data ?? []) as BookSummary[], count: count ?? 0 }
    },
    [buildQuery, sort]
  )

  // Re-query when the search or filters change (debounced while typing)
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false
      return
    }
    const id = ++reqId.current
    setLoading(true)
    const t = setTimeout(async () => {
      const res = await fetchPage(0)
      if (id !== reqId.current) return
      setBooks(res.data)
      setCount(res.count)
      setLoading(false)
    }, query ? 250 : 0)
    return () => clearTimeout(t)
  }, [fetchPage, query])

  const loadMore = async () => {
    setLoadingMore(true)
    const res = await fetchPage(books.length)
    setBooks((b) => [...b, ...res.data.filter((n) => !b.some((o) => o.id === n.id))])
    setCount(res.count)
    setLoadingMore(false)
  }

  const surprise = async () => {
    setSurprising(true)
    try {
      const { count: n } = await buildQuery(true)
      if (!n) return
      const offset = Math.floor(Math.random() * n)
      const { data } = await buildQuery().order('id').range(offset, offset)
      const pick = data?.[0] as BookSummary | undefined
      if (pick) router.push(`/type/${pick.id}`)
    } finally {
      setSurprising(false)
    }
  }

  const seeAll = (s: Shelf) => {
    setQuery('')
    setGenre(s.genre ?? null)
    setLength(s.length ?? null)
    if (s.sort) setSort(s.sort)
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const clearFilters = () => {
    setQuery('')
    setGenre(null)
    setLength(null)
  }

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      {/* Header */}
      <div className="bg-paper border-b border-border/60">
        <div className="container mx-auto max-w-7xl px-4 pb-6 pt-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="font-display font-semibold text-4xl tracking-tight text-foreground">Library</h1>
              <p className="mt-1.5 text-muted-foreground">
                {totalCount.toLocaleString()} public-domain books. Start any chapter, type at your own pace.
              </p>
              {reader && (
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                  <LevelProgress xp={xpFrom(reader.totals)} compact />
                  <DailyGoal words={reader.todayWords} streak={reader.streak} frozen={reader.frozen} />
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => void surprise()} disabled={surprising} className="bg-card">
                {surprising ? <Loader2 className="h-4 w-4 animate-spin" /> : <Dices className="h-4 w-4" />} Surprise me
              </Button>
              {signedIn ? (
                <Button onClick={() => setShowAdd(true)}>
                  <Plus className="h-4 w-4" /> Add a book
                </Button>
              ) : (
                <Button asChild>
                  <Link href="/login?mode=signup&next=/library">Sign up free</Link>
                </Button>
              )}
            </div>
          </div>

          <div className="relative mt-6">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by title or author"
              className="h-12 w-full rounded-xl border border-input bg-card pl-12 pr-11 text-base shadow-sm outline-none transition placeholder:text-muted-foreground focus:border-primary/50 focus:ring-4 focus:ring-primary/10"
              aria-label="Search books"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Filters */}
          <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none" role="group" aria-label="Filter by genre">
            <Chip active={!genre} onClick={() => setGenre(null)}>All genres</Chip>
            {GENRES.map((g) => (
              <Chip key={g.id} active={genre === g.id} onClick={() => setGenre(genre === g.id ? null : g.id)}>
                {g.label}
              </Chip>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by length">
              {LENGTHS.map((l) => (
                <Chip key={l.id} subtle active={length === l.id} onClick={() => setLength(length === l.id ? null : l.id)}>
                  {l.label}
                </Chip>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2">
              {filtering && (
                <button onClick={clearFilters} className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                  Clear filters
                </button>
              )}
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className="h-9 rounded-lg border border-input bg-card px-3 text-sm text-foreground"
                aria-label="Sort books"
              >
                {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto max-w-7xl px-4 py-8">
        {!filtering && (
          <>
            {inProgress.length > 0 && (
              <ShelfRow title="Continue typing" subtitle="Pick up exactly where you left off" books={inProgress} />
            )}
            {myBooks.length > 0 && (
              <ShelfRow title="Your uploads" subtitle="Only you can see these" books={myBooks.map(withProgress)} />
            )}
            {shelves.map((s) => (
              <ShelfRow key={s.id} title={s.title} subtitle={s.subtitle} books={s.books.map(withProgress)} onSeeAll={() => seeAll(s)} />
            ))}
          </>
        )}

        <section ref={resultsRef} className="scroll-mt-20">
          <div className="mb-5 flex items-baseline justify-between gap-2">
            <h2 className="font-display font-semibold text-2xl text-foreground">
              {filtering ? 'Results' : 'All books'}
            </h2>
            <span className="text-sm text-muted-foreground">
              {loading ? 'Searching…' : `${count.toLocaleString()} book${count === 1 ? '' : 's'}`}
            </span>
          </div>

          {loading ? (
            <BookGridSkeleton />
          ) : books.length === 0 ? (
            <div className="rounded-2xl border border-dashed bg-card/50 px-6 py-14 text-center">
              <Search className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
              <p className="text-muted-foreground">
                {query ? <>No books match &ldquo;{query}&rdquo;{genre || length ? ' with these filters' : ''}.</> : 'No books match these filters.'}
              </p>
              <div className="mt-4 flex justify-center gap-2">
                {filtering && <Button variant="outline" onClick={clearFilters}>Clear filters</Button>}
                {signedIn && (
                  <Button onClick={() => setShowAdd(true)}>
                    <Plus className="h-4 w-4" /> Find it on Project Gutenberg
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className={GRID}>
                {books.map((b) => <BookCard key={b.id} book={withProgress(b)} />)}
              </div>
              {books.length < count && (
                <div className="mt-10 text-center">
                  <Button variant="outline" onClick={loadMore} disabled={loadingMore} className="bg-card">
                    {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                    Show more ({(count - books.length).toLocaleString()} left)
                  </Button>
                </div>
              )}
            </>
          )}
        </section>

        {!filtering && finished.length > 0 && (
          <div className="mt-14">
            <ShelfRow title="Finished" subtitle={`${finished.length} book${finished.length === 1 ? '' : 's'}. Nice work.`} books={finished} />
          </div>
        )}
      </div>

      {signedIn && <AddBookModal isOpen={showAdd} onClose={() => setShowAdd(false)} />}
    </div>
  )
}

function Chip({ active, subtle, onClick, children }: { active: boolean; subtle?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : subtle
            ? 'border-transparent bg-transparent text-muted-foreground hover:bg-secondary hover:text-foreground'
            : 'border-border bg-card text-foreground/80 hover:border-foreground/20 hover:text-foreground'
      )}
    >
      {children}
    </button>
  )
}

function ShelfRow({
  title, subtitle, books, onSeeAll,
}: {
  title: string; subtitle?: string; books: BookCardData[]; onSeeAll?: () => void
}) {
  if (books.length === 0) return null
  return (
    <section className="mb-12">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display font-semibold text-xl text-foreground sm:text-2xl">{title}</h2>
          {subtitle && <p className="mt-0.5 truncate text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {onSeeAll && (
          <button onClick={onSeeAll} className="flex shrink-0 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
            See all <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="relative">
        <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-3 pt-1 scrollbar-none sm:gap-5">
          {books.map((b) => <BookCard key={b.id} book={b} compact />)}
        </div>
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-16 bg-gradient-to-l from-background to-transparent sm:block" />
      </div>
    </section>
  )
}
