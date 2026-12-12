import { describe, expect, it } from 'vitest'
import { RaceEngine } from './raceEngine'
import passages from '@/data/passages.json'

const typeAll = (e: RaceEngine, s: string) => {
  for (const ch of s) e.insert(ch)
  return e
}

describe('RaceEngine', () => {
  it('a wrong letter moves on and is marked, the next ones still line up', () => {
    const e = typeAll(new RaceEngine('the cat'), 'thx cat')
    expect(e.finished).toBe(true)
    expect(e.isWrong(2)).toBe(true)
    for (const p of [0, 1, 3, 4, 5, 6]) expect(e.isWrong(p)).toBe(false)
    expect(e.correctChars).toBe(6)
  })

  it('never gets stuck: a run of wrong keys still reaches the end', () => {
    const e = typeAll(new RaceEngine('the cat sat'), 'zzzzzzzzzzzzzzzzzzzzzzzzzzzz zzzzz zzzz')
    expect(e.finished).toBe(true)
  })

  it('extra letters at the end of a word are mistakes but the next word lines up', () => {
    const e = typeAll(new RaceEngine('the cat'), 'thee cat')
    expect(e.finished).toBe(true)
    expect(e.errors).toBe(1)
    expect(e.correctChars).toBe(7)
  })

  it('an early space skips the rest of the word and the next word lines up', () => {
    const e = typeAll(new RaceEngine('the cat'), 'th cat')
    expect(e.finished).toBe(true)
    expect(e.isMissed(2)).toBe(true)
    for (const p of [4, 5, 6]) expect(e.isWrong(p)).toBe(false)
  })

  it('backspace takes back extras, letters and a skipping space', () => {
    const e = typeAll(new RaceEngine('the cat'), 'thee')
    expect(e.extra).toBe(1)
    e.backspace()
    expect(e.extra).toBe(0)
    expect(e.cursor).toBe(3)
    const f = typeAll(new RaceEngine('the cat'), 'th ')
    expect(f.cursor).toBe(4)
    f.backspace()
    expect(f.cursor).toBe(2)
    f.insert('e')
    expect(f.isWrong(2)).toBe(false)
  })

  it('lets you fix a wrong letter', () => {
    const e = typeAll(new RaceEngine('cat'), 'cx')
    e.backspace()
    typeAll(e, 'at')
    expect(e.finished).toBe(true)
    expect(e.correctChars).toBe(3)
  })

  it('accepts lowercase for words printed in capitals', () => {
    const e = typeAll(new RaceEngine("MARLEY'S ghost"), "marley's ghost")
    expect(e.errors).toBe(0)
  })

  it('every race passage can be typed with no mistakes', () => {
    for (const p of passages as { text: string }[]) {
      const e = typeAll(new RaceEngine(p.text), p.text)
      expect(e.finished).toBe(true)
      expect(e.errors).toBe(0)
    }
  })

  it('counts extra and wrong characters for the results', () => {
    const e = typeAll(new RaceEngine('the cat sat'), 'thee cxt')
    expect(e.extraTotal).toBe(1)
    expect(e.wrongChars).toBe(1)
    // extras taken back don't count
    typeAll(e, 'ss')
    e.backspace()
    e.backspace()
    expect(e.extraTotal).toBe(1)
  })

  it('timed tests can append text and keep going', () => {
    const e = typeAll(new RaceEngine('the cat'), 'the cat')
    expect(e.finished).toBe(true)
    e.append('sat down')
    expect(e.text).toBe('the cat sat down')
    expect(e.finished).toBe(false)
    typeAll(e, ' sat')
    expect(e.correctChars).toBe(11)
  })
})
