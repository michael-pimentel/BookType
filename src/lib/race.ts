// Pure helpers for the Race page.

export interface Passage {
  id: string
  bookId: string
  title: string
  author: string
  text: string
}

/** Words per minute for `chars` characters in `ms` milliseconds (5 chars = 1 word). */
export function raceWpm(chars: number, ms: number): number {
  return ms > 0 ? chars / 5 / (ms / 60000) : 0
}

/** How far (0..1) a pacer typing at `wpm` gets through `len` characters after `ms`. */
export function pacerProgress(wpm: number, ms: number, len: number): number {
  if (len <= 0) return 1
  return Math.min(1, Math.max(0, (wpm * 5 * (ms / 60000)) / len))
}

/** 1-based finishing place against pacers' speeds (ties go to you). */
export function placeOf(wpm: number, pacers: number[]): number {
  return 1 + pacers.filter((p) => p > wpm).length
}

/** Races aim for about this long at your pace (seconds). */
export const RACE_SECONDS = { min: 20, target: 25, max: 30 }
/** Pace assumed before your first race. */
export const DEFAULT_PACE = 45
const RECENT_FOR_PACE = 5

/** Your pace: the average of your last few races, or DEFAULT_PACE. */
export function paceFrom(speeds: number[]): number {
  const recent = speeds.filter((s) => s > 0).slice(-RECENT_FOR_PACE)
  if (!recent.length) return DEFAULT_PACE
  return Math.round(recent.reduce((a, b) => a + b, 0) / recent.length)
}

const SENTENCE_END = /[.!?]["'’”)]*$/
const ABBREVIATION = /\b(Mr|Mrs|Dr|St|Mme|Messrs|P|M)\.$/
const CLAUSE_END = /([,;:]|--|—)["'’”)]*$/
const asSentence = (head: string) => head.replace(/([,;:]|--|—)(["'’”)]*)$/, '.$2')

/** Where a passage could stop: after sentences, after clauses, after any word. */
function stops(text: string) {
  const sentences: number[] = []
  const clauses: number[] = []
  const words: number[] = []
  const at = (i: number) => {
    const head = text.slice(0, i)
    words.push(i)
    if (SENTENCE_END.test(head) && !ABBREVIATION.test(head)) sentences.push(i)
    else if (CLAUSE_END.test(head)) clauses.push(i)
  }
  for (let i = text.indexOf(' '); i > 0; i = text.indexOf(' ', i + 1)) at(i)
  at(text.length)
  return { sentences, clauses, words }
}

function window(wpm: number) {
  const cps = (Math.max(15, wpm) * 5) / 60
  return { cps, min: cps * RACE_SECONDS.min, target: cps * RACE_SECONDS.target, max: cps * RACE_SECONDS.max }
}

function nearest(list: number[], lo: number, hi: number, target: number): number | undefined {
  let best: number | undefined
  for (const i of list) if (i >= lo && i <= hi && (best === undefined || Math.abs(i - target) < Math.abs(best - target))) best = i
  return best
}

/**
 * The passage cut to RACE_SECONDS (20-30s) at `wpm`, ending at a sentence
 * (or, failing that, a clause, whose comma becomes a full stop). Null when it
 * has no natural stopping point inside that window.
 */
export function windowCut(text: string, wpm: number): string | null {
  const { min, target, max } = window(wpm)
  const { sentences, clauses } = stops(text)
  const s = nearest(sentences, min, max, target)
  if (s !== undefined) return text.slice(0, s)
  const c = nearest(clauses, min, max, target)
  return c !== undefined ? asSentence(text.slice(0, c)) : null
}

/**
 * Best effort for any passage: windowCut if it has one, otherwise the
 * sentence (then clause) end closest to the target length, so a race never
 * stops mid-sentence unless the passage has no punctuation at all.
 */
export function fitToPace(text: string, wpm: number): string {
  const cut = windowCut(text, wpm)
  if (cut) return cut
  const { cps, target, max } = window(wpm)
  const { sentences, clauses, words } = stops(text)
  const s = nearest(sentences, cps * 8, Infinity, target)
  if (s !== undefined) return text.slice(0, s)
  const c = nearest(clauses, cps * 8, Infinity, target)
  if (c !== undefined) return asSentence(text.slice(0, c))
  return text.slice(0, nearest(words, 0, max, target) ?? text.length)
}

/**
 * A random passage, avoiding the recently raced ones while there are others
 * left. Given a pace, it sticks to passages that fit 20-30 seconds at it
 * (when there are enough of them).
 */
export function pickPassage(passages: Passage[], recent: string[], random = Math.random, wpm?: number): Passage {
  let base = passages
  if (wpm) {
    const fitting = passages.filter((p) => windowCut(p.text, wpm) !== null)
    if (fitting.length >= 4) base = fitting
  }
  const fresh = base.filter((p) => !recent.includes(p.id))
  const pool = fresh.length ? fresh : base.filter((p) => p.id !== recent[recent.length - 1])
  const from = pool.length ? pool : base
  return from[Math.floor(random() * from.length)]
}
