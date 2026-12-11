// POST /api/gutenberg/import { gutenbergId } — add a public-domain book to the
// shared library. Uses the service role because users can't create public
// books directly (otherwise anyone could publish arbitrary text to everyone).
import { NextRequest } from 'next/server'
import { fail, ok } from '@/lib/api'
import { detectChapters } from '@/lib/chapters'
import { downloadGutenbergBook } from '@/lib/gutenberg'
import { openLibraryDescription, storeCover } from '@/lib/covers'
import { createServiceSupabase, getServerUser } from '@/lib/supabase-server'

export const maxDuration = 60

export async function POST(request: NextRequest) {
  const { user } = await getServerUser()
  if (!user) return fail('Not signed in', 401)

  let gutenbergId: number
  try {
    gutenbergId = Number((await request.json()).gutenbergId)
  } catch {
    return fail('Invalid JSON')
  }
  if (!Number.isInteger(gutenbergId) || gutenbergId <= 0 || gutenbergId > 10_000_000) {
    return fail('Invalid Gutenberg ID')
  }

  const admin = createServiceSupabase()
  if (!admin) return fail('Importing is not configured on this server (missing SUPABASE_SERVICE_ROLE_KEY).', 503)

  const { data: existing } = await admin.from('books').select('id').eq('gutenberg_id', gutenbergId).maybeSingle()
  if (existing) return ok({ bookId: existing.id, alreadyExisted: true })

  const book = await downloadGutenbergBook(gutenbergId)
  if (!book) return fail('Could not download that book from Project Gutenberg.', 502)

  const { coverSource, ...fields } = book
  const [cover_url, description] = await Promise.all([
    storeCover(admin, gutenbergId, coverSource),
    fields.description ?? openLibraryDescription(fields.title, fields.author),
  ])
  const { data, error } = await admin
    .from('books')
    .insert({
      ...fields,
      description,
      cover_url,
      chapters: detectChapters(book.content),
      is_public: true,
      gutenberg_id: gutenbergId,
      created_by: user.id,
    })
    .select('id')
    .single()

  if (error) {
    // Lost a race with another import of the same book
    if (error.code === '23505') {
      const { data: again } = await admin.from('books').select('id').eq('gutenberg_id', gutenbergId).single()
      if (again) return ok({ bookId: again.id, alreadyExisted: true })
    }
    console.error('Gutenberg insert failed:', error)
    return fail('Could not save the book.', 500)
  }

  return ok({ bookId: data.id, alreadyExisted: false }, 201)
}
