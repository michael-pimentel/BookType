import { describe, expect, it } from 'vitest'
import { chapterDone, parseChapterMarks, resumeAt } from './chapterMarks'

describe('chapter marks', () => {
  it('keeps only valid entries', () => {
    expect(parseChapterMarks({ '100': 250, x: 3, '200': -1, '300': 'a' })).toEqual({ '100': 250 })
    expect(parseChapterMarks(null)).toEqual({})
    expect(parseChapterMarks([1, 2])).toEqual({})
  })

  it('resumes where you were in a chapter', () => {
    const marks = { '100': 250 }
    expect(resumeAt(marks, 100, 500)).toBe(250)
  })

  it('starts a new or finished chapter from its start', () => {
    expect(resumeAt({}, 100, 500)).toBe(100)
    expect(resumeAt({ '100': 500 }, 100, 500)).toBe(100)
  })

  it('reports how far through a chapter you are', () => {
    expect(chapterDone({ '100': 300 }, 100, 500)).toBe(0.5)
    expect(chapterDone({ '100': 900 }, 100, 500)).toBe(1)
    expect(chapterDone({}, 100, 500)).toBe(0)
  })
})
