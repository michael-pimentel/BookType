import Link from 'next/link'
import { redirect } from 'next/navigation'
import { unstable_cache } from 'next/cache'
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
    const { data } = await db.from('books').select(BOOK_COLUMNS).eq('is_public', true).in('title', STARTER_TITLES)
    let books = (data ?? []) as BookSummary[]
    if (books.length < 4) {
      const { data: more } = await db
        .from('books')
        .select(BOOK_COLUMNS)
        .eq('is_public', true)
        .order('char_count', { ascending: true })
        .limit(4)
      books = [...books, ...((more ?? []) as BookSummary[]).filter((b) => !books.some((x) => x.id === b.id))]
    }
    return books.slice(0, 4)
  },
  ['home-starter-books'],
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

  return (
    <div className="bg-gradient-to-b from-green-50 via-background to-background">
      {/* Hero */}
      <section className="container mx-auto px-4 pb-16 pt-16 text-center sm:pt-24">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-green-200 bg-white px-3 py-1 text-sm text-green-800">
          <Keyboard className="h-4 w-4" /> Typing practice with real books
        </p>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-gray-900 sm:text-6xl">
          Type your way through <span className="font-book italic text-primary">great books</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-gray-600">
          Pick a classic, start typing, and watch your speed climb. Your place is saved as you go, so you can type
          a whole novel a few pages at a time and race your friends on the leaderboard.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="px-8 text-base">
            <Link href="/login?mode=signup">Create a free account</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="px-8 text-base">
            <Link href={starters[0] ? `/type/${starters[0].id}` : '/library'}>Try it, no sign-up</Link>
          </Button>
        </div>
      </section>

      {/* Sample */}
      <section className="container mx-auto max-w-3xl px-4">
        <div className="rounded-2xl border bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-4 flex items-center justify-between text-sm text-muted-foreground">
            <span className="font-medium text-gray-900">A Tale of Two Cities</span>
            <span className="flex gap-4 tabular-nums"><span><strong className="text-primary">72</strong> WPM</span><span><strong className="text-gray-900">98.4%</strong> acc</span></span>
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
            Start with the built-in classics, or import any public-domain book from Project Gutenberg in a click. You
            can also paste your own text privately.
          </Feature>
          <Feature icon={Target} title="Never lose your place">
            Progress saves every few seconds and when you close the tab. Come back next week and pick up at the exact
            character.
          </Feature>
          <Feature icon={Trophy} title="Leaderboards">
            Weekly, monthly and all-time rankings for words typed, speed and books finished.
          </Feature>
          <Feature icon={Users} title="Bring your friends">
            Share your invite link: anyone who signs up through it becomes your friend automatically.
          </Feature>
          <Feature icon={Keyboard} title="Built for typists">
            Curly quotes and accents match plain keys, Ctrl/⌥+Backspace deletes a word, and you choose the font and size.
          </Feature>
        </div>
      </section>

      {/* Starter books */}
      {starters.length > 0 && (
        <section className="container mx-auto px-4 pb-24">
          <h2 className="mb-2 text-center text-2xl font-bold text-gray-900">Try one now</h2>
          <p className="mb-8 text-center text-muted-foreground">No account needed. Sign up later to save your progress.</p>
          <div className="mx-auto grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {starters.map((b) => (
              <BookCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      )}

      <footer className="border-t bg-white">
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
    <div className="rounded-xl border bg-white p-6">
      <Icon className="mb-3 h-8 w-8 text-primary" />
      <h3 className="mb-2 font-semibold text-gray-900">{title}</h3>
      <p className="text-sm leading-relaxed text-gray-600">{children}</p>
    </div>
  )
}
