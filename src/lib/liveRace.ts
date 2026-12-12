// ============================================================================
// Live races with friends: a room is a short code; everyone in it types the
// same passage at the same time. Rooms live entirely in Supabase Realtime
// (presence for who's here, broadcast for start and progress), so nothing is
// stored and guests can join with just the link.
// ============================================================================

const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789' // no 0/o, 1/l/i
export const CODE_LENGTH = 6

export function newRoomCode(random = Math.random): string {
  let s = ''
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_CHARS[Math.floor(random() * CODE_CHARS.length)]
  return s
}

export function isRoomCode(s: string): boolean {
  return new RegExp(`^[${CODE_CHARS}]{${CODE_LENGTH}}$`).test(s)
}

/** Lowercase, and pull a code out of a pasted link */
export function cleanRoomCode(input: string): string {
  const s = input.trim().toLowerCase()
  const m = s.match(/race\/live\/([a-z0-9]+)/)
  return (m ? m[1] : s).replace(/[^a-z0-9]/g, '')
}

/** Who's in the room (Realtime presence) */
export interface RoomMember {
  id: string
  name: string
  avatar: string | null
  /** When they joined (ms since epoch): the earliest one still here is the host */
  joinedAt: number
}

/** A racer's latest progress in the current round */
export interface RacerProgress {
  id: string
  round: number
  /** 0–1 of the passage */
  progress: number
  wpm: number | null
  accuracy: number | null
  /** Time to finish in ms, null until finished */
  finishMs: number | null
}

/** The host runs the room: the earliest joiner still here (ties by id) */
export function hostOf(members: RoomMember[]): string | null {
  if (members.length === 0) return null
  return [...members].sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id))[0].id
}

/** Finishers by time, then everyone else by how far they got */
export function standings<T extends RacerProgress>(racers: T[]): T[] {
  return [...racers].sort((a, b) => {
    if (a.finishMs !== null && b.finishMs !== null) return a.finishMs - b.finishMs
    if (a.finishMs !== null) return -1
    if (b.finishMs !== null) return 1
    return b.progress - a.progress || (b.wpm ?? 0) - (a.wpm ?? 0)
  })
}

const ADJECTIVES = ['Quiet', 'Swift', 'Clever', 'Brave', 'Gentle', 'Merry', 'Bold', 'Curious', 'Nimble', 'Dapper', 'Plucky', 'Wise']
const ANIMALS = ['Owl', 'Fox', 'Badger', 'Hare', 'Otter', 'Wren', 'Heron', 'Stag', 'Robin', 'Mole', 'Raven', 'Lynx']

/** A friendly name for someone racing without an account */
export function guestName(random = Math.random): string {
  const pick = <T,>(a: T[]) => a[Math.floor(random() * a.length)]
  return `${pick(ADJECTIVES)} ${pick(ANIMALS)}`
}

/** Keep a typed name short and printable */
export function cleanName(s: string): string {
  return s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24)
}
