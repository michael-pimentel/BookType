// ============================================================================
// Share links: /s/race/<passage>/<wpm>/<accuracy>, /s/timed/<seconds>/<wpm>/
// <accuracy>, /s/book/<book id>/<wpm>/<accuracy>. Each has its own result
// card image, so a pasted link shows the score in chats and on social media,
// and a button for the person who sees it to have a go. Only numbers and
// public ids go in the link: never a name.
// ============================================================================

/** Book ids (lib/api has the same check but is server-only) */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type Share =
  | { kind: 'race'; passageId: string; wpm: number; accuracy: number }
  | { kind: 'daily'; passageId: string; wpm: number; accuracy: number }
  | { kind: 'timed'; seconds: number; wpm: number; accuracy: number }
  | { kind: 'book'; bookId: string; wpm: number; accuracy: number }

const TIMED = [15, 30, 60, 120]
const int = (s: string | undefined, lo: number, hi: number) => {
  if (!s || !/^\d{1,3}$/.test(s)) return null
  const n = Number(s)
  return n >= lo && n <= hi ? n : null
}

export function parseShare(parts: string[]): Share | null {
  if (parts.length !== 4) return null
  const [kind, id, w, a] = parts
  const wpm = int(w, 1, 250)
  const accuracy = int(a, 0, 100)
  if (wpm === null || accuracy === null) return null
  switch (kind) {
    case 'race':
    case 'daily':
      return /^\d{1,6}-\d{1,3}$/.test(id) ? { kind, passageId: id, wpm, accuracy } : null
    case 'timed': {
      const seconds = int(id, 1, 600)
      return seconds !== null && TIMED.includes(seconds) ? { kind, seconds, wpm, accuracy } : null
    }
    case 'book':
      return UUID_RE.test(id) ? { kind, bookId: id, wpm, accuracy } : null
    default:
      return null
  }
}

/** Path of the share page for a result */
export function sharePath(s: Share): string {
  const w = Math.round(Math.min(250, Math.max(1, s.wpm)))
  const a = Math.round(Math.min(100, Math.max(0, s.accuracy)))
  const id = s.kind === 'timed' ? s.seconds : s.kind === 'book' ? s.bookId : s.passageId
  return `/s/${s.kind}/${id}/${w}/${a}`
}

/** The four path segments of a share page, in order */
export const partsOf = (p: { kind: string; id: string; wpm: string; acc: string }) => [p.kind, p.id, p.wpm, p.acc]
