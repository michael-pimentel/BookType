import { describe, expect, it } from 'vitest'
import { parseGuestPositions, withGuestPosition } from './guestProgress'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

describe('guest positions cookie', () => {
  it('round-trips and ignores junk', () => {
    const raw = encodeURIComponent(JSON.stringify({ [id(1)]: 120, 'not-a-uuid': 5, [id(2)]: -4, [id(3)]: 1.5 }))
    expect(parseGuestPositions(raw)).toEqual({ [id(1)]: 120 })
    expect(parseGuestPositions('%%%')).toEqual({})
    expect(parseGuestPositions(undefined)).toEqual({})
    expect(parseGuestPositions(encodeURIComponent('[1,2]'))).toEqual({})
  })

  it('keeps the most recent 20 books, newest last', () => {
    let all = {}
    for (let i = 0; i < 25; i++) all = withGuestPosition(all, id(i), i * 10)
    const keys = Object.keys(all)
    expect(keys).toHaveLength(20)
    expect(keys[0]).toBe(id(5))
    expect(keys[19]).toBe(id(24))
    // Touching an old book moves it to the end without growing the list
    all = withGuestPosition(all, id(5), 999)
    expect(Object.keys(all)).toHaveLength(20)
    expect(Object.keys(all)[19]).toBe(id(5))
  })
})
