'use client'

// Levels, badges and the daily goal (see src/lib/progression.ts)

import { BookCheck, BookOpen, Flag, Flame, Lock, Snowflake, Target, Zap, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DAILY_GOAL_WORDS, levelFor, type Badge, type BadgeGroup } from '@/lib/progression'

const GROUP_ICON: Record<BadgeGroup, LucideIcon> = {
  Words: BookOpen,
  Books: BookCheck,
  Streaks: Flame,
  Speed: Zap,
  Craft: Target,
  Races: Flag,
}

const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

/** Level number in a small round badge */
export function LevelMark({ level, className }: { level: number; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold tabular-nums text-primary-foreground',
        className
      )}
      aria-label={`Level ${level}`}
    >
      {level}
    </span>
  )
}

function Bar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('h-1.5 overflow-hidden rounded-full bg-muted', className)}>
      <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
    </div>
  )
}

/** Level, title and XP bar. `compact` fits in a stats row. */
export function LevelProgress({ xp, compact = false }: { xp: number; compact?: boolean }) {
  const l = levelFor(xp)
  if (compact) {
    return (
      <span className="flex items-center gap-2" title={`${l.title} · ${fmt(l.toNext)} XP to level ${l.level + 1} (1 XP per word, ${fmt(250)} per book finished)`}>
        <LevelMark level={l.level} className="h-5 min-w-5 text-[10px]" />
        <Bar value={l.into / l.span} className="w-16" />
        <span className="tabular-nums">{fmt(l.into)}/{fmt(l.span)} XP</span>
      </span>
    )
  }
  return (
    <div className="flex items-center gap-4">
      <LevelMark level={l.level} className="h-12 min-w-12 text-lg" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-semibold text-foreground">Level {l.level} · {l.title}</span>
          <span className="text-xs tabular-nums text-muted-foreground">{fmt(xp)} XP</span>
        </div>
        <Bar value={l.into / l.span} className="mt-2 h-2" />
        <p className="mt-1.5 text-xs text-muted-foreground">
          {fmt(l.toNext)} XP to level {l.level + 1}. You get 1 XP for every word you type in a book and 250 for every book you finish.
        </p>
      </div>
    </div>
  )
}

/** Today's words against the daily goal, with the streak */
export function DailyGoal({ words, streak, frozen = 0, goal = DAILY_GOAL_WORDS }: { words: number; streak: number; frozen?: number; goal?: number }) {
  const met = words >= goal
  return (
    <span className="flex items-center gap-2" title={met ? 'Daily goal met. Come back tomorrow to keep your streak.' : `Type ${fmt(goal)} words a day. Typing any day keeps your streak going.`}>
      <span className={cn('tabular-nums', met && 'font-medium text-primary')}>
        Today {fmt(Math.min(words, 99_999))}/{fmt(goal)} words
      </span>
      {streak > 0 && (
        <span className="flex items-center gap-0.5 text-orange-600 dark:text-orange-400">
          <Flame className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="tabular-nums">{streak}</span>
          <span className="sr-only">day streak</span>
        </span>
      )}
      {frozen > 0 && (
        <span
          className="flex items-center gap-0.5 text-sky-600 dark:text-sky-400"
          title={`A streak freeze covered ${frozen === 1 ? 'the day' : `${frozen} days`} you missed, so your streak carries on.`}
        >
          <Snowflake className="h-3.5 w-3.5" aria-hidden="true" /> saved
        </span>
      )}
    </span>
  )
}

export function BadgeTile({ badge }: { badge: Badge }) {
  const Icon = GROUP_ICON[badge.group]
  const [have, need] = badge.progress
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-lg border p-3',
        badge.earned ? 'border-primary/30 bg-primary/5' : 'bg-muted/30'
      )}
    >
      <span
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
          badge.earned ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground/70'
        )}
      >
        {badge.earned ? <Icon className="h-4 w-4" /> : <Lock className="h-3.5 w-3.5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-sm font-medium', badge.earned ? 'text-foreground' : 'text-muted-foreground')}>{badge.name}</p>
        <p className="text-xs text-muted-foreground">{badge.goal}</p>
        {!badge.earned && have > 0 && <Bar value={have / need} className="mt-1.5 h-1" />}
      </div>
    </div>
  )
}

export function BadgeGrid({ badges }: { badges: Badge[] }) {
  // Earned first, then the closest to being earned
  const sorted = [...badges].sort(
    (a, b) => Number(b.earned) - Number(a.earned) || b.progress[0] / b.progress[1] - a.progress[0] / a.progress[1]
  )
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {sorted.map((b) => <BadgeTile key={b.id} badge={b} />)}
    </div>
  )
}
