'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { levelFor, streaks, xpFrom } from '@/lib/progression'
import { num } from '@/types'

/**
 * Level and streak for the header. Fetched when the reader signs in and
 * again when they leave a book (so a sitting's words show up).
 */
export function useReaderBadge(userId: string | null): { level: number; title: string; streak: number } | null {
  const [badge, setBadge] = useState<{ level: number; title: string; streak: number } | null>(null)
  const pathname = usePathname()
  const onBook = pathname?.startsWith('/type/') ?? false

  useEffect(() => {
    if (!userId) {
      setBadge(null)
      return
    }
    if (onBook) return
    let cancelled = false
    Promise.all([
      supabase.rpc('get_user_stats', { p_user_id: userId }).single(),
      supabase.rpc('get_user_active_days', { p_user_id: userId, p_tz: 'UTC' }),
    ]).then(([stats, days]) => {
      if (cancelled || stats.error) return
      const s = (stats.data ?? {}) as Record<string, unknown>
      const l = levelFor(xpFrom({ words: Math.round(num(s.chars_typed) / 5), booksFinished: num(s.books_completed) }))
      const dayList = ((days.data ?? []) as { day: string }[]).map((d) => d.day)
      const { current } = streaks(dayList, new Date().toISOString().slice(0, 10))
      setBadge({ level: l.level, title: l.title, streak: current })
    })
    return () => {
      cancelled = true
    }
  }, [userId, onBook])

  return badge
}
