import { describe, expect, it } from 'vitest'
import { PAGE_CHARS, pageAt, pageBreak, pageCount } from './pages'

// A long "chapter": sentences of 40 characters, a paragraph every 10
const sentence = 'The quick brown fox jumps over the dog. '
const paragraph = sentence.repeat(10).trim() + '\n'
const book = paragraph.repeat(40)
const slice = (a: number, b: number) => book.slice(a, b)

describe('pages', () => {
  it('counts pages, folding a short last bit into the page before', () => {
    expect(pageCount(100)).toBe(1)
    expect(pageCount(PAGE_CHARS * 3.2)).toBe(3)
    expect(pageCount(PAGE_CHARS * 3.6)).toBe(4)
  })

  it('breaks pages at paragraphs or sentence ends', () => {
    for (let n = 1; n < 5; n++) {
      const b = pageBreak(slice, 0, n)
      expect(b).toBeGreaterThanOrEqual(n * PAGE_CHARS)
      const before = book[b - 1]
      expect(before === '\n' || book.slice(b - 2, b) === '. ').toBe(true)
    }
  })

  it('pages cover the section with no gaps, and every position finds its own page', () => {
    const end = book.length
    let pos = 0
    let expected = 0
    const count = pageCount(end)
    while (pos < end) {
      const p = pageAt(slice, 0, end, pos)
      expect(p.count).toBe(count)
      expect(p.start).toBeLessThanOrEqual(pos)
      expect(p.end).toBeGreaterThan(pos)
      if (p.start === pos) {
        expect(p.index).toBe(expected)
        expected++
      }
      pos += 37
    }
    expect(pageAt(slice, 0, end, end - 1).end).toBe(end)
  })

  it('works inside a section that starts mid-book', () => {
    const p = pageAt(slice, 5000, 9000, 5000)
    expect(p).toMatchObject({ index: 0, start: 5000 })
    expect(pageAt(slice, 5000, 9000, p.end).index).toBe(1)
  })
})
