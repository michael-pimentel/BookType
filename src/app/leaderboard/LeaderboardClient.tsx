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
import { LeaderboardSidebar } from './LeaderboardSidebar'
import { PremiumMark } from '@/components/PremiumMark'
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

  // Premium members get a small mark next to their name
  const [premiumIds, setPremiumIds] = useState<Set<string>>(new Set())
  useEffect(() => {
    const ids = rows.map((r) => r.user_id)
    if (ids.length === 0) return
    supabase.rpc('premium_user_ids', { p_ids: ids }).then(({ data, error }) => {
      if (!error) setPremiumIds(new Set(((data ?? []) as string[]).map(String)))
    })
  }, [rows])

  const me = rows.find((r) => r.user_id === currentUserId)
  const top = rows.filter((r) => num(r.rank) <= 50)
  const meOutside = me && num(me.rank) > 50

  const primary = (r: LeaderboardRow) =>
    metric === 'wpm' ? `${num(r.wpm).toFixed(1)}` : metric === 'books' ? `${num(r.books_completed)}` : formatNumber(num(r.words_typed))
  const primaryUnit = metric === 'wpm' ? 'WPM' : metric === 'books' ? 'books' : 'words'

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="container mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6">
          <h1 className="flex items-center gap-2 font-display font-semibold text-3xl tracking-tight text-foreground sm:text-4xl">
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

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div>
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
                    {top.length >= 3 && (
                      <li className="bg-paper px-4 pb-2 pt-8">
                        <Podium rows={top.slice(0, 3)} primary={primary} unit={primaryUnit} currentUserId={currentUserId} premiumIds={premiumIds} />
                      </li>
                    )}
                    {(top.length >= 3 ? top.slice(3) : top).map((r) => (
                      <Row key={r.user_id} row={r} primary={primary(r)} unit={primaryUnit} metric={metric} isMe={r.user_id === currentUserId} premium={premiumIds.has(r.user_id)} />
                    ))}
                    {meOutside && (
                      <>
                        <li className="py-1 text-center text-xs text-muted-foreground">…</li>
                        <Row row={me} primary={primary(me)} unit={primaryUnit} metric={metric} isMe premium={premiumIds.has(me.user_id)} />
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
          <LeaderboardSidebar signedIn={!!currentUserId} players={rows.length} />
        </div>
      </div>
    </div>
  )
}

function Row({ row, primary, unit, metric, isMe, premium }: { row: LeaderboardRow; primary: string; unit: string; metric: LeaderboardMetric; isMe: boolean; premium: boolean }) {
  const rank = num(row.rank)
  const name = row.display_name || row.username
  return (
    <li className={cn('flex items-center gap-3 px-4 py-3 sm:gap-4', isMe && 'bg-primary/10')}>
      <div className="w-8 text-center font-semibold tabular-nums text-muted-foreground">
        {rank === 1 ? <Crown className="mx-auto h-5 w-5 text-amber-500" /> : rank <= 3 ? <Medal className={cn('mx-auto h-5 w-5', rank === 2 ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-400')} /> : rank}
      </div>
      <UserAvatar name={name} url={row.avatar_url} />
      <Link href={`/profile/${row.username}`} className="min-w-0 flex-1 hover:underline">
        <p className="truncate font-medium text-foreground">
          {name}
          {premium && <PremiumMark className="ml-1" />}
          {isMe && <span className="ml-1 text-xs text-primary">(you)</span>}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          @{row.username}
          {metric !== 'wpm' && num(row.wpm) > 0 && <> · {num(row.wpm).toFixed(0)} WPM</>}
          {metric !== 'words' && <> · {formatNumber(num(row.words_typed))} words</>}
          <> · {num(row.accuracy).toFixed(1)}% acc</>
        </p>
      </Link>
      <div className="text-right">
        <p className="text-lg font-bold tabular-nums text-foreground">{primary}</p>
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{unit}</p>
      </div>
    </li>
  )
}

/** Top three, 2nd · 1st · 3rd, with the winner raised. */
function Podium({
  rows,
  primary,
  unit,
  currentUserId,
  premiumIds,
}: {
  rows: LeaderboardRow[]
  primary: (r: LeaderboardRow) => string
  unit: string
  currentUserId: string | null
  premiumIds: Set<string>
}) {
  const order = [rows[1], rows[0], rows[2]]
  const heights = ['h-16', 'h-24', 'h-12']
  const tints = ['bg-muted text-muted-foreground', 'bg-primary/15 text-primary', 'bg-muted text-muted-foreground']
  return (
    <div className="mx-auto grid max-w-lg grid-cols-3 items-end gap-3">
      {order.map((r, i) => {
        const name = r.display_name || r.username
        const place = i === 1 ? 1 : i === 0 ? 2 : 3
        return (
          <Link key={r.user_id} href={`/profile/${r.username}`} className="group flex flex-col items-center text-center">
            {place === 1 && <Crown className="mb-1 h-6 w-6 text-amber-500" />}
            <UserAvatar
              name={name}
              url={r.avatar_url}
              className={cn(
                'ring-4 ring-background',
                place === 1 ? 'h-16 w-16 text-lg' : 'h-12 w-12',
                r.user_id === currentUserId && 'ring-primary/40'
              )}
            />
            <p className="mt-2 w-full truncate text-sm font-medium text-foreground group-hover:underline">
              {name}
              {premiumIds.has(r.user_id) && <PremiumMark className="ml-1" />}
            </p>
            <p className="text-base font-bold tabular-nums text-foreground">
              {primary(r)} <span className="text-[11px] font-normal uppercase tracking-wide text-muted-foreground">{unit}</span>
            </p>
            <div className={cn('mt-2 flex w-full items-start justify-center rounded-t-xl pt-2 font-display font-semibold text-xl', heights[i], tints[i])}>
              {place}
            </div>
          </Link>
        )
      })}
    </div>
  )
}

function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-lg border bg-card p-1" role="tablist">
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
