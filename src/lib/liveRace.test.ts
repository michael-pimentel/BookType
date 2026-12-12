import { describe, expect, it } from 'vitest'
import { cleanName, cleanRoomCode, guestName, hostOf, isRoomCode, newRoomCode, standings, type RacerProgress } from './liveRace'

const r = (id: string, progress: number, finishMs: number | null, wpm = 50): RacerProgress => ({ id, round: 1, progress, wpm, accuracy: 100, finishMs })

describe('live race rooms', () => {
  it('makes valid room codes and reads them from links', () => {
    for (let i = 0; i < 50; i++) expect(isRoomCode(newRoomCode())).toBe(true)
    expect(isRoomCode('abc12')).toBe(false)
    expect(isRoomCode('ABCDEF')).toBe(false)
    expect(cleanRoomCode(' https://x.app/race/live/k7mq2p?x=1 ')).toBe('k7mq2p')
    expect(cleanRoomCode('K7MQ2P')).toBe('k7mq2p')
  })

  it('picks the earliest member as host', () => {
    expect(hostOf([])).toBeNull()
    expect(hostOf([
      { id: 'b', name: 'B', avatar: null, joinedAt: 20 },
      { id: 'a', name: 'A', avatar: null, joinedAt: 10 },
    ])).toBe('a')
  })

  it('ranks finishers by time, then the rest by progress', () => {
    const order = standings([r('slow', 0.4, null), r('second', 1, 30_000), r('first', 1, 25_000), r('close', 0.9, null)]).map((x) => x.id)
    expect(order).toEqual(['first', 'second', 'close', 'slow'])
  })

  it('makes friendly guest names and cleans typed ones', () => {
    expect(guestName(() => 0)).toBe('Quiet Owl')
    expect(cleanName('  Ada\n  Lovelace the very long name indeed  ')).toBe('Ada Lovelace the very lo')
  })
})
