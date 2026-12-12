import { describe, expect, it } from 'vitest'
import passages from '@/data/passages.json'
import { fitToPace, pacerProgress, paceFrom, pickPassage, placeOf, raceWpm, windowCut, type Passage } from './race'
import { isTypeable } from './text'

const p = (id: string): Passage => ({ id, bookId: 'b', title: 't', author: 'a', text: 'x' })

describe('race helpers', () => {
  it('computes wpm and pacer progress', () => {
    expect(raceWpm(300, 60_000)).toBe(60)
    expect(raceWpm(10, 0)).toBe(0)
    expect(pacerProgress(60, 30_000, 300)).toBe(0.5)
    expect(pacerProgress(60, 120_000, 300)).toBe(1)
  })

  it('places you among the pacers', () => {
    expect(placeOf(100, [35, 60, 90])).toBe(1)
    expect(placeOf(70, [35, 60, 90])).toBe(2)
    expect(placeOf(20, [35, 60, 90])).toBe(4)
  })

  it('avoids recent passages until it runs out', () => {
    const all = [p('a'), p('b'), p('c')]
    expect(pickPassage(all, ['a', 'b'], () => 0).id).toBe('c')
    // all recent: anything but the very last one
    for (let i = 0; i < 10; i++) expect(pickPassage(all, ['a', 'b', 'c'], Math.random).id).not.toBe('c')
  })
})

describe('passages.json', () => {
  it('has plenty of complete, typeable passages', () => {
    expect(passages.length).toBeGreaterThanOrEqual(25)
    for (const x of passages) {
      expect(x.text.length).toBeGreaterThan(50)
      expect(x.text).toMatch(/[.!?]["'’”)]*$/)
      expect(x.text).not.toMatch(/\s{2,}|\n/)
      for (const ch of x.text) expect(isTypeable(ch) || ch === 'â').toBe(true)
    }
    expect(new Set(passages.map((x) => x.id)).size).toBe(passages.length)
  })
})

describe('fitToPace', () => {
  const tale = passages.find((x) => x.title === 'A Tale of Two Cities')!.text
  const seconds = (text: string, wpm: number) => (text.length / 5 / wpm) * 60

  it('cuts every passage to a clean prefix ending a sentence', () => {
    for (const wpm of [25, 45, 70, 100, 140]) {
      for (const x of passages) {
        const cut = fitToPace(x.text, wpm)
        expect(x.text.startsWith(cut.replace(/\.(["'’”)]*)$/, ''))).toBe(true)
        expect(cut).toMatch(/[.!?]["'’”)]*$/)
        const fit = windowCut(x.text, wpm)
        if (fit) expect(cut).toBe(fit)
      }
    }
  })

  it('has plenty of passages that fit 20-30 seconds at every common speed', () => {
    for (const wpm of [25, 35, 45, 60, 80, 100, 130, 160]) {
      const fits = passages.map((x) => windowCut(x.text, wpm)).filter((c): c is string => c !== null)
      expect(fits.length).toBeGreaterThanOrEqual(10)
      for (const cut of fits) {
        expect(seconds(cut, wpm)).toBeGreaterThanOrEqual(19.9)
        expect(seconds(cut, wpm)).toBeLessThanOrEqual(30.1)
        expect(cut).toMatch(/[.!?]["'’”)]*$/)
      }
    }
  })

  it('picks a fitting passage when given a pace', () => {
    for (let i = 0; i < 30; i++) {
      const p = pickPassage(passages, [], Math.random, 70)
      expect(windowCut(p.text, 70)).not.toBeNull()
    }
  })

  it('grows with speed', () => {
    expect(fitToPace(tale, 120).length).toBeGreaterThan(fitToPace(tale, 40).length)
  })

  it('ends on a sentence or a tidy clause', () => {
    // Long first sentence: falls back to a clause, which ends with a full stop
    expect(fitToPace(tale, 45)).toMatch(/^It was the best of times, .*\.$/)
    expect(fitToPace(tale, 45)).not.toMatch(/,\.$/)
  })

  it('works out pace from recent races', () => {
    expect(paceFrom([])).toBe(45)
    expect(paceFrom([10, 50, 60, 70, 80, 90])).toBe(70)
  })
})

describe('daily challenge', () => {
  it('is a full passage of at least 50 words, the same all day', async () => {
    const { dailyPassage, DAILY_MIN_WORDS } = await import('./raceStore')
    for (const date of ['2026-12-11', '2026-12-12', '2027-01-01', '2027-06-30']) {
      const d = dailyPassage(passages as Passage[], date)
      expect(d.text.split(' ').length).toBeGreaterThanOrEqual(DAILY_MIN_WORDS)
      expect(dailyPassage(passages as Passage[], date).id).toBe(d.id)
    }
  })
})
