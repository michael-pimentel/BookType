export const BOOK_COLUMNS =
  'id, title, author, char_count, is_public, gutenberg_id, created_by, created_at, genres, downloads, chapter_count, cover_url'
export const PAGE_SIZE = 24

/** Length buckets for browsing, in characters (5 characters = 1 word) */
export const LENGTHS = [
  { id: 'short', label: 'Under 20k words', min: 0, max: 100_000 },
  { id: 'medium', label: '20k\u201380k words', min: 100_000, max: 400_000 },
  { id: 'long', label: '80k+ words', min: 400_000, max: null },
] as const
export type LengthId = (typeof LENGTHS)[number]['id']

/** Escape LIKE wildcards in user input */
export function likePattern(q: string): string {
  return `%${q.trim().toLowerCase().replace(/[\\%_]/g, (c) => '\\' + c)}%`
}
