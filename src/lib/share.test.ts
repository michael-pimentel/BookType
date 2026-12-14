import { describe, expect, it } from 'vitest'
import { parseShare, sharePath } from './share'

describe('share links', () => {
  it('round-trips each kind', () => {
    for (const s of [
      { kind: 'race', passageId: '1342-0', wpm: 72, accuracy: 98 },
      { kind: 'daily', passageId: '84-3', wpm: 60, accuracy: 95 },
      { kind: 'timed', seconds: 30, wpm: 88, accuracy: 97 },
      { kind: 'book', bookId: '10b3f784-8d05-42d5-b970-4d7fccd37ec7', wpm: 55, accuracy: 99 },
    ] as const) {
      expect(parseShare(sharePath(s).split('/').slice(2))).toEqual(s)
    }
  })

  it('rounds and clamps numbers', () => {
    expect(sharePath({ kind: 'timed', seconds: 15, wpm: 71.6, accuracy: 100.4 })).toBe('/s/timed/15/72/100')
  })

  it('rejects anything else', () => {
    expect(parseShare(['race', '1342-0', '999', '98'])).toBeNull()
    expect(parseShare(['timed', '45', '70', '98'])).toBeNull()
    expect(parseShare(['book', 'not-a-uuid', '70', '98'])).toBeNull()
    expect(parseShare(['race', '<script>', '70', '98'])).toBeNull()
    expect(parseShare(['race', '1342-0', '70'])).toBeNull()
  })
})
