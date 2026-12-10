// Shapes returned by the database (tables and RPCs in supabase/migrations).

export interface Profile {
  id: string
  username: string
  display_name: string | null
  avatar_url: string | null
  bio: string | null
  created_at: string
}

export interface BookSummary {
  id: string
  title: string
  author: string
  char_count: number
  is_public: boolean
  gutenberg_id: number | null
  created_by: string | null
  created_at: string
  genres?: string[]
  downloads?: number
  chapter_count?: number
  cover_url?: string | null
}

export interface ProgressRow {
  book_id: string
  position: number
  completed: boolean
  times_completed: number
  updated_at: string
}

export interface UserStats {
  chars_typed: number
  active_ms: number
  keystrokes: number
  correct_keystrokes: number
  sessions: number
  wpm: number
  accuracy: number
  best_wpm: number
  books_completed: number
  books_started: number
}

export interface UserBook {
  book_id: string
  title: string
  author: string
  char_count: number
  position: number
  completed: boolean
  times_completed: number
  updated_at: string
  chars_typed: number
  active_ms: number
  wpm: number
  accuracy: number
}

export interface ActivityDay {
  day: string
  chars_typed: number
  active_ms: number
  wpm: number
}

export type LeaderboardMetric = 'words' | 'wpm' | 'books'
export type LeaderboardRange = 'week' | 'month' | 'all'

export interface LeaderboardRow {
  rank: number
  user_id: string
  username: string
  display_name: string | null
  avatar_url: string | null
  words_typed: number
  wpm: number
  accuracy: number
  books_completed: number
  active_minutes: number
}

export interface FriendRow {
  id: string
  user_id: string
  friend_id: string
  status: 'pending' | 'accepted'
  created_at: string
}

/** Postgres numeric/bigint arrive as strings from PostgREST; coerce. */
export function num(v: unknown): number {
  if (typeof v === 'number') return v
  if (typeof v === 'string') return Number(v) || 0
  return 0
}
