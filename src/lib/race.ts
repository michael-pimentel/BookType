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

/** A random passage, avoiding the recently raced ones while there are others left. */
export function pickPassage(passages: Passage[], recent: string[], random = Math.random): Passage {
  const fresh = passages.filter((p) => !recent.includes(p.id))
  const pool = fresh.length ? fresh : passages.filter((p) => p.id !== recent[recent.length - 1])
  const from = pool.length ? pool : passages
  return from[Math.floor(random() * from.length)]
}
