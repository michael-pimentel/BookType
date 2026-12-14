'use client'

// Google One Tap: the small "Continue as …" box Google shows to signed-out
// visitors, so signing up is one click. Signs in through Supabase with the
// Google ID token. Only shown when NEXT_PUBLIC_GOOGLE_CLIENT_ID is set, to
// visitors who are signed out and have allowed optional storage (Google's
// script sets its own cookie), and never on the sign-in page itself.

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { CONSENT_EVENT, readConsent } from '@/lib/consent'

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
const SCRIPT = 'https://accounts.google.com/gsi/client'
/** Give people a moment on the page before asking */
const DELAY_MS = 4000
const SKIP_PATHS = ['/login', '/auth', '/reset-password', '/privacy', '/terms', '/cookies']

interface GoogleId {
  initialize(o: Record<string, unknown>): void
  prompt(): void
  cancel(): void
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } }
  }
}

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

function loadScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const el = document.createElement('script')
    el.src = SCRIPT
    el.async = true
    el.onload = () => resolve()
    el.onerror = () => reject(new Error('Google sign-in script failed to load'))
    document.head.appendChild(el)
  })
}

export function GoogleOneTap() {
  const { user, loading } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  const shown = useRef(false)

  useEffect(() => {
    if (!CLIENT_ID || loading || user || shown.current) return
    if (SKIP_PATHS.some((p) => pathname?.startsWith(p))) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const tryShow = () => {
      const c = readConsent()
      if (!c.decided || !c.device) return // only once they've said yes to optional storage
      timer = setTimeout(async () => {
        if (cancelled || shown.current) return
        try {
          await loadScript()
          const raw = crypto.randomUUID()
          const hashed = await sha256Hex(raw)
          if (cancelled || !window.google) return
          shown.current = true
          window.google.accounts.id.initialize({
            client_id: CLIENT_ID,
            nonce: hashed,
            context: 'signup',
            itp_support: true,
            use_fedcm_for_prompt: true,
            cancel_on_tap_outside: true,
            callback: async ({ credential }: { credential: string }) => {
              const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: credential, nonce: raw })
              if (!error) router.refresh()
            },
          })
          window.google.accounts.id.prompt()
        } catch {
          // Blocked or offline: the normal sign-in buttons still work
        }
      }, DELAY_MS)
    }

    tryShow()
    window.addEventListener(CONSENT_EVENT, tryShow)
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      window.removeEventListener(CONSENT_EVENT, tryShow)
    }
  }, [user, loading, pathname, router])

  // Signed in another way: close the prompt
  useEffect(() => {
    if (user) window.google?.accounts?.id?.cancel()
  }, [user])

  return null
}
