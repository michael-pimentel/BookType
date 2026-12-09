export const BOOK_COLUMNS = 'id, title, author, char_count, is_public, gutenberg_id, created_by, created_at'
export const PAGE_SIZE = 24

/** Escape LIKE wildcards in user input */
export function likePattern(q: string): string {
  return `%${q.trim().toLowerCase().replace(/[\\%_]/g, (c) => '\\' + c)}%`
}
