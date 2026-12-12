// ============================================================================
// Your place in each chapter of a book: { "<chapter start>": furthest
// position typed in that chapter }. The database fills it in as typing
// sessions are saved (see migration 006), so jumping to another chapter and
// back picks up where you were.
// ============================================================================

export type ChapterMarks = Record<string, number>

export function parseChapterMarks(raw: unknown): ChapterMarks {
  const out: ChapterMarks = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [k, v] of Object.entries(raw)) {
    if (/^\d+$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = v
  }
  return out
}

/** Furthest position typed in the chapter starting at `start` (or `start` if none) */
export function markFor(marks: ChapterMarks, start: number): number {
  return Math.max(start, marks[String(start)] ?? start)
}

/** Where to start the chapter [start, end): your place in it, or its start if new or finished */
export function resumeAt(marks: ChapterMarks, start: number, end: number): number {
  const m = markFor(marks, start)
  return m > start && m < end ? m : start
}

/** How far through the chapter [start, end) you are, 0–1 */
export function chapterDone(marks: ChapterMarks, start: number, end: number): number {
  if (end <= start) return 0
  return Math.min(1, (markFor(marks, start) - start) / (end - start))
}
