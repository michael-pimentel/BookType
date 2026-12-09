// GET /api/gutenberg/search?q=... — search Project Gutenberg (via Gutendex)
import { NextRequest } from 'next/server'
import { fail, ok } from '@/lib/api'
import { searchGutenberg } from '@/lib/gutenberg'
import { getServerUser } from '@/lib/supabase-server'

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get('q')?.trim() ?? ''
  if (q.length < 2) return fail('Type at least 2 characters')
  if (q.length > 100) return fail('Search is too long')

  const { user } = await getServerUser()
  if (!user) return fail('Not signed in', 401)

  try {
    const results = await searchGutenberg(q)
    // Mark the ones already in the library
    const { supabase } = await getServerUser()
    const ids = results.map((r) => r.gutenbergId)
    const { data: existing } = ids.length
      ? await supabase.from('books').select('id, gutenberg_id').in('gutenberg_id', ids)
      : { data: [] as { id: string; gutenberg_id: number }[] }
    const byGid = new Map((existing ?? []).map((b) => [b.gutenberg_id, b.id]))
    return ok(results.map((r) => ({ ...r, bookId: byGid.get(r.gutenbergId) ?? null })))
  } catch (e) {
    console.error('Gutenberg search failed:', e)
    return fail('Project Gutenberg search is unavailable right now. Try again in a minute.', 502)
  }
}
