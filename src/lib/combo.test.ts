import { describe, expect, it } from 'vitest'
import { heatFor, heatProgress } from './combo'

describe('combo heat', () => {
  it('climbs through the stages', () => {
    expect(heatFor(0).level).toBe(0)
    expect(heatFor(9).level).toBe(0)
    expect(heatFor(10).level).toBe(1)
    expect(heatFor(49).name).toBe('Heating up')
    expect(heatFor(100).name).toBe('On fire')
    expect(heatFor(5000)).toMatchObject({ level: 5, name: 'Blazing', next: null })
  })

  it('measures the way to the next stage', () => {
    expect(heatProgress(0)).toBe(0)
    expect(heatProgress(75)).toBe(0.5)
    expect(heatProgress(999)).toBe(1)
  })
})
