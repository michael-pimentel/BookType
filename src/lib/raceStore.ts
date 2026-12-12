// Race results kept in this browser (races aren't saved to an account yet)

import type { RaceTotals } from '@/lib/progression'
import type { Passage } from '@/lib/race'
import { deviceStorageAllowed } from '@/lib/consent'

export const RACE_STORE_KEY = 'bt_race'

export interface RaceSaved {
  best: number
  races: number
  recent: string[] // passage ids, newest last
  speeds: number[] // recent race speeds, newest last: sets how long races are
  perfect: number // races with no wrong keys
  daily: { date: string; best: number } | null // best on today's challenge passage
}

export const EMPTY_RACE: RaceSaved = { best: 0, races: 0, recent: [], speeds: [], perfect: 0, daily: null }

export function readRaceSaved(): RaceSaved {
  try {
    const s = JSON.parse(localStorage.getItem(RACE_STORE_KEY) || 'null')
    if (s && typeof s.best === 'number' && typeof s.races === 'number' && Array.isArray(s.recent)) {
      const speeds = Array.isArray(s.speeds) ? s.speeds.filter((n: unknown) => typeof n === 'number' && n > 0) : []
      const perfect = typeof s.perfect === 'number' && s.perfect >= 0 ? s.perfect : 0
      const daily =
        s.daily && typeof s.daily.date === 'string' && typeof s.daily.best === 'number' ? { date: s.daily.date, best: s.daily.best } : null
      return { best: s.best, races: s.races, recent: s.recent, speeds, perfect, daily }
    }
  } catch {}
  return { ...EMPTY_RACE }
}

export function writeRaceSaved(s: RaceSaved) {
  if (!deviceStorageAllowed()) return // turned off in cookie preferences
  try {
    localStorage.setItem(RACE_STORE_KEY, JSON.stringify(s))
  } catch {}
}

export const raceTotals = (s: RaceSaved): RaceTotals => ({ races: s.races, best: s.best, perfect: s.perfect })

/** Today as YYYY-MM-DD (UTC, so everyone gets the same daily passage) */
export const todayKey = () => new Date().toISOString().slice(0, 10)

/** The same passage for everyone on a given day */
export function dailyIndex(date: string, count: number): number {
  let h = 2166136261
  for (const ch of date) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return (h >>> 0) % Math.max(1, count)
}

/** Daily challenges are whole passages of at least this many words */
export const DAILY_MIN_WORDS = 50

/** Today's challenge: the same full-length passage for everyone */
export function dailyPassage(passages: Passage[], date: string): Passage {
  const long = passages.filter((p) => p.text.split(' ').length >= DAILY_MIN_WORDS)
  const pool = long.length > 0 ? long : passages
  return pool[dailyIndex(date, pool.length)]
}
