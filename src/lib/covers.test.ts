import { describe, expect, it } from 'vitest'
import { cleanOpenLibraryDescription, normalizeTitle, searchTitle } from './covers'

describe('searchTitle', () => {
  it('drops subtitles and volume numbers', () => {
    expect(searchTitle('Frankenstein; Or, The Modern Prometheus')).toBe('Frankenstein')
    expect(searchTitle('Man and Superman: A Comedy and a Philosophy')).toBe('Man and Superman')
    expect(searchTitle('Harold : the Last of the Saxon Kings — Volume 06')).toBe('Harold')
    expect(searchTitle('The Works of Edgar Allan Poe, Volume 1')).toBe('The Works of Edgar Allan Poe')
  })
})

describe('normalizeTitle', () => {
  it('ignores case, accents, punctuation and leading articles', () => {
    expect(normalizeTitle('The Picture of Dorian Gray')).toBe('picture of dorian gray')
    expect(normalizeTitle('Les Misérables')).toBe('les miserables')
    expect(normalizeTitle("A Connecticut Yankee in King Arthur's Court")).toBe('connecticut yankee in king arthur s court')
  })
})

describe('cleanOpenLibraryDescription', () => {
  const body =
    'The story follows a young man who sells his soul so that his portrait ages in his place, and the life of excess that follows in the city.'

  it('accepts plain strings and {value} objects', () => {
    expect(cleanOpenLibraryDescription(body)).toBe(body)
    expect(cleanOpenLibraryDescription({ type: '/type/text', value: body })).toBe(body)
  })

  it('strips markdown links, sources and "also contained in" lists', () => {
    const raw = `${body} ([source][1])\r\n\r\n----------\r\nAlso contained in:\r\n- [Works](/works/OL1W)\r\n\r\n[1]: https://en.wikipedia.org/wiki/X`
    expect(cleanOpenLibraryDescription(raw)).toBe(body)
    expect(cleanOpenLibraryDescription(`See [the novel](https://x.org) for more. ${body}`)).toBe(
      `See the novel for more. ${body}`
    )
  })

  it('rejects short, empty and non-English text', () => {
    expect(cleanOpenLibraryDescription('A novel.')).toBeNull()
    expect(cleanOpenLibraryDescription(null)).toBeNull()
    expect(
      cleanOpenLibraryDescription(
        'Der Roman erzählt die Geschichte eines jungen Mannes, dessen Bildnis an seiner Stelle altert, während er selbst jung bleibt.'
      )
    ).toBeNull()
  })

  it('drops reading-level tags and contents lists', () => {
    expect(cleanOpenLibraryDescription(`(Ages 9-12, Gr. 4-7) ${body}`)).toBe(body)
    expect(
      cleanOpenLibraryDescription(
        'The adventure of Wisteria lodge.--The adventure of the cardboard box.--The adventure of the red circle.--The adventure of the dying detective.'
      )
    ).toBeNull()
    const dashes = `The family -- which refuses to believe in him -- is a commentary -- of sorts -- on the nobility. ${body}`
    expect(cleanOpenLibraryDescription(dashes)).toBe(dashes)
  })

  it('caps long text at a sentence boundary', () => {
    const long = Array.from({ length: 40 }, (_, i) => `This is sentence number ${i} of the story and it is long.`).join(' ')
    const out = cleanOpenLibraryDescription(long)!
    expect(out.length).toBeLessThanOrEqual(1200)
    expect(out.endsWith('.')).toBe(true)
  })
})
