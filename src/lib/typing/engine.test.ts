import { describe, expect, it } from 'vitest'
import { TypingEngine, MAX_GAP_MS } from './engine'

const make = (text: string, startPos = 0, offset = 0, total = offset + text.length) =>
  new TypingEngine({ text, offset, total, startPos })

function typeAll(e: TypingEngine, s: string, t0 = 0, step = 100) {
  let t = t0
  for (const ch of s) { e.insert(ch, t); t += step }
  return t
}

describe('TypingEngine', () => {
  it('computes net WPM from active time', () => {
    // 50 chars at 100ms apart = 49 gaps * 100ms = 4.9s -> 10 words / (4.9/60) min
    const text = 'a'.repeat(50)
    const e = make(text)
    typeAll(e, text)
    const s = e.stats()
    expect(s.charsTyped).toBe(50)
    expect(s.activeMs).toBe(4900)
    expect(s.wpm).toBeCloseTo(10 / (4.9 / 60), 5)
    expect(s.accuracy).toBe(100)
  })

  it('caps long pauses so idle time is not counted', () => {
    const e = make('abcdef')
    e.insert('a', 0)
    e.insert('b', 100)
    e.insert('c', 60_000) // walked away for a minute
    expect(e.activeMs).toBe(100 + MAX_GAP_MS)
  })

  it('counts mistakes against accuracy even after they are fixed', () => {
    const e = make('hello')
    e.insert('h', 0)
    e.insert('x', 100) // wrong, but the caret moves on
    expect(e.verified).toBe(2)
    expect(e.stats().uncorrected).toBe(1)
    e.backspace(200)
    expect(e.stats().uncorrected).toBe(0)
    typeAll(e, 'ello', 300)
    const s = e.stats()
    expect(e.verified).toBe(5)
    expect(e.finished).toBe(true)
    expect(s.keystrokes).toBe(6)
    expect(s.errors).toBe(1)
    expect(s.accuracy).toBeCloseTo((5 / 6) * 100)
  })

  it('lets mistakes stand: progress moves on and they never count as typed', () => {
    const e = make('the cat sat')
    typeAll(e, 'the cXt sat')
    expect(e.cursor).toBe(11)
    expect(e.verified).toBe(11)
    expect(e.finished).toBe(true)
    expect(e.blocked).toBe(false)
    const s = e.stats()
    expect(s.uncorrected).toBe(1)
    expect(s.charsTyped).toBe(10)
    // Saved sessions count end - start - skipped, so the mistake is left out there too
    expect(s.skippedChars).toBe(1)
  })

  it('never stops you, however many mistakes in a row', () => {
    const e = make('abcdefghijklmnopqrstuvwxyz')
    for (let i = 0; i < 20; i++) expect(e.insert('X', i * 100)).toBe('ok')
    expect(e.cursor).toBe(20)
  })

  it('Space mid-word jumps to the next word and marks the missed letters wrong', () => {
    const e = make('the cat sat')
    typeAll(e, 'the c sat')
    expect(e.finished).toBe(true)
    expect(e.isWrong(5)).toBe(true)
    expect(e.isWrong(6)).toBe(true)
    expect(e.isWrong(8)).toBe(false)
    const s = e.stats()
    expect(s.uncorrected).toBe(2)
    expect(s.errors).toBe(1)
    expect(s.charsTyped).toBe(9)
  })

  it('an extra letter before a space is a mistake that does not move the caret', () => {
    const e = make('the cat')
    typeAll(e, 'thee cat')
    expect(e.finished).toBe(true)
    expect(e.cursor).toBe(7)
    const s = e.stats()
    expect(s.errors).toBe(1)
    expect(s.uncorrected).toBe(0)
  })

  it('Backspace still fixes a letter missed by jumping', () => {
    const e = make('the cat sat')
    typeAll(e, 'the c ')
    expect(e.stats().uncorrected).toBe(2)
    e.backspace(1000) // the space
    e.backspace(1100) // a missed letter
    expect(e.cursor).toBe(6)
    expect(e.stats().uncorrected).toBe(1)
  })

  it('Space in the last word of the book finishes it', () => {
    const e = make('the end')
    typeAll(e, 'the e ')
    expect(e.finished).toBe(true)
    expect(e.stats().uncorrected).toBe(2)
  })

  it('cannot backspace into a previous session', () => {
    const e = make('hello world', 6)
    expect(e.backspace(0)).toBe(false)
    e.insert('w', 0)
    expect(e.backspace(100)).toBe(true)
    expect(e.backspace(200)).toBe(false)
    expect(e.cursor).toBe(6)
  })

  it('accepts folded characters and space for a paragraph break', () => {
    const e = make('café “ok”\nend')
    typeAll(e, 'cafe "ok" end')
    expect(e.stats().errors).toBe(0)
    expect(e.finished).toBe(true)
  })

  it('deleteWord removes the last word', () => {
    const e = make('one two three')
    typeAll(e, 'one twx')
    e.deleteWord(1000)
    expect(e.cursor).toBe(4)
    expect(e.stats().uncorrected).toBe(0)
  })

  it('works on a loaded slice and asks for more text at the edge', () => {
    const e = make('world', 6, 6, 20)
    typeAll(e, 'world')
    expect(e.insert('!', 1000)).toBe('need-text')
    e.appendText(' and more text')
    expect(e.insert(' ', 1100)).toBe('ok')
    expect(e.charAt(12)).toBe('a')
    expect(e.slice(6, 11)).toBe('world')
  })

  it('reports no WPM until there is enough data', () => {
    const e = make('abc')
    e.insert('a', 0)
    expect(e.stats().wpm).toBeNull()
  })
})

describe('skipping words', () => {
  it('Tab skips the rest of the word and the following space', () => {
    const e = make('THE QUICK fox')
    typeAll(e, 'TH')
    expect(e.skipWord(1000)).toBe('ok')
    expect(e.cursor).toBe(4)
    expect(e.isSkipped(2)).toBe(true)
    expect(e.isSkipped(3)).toBe(true)
    expect(e.skipWord(1100)).toBe('ok')
    expect(e.cursor).toBe(10)
    typeAll(e, 'fox', 1200)
    const s = e.stats()
    expect(e.finished).toBe(true)
    expect(s.skippedChars).toBe(8)
    expect(s.charsTyped).toBe(5) // "TH" + "fox"
    expect(s.keystrokes).toBe(5)
    expect(s.accuracy).toBe(100)
  })

  it('keeps a mistake in the current word when skipping it', () => {
    const e = make('hello world')
    typeAll(e, 'hx')
    expect(e.skipWord(500)).toBe('ok')
    expect(e.verified).toBe(6)
    expect(e.stats().uncorrected).toBe(1)
  })

  it('skips even after a mistake in an earlier word', () => {
    const e = make('one two three')
    typeAll(e, 'onx t')
    expect(e.skipWord(1000)).toBe('ok')
    expect(e.cursor).toBe(8)
  })

  it('Backspace can undo a skip', () => {
    const e = make('abc def')
    e.skipWord(0)
    expect(e.cursor).toBe(4)
    e.backspace(100)
    expect(e.cursor).toBe(3)
    expect(e.stats().skippedChars).toBe(3)
  })

  it('caps a single skip so it cannot jump a long run', () => {
    const e = make('x'.repeat(100))
    e.skipWord(0)
    expect(e.cursor).toBe(40)
  })
})

describe('ignore case', () => {
  it('lets lowercase match capitals', () => {
    const e = new TypingEngine({ text: 'LOUD Words', offset: 0, total: 10, startPos: 0, ignoreCase: true })
    typeAll(e, 'loud words')
    expect(e.finished).toBe(true)
    expect(e.stats().errors).toBe(0)
  })

  it('re-checks typed text when toggled', () => {
    const e = make('Abc')
    typeAll(e, 'ab')
    expect(e.stats().uncorrected).toBe(1)
    e.ignoreCase = true
    expect(e.stats().uncorrected).toBe(0)
    e.ignoreCase = false
    expect(e.stats().uncorrected).toBe(1)
  })
})

describe('typing what a person would type', () => {
  it('accepts lowercase for words printed in capitals (small caps)', () => {
    const e = make('MARLEY was dead. I said OK.')
    typeAll(e, 'marley was dead. I said ok.')
    expect(e.stats().errors).toBe(0)
    // One-letter words and ordinary capitalised words still need the capital
    for (const [text, typed] of [['I am', 'i am'], ['Mr. Hyde', 'mr. Hyde'], ['said Hyde', 'said hyde']]) {
      const x = make(text)
      typeAll(x, typed)
      expect(x.stats().errors, text).toBe(1)
    }
    const f = make("MARLEY'S GHOST")
    typeAll(f, "marley's ghost")
    expect(f.stats().errors).toBe(0)
    expect(f.finished).toBe(true)
  })

  it('accepts two letters for a ligature, or one', () => {
    for (const typed of ['Caesar in the encyclopaedia, Strasse', 'Casar in the encyclopadia, Strase']) {
      const e = make('Cæsar in the encyclopædia, Straße')
      typeAll(e, typed)
      expect(e.stats().errors).toBe(0)
      expect(e.finished).toBe(true)
    }
    // A real "e" after æ is still just the next character
    const g = make('æon æe')
    typeAll(g, 'aon aee')
    expect(g.stats().errors).toBe(0)
    expect(g.finished).toBe(true)
  })

  it('steps over _italic_ underscores', () => {
    const e = make('read _The Holy War_--a bargain')
    typeAll(e, 'read The Holy War--a bargain')
    expect(e.stats().errors).toBe(0)
    expect(e.finished).toBe(true)
    expect(e.stats().skippedChars).toBe(2)
    // Typing them is fine too
    const f = make('_Hi_ there')
    typeAll(f, '_Hi_ there')
    expect(f.stats().errors).toBe(0)
  })

  it('takes Enter where the book has a space', () => {
    const e = make('one two')
    typeAll(e, 'one\ntwo')
    expect(e.stats().errors).toBe(0)
  })

  it('types every race passage with a plain keyboard and no mistakes', async () => {
    const { default: passages } = await import('@/data/passages.json')
    const { foldChar } = await import('@/lib/text')
    for (const p of passages) {
      const e = make(p.text)
      typeAll(e, [...p.text].map((ch) => foldChar(ch)).join(''))
      expect(e.stats().errors, p.title).toBe(0)
      expect(e.finished).toBe(true)
    }
  })
})

describe('editorial tags', () => {
  const book = (text: string, startPos = 0) => new TypingEngine({ text, offset: 0, total: text.length, startPos })
  const typeAll = (e: TypingEngine, s: string) => {
    for (const ch of s) e.insert(ch, 0)
    return e
  }

  it('steps over [Illustration] lines, footnote marks and page numbers', () => {
    const e = typeAll(book('He ran.\n[Illustration: A dog]\nThe end [12] came {3} soon.'), 'He ran.\nThe end came soon.')
    expect(e.finished).toBe(true)
    expect(e.stats().errors).toBe(0)
    // Tags don't count as typing
    expect(e.stats().charsTyped).toBe('He ran.\nThe end came soon.'.length)
  })

  it('skips a tag right where a session starts', () => {
    const e = book('[Illustration]\nOnce upon')
    expect(e.cursor).toBe(15)
    expect(e.isTag(0)).toBe(true)
    typeAll(e, 'Once upon')
    expect(e.finished).toBe(true)
  })

  it('backspace takes the tag back with the character before it, and retyping skips it again', () => {
    const e = typeAll(book('so [1] it'), 'so ')
    expect(e.cursor).toBe(7)
    e.backspace(0)
    expect(e.cursor).toBe(2)
    typeAll(e, ' it')
    expect(e.finished).toBe(true)
    expect(e.stats().errors).toBe(0)
  })

  it('waits for the rest of a tag that is still loading', () => {
    const e = new TypingEngine({ text: 'a [Illustr', offset: 0, total: 30, startPos: 0 })
    typeAll(e, 'a ')
    expect(e.cursor).toBe(2)
    e.appendText('ation] b and more text..')
    expect(e.cursor).toBe(17)
  })
})

describe('combo', () => {
  it('counts correct keys in a row and resets on a mistake', () => {
    const text = 'abcdef'
    const e = new TypingEngine({ text, offset: 0, total: text.length, startPos: 0 })
    for (const ch of 'abc') e.insert(ch, 0)
    expect(e.combo).toBe(3)
    e.insert('x', 0)
    expect(e.combo).toBe(0)
    e.backspace(0)
    for (const ch of 'def') e.insert(ch, 0)
    expect(e.combo).toBe(3)
    expect(e.bestCombo).toBe(3)
  })
})

describe('key counts', () => {
  it('counts right and wrong presses per key, grouped as typed', () => {
    const text = 'Ee e\nx'
    const e = new TypingEngine({ text, offset: 0, total: text.length, startPos: 0 })
    for (const ch of 'Eq') e.insert(ch, 0)
    e.backspace(0)
    for (const ch of 'e e\nx') e.insert(ch, 0)
    expect(e.drainKeyCounts()).toEqual({ e: [3, 1], ' ': [2, 0], x: [1, 0] })
    expect(e.drainKeyCounts()).toEqual({})
  })
})
