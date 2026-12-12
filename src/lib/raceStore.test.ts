import { describe, expect, it } from 'vitest'
import { cleanRaceRow, EMPTY_RACE, mergeAccountRaces, parseAccountRaces, type RaceResultRow } from './raceStore'

const today = '2026-12-12'

describe('account race results', () => {
  it('reads totals from the database, ignoring junk', () => {
    expect(parseAccountRaces({ races: 3, best: '72', perfect: 1, timed: { '30': 64, x: 5 }, dailyBest: 0 })).toEqual({
      races: 3, best: 72, perfect: 1, timed: { '30': 64 }, dailyBest: 0,
    })
    expect(parseAccountRaces(null)).toBeNull()
  })

  it('takes the larger of this browser and the account, so badges are never lost', () => {
    const local = { ...EMPTY_RACE, races: 2, best: 80, timed: { '15': 90 } }
    const merged = mergeAccountRaces(local, { races: 5, best: 70, perfect: 1, timed: { '15': 85, '60': 60 }, dailyBest: 66 }, today)
    expect(merged.races).toBe(5)
    expect(merged.best).toBe(80)
    expect(merged.perfect).toBe(1)
    expect(merged.timed).toEqual({ '15': 90, '60': 60 })
    expect(merged.daily).toEqual({ date: today, best: 66 })
  })

  it('works with nothing saved in the browser (device storage off)', () => {
    const merged = mergeAccountRaces(EMPTY_RACE, { races: 1, best: 50, perfect: 0, timed: {}, dailyBest: 0 }, today)
    expect(merged.races).toBe(1)
    expect(merged.daily).toBeNull()
  })

  it('keeps rows inside the table limits', () => {
    const row: RaceResultRow = {
      kind: 'race', passage_id: 'x'.repeat(100), seconds: null, wpm: 72.456, raw_wpm: 500, accuracy: 101,
      consistency: -3, duration_ms: 25_000.4, perfect: false, is_daily: false,
    }
    const c = cleanRaceRow(row)!
    expect(c.passage_id).toHaveLength(80)
    expect(c.wpm).toBe(72.46)
    expect(c.raw_wpm).toBe(400)
    expect(c.accuracy).toBe(100)
    expect(c.consistency).toBe(0)
    expect(c.duration_ms).toBe(25_000)
    expect(cleanRaceRow({ ...row, wpm: 300 })).toBeNull()
  })
})
