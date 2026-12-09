import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { formatNumber } from '@/lib/text'
import { CheckCircle2, Lock } from 'lucide-react'

export interface BookCardData {
  id: string
  title: string
  author: string
  char_count: number
  is_public?: boolean
  progress?: { position: number; completed: boolean; times_completed: number } | null
}

/** Hours to type a book at a relaxed 40 WPM */
function hoursAt40(charCount: number) {
  const h = charCount / 5 / 40 / 60
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${h < 10 ? h.toFixed(1) : Math.round(h)} h`
}

export function BookCard({ book }: { book: BookCardData }) {
  const p = book.progress
  const pct = p ? Math.min(100, (p.position / Math.max(1, book.char_count)) * 100) : 0
  const inProgress = !!p && p.position > 0 && p.position < book.char_count
  const status = inProgress ? 'Continue' : p?.completed ? 'Type again' : 'Start'

  return (
    <Link href={`/type/${book.id}`} className="group block h-full focus:outline-none">
      <Card className="flex h-full flex-col transition-all group-hover:-translate-y-0.5 group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-ring">
        <CardContent className="flex flex-1 flex-col p-4">
          <div className="mb-3 flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <h3 className="line-clamp-2 font-book text-[15px] font-semibold leading-snug text-gray-900">{book.title}</h3>
              <p className="mt-0.5 truncate text-sm text-muted-foreground">{book.author}</p>
            </div>
            {p?.completed && <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" aria-label="Completed" />}
            {book.is_public === false && <Lock className="h-4 w-4 shrink-0 text-muted-foreground" aria-label="Private" />}
          </div>
          <div className="mt-auto space-y-2">
            {inProgress && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(pct, 1.5)}%` }} />
              </div>
            )}
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {formatNumber(Math.round(book.char_count / 5))} words · ~{hoursAt40(book.char_count)}
              </span>
              <Badge variant={inProgress ? 'default' : 'secondary'} className="text-[11px]">
                {inProgress ? `${pct < 10 ? pct.toFixed(1) : Math.round(pct)}%` : status}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}

export function BookGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-[132px] animate-pulse rounded-lg border bg-white" />
      ))}
    </div>
  )
}
