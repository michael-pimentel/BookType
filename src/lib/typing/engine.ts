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
//
// Stats (standard definitions)
//   * keystrokes          every character key (Backspace is not a keystroke)
//   * correct / errors    keystrokes that did / didn't match at the time
//   * accuracy            correct / keystrokes
//   * active time         time between keystrokes, each gap capped at
//                         MAX_GAP_MS so walking away doesn't count
//   * net WPM             (verified - startPos) / 5 / active minutes
//   * recent WPM          correct keystrokes in the last ~10 s of active
//                         time / 5 / that window
// ============================================================================

import { charsMatch } from '@/lib/text'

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
}

export interface EngineStats {
  charsTyped: number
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
  private firstError = -1 // index into buffer, -1 = none
  private wrongCount = 0

  keystrokes = 0
  correctKeystrokes = 0
  errors = 0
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
    const expected = this.charAt(pos)
    return expected === undefined || !charsMatch(this.buffer[i], expected)
  }

  /** What the user actually typed at `pos`, if inside this session */
  typedAt(pos: number): string | undefined {
    return this.buffer[pos - this.startPos]
  }

  // ---- input --------------------------------------------------------------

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
    const expected = this.charAt(this.cursor)
    if (expected === undefined) return 'need-text'

    this.tick(now)
    const idx = this.buffer.length
    this.buffer.push(ch)
    this.keystrokes++

    if (charsMatch(ch, expected)) {
      this.correctKeystrokes++
      this.correctTimes.push(this.activeMs)
      if (this.correctTimes.length > 400) this.correctTimes.splice(0, 200)
    } else {
      this.errors++
      this.wrongCount++
      if (this.firstError === -1) this.firstError = idx
    }
    return 'ok'
  }

  backspace(now: number): boolean {
    if (this.buffer.length === 0) return false
    this.tick(now)
    const idx = this.buffer.length - 1
    if (this.isWrong(this.startPos + idx)) this.wrongCount--
    this.buffer.pop()
    if (this.firstError === idx) this.firstError = -1
    return true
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

  // ---- stats --------------------------------------------------------------

  stats(): EngineStats {
    const charsTyped = this.verified - this.startPos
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
