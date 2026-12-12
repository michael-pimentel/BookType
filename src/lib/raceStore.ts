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
  timed: Record<string, number> // timed tests: best net wpm by duration in seconds ("30": 72)
}

export const EMPTY_RACE: RaceSaved = { best: 0, races: 0, recent: [], speeds: [], perfect: 0, daily: null, timed: {} }

export function readRaceSaved(): RaceSaved {
  try {
    const s = JSON.parse(localStorage.getItem(RACE_STORE_KEY) || 'null')
    if (s && typeof s.best === 'number' && typeof s.races === 'number' && Array.isArray(s.recent)) {
      const speeds = Array.isArray(s.speeds) ? s.speeds.filter((n: unknown) => typeof n === 'number' && n > 0) : []
      const perfect = typeof s.perfect === 'number' && s.perfect >= 0 ? s.perfect : 0
      const daily =
        s.daily && typeof s.daily.date === 'string' && typeof s.daily.best === 'number' ? { date: s.daily.date, best: s.daily.best } : null
      const timed: Record<string, number> = {}
      if (s.timed && typeof s.timed === 'object') {
        for (const [k, v] of Object.entries(s.timed)) if (/^\d+$/.test(k) && typeof v === 'number' && v > 0) timed[k] = v
      }
      return { best: s.best, races: s.races, recent: s.recent, speeds, perfect, daily, timed }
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

/** Your best timed test at this length (0 if none yet) */
export const timedBest = (s: RaceSaved, seconds: number) => s.timed[String(seconds)] ?? 0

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

// ---- results saved to your account (signed in) -----------------------------

/** What get_race_totals() returns */
export interface AccountRaces {
  races: number
  best: number
  perfect: number
  timed: Record<string, number>
  dailyBest: number
}

export function parseAccountRaces(raw: unknown): AccountRaces | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const n = (v: unknown) => {
    const x = Number(v)
    return Number.isFinite(x) && x >= 0 ? x : 0
  }
  const timed: Record<string, number> = {}
  if (r.timed && typeof r.timed === 'object') {
    for (const [k, v] of Object.entries(r.timed)) if (/^\d+$/.test(k) && n(v) > 0) timed[k] = n(v)
  }
  return { races: n(r.races), best: n(r.best), perfect: n(r.perfect), timed, dailyBest: n(r.dailyBest) }
}

/**
 * This browser's results combined with your account's: the larger of each,
 * so nothing is lost whichever device (or storage setting) you raced on.
 */
export function mergeAccountRaces(local: RaceSaved, account: AccountRaces | null, today: string): RaceSaved {
  if (!account) return local
  const timed = { ...local.timed }
  for (const [k, v] of Object.entries(account.timed)) timed[k] = Math.max(timed[k] ?? 0, v)
  const localDaily = local.daily?.date === today ? local.daily.best : 0
  const dailyBest = Math.max(localDaily, account.dailyBest)
  return {
    ...local,
    races: Math.max(local.races, account.races),
    best: Math.max(local.best, account.best),
    perfect: Math.max(local.perfect, account.perfect),
    timed,
    daily: dailyBest > 0 ? { date: today, best: dailyBest } : local.daily,
  }
}

/** One finished race or timed test, as saved to race_results */
export interface RaceResultRow {
  kind: 'race' | 'timed'
  passage_id: string | null
  seconds: number | null
  wpm: number
  raw_wpm: number | null
  accuracy: number | null
  consistency: number | null
  duration_ms: number | null
  perfect: boolean
  is_daily: boolean
}

const clamp = (v: number | null, lo: number, hi: number) =>
  v === null || !Number.isFinite(v) ? null : Math.round(Math.min(hi, Math.max(lo, v)) * 100) / 100

/** Keep a row inside the table's limits (it refuses anything outside them) */
export function cleanRaceRow(r: RaceResultRow): RaceResultRow | null {
  if (!Number.isFinite(r.wpm) || r.wpm < 0 || r.wpm > 250) return null
  return {
    ...r,
    passage_id: r.passage_id ? r.passage_id.slice(0, 80) : null,
    wpm: clamp(r.wpm, 0, 250)!,
    raw_wpm: clamp(r.raw_wpm, 0, 400),
    accuracy: clamp(r.accuracy, 0, 100),
    consistency: clamp(r.consistency, 0, 100),
    duration_ms: r.duration_ms === null ? null : Math.round(Math.min(3_600_000, Math.max(0, r.duration_ms))),
  }
}
