import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { cache } from 'react'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env'

/**
 * Cookie-aware client for Server Components, Route Handlers and Server Actions.
 * Writing cookies throws inside Server Components; that's fine because the
 * middleware already refreshed the session for this request.
 */
export async function createServerSupabase() {
  const cookieStore = await cookies()
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Called from a Server Component — ignore.
        }
      },
    },
  })
}

/** The signed-in user for this request (deduplicated per render). */
export const getServerUser = cache(async () => {
  const supabase = await createServerSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
})

/** Session-less client for public data (safe to use inside unstable_cache). */
export function createAnonSupabase() {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/**
 * Service-role client. Bypasses RLS — server only, and only for operations a
 * user must not be able to do directly (publishing a Gutenberg import).
 * Returns null when SUPABASE_SERVICE_ROLE_KEY isn't configured.
 */
export function createServiceSupabase() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) return null
  return createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
