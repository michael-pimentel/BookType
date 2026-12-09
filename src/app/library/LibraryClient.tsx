'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { BookCard, BookGridSkeleton, type BookCardData } from '@/components/BookCard'
import { AddBookModal } from '@/components/AddBookModal'
import { supabase } from '@/lib/supabase'
import { BOOK_COLUMNS, PAGE_SIZE, likePattern } from '@/lib/books'
import type { BookSummary } from '@/types'
import { BookOpen, Clock, Loader2, Plus, Search, X, Lock } from 'lucide-react'

export interface ContinueItem extends BookSummary {
  progress: { position: number; completed: boolean; times_completed: number }
  updated_at: string
}

type Sort = 'title' | 'short' | 'long' | 'new'

interface Props {
  signedIn: boolean
  initialBooks: BookSummary[]
  totalCount: number
  continueItems: ContinueItem[]
  myBooks: BookSummary[]
}

export default function LibraryClient({ signedIn, initialBooks, totalCount, continueItems, myBooks }: Props) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('title')
  const [books, setBooks] = useState<BookSummary[]>(initialBooks)
  const [count, setCount] = useState(totalCount)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const reqId = useRef(0)
  const firstRun = useRef(true)

  const progressById = useMemo(
    () => new Map(continueItems.map((c) => [c.id, c.progress])),
    [continueItems]
  )

  const inProgress = continueItems.filter((c) => c.progress.position > 0 && c.progress.position < c.char_count)
  const finished = continueItems.filter((c) => c.progress.completed && !(c.progress.position > 0 && c.progress.position < c.char_count))

  const fetchPage = useCallback(
    async (from: number) => {
      let q = supabase.from('books').select(BOOK_COLUMNS, { count: 'exact' }).eq('is_public', true)
      if (query.trim()) q = q.ilike('search_text', likePattern(query))
      q =
        sort === 'short' ? q.order('char_count', { ascending: true })
        : sort === 'long' ? q.order('char_count', { ascending: false })
        : sort === 'new' ? q.order('created_at', { ascending: false })
        : q.order('title')
      const { data, count } = await q.range(from, from + PAGE_SIZE - 1)
      return { data: (data ?? []) as BookSummary[], count: count ?? 0 }
    },
    [query, sort]
  )

  // Re-query on search / sort change (debounced)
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

  const withProgress = (b: BookSummary): BookCardData => ({ ...b, progress: progressById.get(b.id) ?? null })

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-stone-50 to-stone-100">
      <div className="container mx-auto max-w-7xl px-4 py-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-gray-900">Library</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {totalCount.toLocaleString()} public-domain books. Pick one and start typing.
            </p>
          </div>
          {signedIn ? (
            <Button onClick={() => setShowAdd(true)}>
              <Plus className="h-4 w-4" /> Add a book
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link href="/login?mode=signup&next=/library">Sign up to save progress</Link>
            </Button>
          )}
        </div>

        {inProgress.length > 0 && (
          <Section icon={<Clock className="h-5 w-5 text-primary" />} title="Continue typing">
            <Grid>
              {inProgress.slice(0, 8).map((b) => <BookCard key={b.id} book={b} />)}
            </Grid>
          </Section>
        )}

        {myBooks.length > 0 && (
          <Section icon={<Lock className="h-5 w-5 text-muted-foreground" />} title="Your uploads" subtitle="Only you can see these">
            <Grid>
              {myBooks.map((b) => <BookCard key={b.id} book={withProgress(b)} />)}
            </Grid>
          </Section>
        )}

        <Section icon={<BookOpen className="h-5 w-5 text-indigo-500" />} title="Browse">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by title or author…"
                className="h-11 bg-white pl-10 pr-10"
                aria-label="Search books"
              />
              {query && (
                <button
                  onClick={() => setQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="h-11 rounded-md border border-input bg-white px-3 text-sm"
              aria-label="Sort books"
            >
              <option value="title">Title A–Z</option>
              <option value="short">Shortest first</option>
              <option value="long">Longest first</option>
              <option value="new">Recently added</option>
            </select>
          </div>

          {loading ? (
            <BookGridSkeleton />
          ) : books.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Search className="mx-auto mb-3 h-10 w-10 text-stone-300" />
                <p className="text-muted-foreground">
                  {query ? <>No books match &ldquo;{query}&rdquo;.</> : 'The library is empty.'}
                </p>
                {signedIn && (
                  <Button variant="outline" className="mt-4" onClick={() => setShowAdd(true)}>
                    <Plus className="h-4 w-4" /> Find it on Project Gutenberg
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <>
              <Grid>
                {books.map((b) => <BookCard key={b.id} book={withProgress(b)} />)}
              </Grid>
              {books.length < count && (
                <div className="mt-6 text-center">
                  <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                    {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                    Show more ({(count - books.length).toLocaleString()} left)
                  </Button>
                </div>
              )}
            </>
          )}
        </Section>

        {finished.length > 0 && (
          <Section title="Finished" subtitle={`${finished.length} book${finished.length === 1 ? '' : 's'}`}>
            <Grid>
              {finished.map((b) => <BookCard key={b.id} book={b} />)}
            </Grid>
          </Section>
        )}
      </div>

      {signedIn && <AddBookModal isOpen={showAdd} onClose={() => setShowAdd(false)} />}
    </div>
  )
}

function Section({ icon, title, subtitle, children }: { icon?: React.ReactNode; title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="mb-10">
      <div className="mb-4 flex items-baseline gap-2">
        <h2 className="flex items-center gap-2 text-xl font-semibold text-gray-900">{icon}{title}</h2>
        {subtitle && <span className="text-sm text-muted-foreground">{subtitle}</span>}
      </div>
      {children}
    </section>
  )
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{children}</div>
}
