'use client'

// The race track: one lane per racer, each with a token that glides towards
// a gilt finish line. Used by solo races (you, your best, the pacers) and
// live races with friends.

import { BookOpen, Ghost } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface Lane {
  key: string
  name: string
  kind: 'you' | 'friend' | 'pacer' | 'ghost'
  /** 0–1 */
  progress: number
  wpm: number | null
  /** 1-based finishing place, once finished */
  place?: number | null
  /** Shown dimmed (left the room) */
  gone?: boolean
}

const PLACE_STYLE = ['bg-gilt text-gilt-foreground', 'bg-[#C9CED6] text-[#2B2118]', 'bg-[#C98B5A] text-[#2B2118]']
const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?'
  )
}

export function RaceTrack({ lanes, className }: { lanes: Lane[]; className?: string }) {
  return (
    <div className={cn('rounded-2xl border bg-card px-4 py-3 shadow-sm sm:px-5', className)} role="list" aria-label="Race track">
      {lanes.map((l, i) => {
        const p = Math.min(1, Math.max(0, l.progress))
        const finished = l.place != null
        return (
          <div
            key={l.key}
            role="listitem"
            className={cn('flex items-center gap-3 py-1.5', i > 0 && 'border-t border-dashed border-border/70', l.gone && 'opacity-45')}
          >
            <span
              className={cn(
                'w-20 shrink-0 truncate text-sm sm:w-28',
                l.kind === 'you' ? 'font-semibold text-foreground' : 'text-muted-foreground'
              )}
              title={l.name}
            >
              {l.name}
            </span>

            {/* The lane: a dashed road, a trail behind the token and a finish line */}
            <div className="relative h-9 flex-1">
              <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 border-t-2 border-dotted border-border" />
              <div
                className={cn(
                  'absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full transition-[width] duration-300 ease-linear',
                  l.kind === 'you' ? 'bg-primary/35' : l.kind === 'friend' ? 'bg-[hsl(var(--chart-3)/0.35)]' : 'bg-foreground/10'
                )}
                style={{ width: `calc(${p} * (100% - 2rem) + 1rem)` }}
              />
              <div className="absolute inset-y-0 right-0 w-1.5 rounded-sm bg-[repeating-linear-gradient(0deg,hsl(var(--gilt))_0_4px,transparent_4px_8px)]" aria-hidden="true" />
              <div
                className="absolute top-1/2 -translate-y-1/2 transition-[left] duration-300 ease-linear"
                style={{ left: `calc(${p} * (100% - 2rem))` }}
              >
                <span
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full font-display text-[13px] font-semibold shadow-sm ring-2 ring-card',
                    l.kind === 'you' && 'bg-primary text-primary-foreground',
                    l.kind === 'friend' && 'bg-[hsl(var(--chart-3))] text-white',
                    l.kind === 'pacer' && 'bg-secondary text-secondary-foreground',
                    l.kind === 'ghost' && 'border-2 border-dashed border-muted-foreground/50 bg-card text-muted-foreground',
                    !finished && p > 0 && p < 1 && 'animate-[racer-bob_0.5s_ease-in-out_infinite]'
                  )}
                  aria-hidden="true"
                >
                  {l.kind === 'pacer' ? <BookOpen className="h-4 w-4" /> : l.kind === 'ghost' ? <Ghost className="h-4 w-4" /> : initials(l.name)}
                </span>
              </div>
            </div>

            <span className="flex w-16 shrink-0 justify-end text-xs tabular-nums sm:w-20">
              {finished ? (
                <span className={cn('rounded-full px-2 py-0.5 font-semibold', PLACE_STYLE[l.place! - 1] ?? 'bg-secondary text-foreground')}>
                  {ordinal(l.place!)}
                </span>
              ) : (
                <span className={l.kind === 'you' ? 'text-foreground' : 'text-muted-foreground'}>
                  {l.wpm === null ? '–' : `${Math.round(l.wpm)} wpm`}
                </span>
              )}
            </span>
            <span className="sr-only">
              {l.name}: {Math.round(p * 100)}% {finished ? `, finished ${ordinal(l.place!)}` : ''}
            </span>
          </div>
        )
      })}
    </div>
  )
}
