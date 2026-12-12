'use client'

// The cards under the race: today's challenge, your racing so far, and the
// race badges you're closest to.

import { CalendarDays, Gauge, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BadgeTile } from '@/components/Progression'
import { raceBadges } from '@/lib/progression'
import { paceFrom, type Passage } from '@/lib/race'
import { raceTotals, todayKey, type RaceSaved } from '@/lib/raceStore'

function Card({ icon: Icon, title, children }: { icon: typeof Gauge; title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col rounded-xl border bg-card p-5 shadow-sm">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Icon className="h-4 w-4 text-primary" aria-hidden="true" /> {title}
      </h2>
      {children}
    </section>
  )
}

export function RaceExtras({ saved, daily, onRaceDaily }: { saved: RaceSaved; daily: Passage | null; onRaceDaily: () => void }) {
  const todayBest = saved.daily?.date === todayKey() ? saved.daily.best : 0
  const badges = raceBadges(raceTotals(saved))
  const earned = badges.filter((b) => b.earned).length
  const next = badges
    .filter((b) => !b.earned)
    .sort((a, b) => b.progress[0] / b.progress[1] - a.progress[0] / a.progress[1])
    .slice(0, 2)
  const speeds = saved.speeds.slice(-10)
  const top = Math.max(1, ...speeds)

  return (
    <div className="mt-8 grid gap-4 md:grid-cols-3">
      <Card icon={CalendarDays} title="Today's challenge">
        {daily ? (
          <>
            <p className="line-clamp-3 font-book text-sm leading-relaxed text-foreground/80">&ldquo;{daily.text.slice(0, 160)}…&rdquo;</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {daily.title} · {daily.author} · {daily.text.split(' ').length} words
            </p>
            <div className="mt-auto flex items-center justify-between gap-2 pt-4">
              <span className="text-xs tabular-nums text-muted-foreground">
                {todayBest > 0 ? <>Your best today: <strong className="text-foreground">{todayBest} wpm</strong></> : 'Same passage for everyone, new every day'}
              </span>
              <Button size="sm" onClick={onRaceDaily}>{todayBest > 0 ? 'Again' : 'Race it'}</Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Loading…</p>
        )}
      </Card>

      <Card icon={Gauge} title="Your racing">
        {saved.races === 0 ? (
          <p className="text-sm text-muted-foreground">
            Finish a race to see your speed here. Races then resize themselves to about 25 seconds at your pace.
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-2 text-center">
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Best</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">{saved.best}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Pace</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">{paceFrom(saved.speeds)}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">Races</dt>
                <dd className="text-lg font-semibold tabular-nums text-foreground">{saved.races}</dd>
              </div>
            </dl>
            {speeds.length > 1 && (
              <div className="mt-auto pt-4">
                <div className="flex h-12 items-end gap-1" role="img" aria-label={`Your last ${speeds.length} race speeds: ${speeds.join(', ')} wpm`}>
                  {speeds.map((w, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-t bg-primary/70"
                      style={{ height: `${Math.max(8, (w / top) * 100)}%` }}
                      title={`${w} wpm`}
                    />
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">Last {speeds.length} races, oldest first</p>
              </div>
            )}
          </>
        )}
      </Card>

      <Card icon={Trophy} title={`Race badges · ${earned} of ${badges.length}`}>
        <div className="space-y-2">
          {next.length > 0 ? next.map((b) => <BadgeTile key={b.id} badge={b} />) : <p className="text-sm text-muted-foreground">You&apos;ve earned every race badge.</p>}
        </div>
      </Card>
    </div>
  )
}
