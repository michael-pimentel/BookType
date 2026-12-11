import Link from 'next/link'
import { redirect } from 'next/navigation'
import { unstable_cache } from 'next/cache'
import { cookies } from 'next/headers'
import { GUEST_COOKIE, parseGuestPositions } from '@/lib/guestProgress'
import { Button } from '@/components/ui/button'
import { BookCard } from '@/components/BookCard'
import { createAnonSupabase, getServerUser } from '@/lib/supabase-server'
import { BOOK_COLUMNS } from '@/lib/books'
import type { BookSummary } from '@/types'
import { Gauge, Keyboard, Trophy, Users, Target, BookOpen } from 'lucide-react'

// A few short, well-known books to try without an account
const STARTER_TITLES = [
  'A Christmas Carol',
  "Alice's Adventures in Wonderland",
  'The Metamorphosis',
  'Strange Case of Dr Jekyll and Mr Hyde',
]

const getStarterBooks = unstable_cache(
  async () => {
    const db = createAnonSupabase()
    const { data, error } = await db.from('books').select(BOOK_COLUMNS).eq('is_public', true).in('title', STARTER_TITLES)
    if (error) throw error // don't cache an empty list
    let books = (data ?? []) as BookSummary[]
    if (books.length < 4) {
      const { data: more, error: moreError } = await db
        .from('books')
        .select(BOOK_COLUMNS)
        .eq('is_public', true)
        .order('char_count', { ascending: true })
        .limit(4)
      if (moreError) throw moreError
      books = [...books, ...((more ?? []) as BookSummary[]).filter((b) => !books.some((x) => x.id === b.id))]
    }
    return books.slice(0, 4)
  },
  ['home-starter-books-v3'],
  { revalidate: 600, tags: ['books'] }
)

export default async function HomePage() {
  const { user } = await getServerUser()
  if (user) redirect('/library')

  let starters: BookSummary[] = []
  try {
    starters = await getStarterBooks()
  } catch {
    // Landing page still renders if the database is unreachable
  }

  // Back again as a guest? Offer the book they were typing.
  const guest = parseGuestPositions((await cookies()).get(GUEST_COOKIE)?.value)
  const lastId = Object.keys(guest).filter((id) => guest[id] > 0).pop()
  let resume: { id: string; title: string } | null = null
  if (lastId) {
    const { data } = await createAnonSupabase().from('books').select('id, title, char_count').eq('id', lastId).maybeSingle()
    if (data && guest[lastId] < data.char_count) resume = { id: data.id, title: data.title }
  }

  return (
    <div>
      {/* Hero */}
      <section className="bg-paper">
      <div className="container mx-auto px-4 pb-16 pt-16 text-center sm:pt-24">
        <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-card/80 px-3.5 py-1 text-sm text-foreground/80 shadow-sm">
          <Keyboard className="h-4 w-4" /> Typing practice with real books
        </p>
        <h1 className="mx-auto max-w-3xl font-book font-semibold text-5xl leading-[1.05] tracking-tight text-foreground sm:text-7xl">
          Type your way through <span className="italic text-primary">great books</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          Pick a classic, start typing, and watch your speed climb. Your place is saved as you go, so you can type
          a whole novel a few pages at a time and race your friends on the leaderboard.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          {resume ? (
            <Button asChild size="lg" className="max-w-full px-8 text-base">
              <Link href={`/type/${resume.id}`} className="truncate">Continue {resume.title}</Link>
            </Button>
          ) : (
            <Button asChild size="lg" className="px-8 text-base">
              <Link href={starters[0] ? `/type/${starters[0].id}` : '/library'}>Start typing, no account needed</Link>
            </Button>
          )}
          <Button asChild size="lg" variant="outline" className="px-8 text-base">
            <Link href="/library">Browse {resume ? 'the library' : 'the books'}</Link>
          </Button>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          Your place is saved on this device.{' '}
          <Link href="/login?mode=signup" className="font-medium text-primary hover:underline">Make a free account</Link> to keep
          it everywhere and join the leaderboard. Short on time?{' '}
          <Link href="/race" className="font-medium text-primary hover:underline">Race a famous passage</Link>.
        </p>
      </div>
      </section>

      {/* Sample */}
      <section className="container mx-auto max-w-3xl px-4">
        <div className="-mt-4 rounded-2xl border bg-card p-6 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.25)] sm:p-8">
          <div className="mb-4 flex items-center justify-between text-sm text-muted-foreground">
            <span className="font-medium text-foreground">A Tale of Two Cities</span>
            <span className="flex gap-4 tabular-nums"><span><strong className="text-primary">72</strong> WPM</span><span><strong className="text-foreground">98.4%</strong> acc</span></span>
          </div>
          <p className="typing-box font-book text-lg leading-[1.9] sm:text-xl" aria-hidden="true">
            <span className="done">It was the best of times, it was the worst of times, it was the age of </span>
            <span className="wrong">e</span>
            <span className="caret caret-blink">i</span>
            <span className="todo">sdom, it was the age of foolishness, it was the epoch of belief…</span>
          </p>
        </div>
      </section>

      {/* Features */}
      <section className="container mx-auto px-4 py-20">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <Feature icon={Gauge} title="Accurate live stats">
            Net WPM over real typing time (breaks don&apos;t count), keystroke accuracy that remembers fixed mistakes, and
            your speed over the last few seconds.
          </Feature>
          <Feature icon={BookOpen} title="Thousands of books">
            Start with the built-in classics, import any public-domain book from Project Gutenberg in a click, or
            upload your own PDF to type privately.
          </Feature>
          <Feature icon={Target} title="One chapter at a time">
            Jump to any chapter and see how long each one takes. Progress saves as you type, so you can finish a novel
            a chapter a night.
          </Feature>
          <Feature icon={Trophy} title="Leaderboards">
            Weekly, monthly and all-time rankings for words typed, speed and books finished.
          </Feature>
          <Feature icon={Users} title="Bring your friends">
            Share your invite link: anyone who signs up through it becomes your friend automatically.
          </Feature>
          <Feature icon={Keyboard} title="Built for typists">
            Skip a word with Tab, make capitals optional, start at Chapter 1 instead of the preface, and have the book
            read aloud as you type.
          </Feature>
        </div>
      </section>

      {/* Starter books */}
      {starters.length > 0 && (
        <section className="container mx-auto px-4 pb-24">
          <h2 className="mb-2 text-center font-book font-semibold text-3xl text-foreground">Try one now</h2>
          <p className="mb-8 text-center text-muted-foreground">No account needed. Sign up later to save your progress.</p>
          <div className="mx-auto grid max-w-3xl grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-4">
            {starters.map((b) => (
              <BookCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      )}

      {/* Closing call to action */}
      <section className="container mx-auto px-4 pb-24">
        <div className="mx-auto max-w-3xl border-t pt-16 text-center">
          <h2 className="font-book text-3xl font-semibold text-foreground">Your next book is a few keystrokes away</h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            Free, no ads. Make an account to save your place, track your speed over time and race your friends.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href="/login?mode=signup">Create a free account</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/library">Browse the library</Link>
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t bg-card">
        <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 py-6 text-sm text-muted-foreground sm:flex-row">
          <span>© {new Date().getFullYear()} BookType</span>
          <span>Books courtesy of Project Gutenberg</span>
        </div>
      </footer>
    </div>
  )
}

function Feature({ icon: Icon, title, children }: { icon: typeof Gauge; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card p-6 transition-shadow hover:shadow-md">
      <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="mb-2 font-semibold text-foreground">{title}</h3>
      <p className="text-sm leading-relaxed text-muted-foreground">{children}</p>
    </div>
  )
}
