import { describe, expect, it } from 'vitest'
import passages from '@/data/passages.json'
import { buildDrill, drillScore, sentencesOf } from './drills'

const sentences = sentencesOf((passages as { text: string }[]).map((p) => p.text))

describe('drills', () => {
  it('finds plenty of usable sentences in the passages', () => {
    expect(sentences.length).toBeGreaterThan(60)
    for (const s of sentences) expect(s.split(' ').length).toBeGreaterThanOrEqual(5)
  })

  it('scores sentences by how many weak letters they hold', () => {
    expect(drillScore('zzz', ['z'])).toBe(1)
    expect(drillScore('abc', ['z'])).toBe(0)
  })

  it('builds a drill of about the right length that leans on the weak keys', () => {
    let seed = 1
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const drill = buildDrill(sentences, ['w', 'y'], random)
    const words = drill.split(' ').length
    expect(words).toBeGreaterThanOrEqual(55)
    expect(words).toBeLessThan(110)
    const avg = sentences.reduce((a, s) => a + drillScore(s, ['w', 'y']), 0) / sentences.length
    expect(drillScore(drill, ['w', 'y'])).toBeGreaterThan(avg)
  })
})
