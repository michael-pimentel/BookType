'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { UserAvatar } from '@/components/UserAvatar'
import { supabase } from '@/lib/supabase'
import { formatNumber } from '@/lib/text'
import { cn } from '@/lib/utils'
import { num, type LeaderboardMetric, type LeaderboardRange, type LeaderboardRow } from '@/types'
import { Crown, Loader2, Medal, Trophy } from 'lucide-react'

const METRICS: { id: LeaderboardMetric; label: string; help: string }[] = [
  { id: 'words', label: 'Words typed', help: 'Total words typed (5 characters = 1 word).' },
  { id: 'wpm', label: 'Speed', help: 'Net WPM across all typing in the period. Needs at least 200 words typed.' },
  { id: 'books', label: 'Books finished', help: 'Books typed all the way to the end.' },
]
const RANGES: { id: LeaderboardRange; label: string }[] = [
  { id: 'week', label: 'This week' },
  { id: 'month', label: '30 days' },
  { id: 'all', label: 'All time' },
]

export default function LeaderboardClient({
  initialRows,
  currentUserId,
}: {
  initialRows: LeaderboardRow[]
  currentUserId: string | null
}) {
  const [metric, setMetric] = useState<LeaderboardMetric>('words')
  const [range, setRange] = useState<LeaderboardRange>('all')
  const [friendsOnly, setFriendsOnly] = useState(false)
  const [rows, setRows] = useState<LeaderboardRow[]>(initialRows)
  const [loading, setLoading] = useState(false)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    let cancelled = false
    setLoading(true)
    supabase
      .rpc('get_leaderboard', { p_metric: metric, p_range: range, p_friends_only: friendsOnly, p_limit: 50 })
      .then(({ data }) => {
        if (cancelled) return
        setRows((data ?? []) as LeaderboardRow[])
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [metric, range, friendsOnly])

  const me = rows.find((r) => r.user_id === currentUserId)
  const top = rows.filter((r) => num(r.rank) <= 50)
  const meOutside = me && num(me.rank) > 50

  const primary = (r: LeaderboardRow) =>
    metric === 'wpm' ? `${num(r.wpm).toFixed(1)}` : metric === 'books' ? `${num(r.books_completed)}` : formatNumber(num(r.words_typed))
  const primaryUnit = metric === 'wpm' ? 'WPM' : metric === 'books' ? 'books' : 'words'

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-stone-50 to-stone-100">
      <div className="container mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6">
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight text-gray-900">
            <Trophy className="h-7 w-7 text-amber-500" /> Leaderboard
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{METRICS.find((m) => m.id === metric)!.help}</p>
        </div>

        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Segmented options={METRICS} value={metric} onChange={setMetric} />
          <Segmented options={RANGES} value={range} onChange={setRange} />
        </div>
        {currentUserId && (
          <div className="mb-4">
            <Segmented
              options={[{ id: 'all', label: 'Everyone' }, { id: 'friends', label: 'Friends' }]}
              value={friendsOnly ? 'friends' : 'all'}
              onChange={(v) => setFriendsOnly(v === 'friends')}
            />
          </div>
        )}

        <Card>
          <CardContent className="p-0">
            {loading ? (
              <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
            ) : top.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-muted-foreground">
                  {friendsOnly ? 'No friends on the board yet.' : 'Nobody has typed in this period yet. Be the first!'}
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button asChild><Link href="/library">Start typing</Link></Button>
                  {friendsOnly && <Button asChild variant="outline"><Link href="/friends">Invite friends</Link></Button>}
                </div>
              </div>
            ) : (
              <ol className="divide-y">
                {top.map((r) => (
                  <Row key={r.user_id} row={r} primary={primary(r)} unit={primaryUnit} metric={metric} isMe={r.user_id === currentUserId} />
                ))}
                {meOutside && (
                  <>
                    <li className="py-1 text-center text-xs text-muted-foreground">…</li>
                    <Row row={me} primary={primary(me)} unit={primaryUnit} metric={metric} isMe />
                  </>
                )}
              </ol>
            )}
          </CardContent>
        </Card>
        {!currentUserId && (
          <p className="mt-6 text-center text-sm text-muted-foreground">
            <Link href="/login?mode=signup&next=/leaderboard" className="font-medium text-primary hover:underline">Sign up</Link> to get on the board.
          </p>
        )}
      </div>
    </div>
  )
}

function Row({ row, primary, unit, metric, isMe }: { row: LeaderboardRow; primary: string; unit: string; metric: LeaderboardMetric; isMe: boolean }) {
  const rank = num(row.rank)
  const name = row.display_name || row.username
  return (
    <li className={cn('flex items-center gap-3 px-4 py-3 sm:gap-4', isMe && 'bg-green-50')}>
      <div className="w-8 text-center font-semibold tabular-nums text-muted-foreground">
        {rank === 1 ? <Crown className="mx-auto h-5 w-5 text-amber-500" /> : rank <= 3 ? <Medal className={cn('mx-auto h-5 w-5', rank === 2 ? 'text-slate-400' : 'text-amber-700')} /> : rank}
      </div>
      <UserAvatar name={name} url={row.avatar_url} />
      <Link href={`/profile/${row.username}`} className="min-w-0 flex-1 hover:underline">
        <p className="truncate font-medium text-gray-900">{name}{isMe && <span className="ml-1 text-xs text-green-700">(you)</span>}</p>
        <p className="truncate text-xs text-muted-foreground">
          @{row.username}
          {metric !== 'wpm' && num(row.wpm) > 0 && <> · {num(row.wpm).toFixed(0)} WPM</>}
          {metric !== 'words' && <> · {formatNumber(num(row.words_typed))} words</>}
          <> · {num(row.accuracy).toFixed(1)}% acc</>
        </p>
      </Link>
      <div className="text-right">
        <p className="text-lg font-bold tabular-nums text-gray-900">{primary}</p>
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{unit}</p>
      </div>
    </li>
  )
}

function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-lg border bg-white p-1" role="tablist">
      {options.map((o) => (
        <button
          key={o.id}
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
            value === o.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
