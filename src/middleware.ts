import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

// Pages that need an account. Everything else (home, library, typing as a
// guest, leaderboard, profiles) is public.
const PROTECTED = ['/settings', '/friends']

export async function middleware(request: NextRequest) {
  // Supabase falls back to the Site URL (e.g. "/?code=...") when the
  // requested redirect isn't on its allow-list. Finish the sign-in anyway.
  const { pathname, searchParams } = request.nextUrl
  if (pathname !== '/auth/callback' && (searchParams.has('code') || searchParams.has('token_hash'))) {
    const callback = request.nextUrl.clone()
    callback.pathname = '/auth/callback'
    if (!callback.searchParams.has('next')) {
      callback.searchParams.set('next', pathname === '/' ? '/library' : pathname)
    }
    return NextResponse.redirect(callback)
  }

  let response = NextResponse.next({ request })

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return response

  // Refresh the auth session on every request so access tokens never expire
  // underneath Server Components (which can't write cookies themselves).
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const path = request.nextUrl.pathname
  if (!user && PROTECTED.some((p) => path === p || path.startsWith(p + '/'))) {
    const login = request.nextUrl.clone()
    login.pathname = '/login'
    login.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`
    return NextResponse.redirect(login)
  }

  return response
}

export const config = {
  matcher: [
    // Skip static assets and image optimisation
    '/((?!_next/static|_next/image|favicon.ico|favicon.svg|opengraph-image|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|txt)$).*)',
  ],
}
