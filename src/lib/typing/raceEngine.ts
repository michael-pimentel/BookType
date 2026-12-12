// ============================================================================
// Race engine: you can always keep typing, and a mistake never puts the rest
// of the passage out of step.
//
// Typing is lined up word by word:
//   * A letter inside a word is compared with the letter it lands on and the
//     cursor moves on whether it's right or wrong (wrong ones show red).
//   * Space always takes you to the start of the next word. Pressed early, the
//     letters you left out are marked as missed.
//   * Extra letters typed at the end of a word (where the space should be)
//     count as mistakes but don't move the cursor, so the next word still
//     lines up once you press Space.
//   * Backspace takes back the last key, including extra letters and a Space
//     that skipped part of a word.
//
// Only correct characters count towards speed; accuracy is correct keys over
// all keys.
// ============================================================================

import { charsMatch, foldChar } from '@/lib/text'

const LETTER = /\p{L}/u
const isSpace = (c: string) => c === ' ' || c === '\n'

interface Cell {
  /** What was typed here, or null if skipped by an early Space */
  typed: string | null
  ok: boolean
}

export class RaceEngine {
  /** Grows in timed tests (see append), otherwise fixed */
  text: string
  private cells: Cell[] = []
  /** Extra letters typed past the end of the current word */
  extra = 0
  /** Extra letters over the whole run that weren't taken back (for results) */
  extraTotal = 0
  keystrokes = 0
  correctKeystrokes = 0
  errors = 0
  /** Per expected letter: [typed right, typed wrong] */
  keyCounts: Record<string, [number, number]> = {}

  constructor(text: string) {
    this.text = text
  }

  get total() {
    return this.text.length
  }
  get cursor() {
    return this.cells.length
  }
  get finished() {
    return this.cursor >= this.total
  }
  /** Characters typed correctly so far (drives speed and the progress bar) */
  get correctChars() {
    let n = 0
    for (const c of this.cells) if (c.ok) n++
    return n
  }
  /** Characters typed wrong or skipped by an early Space (for results) */
  get wrongChars() {
    let n = 0
    for (const c of this.cells) if (!c.ok) n++
    return n
  }
  get accuracy() {
    return this.keystrokes > 0 ? (this.correctKeystrokes / this.keystrokes) * 100 : 100
  }

  /** Timed tests: more text after a space, so you never run out */
  append(more: string) {
    this.text = this.text ? `${this.text} ${more}` : more
  }

  charAt(pos: number): string | undefined {
    return this.text[pos]
  }
  isWrong(pos: number): boolean {
    const c = this.cells[pos]
    return !!c && !c.ok
  }
  isMissed(pos: number): boolean {
    const c = this.cells[pos]
    return !!c && c.typed === null
  }

  private matches(typed: string, expected: string, pos: number): boolean {
    if (charsMatch(typed, expected)) return true
    // Words printed in capitals (Gutenberg's small caps) can be typed in lowercase
    if (expected.toLowerCase() === expected || !charsMatch(typed.toLowerCase(), expected.toLowerCase())) return false
    let letters = 0
    for (const step of [-1, 1]) {
      for (let p = step < 0 ? pos : pos + 1; ; p += step) {
        const ch = this.text[p]
        if (ch === "'" || ch === '’') continue
        if (ch === undefined || !LETTER.test(ch)) break
        if (ch !== ch.toUpperCase()) return false
        letters++
      }
    }
    return letters >= 2
  }

  /** Type one character. Never refuses: every key does something. */
  insert(ch: string): 'ok' | 'wrong' | 'extra' | 'end' {
    if (this.finished) return 'end'
    this.keystrokes++
    const expected = this.text[this.cursor]

    if (isSpace(ch)) {
      if (isSpace(expected)) {
        this.cells.push({ typed: ch, ok: true })
        this.correctKeystrokes++
        this.extra = 0
        return 'ok'
      }
      // Space in the middle of a word: skip what's left of it
      this.errors++
      while (!this.finished && !isSpace(this.text[this.cursor])) this.cells.push({ typed: null, ok: false })
      if (!this.finished) this.cells.push({ typed: ch, ok: true })
      this.extra = 0
      return 'wrong'
    }

    if (isSpace(expected)) {
      this.errors++
      this.extra++
      this.extraTotal++
      return 'extra'
    }
    const ok = this.matches(ch, expected, this.cursor)
    const key = foldChar(expected).toLowerCase()
    if (key.length === 1) {
      const c = (this.keyCounts[key] ??= [0, 0])
      c[ok ? 0 : 1]++
    }
    this.cells.push({ typed: ch, ok })
    if (ok) this.correctKeystrokes++
    else this.errors++
    return ok ? 'ok' : 'wrong'
  }

  backspace(): boolean {
    if (this.extra > 0) {
      this.extra--
      this.extraTotal--
      return true
    }
    const last = this.cells.pop()
    if (!last) return false
    // A Space that skipped letters comes back with the letters it skipped
    if (isSpace(last.typed ?? '')) {
      while (this.cells.length && this.cells[this.cells.length - 1].typed === null) this.cells.pop()
    }
    return true
  }

  /** Ctrl/Alt+Backspace: back to the start of the current word */
  deleteWord(): boolean {
    if (this.cursor === 0 && this.extra === 0) return false
    this.extraTotal -= this.extra
    this.extra = 0
    while (this.cursor > 0 && isSpace(this.text[this.cursor - 1])) this.backspace()
    while (this.cursor > 0 && !isSpace(this.text[this.cursor - 1])) this.backspace()
    return true
  }
}
