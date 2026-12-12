'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { UserAvatar } from '@/components/UserAvatar'
import { InviteLink } from '@/components/InviteLink'
import { BadgeGrid, LevelProgress } from '@/components/Progression'
import { raceBadges, readerBadges, xpFrom, type Badge, type ReaderTotals } from '@/lib/progression'
import { mergeAccountRaces, raceTotals, readRaceSaved, todayKey } from '@/lib/raceStore'
import { useAccountRaces } from '@/hooks/useAccountRaces'
import { supabase } from '@/lib/supabase'
import { formatDuration, formatNumber } from '@/lib/text'
import { useToast } from '@/hooks/use-toast'
import { num, type ActivityDay, type FriendRow, type Profile, type UserBook, type UserStats } from '@/types'
import { BookOpen, CheckCircle2, Clock, Flame, Gauge, Loader2, Settings, Sparkles, Target, UserCheck, UserMinus, UserPlus, Users, Zap } from 'lucide-react'

interface Props {
  profile: Profile
  stats: UserStats | null
  weekStats: UserStats | null
  books: UserBook[]
  activity: ActivityDay[]
  streak: number
  totals: ReaderTotals
  premium: boolean
  friendsCount: number
  friendship: FriendRow | null
  viewerId: string | null
}

export default function ProfileClient({ profile, stats, weekStats, books, activity, streak, totals, premium, friendsCount, friendship, viewerId }: Props) {
  const isMe = viewerId === profile.id
  // Race results are private (this browser plus your account), so only your own show up
  const [races, setRaces] = useState<Badge[]>([])
  const { load: loadAccountRaces } = useAccountRaces()
  useEffect(() => {
    if (!isMe) return
    const local = readRaceSaved()
    setRaces(raceBadges(raceTotals(local)))
    void loadAccountRaces().then((acct) => acct && setRaces(raceBadges(raceTotals(mergeAccountRaces(local, acct, todayKey())))))
  }, [isMe, loadAccountRaces])
  const badges = [...readerBadges(totals), ...races]
  const earned = badges.filter((b) => b.earned).length
  const name = profile.display_name || profile.username
  const s = stats
  const joined = new Date(profile.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

  const inProgress = books.filter((b) => b.position > 0 && b.position < b.char_count)
  const done = books.filter((b) => b.completed)

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="container mx-auto max-w-5xl px-4 py-8">
        {/* Header */}
        <Card className="mb-6">
          <CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
            <UserAvatar name={name} url={profile.avatar_url} className="h-20 w-20 text-xl" />
            <div className="min-w-0 flex-1">
              <h1 className="flex items-center gap-2 font-display font-semibold text-3xl tracking-tight text-foreground">
                <span className="truncate">{name}</span>
                {premium && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-sans text-xs font-semibold text-amber-700 dark:text-amber-300">
                    <Sparkles className="h-3 w-3" /> Premium
                  </span>
                )}
              </h1>
              <p className="text-muted-foreground">@{profile.username}</p>
              {profile.bio && <p className="mt-2 text-sm text-foreground/80">{profile.bio}</p>}
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span>Joined {joined}</span>
                <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {friendsCount} friend{friendsCount === 1 ? '' : 's'}</span>
                {streak > 0 && <span className="flex items-center gap-1 text-orange-600 dark:text-orange-400"><Flame className="h-3 w-3" /> {streak}-day streak</span>}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              {isMe ? (
                <Button asChild variant="outline"><Link href="/settings"><Settings className="h-4 w-4" /> Edit profile</Link></Button>
              ) : viewerId ? (
                <FriendButton profileId={profile.id} viewerId={viewerId} initial={friendship} />
              ) : (
                <Button asChild><Link href={`/login?mode=signup&next=/profile/${profile.username}`}><UserPlus className="h-4 w-4" /> Add friend</Link></Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Level and badges */}
        <Card className="mb-6">
          <CardContent className="p-6">
            <LevelProgress xp={xpFrom(totals)} />
          </CardContent>
        </Card>

        {/* Stats */}
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard icon={Gauge} label="Average speed" value={s && num(s.wpm) > 0 ? `${num(s.wpm).toFixed(1)}` : '–'} unit="WPM" sub={weekStats && num(weekStats.wpm) > 0 ? `${num(weekStats.wpm).toFixed(1)} this week` : undefined} />
          <StatCard icon={Zap} label="Best sitting" value={s && num(s.best_wpm) > 0 ? `${num(s.best_wpm).toFixed(0)}` : '–'} unit="WPM" sub="Fastest session of 50+ words" />
          <StatCard icon={Target} label="Accuracy" value={s && num(s.keystrokes) > 0 ? `${num(s.accuracy).toFixed(1)}%` : '–'} sub={s ? `${formatNumber(num(s.keystrokes))} keystrokes` : undefined} />
          <StatCard icon={BookOpen} label="Words typed" value={formatNumber(Math.round(num(s?.chars_typed) / 5))} sub={weekStats ? `${formatNumber(Math.round(num(weekStats.chars_typed) / 5))} this week` : undefined} />
          <StatCard icon={Clock} label="Time typing" value={formatDuration(num(s?.active_ms))} sub={`${num(s?.sessions)} sessions`} />
          <StatCard icon={CheckCircle2} label="Books finished" value={`${num(s?.books_completed)}`} sub={`${num(s?.books_started)} started`} />
          <StatCard icon={Flame} label="Streak" value={`${streak}`} unit={streak === 1 ? 'day' : 'days'} />
          <StatCard icon={Users} label="Friends" value={`${friendsCount}`} />
        </div>

        {/* Activity */}
        <Card className="mb-6">
          <CardHeader className="pb-2"><CardTitle className="text-base">Last 30 days</CardTitle></CardHeader>
          <CardContent><ActivityChart days={activity} /></CardContent>
        </Card>

        <Card className="mb-6">
          <CardHeader className="flex-row items-baseline justify-between pb-3">
            <CardTitle className="text-base">Badges</CardTitle>
            <span className="text-xs tabular-nums text-muted-foreground">{earned} of {badges.length} earned</span>
          </CardHeader>
          <CardContent>
            <BadgeGrid badges={badges} />
            {isMe && races.length > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">Race badges are kept in this browser.</p>
            )}
          </CardContent>
        </Card>

        {isMe && (
          <Card className="mb-6">
            <CardHeader className="pb-2"><CardTitle className="text-base">Invite friends</CardTitle></CardHeader>
            <CardContent>
              <p className="mb-3 text-sm text-muted-foreground">Anyone who signs up with this link is automatically added as your friend.</p>
              <InviteLink username={profile.username} />
            </CardContent>
          </Card>
        )}

        {/* Books */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Books</CardTitle></CardHeader>
          <CardContent>
            {books.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                {isMe ? <>You haven&apos;t started a book yet. <Link href="/library" className="text-primary hover:underline">Pick one</Link>.</> : 'No books yet.'}
              </div>
            ) : (
              <div className="divide-y">
                {[...inProgress, ...done.filter((d) => !inProgress.includes(d)), ...books.filter((b) => !inProgress.includes(b) && !b.completed)].map((b) => (
                  <BookRow key={b.book_id} book={b} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function StatCard({ icon: Icon, label, value, unit, sub }: { icon: typeof Gauge; label: string; value: string; unit?: string; sub?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="mb-1 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <Icon className="h-3.5 w-3.5" /> {label}
        </div>
        <div className="text-2xl font-bold tabular-nums text-foreground">
          {value}{unit && <span className="ml-1 text-sm font-medium text-muted-foreground">{unit}</span>}
        </div>
        {sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  )
}

function ActivityChart({ days }: { days: ActivityDay[] }) {
  const max = Math.max(1, ...days.map((d) => num(d.chars_typed)))
  const total = days.reduce((a, d) => a + num(d.chars_typed), 0)
  if (total === 0) return <p className="py-6 text-center text-sm text-muted-foreground">No typing in the last 30 days.</p>
  return (
    <div>
      <div className="flex h-32 items-end gap-[3px]" role="img" aria-label="Words typed per day over the last 30 days">
        {days.map((d) => {
          const c = num(d.chars_typed)
          const label = `${new Date(d.day + 'T00:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })}: ${formatNumber(Math.round(c / 5))} words${num(d.wpm) > 0 ? ` at ${num(d.wpm).toFixed(0)} WPM` : ''}`
          return (
            <div key={d.day} className="group relative flex h-full flex-1 items-end" title={label}>
              <div
                className={c > 0 ? 'w-full rounded-t bg-primary/80 group-hover:bg-primary' : 'w-full rounded-t bg-muted'}
                style={{ height: c > 0 ? `${Math.max(4, (c / max) * 100)}%` : '2px' }}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
        <span>30 days ago</span>
        <span>{formatNumber(Math.round(total / 5))} words</span>
        <span>Today</span>
      </div>
    </div>
  )
}

function BookRow({ book }: { book: UserBook }) {
  const pct = Math.min(100, (book.position / Math.max(1, book.char_count)) * 100)
  return (
    <div className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <Link href={`/type/${book.book_id}`} className="font-book font-medium text-foreground hover:underline">{book.title}</Link>
        <p className="truncate text-xs text-muted-foreground">
          {book.author}
          {num(book.chars_typed) > 0 && <> · {formatNumber(Math.round(num(book.chars_typed) / 5))} words · {num(book.wpm).toFixed(0)} WPM · {num(book.accuracy).toFixed(1)}%</>}
        </p>
        <div className="mt-1.5 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted">
          <div className={book.completed && pct === 0 ? 'h-full bg-primary' : 'h-full bg-primary'} style={{ width: `${book.completed && pct === 0 ? 100 : pct}%` }} />
        </div>
      </div>
      <div className="shrink-0 text-right text-sm">
        {book.completed ? (
          <span className="flex items-center gap-1 text-primary"><CheckCircle2 className="h-4 w-4" /> {book.times_completed > 1 ? `${book.times_completed}×` : 'Finished'}</span>
        ) : (
          <span className="tabular-nums text-muted-foreground">{pct < 10 ? pct.toFixed(1) : Math.round(pct)}%</span>
        )}
      </div>
    </div>
  )
}

function FriendButton({ profileId, viewerId, initial }: { profileId: string; viewerId: string; initial: FriendRow | null }) {
  const router = useRouter()
  const { toast } = useToast()
  const [row, setRow] = useState<FriendRow | null>(initial)
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<FriendRow | null>) => {
    setBusy(true)
    try {
      setRow(await fn())
      router.refresh()
    } catch (e) {
      toast({ title: 'Something went wrong', description: e instanceof Error ? e.message : undefined, variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const add = () =>
    run(async () => {
      const { data, error } = await supabase
        .from('friends')
        .insert({ user_id: viewerId, friend_id: profileId })
        .select('id, user_id, friend_id, status, created_at')
        .single()
      if (error) throw error
      return data as FriendRow
    })
  const accept = () =>
    run(async () => {
      const { data, error } = await supabase
        .from('friends')
        .update({ status: 'accepted' })
        .eq('id', row!.id)
        .select('id, user_id, friend_id, status, created_at')
        .single()
      if (error) throw error
      return data as FriendRow
    })
  const remove = () =>
    run(async () => {
      const { error } = await supabase.from('friends').delete().eq('id', row!.id)
      if (error) throw error
      return null
    })

  const spinner = busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null
  if (!row) return <Button onClick={add} disabled={busy}>{spinner ?? <UserPlus className="h-4 w-4" />} Add friend</Button>
  if (row.status === 'accepted')
    return <Button variant="outline" onClick={remove} disabled={busy}>{spinner ?? <UserMinus className="h-4 w-4" />} Remove friend</Button>
  if (row.friend_id === viewerId)
    return (
      <div className="flex gap-2">
        <Button onClick={accept} disabled={busy}>{spinner ?? <UserCheck className="h-4 w-4" />} Accept request</Button>
        <Button variant="outline" onClick={remove} disabled={busy}>Decline</Button>
      </div>
    )
  return <Button variant="outline" onClick={remove} disabled={busy}>{spinner} Request sent · Cancel</Button>
}
