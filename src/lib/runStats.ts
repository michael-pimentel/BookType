// Pure helpers for race and timed-test results: speed per second (for the
// graph), consistency, and timed-test speeds.

import { raceWpm } from '@/lib/race'

/** Timed test lengths, in seconds */
export const TIMED_DURATIONS = [15, 30, 60, 120] as const
export type TimedDuration = (typeof TIMED_DURATIONS)[number]
export const DEFAULT_DURATION: TimedDuration = 30

/**
 * One key during a run. `correct` is the engine's correct-character count
 * right after the key (it can go down on Backspace), so net speed at any
 * moment can be read straight off the log.
 */
export interface KeyEvent {
  /** ms since the run started */
  t: number
  /** Correct characters after this key */
  correct: number
  /** A character was typed (false for Backspace and word deletes) */
  typed: boolean
  /** The key was a mistake (wrong letter, extra letter, or an early Space) */
  error: boolean
}

export interface SecondStat {
  /** End of this slice, in seconds since the start (the x of the point) */
  second: number
  /** Net speed so far: correct characters up to here over time up to here */
  wpm: number
  /** Raw speed within this slice alone: every character typed */
  raw: number
  /** Mistakes made within this slice */
  errors: number
}

// A final slice shorter than this is folded into the one before: a few
// hundred ms of typing would otherwise give a wild raw-speed spike
const MIN_LAST_SLICE_MS = 500

/**
 * Speed second by second, the way Monkeytype draws it: the net line is your
 * running average (smooth, ends at your result), the raw line is each
 * second's burst (shows where you sped up or stumbled).
 */
export function perSecond(events: KeyEvent[], durationMs: number): SecondStat[] {
  if (durationMs <= 0) return []
  // Slice boundaries: whole seconds, then whatever is left over
  const ends: number[] = []
  for (let t = 1000; t < durationMs; t += 1000) ends.push(t)
  ends.push(durationMs)
  if (ends.length > 1 && durationMs - ends[ends.length - 2] < MIN_LAST_SLICE_MS) {
    ends.splice(ends.length - 2, 1)
  }

  const out: SecondStat[] = []
  let i = 0
  let correct = 0
  let start = 0
  for (const end of ends) {
    let typed = 0
    let errors = 0
    // Slices are [start, end); the last one also takes anything at the very end
    while (i < events.length && (events[i].t < end || end === durationMs)) {
      const e = events[i++]
      if (e.typed) typed++
      if (e.error) errors++
      correct = e.correct
    }
    out.push({ second: end / 1000, wpm: raceWpm(correct, end), raw: raceWpm(typed, end - start), errors })
    start = end
  }
  return out
}

/**
 * How steady your speed was: 100 minus the coefficient of variation (as a
 * percentage) of the per-second raw speeds, kept within 0-100. Even typing
 * scores near 100; bursts and stalls pull it down.
 */
export function consistency(raws: number[]): number {
  if (raws.length === 0) return 0
  const mean = raws.reduce((a, b) => a + b, 0) / raws.length
  if (mean <= 0) return 0
  const variance = raws.reduce((a, b) => a + (b - mean) ** 2, 0) / raws.length
  const cv = (Math.sqrt(variance) / mean) * 100
  return Math.min(100, Math.max(0, 100 - cv))
}

/**
 * Speeds for a timed test, always over the whole duration (stopping early
 * doesn't flatter you). Net counts only correct characters; raw counts every
 * character typed.
 */
export function timedWpm(correctChars: number, typedChars: number, durationMs: number): { net: number; raw: number } {
  return { net: raceWpm(correctChars, durationMs), raw: raceWpm(typedChars, durationMs) }
}

/** Everything the results screen shows about one race or timed test */
export interface RunSummary {
  /** Net: correct characters only */
  wpm: number
  /** Every character typed */
  raw: number
  accuracy: number
  consistency: number
  seconds: number
  chars: { correct: number; incorrect: number; extra: number }
  perSecond: SecondStat[]
}

export function summarizeRun(run: {
  events: KeyEvent[]
  durationMs: number
  correctChars: number
  typedChars: number
  wrongChars: number
  extraChars: number
  accuracy: number
}): RunSummary {
  const seconds = perSecond(run.events, run.durationMs)
  const { net, raw } = timedWpm(run.correctChars, run.typedChars, run.durationMs)
  return {
    wpm: net,
    raw,
    accuracy: run.accuracy,
    consistency: consistency(seconds.map((s) => s.raw)),
    seconds: run.durationMs / 1000,
    chars: { correct: run.correctChars, incorrect: run.wrongChars, extra: run.extraChars },
    perSecond: seconds,
  }
}
