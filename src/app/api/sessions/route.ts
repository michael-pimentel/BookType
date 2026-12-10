// POST /api/sessions — save a typing session's cumulative totals.
// Also the target of navigator.sendBeacon when the tab closes, so it accepts
// any content type and reads the body as JSON text.
import { NextRequest } from 'next/server'
import { createServerSupabase } from '@/lib/supabase-server'
import { fail, ok, UUID_RE } from '@/lib/api'

interface Body {
  sessionId: string
  bookId: string
  startPosition: number
  endPosition: number
  keystrokes: number
  correctKeystrokes: number
  errors: number
  activeMs: number
  skippedChars?: number
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

export async function POST(request: NextRequest) {
  let body: Body
  try {
    body = JSON.parse(await request.text())
  } catch {
    return fail('Invalid JSON')
  }

  if (
    !body || typeof body.sessionId !== 'string' || !UUID_RE.test(body.sessionId) ||
    typeof body.bookId !== 'string' || !UUID_RE.test(body.bookId) ||
    ![body.startPosition, body.endPosition, body.keystrokes, body.correctKeystrokes, body.errors, body.activeMs].every(isInt) ||
    (body.skippedChars !== undefined && !isInt(body.skippedChars))
  ) {
    return fail('Invalid session payload')
  }

  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return fail('Not signed in', 401)

  const { data, error } = await supabase.rpc('record_typing_session', {
    p_session_id: body.sessionId,
    p_book_id: body.bookId,
    p_start_position: body.startPosition,
    p_end_position: body.endPosition,
    p_keystrokes: body.keystrokes,
    p_correct_keystrokes: body.correctKeystrokes,
    p_errors: body.errors,
    p_active_ms: body.activeMs,
    p_skipped_chars: body.skippedChars ?? 0,
  })

  if (error) {
    const msg = error.message ?? ''
    if (msg.includes('stale_position')) {
      return fail('Your progress changed in another tab or device.', 409, { position: Number(error.details) || 0 })
    }
    if (msg.includes('book_not_found')) return fail('Book not found', 404)
    if (msg.includes('implausible_session') || msg.includes('invalid_session') || msg.includes('session_mismatch')) {
      return fail('Session rejected', 422)
    }
    console.error('record_typing_session failed:', error)
    return fail('Could not save progress', 500)
  }

  return ok(data as { position: number; charCount: number; justCompleted: boolean })
}
