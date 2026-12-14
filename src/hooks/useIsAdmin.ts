'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'

// One check per signed-in user per page load, shared by every book card
let cached: { userId: string; result: Promise<boolean> } | null = null

/** Is the signed-in reader a site admin? (false until known, or if migration 007 isn't run) */
export function useIsAdmin(): boolean {
  const { user } = useAuth()
  const [admin, setAdmin] = useState(false)
  useEffect(() => {
    if (!user) {
      setAdmin(false)
      return
    }
    if (!cached || cached.userId !== user.id) {
      cached = {
        userId: user.id,
        result: Promise.resolve(supabase.rpc('is_admin')).then(({ data, error }) => !error && data === true),
      }
    }
    let live = true
    void cached.result.then((v) => live && setAdmin(v))
    return () => {
      live = false
    }
  }, [user])
  return admin
}
