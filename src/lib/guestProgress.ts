// Where a guest got to in each book, kept in a cookie so the server can render
// the right page straight away, and so it carries over when they sign up.
// Holds the most recent MAX_BOOKS books only (cookies are small).

import { deviceStorageAllowed } from '@/lib/consent'

export const GUEST_COOKIE = 'bt_guest_pos'
const MAX_BOOKS = 20
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type GuestPositions = Record<string, number>

export function parseGuestPositions(raw: string | undefined | null): GuestPositions {
  if (!raw) return {}
  try {
    const obj = JSON.parse(decodeURIComponent(raw)) as unknown
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {}
    const out: GuestPositions = {}
    for (const [id, pos] of Object.entries(obj)) {
      if (UUID.test(id) && Number.isInteger(pos) && (pos as number) >= 0) out[id] = pos as number
    }
    return out
  } catch {
    return {}
  }
}

/** Move `bookId` to the most-recent end and drop the oldest beyond MAX_BOOKS. */
export function withGuestPosition(all: GuestPositions, bookId: string, position: number): GuestPositions {
  const next: GuestPositions = {}
  const others = Object.entries(all).filter(([id]) => id !== bookId)
  for (const [id, pos] of others.slice(Math.max(0, others.length - (MAX_BOOKS - 1)))) next[id] = pos
  next[bookId] = position
  return next
}

/** Browser only. */
export function readGuestPositions(): GuestPositions {
  const m = document.cookie.match(new RegExp(`(?:^|; )${GUEST_COOKIE}=([^;]*)`))
  return parseGuestPositions(m?.[1])
}

/** Browser only. Remembers a guest's place for a year. */
export function saveGuestPosition(bookId: string, position: number) {
  if (!deviceStorageAllowed()) return // turned off in cookie preferences
  const next = withGuestPosition(readGuestPositions(), bookId, position)
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${GUEST_COOKIE}=${encodeURIComponent(JSON.stringify(next))}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
}

/** Browser only. Forget a book (e.g. after its progress moved to an account). */
export function clearGuestPosition(bookId: string) {
  const all = readGuestPositions()
  if (!(bookId in all)) return
  delete all[bookId]
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${GUEST_COOKIE}=${encodeURIComponent(JSON.stringify(all))}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
}
