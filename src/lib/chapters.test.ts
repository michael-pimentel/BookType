import { describe, expect, it } from 'vitest'
import { chapterIndexAt, detectChapters, firstChapter } from './chapters'

const para = (n: number) => 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(n).trim()

describe('detectChapters', () => {
  it('finds chapter headings and skips the table of contents', () => {
    const text = [
      'A NOVEL', 'Contents', 'CHAPTER I. The Start', 'CHAPTER II. The Middle', 'CHAPTER III. The End',
      'PREFACE', para(20),
      "CHAPTER I. THE START", para(30),
      'CHAPTER II. THE MIDDLE', para(30),
      'CHAPTER III. THE END', para(30),
    ].join('\n')
    const ch = detectChapters(text)
    expect(ch.map((c) => c.t)).toEqual(['Preface', 'Chapter I. The Start', 'Chapter II. The Middle', 'Chapter III. The End'])
    expect(text.slice(ch[1].p).startsWith('CHAPTER I. THE START')).toBe(true)
    const first = firstChapter(ch, text.length)
    expect(first?.t).toBe('Chapter I. The Start')
  })

  it('keeps the first chapter when it follows the contents directly', () => {
    const text = ['Contents', 'Chapter 1', 'Chapter 2', 'Chapter 3', 'Chapter 1', para(30), 'Chapter 2', para(30), 'Chapter 3', para(30)].join('\n')
    expect(detectChapters(text).map((c) => c.t)).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3'])
  })

  it('merges a part heading with the chapter right after it', () => {
    const text = ['PART ONE PART TWO', 'PART ONE', 'Chapter 1', para(30), 'Chapter 2', para(30), 'PART TWO', 'Chapter 1', para(30)].join('\n')
    expect(detectChapters(text).map((c) => c.t)).toEqual(['Part One · Chapter 1', 'Chapter 2', 'Part Two · Chapter 1'])
  })

  it('uses Roman numeral headings, including a lone I', () => {
    const text = ['I', para(30), 'II', para(30), 'III', para(30)].join('\n')
    expect(detectChapters(text).map((c) => c.t)).toEqual(['I', 'II', 'III'])
  })

  it('ignores the pronoun I and section numbers when real chapters exist', () => {
    const text = ['CHAPTER I', para(20), 'I', para(5), 'II', para(20), 'CHAPTER II', para(30)].join('\n')
    expect(detectChapters(text).map((c) => c.t)).toEqual(['Chapter I', 'Chapter II'])
  })

  it('returns nothing for text without headings', () => {
    expect(detectChapters(para(100))).toEqual([])
  })
})

describe('chapterIndexAt', () => {
  it('finds the chapter containing a position', () => {
    const ch = [{ t: 'a', p: 10 }, { t: 'b', p: 100 }, { t: 'c', p: 500 }]
    expect(chapterIndexAt(ch, 5)).toBe(-1)
    expect(chapterIndexAt(ch, 10)).toBe(0)
    expect(chapterIndexAt(ch, 499)).toBe(1)
    expect(chapterIndexAt(ch, 9999)).toBe(2)
  })
})
