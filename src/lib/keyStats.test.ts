import { describe, expect, it } from 'vitest'
import { rateBin, totals, weakestKeys } from './keyStats'

describe('key stats', () => {
  const stats = { a: [95, 5] as [number, number], s: [180, 20] as [number, number], q: [3, 2] as [number, number], ' ': [50, 50] as [number, number], e: [300, 0] as [number, number] }

  it('ranks weak keys by miss rate, ignoring rare keys, space and perfect keys', () => {
    expect(weakestKeys(stats).map((k) => k.key)).toEqual(['s', 'a'])
  })

  it('bins rates for the heatmap', () => {
    expect([0, 0.009, 0.01, 0.03, 0.05, 0.5].map(rateBin)).toEqual([0, 0, 1, 2, 3, 4])
  })

  it('adds up totals', () => {
    expect(totals(stats)).toEqual({ presses: 705, misses: 77 })
  })
})
