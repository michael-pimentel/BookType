// ============================================================================
// Typing engine — pure state machine, no React, no DOM.
//
// Model
//   * The book is a string; positions are character offsets into it.
//   * `startPos` is where this session began. Everything before it was typed
//     correctly in an earlier session and cannot be backspaced over.
//   * `buffer` holds what was typed since `startPos`. A typed character can be
//     wrong; you fix it with Backspace.
//   * `verified` = startPos + length of the correct prefix of the buffer.
//     This is the position that gets saved — progress never includes
//     uncorrected mistakes.
//   * You can't get more than MAX_ERROR_RUN characters past an uncorrected
//     mistake, so you never type a whole paragraph out of sync.
//   * Tab skips the rest of the current word (and the space after it).
//     Skipped characters advance your position but count as neither typed
//     characters nor keystrokes, so they never inflate WPM or accuracy.
//   * With ignoreCase on, a lowercase letter matches an uppercase one, for
//     books with whole passages in CAPITALS. Even with it off, words printed
//     in capitals (Gutenberg's stand-in for small caps: "MARLEY was dead")
//     can be typed in lowercase.
//   * Ligatures can be typed as two letters: "ae" for æ, "oe" for œ, "ss" for ß.
//   * Gutenberg's _italic_ underscores don't have to be typed: typing the
//     next character steps over them (they count as skipped, like Tab).
//   * Editorial tags ([Illustration], [12], {3}, [Footnote: ...]) are
//     stepped over as soon as the caret reaches them (see lib/tags.ts), and
//     Backspace takes them back together with the character before them.
//
// Stats (standard definitions)
//   * keystrokes          every character key (Backspace is not a keystroke)
//   * correct / errors    keystrokes that did / didn't match at the time
//   * accuracy            correct / keystrokes
//   * active time         time between keystrokes, each gap capped at
//                         MAX_GAP_MS so walking away doesn't count
//   * net WPM             (verified - startPos - skipped) / 5 / active minutes
//   * recent WPM          correct keystrokes in the last ~10 s of active
//                         time / 5 / that window
// ============================================================================

import { charsMatch, foldChar } from '@/lib/text'
import { tagLengthAt } from '@/lib/tags'

/** Ligature -> the letter that may follow its first letter when typed as two */
const LIGATURE_SECOND: Record<string, string> = { 'æ': 'e', 'Æ': 'e', 'œ': 'e', 'Œ': 'e', 'ß': 's' }
/** Book characters you never have to type */
const OPTIONAL = new Set(['_'])
const LETTER = /\p{L}/u

/** Longest run a single Tab will skip, so it can't jump over a whole paragraph */
export const MAX_SKIP = 40

export const MAX_GAP_MS = 3000
export const MAX_ERROR_RUN = 8
export const ROLLING_WINDOW_MS = 10_000

export type InsertResult = 'ok' | 'blocked' | 'end' | 'need-text'

export interface EngineInit {
  /** The loaded slice of the book */
  text: string
  /** Book position of text[0] */
  offset: number
  /** Total characters in the book */
  total: number
  /** Position this session starts at (saved progress) */
  startPos: number
  /** Let lowercase letters match uppercase ones */
  ignoreCase?: boolean
}

export interface EngineStats {
  /** Characters actually typed (excludes skipped words) */
  charsTyped: number
  skippedChars: number
  keystrokes: number
  correctKeystrokes: number
  errors: number
  activeMs: number
  /** null until there's enough data to be meaningful */
  wpm: number | null
  recentWpm: number | null
  accuracy: number | null
  uncorrected: number
}

export class TypingEngine {
  private text: string
  readonly offset: number
  readonly total: number
  readonly startPos: number

  private buffer: string[] = []
  /** Parallel to buffer: true where the character was skipped with Tab */
  private skipFlags: boolean[] = []
  /** Parallel to buffer: true where the character is part of a skipped tag */
  private tagFlags: boolean[] = []
  private skippedCount = 0
  private _ignoreCase: boolean
  private firstError = -1 // index into buffer, -1 = none
  private wrongCount = 0
  /** Second letter of a ligature just typed as its first letter ("e" after "a" for æ) */
  private ligatureTail: string | null = null

  keystrokes = 0
  correctKeystrokes = 0
  errors = 0
  /** Correct keystrokes in a row, and the longest run this session */
  combo = 0
  bestCombo = 0
  /** Per expected character: [typed right, typed wrong], not yet sent */
  private keyCounts = new Map<string, [number, number]>()
  activeMs = 0
  private lastActionAt: number | null = null
  /** activeMs value at each correct keystroke, for the rolling WPM */
  private correctTimes: number[] = []

  constructor(init: EngineInit) {
    if (init.startPos < init.offset || init.startPos > init.offset + init.text.length) {
      throw new Error('startPos must be inside the loaded text')
    }
    this.text = init.text
    this.offset = init.offset
    this.total = init.total
    this.startPos = init.startPos
    this._ignoreCase = !!init.ignoreCase
    this.skipTags()
  }

  // ---- matching -----------------------------------------------------------

  get ignoreCase(): boolean {
    return this._ignoreCase
  }

  /** Change case sensitivity; mistakes already on screen are re-checked */
  set ignoreCase(v: boolean) {
    if (v === this._ignoreCase) return
    this._ignoreCase = v
    this.firstError = -1
    this.wrongCount = 0
    for (let i = 0; i < this.buffer.length; i++) {
      if (this.isWrong(this.startPos + i)) {
        this.wrongCount++
        if (this.firstError === -1) this.firstError = i
      }
    }
  }

  private matches(typed: string, expected: string, pos: number): boolean {
    if (charsMatch(typed, expected)) return true
    const lower = expected.toLowerCase()
    if (lower === expected || !charsMatch(typed.toLowerCase(), lower)) return false
    return this._ignoreCase || this.inCapitalsWord(pos)
  }

  /** Is `pos` inside a word of two or more letters printed all in capitals? */
  private inCapitalsWord(pos: number): boolean {
    let letters = 0
    for (const step of [-1, 1]) {
      for (let p = step < 0 ? pos : pos + 1; ; p += step) {
        const ch = this.charAt(p)
        if (ch === "'" || ch === '’') continue // MARLEY'S is one word
        if (ch === undefined || !LETTER.test(ch)) break
        if (ch !== ch.toUpperCase()) return false
        letters++
      }
    }
    return letters >= 2
  }

  // ---- text -------------------------------------------------------------

  /** End (exclusive) of the loaded text, as a book position */
  get loadedEnd(): number {
    return this.offset + this.text.length
  }

  get fullyLoaded(): boolean {
    return this.loadedEnd >= this.total
  }

  appendText(chunk: string) {
    this.text += chunk
    this.skipTags() // a tag cut off at the old end may be complete now
  }

  /** Book character at a position, or undefined if not loaded */
  charAt(pos: number): string | undefined {
    const i = pos - this.offset
    return i >= 0 && i < this.text.length ? this.text[i] : undefined
  }

  slice(from: number, to: number): string {
    return this.text.slice(Math.max(0, from - this.offset), Math.max(0, to - this.offset))
  }

  // ---- positions ----------------------------------------------------------

  get cursor(): number {
    return this.startPos + this.buffer.length
  }

  get verified(): number {
    return this.startPos + (this.firstError === -1 ? this.buffer.length : this.firstError)
  }

  get finished(): boolean {
    return this.verified >= this.total
  }

  get blocked(): boolean {
    return this.firstError !== -1 && this.buffer.length - this.firstError >= MAX_ERROR_RUN
  }

  /** True if the character typed at `pos` (inside this session) was wrong */
  isWrong(pos: number): boolean {
    const i = pos - this.startPos
    if (i < 0 || i >= this.buffer.length) return false
    if (this.skipFlags[i]) return false
    const expected = this.charAt(pos)
    return expected === undefined || !this.matches(this.buffer[i], expected, pos)
  }

  /** True if the character at `pos` is part of an editorial tag that was stepped over */
  isTag(pos: number): boolean {
    return !!this.tagFlags[pos - this.startPos]
  }

  /** True if the character at `pos` was skipped with Tab this session */
  isSkipped(pos: number): boolean {
    return !!this.skipFlags[pos - this.startPos]
  }

  /** What the user actually typed at `pos`, if inside this session */
  typedAt(pos: number): string | undefined {
    return this.buffer[pos - this.startPos]
  }

  // ---- input --------------------------------------------------------------

  /** Step over editorial tags at the caret (only while there's no mistake) */
  private skipTags() {
    while (this.firstError === -1 && this.cursor < this.total) {
      const i = this.cursor - this.offset
      const n = tagLengthAt(this.text, i, this.charAt(this.cursor - 1))
      // Only when the whole tag is loaded (it ends before the loaded text does)
      if (!n || i + n > this.text.length || (i + n === this.text.length && !this.fullyLoaded)) return
      for (let k = 0; k < n; k++) {
        this.buffer.push(this.text[i + k])
        this.skipFlags.push(true)
        this.tagFlags.push(true)
        this.skippedCount++
      }
    }
  }

  private tick(now: number) {
    if (this.lastActionAt !== null) {
      const gap = now - this.lastActionAt
      if (gap > 0) this.activeMs += Math.min(gap, MAX_GAP_MS)
    }
    this.lastActionAt = now
  }

  /** Milliseconds since the last key, or Infinity if none yet */
  idleFor(now: number): number {
    return this.lastActionAt === null ? Infinity : now - this.lastActionAt
  }

  insert(ch: string, now: number): InsertResult {
    if (this.cursor >= this.total) return 'end'
    if (this.blocked) return 'blocked'
    this.skipTags()
    if (this.cursor >= this.total) return 'end'
    let expected = this.charAt(this.cursor)
    if (expected === undefined) return 'need-text'

    // "ae" for æ: the second letter is absorbed (unless it's simply the next character)
    const tail = this.ligatureTail
    this.ligatureTail = null
    if (tail && ch.toLowerCase() === tail && !this.matches(ch, expected, this.cursor)) {
      this.tick(now)
      this.keystrokes++
      this.correctKeystrokes++
      return 'ok'
    }

    // Step over _italic_ markers the user didn't type (only while on track)
    while (OPTIONAL.has(expected) && ch !== expected && this.firstError === -1) {
      this.buffer.push(expected)
      this.skipFlags.push(true)
      this.tagFlags.push(false)
      this.skippedCount++
      expected = this.charAt(this.cursor)
      if (expected === undefined || this.cursor >= this.total) {
        return this.cursor >= this.total ? 'end' : 'need-text'
      }
    }

    this.tick(now)
    const idx = this.buffer.length
    this.buffer.push(ch)
    this.skipFlags.push(false)
    this.tagFlags.push(false)
    this.keystrokes++

    const ok = this.matches(ch, expected, this.cursor - 1)
    this.countKey(expected, ok)
    if (ok) {
      if (expected in LIGATURE_SECOND && ch !== expected) this.ligatureTail = LIGATURE_SECOND[expected]
      this.correctKeystrokes++
      this.combo++
      if (this.combo > this.bestCombo) this.bestCombo = this.combo
      this.correctTimes.push(this.activeMs)
      if (this.correctTimes.length > 400) this.correctTimes.splice(0, 200)
      this.skipTags()
    } else {
      this.errors++
      this.combo = 0
      this.wrongCount++
      if (this.firstError === -1) this.firstError = idx
    }
    return 'ok'
  }

  private countKey(expected: string, ok: boolean) {
    // Grouped by the key you'd press: "E" and "é" count as "e", a line break as space
    const key = expected === '\n' ? ' ' : foldChar(expected).toLowerCase()
    if (key.length !== 1) return
    const c = this.keyCounts.get(key) ?? [0, 0]
    c[ok ? 0 : 1]++
    this.keyCounts.set(key, c)
  }

  /** Counts per key since the last call (for saving), then starts afresh */
  drainKeyCounts(): Record<string, [number, number]> {
    const out = Object.fromEntries(this.keyCounts)
    this.keyCounts = new Map()
    return out
  }

  backspace(now: number): boolean {
    if (this.buffer.length === 0) return false
    this.ligatureTail = null
    this.tick(now)
    // A tag that was stepped over goes back with the character before it
    while (this.tagFlags[this.buffer.length - 1]) this.popOne()
    if (this.buffer.length > 0) this.popOne()
    // Took back a mistake typed over a tag: step over the tag again
    this.skipTags()
    return true
  }

  private popOne() {
    const idx = this.buffer.length - 1
    if (this.isWrong(this.startPos + idx)) this.wrongCount--
    if (this.skipFlags[idx]) this.skippedCount--
    this.buffer.pop()
    this.skipFlags.pop()
    this.tagFlags.pop()
    if (this.firstError === idx) this.firstError = -1
  }

  /** Ctrl/Alt+Backspace: delete back to the start of the current word */
  deleteWord(now: number): boolean {
    if (this.buffer.length === 0) return false
    // skip trailing whitespace, then the word
    let n = 0
    let i = this.buffer.length - 1
    while (i >= 0 && /\s/.test(this.buffer[i])) { n++; i-- }
    while (i >= 0 && !/\s/.test(this.buffer[i])) { n++; i-- }
    for (let k = 0; k < Math.max(1, n); k++) this.backspace(now)
    return true
  }

  /**
   * Tab: skip the rest of the current word and the space after it.
   * Mistakes in the current word are thrown away first; a mistake in an
   * earlier word has to be fixed before you can skip.
   * Returns 'ok', 'blocked' (earlier mistake), 'end' or 'need-text'.
   */
  skipWord(now: number): InsertResult {
    if (this.cursor >= this.total) return 'end'
    // Drop what was typed of the current word if it contains a mistake
    if (this.firstError !== -1) {
      let wordStart = this.buffer.length
      while (wordStart > 0 && !/\s/.test(this.charAt(this.startPos + wordStart - 1) ?? ' ')) wordStart--
      if (this.firstError < wordStart) return 'blocked'
      while (this.buffer.length > wordStart) this.backspace(now)
    }
    let n = 0
    let pos = this.cursor
    // Skip the word (or, if already at whitespace, the whitespace)
    const atSpace = /\s/.test(this.charAt(pos) ?? '')
    while (pos < this.total && n < MAX_SKIP) {
      const ch = this.charAt(pos)
      if (ch === undefined) break
      if (/\s/.test(ch) !== atSpace) break
      pos++
      n++
    }
    // ...and one space after it
    if (!atSpace && n < MAX_SKIP && /\s/.test(this.charAt(pos) ?? '')) {
      pos++
      n++
    }
    if (n === 0) return this.charAt(this.cursor) === undefined ? 'need-text' : 'end'
    this.tick(now)
    for (let p = this.cursor; this.buffer.length < pos - this.startPos; p++) {
      this.buffer.push(this.charAt(p)!)
      this.skipFlags.push(true)
      this.tagFlags.push(false)
      this.skippedCount++
    }
    this.skipTags()
    return 'ok'
  }

  // ---- stats --------------------------------------------------------------

  stats(): EngineStats {
    // Skips only happen with no mistake before them, so they are all inside
    // the verified prefix.
    const charsTyped = this.verified - this.startPos - this.skippedCount
    const enough = this.activeMs >= 2000 && charsTyped >= 5
    const wpm = enough ? (charsTyped / 5) / (this.activeMs / 60000) : null

    let recentWpm: number | null = null
    if (enough) {
      const windowStart = this.activeMs - ROLLING_WINDOW_MS
      let count = 0
      for (let i = this.correctTimes.length - 1; i >= 0 && this.correctTimes[i] >= windowStart; i--) count++
      const windowMs = Math.min(ROLLING_WINDOW_MS, this.activeMs)
      recentWpm = (count / 5) / (windowMs / 60000)
    }

    return {
      charsTyped,
      skippedChars: this.skippedCount,
      keystrokes: this.keystrokes,
      correctKeystrokes: this.correctKeystrokes,
      errors: this.errors,
      activeMs: this.activeMs,
      wpm,
      recentWpm,
      accuracy: this.keystrokes > 0 ? (this.correctKeystrokes / this.keystrokes) * 100 : null,
      uncorrected: this.wrongCount,
    }
  }
}
