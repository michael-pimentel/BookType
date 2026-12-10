import 'server-only'
import { normalizeBookText, stripGutenbergBoilerplate } from '@/lib/text'
import { genresFromSubjects } from '@/lib/genres'
import { cleanSummary, gutenbergCoverUrl } from '@/lib/covers'

export interface GutenbergResult {
  gutenbergId: number
  title: string
  author: string
  downloads: number
}

interface GutendexBook {
  id: number
  title: string
  authors: { name: string }[]
  formats: Record<string, string>
  download_count: number
  copyright: boolean | null
  subjects?: string[]
  bookshelves?: string[]
  summaries?: string[]
}

const GUTENDEX = 'https://gutendex.com/books'
const MAX_BYTES = 15 * 1024 * 1024

/** "Austen, Jane" -> "Jane Austen" */
function authorName(book: Pick<GutendexBook, 'authors'>): string {
  const raw = book.authors[0]?.name ?? 'Unknown'
  const [last, first] = raw.split(',').map((s) => s.trim())
  return (first ? `${first} ${last}` : last).replace(/\s*\(.*\)$/, '').slice(0, 120) || 'Unknown'
}

function cleanTitle(title: string): string {
  // Gutenberg titles often carry a subtitle after ";" or ":" with newlines
  return title.replace(/\s+/g, ' ').split(/[;\r\n]/)[0].trim().slice(0, 200)
}

export async function searchGutenberg(query: string): Promise<GutenbergResult[]> {
  const url = `${GUTENDEX}/?search=${encodeURIComponent(query)}&languages=en`
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000), next: { revalidate: 3600 } })
  if (!res.ok) throw new Error(`Gutendex responded ${res.status}`)
  const json = (await res.json()) as { results: GutendexBook[] }
  return json.results
    .filter((b) => b.copyright !== true && Object.keys(b.formats).some((f) => f.startsWith('text/plain')))
    .slice(0, 20)
    .map((b) => ({
      gutenbergId: b.id,
      title: cleanTitle(b.title),
      author: authorName(b),
      downloads: b.download_count,
    }))
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000), cache: 'no-store' })
    if (!res.ok) return null
    const len = Number(res.headers.get('content-length') || 0)
    if (len > MAX_BYTES) return null
    const buf = await res.arrayBuffer()
    if (buf.byteLength > MAX_BYTES) return null
    const text = new TextDecoder('utf-8').decode(buf)
    return text.length > 500 ? text : null
  } catch {
    return null
  }
}

/** Download, clean and normalise a Gutenberg book. */
export async function downloadGutenbergBook(
  id: number
): Promise<{
  title: string
  author: string
  content: string
  genres: string[]
  downloads: number
  description: string | null
  coverSource: string
} | null> {
  let meta: GutendexBook | null = null
  try {
    const res = await fetch(`${GUTENDEX}/${id}`, { signal: AbortSignal.timeout(10_000), cache: 'no-store' })
    if (res.ok) meta = (await res.json()) as GutendexBook
  } catch {
    // Gutendex is flaky; fall back to the header inside the text file.
  }
  if (meta?.copyright === true) return null

  const candidates = [
    ...Object.entries(meta?.formats ?? {})
      .filter(([type, url]) => type.startsWith('text/plain') && !url.endsWith('.zip'))
      .map(([, url]) => url),
    `https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`,
    `https://www.gutenberg.org/files/${id}/${id}-0.txt`,
    `https://www.gutenberg.org/files/${id}/${id}.txt`,
  ]

  let raw: string | null = null
  for (const url of candidates) {
    raw = await fetchText(url)
    if (raw) break
  }
  if (!raw) return null

  const title = meta ? cleanTitle(meta.title) : cleanTitle(raw.match(/^Title:\s*(.+)$/m)?.[1] ?? `Gutenberg #${id}`)
  const author = meta
    ? authorName(meta)
    : (raw.match(/^Author:\s*(.+)$/m)?.[1] ?? 'Unknown').trim().slice(0, 120)

  const content = normalizeBookText(stripGutenbergBoilerplate(raw))
  if (content.length < 200) return null
  return {
    title,
    author,
    content: content.slice(0, 6_000_000),
    genres: genresFromSubjects(meta?.subjects ?? [], meta?.bookshelves ?? []),
    downloads: meta?.download_count ?? 0,
    description: cleanSummary(meta?.summaries),
    coverSource: gutenbergCoverUrl(id, meta?.formats),
  }
}
