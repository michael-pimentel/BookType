import { describe, expect, it } from 'vitest'
import passages from '@/data/passages.json'
import { pacerProgress, pickPassage, placeOf, raceWpm, type Passage } from './race'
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
