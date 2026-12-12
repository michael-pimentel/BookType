'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { BarChart3, Keyboard, Lock, Sparkles, Target } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import { formatNumber } from '@/lib/text'
import { BIN_LABELS, keyRates, rateBin, totals, weakestKeys, type KeyCounts, type KeyRate } from '@/lib/keyStats'
import { num, type ActivityDay, type UserBook, type UserStats } from '@/types'

// US keyboard, with shifted characters counted on their key
const ROWS = ['1234567890-=', 'qwertyuiop[]', "asdfghjkl;'", 'zxcvbnm,./']
const SHIFTED: Record<string, string> = {
  '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0',
  _: '-', '+': '=', '{': '[', '}': ']', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/',
}

function byKeycap(stats: KeyCounts): KeyCounts {
  const out: KeyCounts = {}
  for (const [k, [h, m]] of Object.entries(stats)) {
    const cap = SHIFTED[k] ?? k
    const c = out[cap] ?? [0, 0]
    out[cap] = [c[0] + h, c[1] + m]
  }
  return out
}

const pct = (r: number) => `${(r * 100).toFixed(r < 0.1 ? 1 : 0)}%`

export default function StatsClient({
  keys, keysReady, activity, books, stats,
}: {
  keys: KeyCounts; keysReady: boolean; activity: ActivityDay[]; books: UserBook[]; stats: UserStats | null
}) {
  const { premium } = useAuth()
  const caps = useMemo(() => byKeycap(keys), [keys])
  const rates = useMemo(() => new Map(keyRates(caps).map((r) => [r.key, r])), [caps])
  const weak = useMemo(() => weakestKeys(keys, 6), [keys])
  const t = totals(keys)
  const hasKeys = t.presses > 0

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-3xl font-semibold tracking-tight text-foreground">
            <BarChart3 className="h-7 w-7 text-primary" /> Your typing analysis
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">The last 90 days of typing books, key by key.</p>
        </div>
        {!premium && (
          <Button asChild><Link href="/premium"><Sparkles className="h-4 w-4" /> Get Premium</Link></Button>
        )}
      </div>

      {/* Summary */}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Keys pressed" value={formatNumber(t.presses)} />
        <Tile label="Key accuracy" value={hasKeys ? pct(1 - t.misses / t.presses) : '–'} />
        <Tile label="Average speed" value={stats && num(stats.wpm) > 0 ? `${num(stats.wpm).toFixed(0)} wpm` : '–'} />
        <Tile label="Best sitting" value={stats && num(stats.best_wpm) > 0 ? `${num(stats.best_wpm).toFixed(0)} wpm` : '–'} />
      </div>

      <Gate locked={!premium}>
        {/* Keyboard heatmap */}
        <section className="mb-6 rounded-xl border bg-card p-5 shadow-sm">
          <h2 className="flex items-center gap-2 font-semibold text-foreground">
            <Keyboard className="h-4 w-4 text-primary" /> Where your mistakes are
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Each key is shaded by how often you hit the wrong key when it was the next one to type.</p>
          {!keysReady ? (
            <p className="mt-6 text-sm text-muted-foreground">Key tracking isn&apos;t switched on yet. It starts as soon as the site&apos;s database is updated.</p>
          ) : !hasKeys ? (
            <p className="mt-6 text-sm text-muted-foreground">No keys recorded yet. <Link href="/library" className="text-primary hover:underline">Type a page or two</Link> and come back.</p>
          ) : (
            <Heatmap rates={rates} />
          )}
        </section>

        <div className="mb-6 grid gap-6 md:grid-cols-[1fr_1.4fr]">
          {/* Weakest keys */}
          <section className="rounded-xl border bg-card p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-semibold text-foreground">
              <Target className="h-4 w-4 text-primary" /> Your weakest keys
            </h2>
            {weak.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Not enough typing yet to tell. Each key needs about 20 presses.</p>
            ) : (
              <>
                <ol className="mt-3 space-y-2">
                  {weak.map((k) => (
                    <li key={k.key} className="flex items-center gap-3 text-sm">
                      <kbd className="kbd flex h-8 w-8 items-center justify-center text-base">{k.key}</kbd>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, (k.rate / weak[0].rate) * 100)}%`, background: 'var(--heat-3)' }} />
                      </div>
                      <span className="w-28 text-right tabular-nums text-muted-foreground">
                        {pct(k.rate)} of {formatNumber(k.presses)}
                      </span>
                    </li>
                  ))}
                </ol>
                <Button asChild className="mt-4 w-full" size="sm">
                  <Link href="/practice">Practise these keys</Link>
                </Button>
              </>
            )}
          </section>

          {/* Speed over time */}
          <section className="rounded-xl border bg-card p-5 shadow-sm">
            <h2 className="font-semibold text-foreground">Speed per day</h2>
            <p className="mt-1 text-sm text-muted-foreground">Average words per minute on each day you typed.</p>
            <SpeedChart days={activity} />
          </section>
        </div>

        {/* Books */}
        {books.length > 0 && (
          <section className="rounded-xl border bg-card p-5 shadow-sm">
            <h2 className="font-semibold text-foreground">By book</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Book</th>
                    <th className="py-2 pr-4 text-right font-medium">Words</th>
                    <th className="py-2 pr-4 text-right font-medium">Speed</th>
                    <th className="py-2 text-right font-medium">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {books.filter((b) => num(b.chars_typed) > 0).map((b) => (
                    <tr key={b.book_id}>
                      <td className="py-2 pr-4"><Link href={`/type/${b.book_id}`} className="font-medium text-foreground hover:underline">{b.title}</Link></td>
                      <td className="py-2 pr-4 text-right tabular-nums">{formatNumber(Math.round(num(b.chars_typed) / 5))}</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{num(b.wpm).toFixed(0)} wpm</td>
                      <td className="py-2 text-right tabular-nums">{num(b.accuracy).toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </Gate>
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{value}</div>
    </div>
  )
}

/** Premium content: shown blurred behind an invitation when locked */
function Gate({ locked, children }: { locked: boolean; children: React.ReactNode }) {
  if (!locked) return <>{children}</>
  return (
    <div className="relative">
      <div className="pointer-events-none select-none blur-[6px]" aria-hidden="true">{children}</div>
      <div className="absolute inset-0 flex items-start justify-center pt-24">
        <div className="max-w-sm rounded-2xl border bg-card p-6 text-center shadow-lg">
          <Lock className="mx-auto h-6 w-6 text-amber-500" />
          <h2 className="mt-2 font-semibold text-foreground">See exactly which keys slow you down</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Premium shows a heatmap of your mistakes, your weakest keys with drills to fix them, and your speed over time.
          </p>
          <Button asChild className="mt-4"><Link href="/premium">See Premium</Link></Button>
        </div>
      </div>
    </div>
  )
}

function Heatmap({ rates }: { rates: Map<string, KeyRate> }) {
  const [hover, setHover] = useState<KeyRate | { key: string; presses: 0 } | null>(null)
  const [table, setTable] = useState(false)
  const cell = (key: string, wide = false) => {
    const r = rates.get(key)
    const bin = r && r.presses >= 5 ? rateBin(r.rate) : -1
    return (
      <button
        key={key}
        type="button"
        onMouseEnter={() => setHover(r ?? { key, presses: 0 })}
        onFocus={() => setHover(r ?? { key, presses: 0 })}
        onMouseLeave={() => setHover(null)}
        className={cn(
          'flex h-10 items-center justify-center rounded-md border font-mono text-sm transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-11',
          wide ? 'w-72 max-w-full' : 'w-8 sm:w-11',
          bin <= 0 ? 'bg-muted/40 text-foreground' : bin >= 3 ? 'text-white dark:text-slate-900' : 'text-slate-900 dark:text-white',
          bin === -1 && 'opacity-50'
        )}
        style={bin > 0 ? { background: `var(--heat-${bin})`, borderColor: 'transparent' } : undefined}
        aria-label={r ? `${key === ' ' ? 'Space' : key}: ${pct(r.rate)} missed of ${r.presses} presses` : `${key === ' ' ? 'Space' : key}: not typed yet`}
      >
        {key === ' ' ? 'space' : key}
      </button>
    )
  }
  const sorted = [...rates.values()].sort((a, b) => b.rate - a.rate)
  return (
    <div className="mt-5">
      <div className="flex flex-col items-center gap-1.5">
        {ROWS.map((row, i) => (
          <div key={row} className="flex gap-1.5" style={{ marginLeft: `${i * 0.9}rem` }}>
            {[...row].map((k) => cell(k))}
          </div>
        ))}
        <div className="mt-0.5 flex">{cell(' ', true)}</div>
      </div>

      <p className="mt-3 h-5 text-center text-sm tabular-nums text-foreground" aria-live="polite">
        {hover
          ? hover.presses > 0
            ? `${hover.key === ' ' ? 'Space' : `“${hover.key}”`}: missed ${(hover as KeyRate).misses} of ${formatNumber(hover.presses)} (${pct((hover as KeyRate).rate)})`
            : `${hover.key === ' ' ? 'Space' : `“${hover.key}”`}: not typed yet`
          : 'Hover over a key for its numbers'}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>Missed:</span>
        {BIN_LABELS.map((label, b) => (
          <span key={label} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border" style={b > 0 ? { background: `var(--heat-${b})`, borderColor: 'transparent' } : undefined} />
            {label}
          </span>
        ))}
        <button type="button" className="ml-2 underline hover:text-foreground" onClick={() => setTable((v) => !v)}>
          {table ? 'Hide table' : 'Show as table'}
        </button>
      </div>

      {table && (
        <div className="mx-auto mt-4 max-h-72 max-w-md overflow-y-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-xs uppercase text-muted-foreground">
              <tr><th className="py-1">Key</th><th className="py-1 text-right">Presses</th><th className="py-1 text-right">Missed</th><th className="py-1 text-right">Rate</th></tr>
            </thead>
            <tbody className="divide-y">
              {sorted.map((r) => (
                <tr key={r.key}>
                  <td className="py-1 font-mono">{r.key === ' ' ? 'space' : r.key}</td>
                  <td className="py-1 text-right">{formatNumber(r.presses)}</td>
                  <td className="py-1 text-right">{formatNumber(r.misses)}</td>
                  <td className="py-1 text-right">{pct(r.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function SpeedChart({ days }: { days: ActivityDay[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(10, ...days.map((d) => num(d.wpm)))
  const typed = days.filter((d) => num(d.wpm) > 0)
  if (typed.length === 0) return <p className="mt-6 text-sm text-muted-foreground">No typing in the last 90 days.</p>
  const fmt = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const h = hover !== null ? days[hover] : null
  return (
    <div className="mt-4">
      <p className="mb-2 h-5 text-sm tabular-nums text-foreground" aria-live="polite">
        {h ? (num(h.wpm) > 0 ? `${fmt(h.day)}: ${num(h.wpm).toFixed(0)} wpm · ${formatNumber(Math.round(num(h.chars_typed) / 5))} words` : `${fmt(h.day)}: no typing`) : `Best day: ${Math.max(...typed.map((d) => num(d.wpm))).toFixed(0)} wpm`}
      </p>
      <div className="flex h-36 items-end gap-[2px] border-b border-border" role="img" aria-label={`Words per minute per day over the last ${days.length} days`}>
        {days.map((d, i) => {
          const w = num(d.wpm)
          return (
            <div
              key={d.day}
              className="flex h-full flex-1 items-end"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <div
                className={cn('w-full rounded-t-[4px]', w > 0 ? (hover === i ? 'bg-primary' : 'bg-primary/70') : '')}
                style={{ height: w > 0 ? `${Math.max(3, (w / max) * 100)}%` : 0 }}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
        <span>{fmt(days[0].day)}</span>
        <span>Today</span>
      </div>
    </div>
  )
}
