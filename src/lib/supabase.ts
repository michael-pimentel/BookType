// Browser Supabase client. Respects RLS; session lives in cookies so Server
// Components and Route Handlers see the same user.
import { createBrowserClient } from '@supabase/ssr'
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env'

export const supabase = createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY)
