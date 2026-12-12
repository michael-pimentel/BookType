// ============================================================================
// Pages: each chapter is split into pages of about PAGE_CHARS characters
// (roughly 260 words, a printed page), so you type one page at a time.
//
// Page n of a section starts at the first good break at or after
// sectionStart + n·PAGE_CHARS: a paragraph break if there's one within
// SNAP characters, else the end of a sentence, else a space. The rule only
// looks forward from a fixed point, so any page can be found from the text
// around it without reading the whole book.
// ============================================================================

import { PAGE_CHARS } from '@/lib/text'

export { PAGE_CHARS }
const SNAP = 320

export interface Page {
  /** 0-based page index within the section */
  index: number
  count: number
  start: number
  end: number
}

/** Pages in a section of `length` characters (a short last bit joins the page before) */
export function pageCount(length: number): number {
  return Math.max(1, Math.round(length / PAGE_CHARS))
}

/**
 * Start of page `n` (n ≥ 1) of the section starting at `sectionStart`.
 * `slice(from, to)` returns the book text in that range (it may come back
 * short if the text isn't loaded yet; then the break is the raw target).
 */
export function pageBreak(slice: (from: number, to: number) => string, sectionStart: number, n: number): number {
  const target = sectionStart + n * PAGE_CHARS
  const ahead = slice(target, target + SNAP)
  const para = ahead.indexOf('\n')
  if (para >= 0) return target + para + 1
  const sentence = ahead.search(/[.!?]["')\]]* /)
  if (sentence >= 0) {
    const m = ahead.slice(sentence).match(/^[.!?]["')\]]* /)!
    return target + sentence + m[0].length
  }
  const space = ahead.indexOf(' ')
  return space >= 0 ? target + space + 1 : target
}

/** The page containing `pos` in the section [sectionStart, sectionEnd) */
export function pageAt(
  slice: (from: number, to: number) => string,
  sectionStart: number,
  sectionEnd: number,
  pos: number
): Page {
  const count = pageCount(sectionEnd - sectionStart)
  const at = (n: number) => (n <= 0 ? sectionStart : n >= count ? sectionEnd : Math.min(pageBreak(slice, sectionStart, n), sectionEnd))
  let index = Math.min(count - 1, Math.max(0, Math.floor((pos - sectionStart) / PAGE_CHARS)))
  // Breaks only move forward from their target, so at most one step back
  if (index > 0 && at(index) > pos) index--
  return { index, count, start: at(index), end: at(index + 1) }
}
