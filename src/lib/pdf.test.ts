import { describe, expect, it } from 'vitest'
import { joinPages, type PdfLine } from './pdf'

// Build a page: [text, x, right] rows top to bottom, 14pt line spacing.
function page(rows: [string, number, number][], gapsAfter: number[] = []): PdfLine[] {
  let y = 700
  return rows.map(([text, x, right], i) => {
    const line = { text, x, y, right }
    y -= 14 + (gapsAfter.includes(i) ? 14 : 0)
    return line
  })
}

describe('joinPages', () => {
  const words = ['one', 'two', 'three', 'four']
  const pages = [1, 2, 3, 4].map((n) =>
    page([
      ['THE BOOK TITLE', 200, 400],
      [`The first line of page ${words[n - 1]} runs right across the`, 72, 540],
      ['page and keeps go-', 72, 540],
      ['ing until it stops.', 72, 300],
      ['A new indented paragraph starts here and it', 90, 540],
      [`wraps ${words[n - 1]}.`, 72, 200],
      [`${n}`, 300, 306],
    ])
  )
  const text = joinPages(pages)
  const paras = text.split('\n\n')

  it('drops running headers and page numbers', () => {
    expect(text).not.toContain('THE BOOK TITLE')
    expect(text).not.toMatch(/\n\d\n/)
  })

  it('joins wrapped and hyphenated lines into paragraphs', () => {
    expect(paras[0]).toBe('The first line of page one runs right across the page and keeps going until it stops.')
    expect(paras[1]).toBe('A new indented paragraph starts here and it wraps one.')
    expect(paras).toHaveLength(8)
  })

  it('splits on a larger vertical gap', () => {
    const p = page(
      [
        ['First block of text that fills the line', 72, 540],
        ['and ends without punctuation', 72, 540],
        ['Second block after a blank line in the PDF', 72, 540],
      ],
      [1]
    )
    expect(joinPages([p]).split('\n\n')).toHaveLength(2)
  })
})
