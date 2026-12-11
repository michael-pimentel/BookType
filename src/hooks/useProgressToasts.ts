'use client'

import { useEffect, useRef } from 'react'
import { useToast } from '@/hooks/use-toast'
import { DAILY_GOAL_WORDS, levelFor, readerBadges, type ReaderSnapshot } from '@/lib/progression'

/**
 * Celebrate progress while typing: a new level, a badge, the daily goal.
 * Only changes after the page loaded count, so nothing pops up on arrival.
 */
export function useProgressToasts(live: ReaderSnapshot | null, xp: number) {
  const { toast } = useToast()
  const level = levelFor(xp).level
  const earned = live ? readerBadges(live.totals).filter((b) => b.earned) : []
  const earnedKey = earned.map((b) => b.id).join(',')
  const goalMet = !!live && live.todayWords >= DAILY_GOAL_WORDS

  const seen = useRef<{ level: number; badges: Set<string>; goalMet: boolean } | null>(null)

  useEffect(() => {
    if (!live) return
    const ids = new Set(earnedKey ? earnedKey.split(',') : [])
    const prev = seen.current
    seen.current = { level, badges: ids, goalMet }
    if (!prev) return

    if (level > prev.level) {
      const l = levelFor(xp)
      toast({ title: `Level ${l.level}: ${l.title}`, description: `${l.span.toLocaleString('en-US')} XP to the next level. Keep going!` })
    }
    for (const b of readerBadges(live.totals)) {
      if (b.earned && !prev.badges.has(b.id)) toast({ title: `Badge earned: ${b.name}`, description: b.goal })
    }
    if (goalMet && !prev.goalMet) {
      toast({ title: 'Daily goal met', description: `${DAILY_GOAL_WORDS} words today. Come back tomorrow to keep your streak going.` })
    }
    // `live` changes every keystroke; only the derived values matter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, earnedKey, goalMet])
}
