// Fill in books.chapters (detected from the text) and, for Gutenberg books,
// books.genres and books.downloads (from Gutendex). Safe to re-run.
//
//   npm run backfill:books            # everything
//   npm run backfill:books -- --chapters-only

import { createClient } from '@supabase/supabase-js'
import { detectChapters } from '../src/lib/chapters'
import { genresFromSubjects } from '../src/lib/genres'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
const db = createClient(url, key, { auth: { persistSession: false } })
const chaptersOnly = process.argv.includes('--chapters-only')

interface Row { id: string; title: string; gutenberg_id: number | null }

async function allBooks(): Promise<Row[]> {
  const out: Row[] = []
  for (let from = 0; ; from += 500) {
    const { data, error } = await db.from('books').select('id, title, gutenberg_id').order('id').range(from, from + 499)
    if (error) throw error
    out.push(...(data as Row[]))
    if (data.length < 500) return out
  }
}

async function gutendexMeta(ids: number[]) {
  const meta = new Map<number, { genres: string[]; downloads: number }>()
  for (let i = 0; i < ids.length; i += 32) {
    const batch = ids.slice(i, i + 32)
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(`https://gutendex.com/books/?ids=${batch.join(',')}`, { signal: AbortSignal.timeout(30_000) })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const json = (await res.json()) as { results: { id: number; subjects: string[]; bookshelves: string[]; download_count: number }[] }
        for (const b of json.results) meta.set(b.id, { genres: genresFromSubjects(b.subjects, b.bookshelves), downloads: b.download_count })
        break
      } catch (e) {
        if (attempt === 2) console.log(`  gutendex batch failed: ${(e as Error).message}`)
        await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)))
      }
    }
    process.stdout.write(`\r  metadata ${Math.min(i + 32, ids.length)}/${ids.length}`)
  }
  console.log()
  return meta
}

async function main() {
  const books = await allBooks()
  console.log(`${books.length} books`)

  const meta = chaptersOnly
    ? new Map()
    : await gutendexMeta(books.map((b) => b.gutenberg_id).filter((g): g is number => !!g))

  let done = 0
  for (const b of books) {
    const { data, error } = await db.from('books').select('content').eq('id', b.id).single()
    if (error) {
      console.log(`  ${b.title}: ${error.message}`)
      continue
    }
    const update: Record<string, unknown> = { chapters: detectChapters(data.content as string) }
    const m = b.gutenberg_id ? meta.get(b.gutenberg_id) : undefined
    if (m) Object.assign(update, m)
    const { error: upErr } = await db.from('books').update(update).eq('id', b.id)
    if (upErr) console.log(`  ${b.title}: ${upErr.message}`)
    process.stdout.write(`\r  updated ${++done}/${books.length}`)
  }
  console.log('\ndone')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
