// Handles links from Supabase auth emails (sign-up confirmation, password
// reset) and the OAuth (Google) redirect.
import { NextRequest, NextResponse } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { createServerSupabase } from '@/lib/supabase-server'

function safeNext(next: string | null): string {
  // Only allow same-site relative paths
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/library'
}

export async function GET(request: NextRequest) {
  const url = request.nextUrl
  const code = url.searchParams.get('code')
  const tokenHash = url.searchParams.get('token_hash')
  const type = url.searchParams.get('type') as EmailOtpType | null
  const next = safeNext(url.searchParams.get('next'))
  const supabase = await createServerSupabase()

  let error: { message: string } | null = null
  if (code) {
    ;({ error } = await supabase.auth.exchangeCodeForSession(code))
  } else if (tokenHash && type) {
    ;({ error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type }))
  } else {
    error = { message: url.searchParams.get('error_description') ?? 'Missing sign-in code' }
  }

  if (error) {
    const dest = new URL('/login', url.origin)
    dest.searchParams.set('error', error.message)
    return NextResponse.redirect(dest)
  }

  return NextResponse.redirect(new URL(type === 'recovery' ? '/reset-password' : next, url.origin))
}
