// Covers and blurbs for Gutenberg books. Used by the import route and the
// backfill script, so it must not import 'server-only'.
import type { SupabaseClient } from '@supabase/supabase-js'

export const COVER_BUCKET = 'covers'
const MAX_COVER_BYTES = 2 * 1024 * 1024

/** Gutenberg's cover for a book (real cover art for most popular titles). */
export function gutenbergCoverUrl(id: number, formats?: Record<string, string>): string {
  return formats?.['image/jpeg'] ?? `https://www.gutenberg.org/cache/epub/${id}/pg${id}.cover.medium.jpg`
}

/** Gutendex "summaries" -> a clean blurb, or null. */
export function cleanSummary(summaries: string[] | undefined): string | null {
  const raw = summaries?.find((s) => s && s.trim().length > 40)
  if (!raw) return null
  const text = raw
    .replace(/\s*\(This is an automatically generated summary\.?\)\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > 40 ? text.slice(0, 1500) : null
}

/**
 * Copy a cover into our public bucket (so we don't hotlink gutenberg.org) and
 * return its public URL, or null if there isn't one. Needs the service role.
 */
export async function storeCover(db: SupabaseClient, gutenbergId: number, source: string): Promise<string | null> {
  try {
    const res = await fetch(source, { signal: AbortSignal.timeout(20_000), cache: 'no-store' })
    const type = res.headers.get('content-type') ?? ''
    if (!res.ok || !/^image\/(jpeg|png|webp)/.test(type)) return null
    const buf = await res.arrayBuffer()
    if (buf.byteLength < 1000 || buf.byteLength > MAX_COVER_BYTES) return null
    const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg'
    const path = `gutenberg/${gutenbergId}.${ext}`
    const { error } = await db.storage
      .from(COVER_BUCKET)
      .upload(path, buf, { contentType: type.split(';')[0], upsert: true, cacheControl: '31536000' })
    if (error) return null
    return db.storage.from(COVER_BUCKET).getPublicUrl(path).data.publicUrl
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Open Library fallback for blurbs (Gutendex has none for ~60% of books)

const OL_HEADERS = { 'User-Agent': 'BookType/1.0 (description lookup)' }

/** Lowercase, drop punctuation and leading articles, so titles compare loosely. */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/^(the|a|an) /, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** "Frankenstein; Or, The Modern Prometheus" -> "Frankenstein" (what to search for). */
export function searchTitle(title: string): string {
  return title.split(/[;:(—]| -- | — /)[0].replace(/,? (volume|vol\.?) \w+$/i, '').trim()
}

/**
 * Open Library work descriptions are user-edited markdown. Strip links,
 * footnote references and trailing "Also contained in" lists, then cap the
 * length on a sentence boundary. Returns null if what's left is too short.
 */
export function cleanOpenLibraryDescription(raw: unknown): string | null {
  const value = typeof raw === 'string' ? raw : (raw as { value?: unknown } | null)?.value
  if (typeof value !== 'string') return null
  const text = value
    .split(/\r?\n\s*-{3,}/)[0] // "----------" then "Also contained in:" etc.
    .replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, '') // [1]: https://...
    .replace(/\(\s*\[?source\]?(\[\d+\]|:[^)]*)?\s*\)/gi, '') // ([source][1]) / (source: Wikipedia)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // [text](url) -> text
    .replace(/\[([^\]]+)\]\[\d+\]/g, '$1') // [text][1] -> text
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_#>]+/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\r?\n\s*\r?\n\s*/g, '\n\n')
    .replace(/\s*\r?\n\s*/g, ' ')
    .replace(/^\((?:ages?|grades?|gr\.)[^)]*\)\s*/i, '') // "(Ages 9-12, Gr. 4-7)"
    .trim()
  if (text.length < 60) return null
  // A table of contents ("The adventure of X.--The adventure of Y.--…"), not a blurb
  if ((text.match(/\.\s?--/g) ?? []).length >= 3) return null
  // Mostly-English check: Open Library has descriptions in many languages.
  const words = text.toLowerCase().match(/[a-z']+/g) ?? []
  const common = words.filter((w) => ['the', 'and', 'of', 'a', 'to', 'in', 'is', 'his', 'her'].includes(w)).length
  if (words.length < 10 || common / words.length < 0.08) return null
  if (text.length <= 1200) return text
  const cut = text.slice(0, 1200)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'))
  return end > 300 ? cut.slice(0, end + 1) : cut.trimEnd() + '…'
}

async function olJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`https://openlibrary.org${path}`, {
      headers: OL_HEADERS,
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    })
    return res.ok ? ((await res.json()) as T) : null
  } catch {
    return null
  }
}

/** Find a book on Open Library by title + author and return a clean blurb, or null. */
export async function openLibraryDescription(title: string, author: string): Promise<string | null> {
  const want = normalizeTitle(searchTitle(title))
  if (!want) return null
  const surname = author.replace(/\(.*?\)/g, '').trim().split(/\s+/).pop()?.toLowerCase() ?? ''
  const q = new URLSearchParams({ title: searchTitle(title), fields: 'key,title,author_name', limit: '5' })
  if (surname && !/^(various|anonymous|unknown)$/.test(surname)) q.set('author', surname)
  const found = await olJson<{ docs: { key: string; title: string; author_name?: string[] }[] }>(`/search.json?${q}`)
  const candidates = (found?.docs ?? []).filter((d) => {
    const got = normalizeTitle(d.title)
    return got === want || got.startsWith(want + ' ') || want.startsWith(got + ' ')
  })
  for (const doc of candidates.slice(0, 5)) {
    const work = await olJson<{ description?: unknown }>(`${doc.key}.json`)
    const blurb = cleanOpenLibraryDescription(work?.description)
    if (blurb) return blurb
  }
  return null
}
