// Give Gutenberg books a cover (copied into the "covers" bucket) and a blurb,
// and fill in genres/downloads that an earlier run missed. Safe to re-run:
// only books still missing something are touched.
//
//   npm run backfill:covers
//   SKIP_GUTENDEX=1 npm run backfill:covers   (when gutendex.com is down)

import { createClient } from '@supabase/supabase-js'
import { cleanSummary, gutenbergCoverUrl, openLibraryDescription, storeCover } from '../src/lib/covers'
import { genresFromSubjects } from '../src/lib/genres'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
const db = createClient(url, key, { auth: { persistSession: false } })

interface Row {
  id: string
  title: string
  author: string
  gutenberg_id: number
  cover_url: string | null
  description: string | null
  genres: string[]
  downloads: number
}
interface Meta {
  id: number
  summaries?: string[]
  subjects: string[]
  bookshelves: string[]
  download_count: number
  formats: Record<string, string>
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function todo(): Promise<Row[]> {
  const out: Row[] = []
  for (let from = 0; ; from += 500) {
    const { data, error } = await db
      .from('books')
      .select('id, title, author, gutenberg_id, cover_url, description, genres, downloads')
      .not('gutenberg_id', 'is', null)
      .order('id')
      .range(from, from + 499)
    if (error) throw error
    out.push(...(data as Row[]))
    if (data.length < 500) break
  }
  return out.filter((b) => !b.cover_url || !b.description || b.genres.length === 0 || b.downloads === 0)
}

async function gutendex(ids: number[]): Promise<Map<number, Meta>> {
  const meta = new Map<number, Meta>()
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`https://gutendex.com/books/?ids=${ids.join(',')}`, { signal: AbortSignal.timeout(30_000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      for (const b of ((await res.json()) as { results: Meta[] }).results) meta.set(b.id, b)
      return meta
    } catch (e) {
      if (attempt === 2) console.log(`\n  gutendex failed for ${ids.join(',')}: ${(e as Error).message}`)
      await sleep(3000 * (attempt + 1))
    }
  }
  return meta
}

async function main() {
  const books = await todo()
  console.log(`${books.length} books need covers or details`)

  // 1. Covers, straight from gutenberg.org (doesn't need Gutendex)
  let covers = 0
  const needCover = books.filter((b) => !b.cover_url)
  for (const [i, b] of needCover.entries()) {
    const cover = await storeCover(db, b.gutenberg_id, gutenbergCoverUrl(b.gutenberg_id))
    if (cover) {
      const { error } = await db.from('books').update({ cover_url: cover }).eq('id', b.id)
      if (error) console.log(`\n  ${b.title}: ${error.message}`)
      else covers++
    }
    process.stdout.write(`\r  covers ${i + 1}/${needCover.length} (${covers} found)`)
    await sleep(200) // be gentle with gutenberg.org
  }
  console.log()

  // 2. Blurbs, genres and popularity from Gutendex (often slow; re-run to fill gaps)
  let blurbs = 0
  const needMeta = process.env.SKIP_GUTENDEX
    ? []
    : books.filter((b) => !b.description || b.genres.length === 0 || b.downloads === 0)
  for (let i = 0; i < needMeta.length; i += 16) {
    const batch = needMeta.slice(i, i + 16)
    const meta = await gutendex(batch.map((b) => b.gutenberg_id))
    for (const b of batch) {
      const m = meta.get(b.gutenberg_id)
      if (!m) continue
      const update: Record<string, unknown> = {}
      const blurb = cleanSummary(m.summaries)
      if (!b.description && blurb) update.description = blurb
      if (b.genres.length === 0) update.genres = genresFromSubjects(m.subjects, m.bookshelves)
      if (b.downloads === 0) update.downloads = m.download_count
      if (!Object.keys(update).length) continue
      const { error } = await db.from('books').update(update).eq('id', b.id)
      if (error) console.log(`\n  ${b.title}: ${error.message}`)
      else if (update.description) {
        blurbs++
        b.description = update.description as string
      }
    }
    process.stdout.write(`\r  details ${Math.min(i + 16, needMeta.length)}/${needMeta.length} (${blurbs} blurbs)`)
  }
  console.log()

  // 3. Blurbs Gutendex doesn't have, from Open Library
  let ol = 0
  const needBlurb = books.filter((b) => !b.description)
  for (const [i, b] of needBlurb.entries()) {
    const blurb = await openLibraryDescription(b.title, b.author)
    if (blurb) {
      const { error } = await db.from('books').update({ description: blurb }).eq('id', b.id)
      if (error) console.log(`\n  ${b.title}: ${error.message}`)
      else ol++
    }
    process.stdout.write(`\r  open library ${i + 1}/${needBlurb.length} (${ol} blurbs)`)
    await sleep(350) // Open Library asks for gentle clients
  }
  console.log('\ndone')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
