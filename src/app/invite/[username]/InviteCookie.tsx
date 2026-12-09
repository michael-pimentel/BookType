'use client'

import { useEffect } from 'react'
import { INVITE_COOKIE } from '@/contexts/AuthContext'

/** Remember the inviter through sign-up / email confirmation / OAuth redirects. */
export function InviteCookie({ username }: { username: string }) {
  useEffect(() => {
    document.cookie = `${INVITE_COOKIE}=${encodeURIComponent(username)}; Max-Age=${60 * 60 * 24 * 14}; path=/; SameSite=Lax`
  }, [username])
  return null
}
