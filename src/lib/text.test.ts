import { describe, expect, it } from 'vitest'
import { normalizeBookText, stripGutenbergBoilerplate, charsMatch } from './text'

describe('normalizeBookText', () => {
  it('reflows hard-wrapped paragraphs and keeps paragraph breaks', () => {
    const raw = 'It was the best\r\nof times.\r\n\r\n\r\nIt was the   worst\nof times.\n'
    expect(normalizeBookText(raw)).toBe('It was the best of times.\nIt was the worst of times.')
  })

  it('converts typographic punctuation and strips italics markers', () => {
    expect(normalizeBookText('“Hello,” she said — _really_… don’t')).toBe(`"Hello," she said -- really... don't`)
  })

  it('removes astral characters so JS and Postgres lengths agree', () => {
    const out = normalizeBookText('hi 😀 there')
    expect(out).toBe('hi there')
    expect([...out].length).toBe(out.length)
  })
})

describe('stripGutenbergBoilerplate', () => {
  it('keeps only the body', () => {
    const raw = 'License\n*** START OF THE PROJECT GUTENBERG EBOOK FOO ***\nBody text\n*** END OF THE PROJECT GUTENBERG EBOOK FOO ***\nmore license'
    expect(stripGutenbergBoilerplate(raw)).toBe('Body text')
  })
})

describe('charsMatch', () => {
  it('is strict for ordinary letters', () => {
    expect(charsMatch('a', 'b')).toBe(false)
    expect(charsMatch('A', 'a')).toBe(false)
    expect(charsMatch('\n', '\n')).toBe(true)
    expect(charsMatch('x', '\n')).toBe(false)
  })
})

describe('stripGutenbergBoilerplate with CRLF and credits', () => {
  it('removes only the credit paragraph', () => {
    const raw =
      'Header\r\n*** START OF THE PROJECT GUTENBERG EBOOK X ***\r\n\r\nProduced by Someone\r\nand Others\r\n\r\n\r\nCHAPTER I\r\n\r\nIt begins here.\r\nStill here.\r\n\r\n*** END OF THE PROJECT GUTENBERG EBOOK X ***\r\nfooter'
    const out = normalizeBookText(stripGutenbergBoilerplate(raw))
    expect(out).toBe('CHAPTER I\nIt begins here. Still here.')
  })
})

describe('characters a keyboard cannot type', () => {
  it('accepts any key for Greek letters and symbols', () => {
    expect(charsMatch('a', 'α')).toBe(true)
    expect(charsMatch('3', '£')).toBe(true)
    expect(charsMatch('x', '½')).toBe(true)
  })

  it('but not a space, which would put you out of step', () => {
    expect(charsMatch(' ', 'α')).toBe(false)
    expect(charsMatch('\n', '°')).toBe(false)
  })

  it('maps look-alikes to their plain letters', () => {
    expect(charsMatch('s', 'ſ')).toBe(true)
    expect(charsMatch('2', '²')).toBe(true)
    expect(charsMatch(',', '，')).toBe(true)
  })

  it('still requires the right key for ordinary characters', () => {
    expect(charsMatch('x', 'a')).toBe(false)
    expect(charsMatch('9', '(')).toBe(false)
  })
})

describe('normalizeBookText leaves out editorial tags', () => {
  it('drops illustrations and footnote marks', () => {
    expect(normalizeBookText('He ran.\n\n[Illustration: A dog\nrunning]\n\nThe end [12] came.')).toBe('He ran.\nThe end came.')
  })
})
