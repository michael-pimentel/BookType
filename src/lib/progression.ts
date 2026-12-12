// ============================================================================
// Progression: levels, badges and the daily goal.
//
// Everything is worked out from numbers the app already keeps (typing
// sessions, finished books, active days, race results), so nothing new has
// to be stored and old typing counts straight away.
//
//   XP        1 per word typed in a book + 250 per book finished
//   Levels    level n needs 50·n·(n-1) XP in total: 100 for level 2,
//             1,000 for level 5, 4,500 for level 10, 19,000 for level 20
//   Badges    milestones for words, books, streaks, speed, accuracy, time,
//             and (kept in this browser) races
//   Daily     a word goal for today; typing on consecutive days is the streak
// ============================================================================

export const XP_PER_BOOK = 250
export const DAILY_GOAL_WORDS = 500

/** What the book badges and XP are worked out from */
export interface ReaderTotals {
  words: number
  booksFinished: number
  /** Fastest sitting of 50+ words */
  bestWpm: number
  /** Overall accuracy, 0-100 */
  accuracy: number
  activeMs: number
  longestStreak: number
}

/** Everything the progression UI needs about one reader, as of now */
export interface ReaderSnapshot {
  totals: ReaderTotals
  /** Current run of days with typing (UTC days, ending today or yesterday) */
  streak: number
  /** Words typed today (UTC) */
  todayWords: number
  /** Missed days just covered by a streak freeze (premium) */
  frozen?: number
}

export interface RaceTotals {
  races: number
  best: number
  /** Races finished with no wrong keys */
  perfect: number
}

export const EMPTY_TOTALS: ReaderTotals = { words: 0, booksFinished: 0, bestWpm: 0, accuracy: 0, activeMs: 0, longestStreak: 0 }

export function xpFrom(t: Pick<ReaderTotals, 'words' | 'booksFinished'>): number {
  return Math.max(0, Math.floor(t.words)) + Math.max(0, t.booksFinished) * XP_PER_BOOK
}

/** Total XP needed to reach `level` */
export function xpForLevel(level: number): number {
  return 50 * level * (level - 1)
}

export interface Level {
  level: number
  title: string
  /** XP into this level, and the size of the level */
  into: number
  span: number
  /** XP still needed for the next level */
  toNext: number
}

const TITLES: [number, string][] = [
  [1, 'Reader'],
  [3, 'Page Turner'],
  [6, 'Bookworm'],
  [10, 'Scholar'],
  [15, 'Wordsmith'],
  [20, 'Librarian'],
  [30, 'Sage'],
  [40, 'Laureate'],
  [50, 'Living Legend'],
]

export function titleFor(level: number): string {
  let title = TITLES[0][1]
  for (const [from, t] of TITLES) if (level >= from) title = t
  return title
}

export function levelFor(xp: number): Level {
  // Solve 50·n·(n-1) <= xp for the largest n
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * Math.max(0, xp)) / 50)) / 2))
  while (xpForLevel(level + 1) <= xp) level++
  while (level > 1 && xpForLevel(level) > xp) level--
  const base = xpForLevel(level)
  const span = xpForLevel(level + 1) - base
  return { level, title: titleFor(level), into: xp - base, span, toNext: base + span - xp }
}

// ---- badges ---------------------------------------------------------------

export type BadgeGroup = 'Words' | 'Books' | 'Streaks' | 'Speed' | 'Craft' | 'Races'

export interface Badge {
  id: string
  name: string
  group: BadgeGroup
  /** How to earn it, shown on locked badges */
  goal: string
  /** Progress towards it: [have, need] */
  progress: [number, number]
  earned: boolean
}

interface Def<T> {
  id: string
  name: string
  group: BadgeGroup
  goal: string
  need: number
  have: (t: T) => number
}

const fmt = (n: number) => n.toLocaleString('en-US')

const words = (n: number, id: string, name: string): Def<ReaderTotals> => ({
  id, name, group: 'Words', goal: `Type ${fmt(n)} words`, need: n, have: (t) => t.words,
})

const READER_BADGES: Def<ReaderTotals>[] = [
  words(100, 'words-100', 'First Page'),
  words(1_000, 'words-1k', 'Short Story'),
  words(10_000, 'words-10k', 'Novella'),
  words(50_000, 'words-50k', 'Novel'),
  words(100_000, 'words-100k', 'Epic'),
  words(500_000, 'words-500k', 'The Library'),
  { id: 'books-1', name: 'The End', group: 'Books', goal: 'Finish a book', need: 1, have: (t) => t.booksFinished },
  { id: 'books-5', name: 'Bookshelf', group: 'Books', goal: 'Finish 5 books', need: 5, have: (t) => t.booksFinished },
  { id: 'books-10', name: 'Well Read', group: 'Books', goal: 'Finish 10 books', need: 10, have: (t) => t.booksFinished },
  { id: 'streak-3', name: 'Habit', group: 'Streaks', goal: 'Type 3 days in a row', need: 3, have: (t) => t.longestStreak },
  { id: 'streak-7', name: 'Week of Words', group: 'Streaks', goal: 'Type 7 days in a row', need: 7, have: (t) => t.longestStreak },
  { id: 'streak-30', name: 'Month of Pages', group: 'Streaks', goal: 'Type 30 days in a row', need: 30, have: (t) => t.longestStreak },
  { id: 'wpm-40', name: 'Steady', group: 'Speed', goal: '40 WPM over 50+ words', need: 40, have: (t) => t.bestWpm },
  { id: 'wpm-60', name: 'Quick', group: 'Speed', goal: '60 WPM over 50+ words', need: 60, have: (t) => t.bestWpm },
  { id: 'wpm-80', name: 'Swift', group: 'Speed', goal: '80 WPM over 50+ words', need: 80, have: (t) => t.bestWpm },
  { id: 'wpm-100', name: 'Lightning', group: 'Speed', goal: '100 WPM over 50+ words', need: 100, have: (t) => t.bestWpm },
  {
    id: 'accuracy', name: 'Clean Copy', group: 'Craft', goal: '97% accuracy over 2,000+ words', need: 2_000,
    // Only counts once the accuracy is there; progress is the words towards it
    have: (t) => (t.accuracy >= 97 ? t.words : Math.min(t.words, 1_999)),
  },
  { id: 'time-1h', name: 'An Hour In', group: 'Craft', goal: 'Type for an hour in total', need: 60, have: (t) => t.activeMs / 60_000 },
  { id: 'time-10h', name: 'Devoted', group: 'Craft', goal: 'Type for 10 hours in total', need: 600, have: (t) => t.activeMs / 60_000 },
]

const RACE_BADGES: Def<RaceTotals>[] = [
  { id: 'race-1', name: 'Off the Line', group: 'Races', goal: 'Finish a race', need: 1, have: (r) => r.races },
  { id: 'race-10', name: 'Regular', group: 'Races', goal: 'Finish 10 races', need: 10, have: (r) => r.races },
  { id: 'race-50', name: 'Road Warrior', group: 'Races', goal: 'Finish 50 races', need: 50, have: (r) => r.races },
  { id: 'race-60', name: 'Past the Clerk', group: 'Races', goal: 'Race at 60 WPM', need: 60, have: (r) => r.best },
  { id: 'race-90', name: 'Past the Stenographer', group: 'Races', goal: 'Race at 90 WPM', need: 90, have: (r) => r.best },
  { id: 'race-120', name: '120 Club', group: 'Races', goal: 'Race at 120 WPM', need: 120, have: (r) => r.best },
  { id: 'race-perfect', name: 'Flawless', group: 'Races', goal: 'Finish a race with no wrong keys', need: 1, have: (r) => r.perfect },
]

function evaluate<T>(defs: Def<T>[], t: T): Badge[] {
  return defs.map((d) => {
    const have = Math.max(0, d.have(t))
    return {
      id: d.id,
      name: d.name,
      group: d.group,
      goal: d.goal,
      progress: [Math.min(have, d.need), d.need],
      earned: have >= d.need,
    }
  })
}

export const readerBadges = (t: ReaderTotals) => evaluate(READER_BADGES, t)
export const raceBadges = (r: RaceTotals) => evaluate(RACE_BADGES, r)

/** Badges earned in `after` that weren't in `before` */
export function newlyEarned(before: Badge[], after: Badge[]): Badge[] {
  const had = new Set(before.filter((b) => b.earned).map((b) => b.id))
  return after.filter((b) => b.earned && !had.has(b.id))
}

// ---- streaks --------------------------------------------------------------

const DAY = 86_400_000
const dayNumber = (iso: string) => Math.floor(Date.parse(iso + 'T00:00:00Z') / DAY)

/**
 * Current and longest run of consecutive days (YYYY-MM-DD, any order).
 * The current streak still counts if the last day typed was yesterday.
 */
export function streaks(days: string[], today: string): { current: number; longest: number } {
  const nums = [...new Set(days.map(dayNumber).filter(Number.isFinite))].sort((a, b) => a - b)
  let longest = 0
  let run = 0
  for (let i = 0; i < nums.length; i++) {
    run = i > 0 && nums[i] === nums[i - 1] + 1 ? run + 1 : 1
    longest = Math.max(longest, run)
  }
  const t = dayNumber(today)
  const set = new Set(nums)
  let d = set.has(t) ? t : t - 1
  let current = 0
  while (set.has(d)) {
    current++
    d--
  }
  return { current, longest }
}

// ---- live (while typing) --------------------------------------------------

export interface LiveSession {
  /** Characters typed since the page loaded (not counting skips) */
  chars: number
  activeMs: number
  /** Speed of the current sitting, if it's long enough to count */
  wpm: number | null
  /** Finished the book for the first time just now */
  finishedBook: boolean
}

/**
 * The reader's totals with what they've typed since the page loaded, so
 * levels, badges and the daily goal move as they type.
 */
export function liveTotals(base: ReaderSnapshot, s: LiveSession): ReaderSnapshot {
  const words = s.chars / 5
  // Typing today extends a streak that ended yesterday
  const streak = words > 0 && base.todayWords === 0 ? base.streak + 1 : base.streak
  return {
    totals: {
      words: base.totals.words + words,
      booksFinished: base.totals.booksFinished + (s.finishedBook ? 1 : 0),
      // Same rule as the profile's "best sitting": 50 words or more
      bestWpm: s.wpm !== null && s.chars >= 250 ? Math.max(base.totals.bestWpm, s.wpm) : base.totals.bestWpm,
      accuracy: base.totals.accuracy,
      activeMs: base.totals.activeMs + s.activeMs,
      longestStreak: Math.max(base.totals.longestStreak, streak),
    },
    streak,
    todayWords: base.todayWords + words,
  }
}

// ---- streak freezes ------------------------------------------------------

/**
 * The missed days a streak freeze would bridge: the days between the last day
 * typed and yesterday, if there are one or two of them and there's a streak
 * worth saving (2+ days). Empty if nothing needs freezing.
 */
export function daysToFreeze(days: string[], today: string): string[] {
  const set = new Set(days)
  const t = dayNumber(today)
  // Already typed today or yesterday: the streak is alive
  if (set.has(today) || set.has(isoDay(t - 1))) return []
  for (const gap of [2, 3]) {
    const last = t - gap // the last day typed would be this one
    if (!set.has(isoDay(last))) continue
    if (!set.has(isoDay(last - 1))) return [] // a one-day streak isn't worth a freeze
    const out: string[] = []
    for (let d = last + 1; d < t; d++) out.push(isoDay(d))
    return out
  }
  return []
}

function isoDay(n: number): string {
  return new Date(n * DAY).toISOString().slice(0, 10)
}
