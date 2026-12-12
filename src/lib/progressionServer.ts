import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { num } from '@/types'
import { daysToFreeze, streaks, type ReaderSnapshot, type ReaderTotals } from '@/lib/progression'

/** Reader totals from a get_user_stats row and the days they typed */
export function totalsFrom(stats: unknown, days: string[]): { totals: ReaderTotals; streak: number } {
  const s = (stats ?? {}) as Record<string, unknown>
  const { current, longest } = streaks(days, new Date().toISOString().slice(0, 10))
  return {
    totals: {
      words: Math.round(num(s.chars_typed) / 5),
      booksFinished: num(s.books_completed),
      bestWpm: num(s.best_wpm),
      accuracy: num(s.keystrokes) > 0 ? num(s.accuracy) : 0,
      activeMs: num(s.active_ms),
      longestStreak: longest,
    },
    streak: current,
  }
}

export async function loadReaderSnapshot(supabase: SupabaseClient, userId: string): Promise<ReaderSnapshot> {
  const frozen = await freezeMissedDays(supabase, userId)
  const [stats, days, today] = await Promise.all([
    supabase.rpc('get_user_stats', { p_user_id: userId }).single(),
    supabase.rpc('get_user_active_days', { p_user_id: userId, p_tz: 'UTC' }),
    supabase.rpc('get_user_activity', { p_user_id: userId, p_days: 1, p_tz: 'UTC' }),
  ])
  const todayRow = ((today.data ?? []) as { chars_typed: unknown }[]).at(-1)
  return {
    ...totalsFrom(stats.data, ((days.data ?? []) as { day: string }[]).map((d) => d.day)),
    todayWords: Math.round(num(todayRow?.chars_typed) / 5),
    frozen,
  }
}

/**
 * Premium streak freezes: if the reader missed one or two days, freeze them
 * so the streak carries on. The database only allows it for premium members,
 * two per 30 days. Returns how many days were frozen (0 if none or not allowed).
 */
async function freezeMissedDays(supabase: SupabaseClient, userId: string): Promise<number> {
  const { data } = await supabase.rpc('get_user_active_days', { p_user_id: userId, p_tz: 'UTC' })
  const missed = daysToFreeze(((data ?? []) as { day: string }[]).map((d) => d.day), new Date().toISOString().slice(0, 10))
  if (missed.length === 0) return 0
  const { data: n, error } = await supabase.rpc('use_streak_freezes', { p_days: missed })
  return error ? 0 : Number(n) || 0
}
