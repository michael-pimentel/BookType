// Genres for browsing, derived from Project Gutenberg subjects and bookshelves.

export const GENRES = [
  { id: 'mystery', label: 'Mystery', match: /detective|mystery|mysteries|crime|murder|holmes|criminal/ },
  { id: 'adventure', label: 'Adventure', match: /adventure|sea stories|voyages|pirates|survival|western stories|explorers|shipwreck/ },
  { id: 'scifi', label: 'Sci-fi', match: /science fiction|time travel|utopia|dystopia|space flight|martians/ },
  { id: 'fantasy', label: 'Fantasy & fairy tales', match: /fantas|fairy|fairies|magic|folklore|mytholog|legends|dragons/ },
  { id: 'horror', label: 'Horror & gothic', match: /horror|gothic|ghost|vampire|supernatural|monsters|haunted/ },
  { id: 'romance', label: 'Romance', match: /love stories|romance|courtship|man-woman relationships|marriage/ },
  { id: 'children', label: "Children's", match: /juvenile|children's|nursery|picture books/ },
  { id: 'poetry', label: 'Poetry', match: /poetry|poems|verse|sonnets|ballads/ },
  { id: 'plays', label: 'Plays', match: /drama|tragedies|comedies|plays\b/ },
  { id: 'humor', label: 'Humor & satire', match: /humor|humour|satire|wit and humor|parodies/ },
  { id: 'history', label: 'History', match: /^history|history --|-- history|historical|world war|civil war|antiquities/ },
  { id: 'biography', label: 'Biography & memoir', match: /biograph|memoir|diaries|personal narratives|correspondence/ },
  { id: 'philosophy', label: 'Philosophy & ideas', match: /philosophy|ethics|political science|religion|essays|psychology|economics/ },
  { id: 'science', label: 'Science & nature', match: /natural history|science(?! fiction)|nature|evolution|biology|astronomy|travel/ },
  { id: 'short', label: 'Short stories', match: /short stories/ },
] as const

export type GenreId = (typeof GENRES)[number]['id'] | 'fiction'

export const GENRE_LABELS: Record<string, string> = Object.fromEntries([
  ...GENRES.map((g) => [g.id, g.label]),
  ['fiction', 'Fiction'],
])

/** Map Gutenberg subjects + bookshelves to at most four of our genres */
export function genresFromSubjects(subjects: string[], bookshelves: string[] = []): string[] {
  const all = [...subjects, ...bookshelves].map((s) => s.toLowerCase().replace(/^category:\s*/, ''))
  const out: string[] = []
  for (const g of GENRES) {
    if (all.some((s) => g.match.test(s))) out.push(g.id)
  }
  if (out.length === 0 && all.some((s) => /fiction|novels/.test(s))) out.push('fiction')
  return out.slice(0, 4)
}
