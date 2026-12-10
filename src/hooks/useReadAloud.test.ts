import { describe, expect, it } from 'vitest'
import { completedLength, sortVoices, speakable } from './useReadAloud'

describe('completedLength', () => {
  it('waits while you are in the middle of a word', () => {
    expect(completedLength('Hel')).toBe(0)
    expect(completedLength('')).toBe(0)
  })

  it('counts a word once its trailing space is typed', () => {
    expect(completedLength('Hello ')).toBe(6)
    expect(completedLength('Hello wor')).toBe(6)
  })

  it('takes every finished word when several are typed at once', () => {
    expect(completedLength('the cat sat\non')).toBe(12)
  })
})

describe('speakable', () => {
  it('drops illustration tags and decoration', () => {
    expect(speakable('[Illustration: GEORGE ALLEN]\n')).toBe('')
    expect(speakable('* * *')).toBe('')
    expect(speakable('_Chapter_ one.')).toBe('Chapter one.')
  })
})

describe('sortVoices', () => {
  it('puts good English voices first', () => {
    const voices = [
      { name: 'Thomas', lang: 'fr-FR' },
      { name: 'Fred', lang: 'en-US' },
      { name: 'Samantha', lang: 'en-US' },
      { name: 'Daniel', lang: 'en-GB' },
    ]
    expect(sortVoices(voices).map((v) => v.name)).toEqual(['Samantha', 'Daniel', 'Fred', 'Thomas'])
  })
})
