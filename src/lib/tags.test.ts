import { describe, expect, it } from 'vitest'
import { stripTags, tagLengthAt, tagMask } from './tags'

describe('editorial tags', () => {
  it('removes illustrations, footnotes, page and reference marks', () => {
    expect(stripTags('He ran.\n[Illustration: A dog]\nThe end.')).toBe('He ran.\nThe end.')
    expect(stripTags('It was so [139] they said.')).toBe('It was so they said.')
    expect(stripTags('a word[12] here')).toBe('a word here')
    expect(stripTags('pages {12} of {13a} it')).toBe('pages of it')
    expect(stripTags('see [Footnote: Long note, with commas.] it')).toBe('see it')
    expect(stripTags('see [page 4] it')).toBe('see it')
    expect(stripTags('see [Illustration] [Illustration] it')).toBe('see it')
    expect(stripTags('file [nb01v10.txt] end')).toBe('file end')
  })

  it('leaves stage directions and ordinary brackets alone', () => {
    for (const s of ['HAMLET. [Aside.] A little more', '[Exit.]', '[Enter PARKER.]', 'a [sic] b', 'the [Notebook] said', '[Pages of history]']) {
      expect(stripTags(s)).toBe(s)
    }
  })

  it('measures a tag at a position, with the gap after it', () => {
    const t = 'so [139] they'
    expect(tagLengthAt(t, 3)).toBe(6)
    expect(tagLengthAt(t, 2)).toBe(0)
    // At the start of a chunk the character before decides
    expect(tagLengthAt('[1] x', 0, ' ')).toBe(4)
    expect(tagLengthAt('[1] x', 0, 'a')).toBe(3)
  })

  it('masks tags for display', () => {
    const m = tagMask('ab [1] cd')
    expect([...m]).toEqual([0, 0, 0, 1, 1, 1, 1, 0, 0])
  })
})
