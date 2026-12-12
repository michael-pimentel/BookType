import { describe, expect, it } from 'vitest'
import { consistency, perSecond, summarizeRun, timedWpm, type KeyEvent } from './runStats'

/** n correct keys spread evenly over [from, to) ms, continuing a count */
function keys(from: number, to: number, n: number, startCorrect = 0): KeyEvent[] {
  return Array.from({ length: n }, (_, i) => ({
    t: from + ((to - from) * i) / n,
    correct: startCorrect + i + 1,
    typed: true,
    error: false,
  }))
}

describe('perSecond', () => {
  it('buckets keys into whole seconds', () => {
    // 5 chars a second = 60 wpm, for 3 seconds
    const ev = [...keys(0, 1000, 5), ...keys(1000, 2000, 5, 5), ...keys(2000, 3000, 5, 10)]
    const s = perSecond(ev, 3000)
    expect(s.map((x) => x.second)).toEqual([1, 2, 3])
    for (const x of s) {
      expect(x.raw).toBeCloseTo(60)
      expect(x.wpm).toBeCloseTo(60)
      expect(x.errors).toBe(0)
    }
  })

  it('net is the running average, raw is each second on its own', () => {
    // 10 chars in the first second, nothing in the second
    const s = perSecond(keys(0, 1000, 10), 2000)
    expect(s[0].raw).toBeCloseTo(120)
    expect(s[1].raw).toBe(0)
    expect(s[1].wpm).toBeCloseTo(60) // 10 chars over 2 s
  })

  it('counts errors and backspaces correctly', () => {
    const ev: KeyEvent[] = [
      { t: 100, correct: 1, typed: true, error: false },
      { t: 200, correct: 1, typed: true, error: true },
      { t: 300, correct: 1, typed: false, error: false }, // backspace
      { t: 1500, correct: 2, typed: true, error: false },
    ]
    const s = perSecond(ev, 2000)
    expect(s[0].errors).toBe(1)
    expect(s[0].raw).toBeCloseTo(24) // 2 typed chars in 1 s
    expect(s[1].errors).toBe(0)
    expect(s[1].wpm).toBeCloseTo(12) // 2 correct chars in 2 s
  })

  it('folds a short last slice into the one before', () => {
    const s = perSecond(keys(0, 2200, 11), 2200)
    expect(s.map((x) => x.second)).toEqual([1, 2.2])
    // the second slice is 1.2 s long
    const inLast = 6 // keys at 1000..2000 ms
    expect(s[1].raw).toBeCloseTo(inLast / 5 / (1200 / 60000))
  })

  it('keeps a long enough last slice separate', () => {
    expect(perSecond(keys(0, 2600, 13), 2600).map((x) => x.second)).toEqual([1, 2, 2.6])
  })

  it('handles empty runs', () => {
    expect(perSecond([], 0)).toEqual([])
    expect(perSecond([], 2000).map((x) => x.wpm)).toEqual([0, 0])
  })
})

describe('consistency', () => {
  it('is 100 for perfectly even typing', () => {
    expect(consistency([60, 60, 60])).toBe(100)
  })

  it('is 100 minus the coefficient of variation', () => {
    // mean 50, population sd 10 -> cv 20%
    expect(consistency([40, 60, 40, 60])).toBeCloseTo(80)
  })

  it('stays within 0-100', () => {
    expect(consistency([0, 0, 0, 300])).toBe(0)
    expect(consistency([])).toBe(0)
    expect(consistency([0, 0])).toBe(0)
  })
})

describe('timedWpm', () => {
  it('uses the full duration and the 5-character word', () => {
    expect(timedWpm(150, 200, 30_000)).toEqual({ net: 60, raw: 80 })
    expect(timedWpm(600, 600, 120_000)).toEqual({ net: 60, raw: 60 })
    expect(timedWpm(10, 10, 0)).toEqual({ net: 0, raw: 0 })
  })
})

describe('summarizeRun', () => {
  it('puts the pieces together', () => {
    const ev = [...keys(0, 1000, 5), ...keys(1000, 2000, 5, 5)]
    const s = summarizeRun({ events: ev, durationMs: 2000, correctChars: 10, typedChars: 12, wrongChars: 1, extraChars: 1, accuracy: 90 })
    expect(s.wpm).toBeCloseTo(60)
    expect(s.raw).toBeCloseTo(72)
    expect(s.consistency).toBe(100)
    expect(s.seconds).toBe(2)
    expect(s.chars).toEqual({ correct: 10, incorrect: 1, extra: 1 })
    expect(s.perSecond).toHaveLength(2)
  })
})
