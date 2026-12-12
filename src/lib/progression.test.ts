import { describe, expect, it } from 'vitest'
import { EMPTY_TOTALS, levelFor, liveTotals, newlyEarned, raceBadges, readerBadges, streaks, xpForLevel, xpFrom } from './progression'

describe('levels', () => {
  it('starts at level 1 and needs 100 XP for level 2', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, into: 0, span: 100, toNext: 100, title: 'Reader' })
    expect(levelFor(99).level).toBe(1)
    expect(levelFor(100)).toMatchObject({ level: 2, into: 0, span: 200 })
  })

  it('lands exactly on every level boundary', () => {
    for (let n = 1; n <= 80; n++) {
      expect(levelFor(xpForLevel(n)).level).toBe(n)
      expect(levelFor(xpForLevel(n + 1) - 1).level).toBe(n)
    }
  })

  it('names levels', () => {
    expect(levelFor(xpForLevel(6)).title).toBe('Bookworm')
    expect(levelFor(xpForLevel(50)).title).toBe('Living Legend')
  })

  it('gives XP for words and finished books', () => {
    expect(xpFrom({ words: 1234.9, booksFinished: 2 })).toBe(1734)
  })
})

describe('badges', () => {
  it('earns word badges at their thresholds and shows progress', () => {
    const b = readerBadges({ ...EMPTY_TOTALS, words: 1500 })
    expect(b.find((x) => x.id === 'words-1k')).toMatchObject({ earned: true })
    expect(b.find((x) => x.id === 'words-10k')).toMatchObject({ earned: false, progress: [1500, 10000] })
  })

  it('needs both the words and the accuracy for Clean Copy', () => {
    const find = (t: Partial<typeof EMPTY_TOTALS>) => readerBadges({ ...EMPTY_TOTALS, ...t }).find((x) => x.id === 'accuracy')!
    expect(find({ words: 5000, accuracy: 95 }).earned).toBe(false)
    expect(find({ words: 1000, accuracy: 99 }).earned).toBe(false)
    expect(find({ words: 2000, accuracy: 97 }).earned).toBe(true)
  })

  it('lists only the badges that are new', () => {
    const before = raceBadges({ races: 9, best: 55, perfect: 0 })
    const after = raceBadges({ races: 10, best: 62, perfect: 0 })
    expect(newlyEarned(before, after).map((b) => b.id)).toEqual(['race-10', 'race-60'])
  })
})

describe('streaks', () => {
  it('counts the current run ending today or yesterday, and the longest', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-08', '2026-12-09', '2026-12-10']
    expect(streaks(days, '2026-12-10')).toEqual({ current: 3, longest: 4 })
    expect(streaks(days, '2026-12-11')).toEqual({ current: 3, longest: 4 })
    expect(streaks(days, '2026-12-12')).toEqual({ current: 0, longest: 4 })
    expect(streaks([], '2026-12-12')).toEqual({ current: 0, longest: 0 })
  })

  it('ignores duplicates and order', () => {
    expect(streaks(['2026-01-02', '2026-01-01', '2026-01-02'], '2026-01-02')).toEqual({ current: 2, longest: 2 })
  })
})

describe('live totals', () => {
  const base = { totals: { ...EMPTY_TOTALS, words: 990, longestStreak: 2, bestWpm: 50 }, streak: 2, todayWords: 0 }
  it('adds the words typed so far and extends the streak on the first words today', () => {
    const live = liveTotals(base, { chars: 100, activeMs: 1000, wpm: 70, finishedBook: false })
    expect(live.totals.words).toBe(1010)
    expect(live.streak).toBe(3)
    expect(live.totals.longestStreak).toBe(3)
    expect(live.todayWords).toBe(20)
    // 20 words is too short a sitting to count as a best speed
    expect(live.totals.bestWpm).toBe(50)
  })
  it('counts a long enough sitting towards the best speed, and a finished book', () => {
    const live = liveTotals(base, { chars: 300, activeMs: 1000, wpm: 70, finishedBook: true })
    expect(live.totals.bestWpm).toBe(70)
    expect(live.totals.booksFinished).toBe(1)
  })
  it('leaves the streak alone if they already typed today', () => {
    expect(liveTotals({ ...base, todayWords: 5 }, { chars: 100, activeMs: 0, wpm: null, finishedBook: false }).streak).toBe(2)
  })
})

describe('streak freezes', () => {
  it('bridges one or two missed days before today', async () => {
    const { daysToFreeze } = await import('./progression')
    const run = ['2026-12-05', '2026-12-06', '2026-12-07']
    expect(daysToFreeze(run, '2026-12-08')).toEqual([]) // typed yesterday
    expect(daysToFreeze(run, '2026-12-09')).toEqual(['2026-12-08'])
    expect(daysToFreeze(run, '2026-12-10')).toEqual(['2026-12-08', '2026-12-09'])
    expect(daysToFreeze(run, '2026-12-11')).toEqual([]) // three missed: too many
    expect(daysToFreeze(['2026-12-07'], '2026-12-09')).toEqual([]) // nothing worth saving
    expect(daysToFreeze([...run, '2026-12-09'], '2026-12-09')).toEqual([])
  })
})
