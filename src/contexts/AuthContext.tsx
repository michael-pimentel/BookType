'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { useToast } from '@/hooks/use-toast'
import type { Profile } from '@/types'
import { isActive } from '@/lib/premiumStatus'

export interface Membership {
  status: string
  plan: 'monthly' | 'yearly' | 'lifetime' | null
  current_period_end: string | null
  portal_url: string | null
}

interface AuthContextType {
  user: User | null
  profile: Profile | null
  loading: boolean
  /** Premium right now (false until the membership has loaded) */
  premium: boolean
  membership: Membership | null
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const INVITE_COOKIE = 'bt_invite'

function readCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'))
  return m ? decodeURIComponent(m[1]) : null
}

export function AuthProvider({
  children,
  initialUser,
}: {
  children: React.ReactNode
  initialUser: User | null
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [user, setUser] = useState<User | null>(initialUser)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [membership, setMembership] = useState<Membership | null>(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null)
      setMembership(null)
      return
    }
    const [{ data }, m] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, bio, created_at')
        .eq('id', userId)
        .maybeSingle(),
      // Fails harmlessly until the premium migration has been run
      supabase.from('memberships').select('status, plan, current_period_end, portal_url').eq('user_id', userId).maybeSingle(),
    ])
    setProfile(data ?? null)
    setMembership(m.error ? null : ((m.data as Membership | null) ?? null))
  }, [])

  useEffect(() => {
    loadProfile(initialUser?.id).finally(() => setLoading(false))

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user ?? null
      setUser((prev) => {
        // Re-render server components when the signed-in user changes
        if ((prev?.id ?? null) !== (next?.id ?? null)) router.refresh()
        return next
      })
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED' || event === 'INITIAL_SESSION') {
        // defer: don't call Supabase inside the auth callback
        setTimeout(() => loadProfile(next?.id), 0)
      }
    })
    return () => subscription.unsubscribe()
  }, [initialUser?.id, loadProfile, router])

  // Accept a pending friend invite once signed in
  useEffect(() => {
    if (!user) return
    const inviter = readCookie(INVITE_COOKIE)
    if (!inviter) return
    document.cookie = `${INVITE_COOKIE}=; Max-Age=0; path=/`
    supabase.rpc('accept_invite', { p_inviter_username: inviter }).then(({ data }) => {
      const res = data as { ok: boolean; displayName?: string } | null
      if (res?.ok) {
        toast({ title: `You and ${res.displayName} are now friends`, description: 'Compare your progress on the leaderboard.' })
      }
    })
  }, [user, toast])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setUser(null)
    setProfile(null)
    setMembership(null)
    router.push('/')
    router.refresh()
  }, [router])

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        premium: devPremium() || isActive(membership),
        membership,
        refreshProfile: () => loadProfile(user?.id),
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

/** Local development only: `document.cookie = 'bt_dev_premium=1'` previews premium */
function devPremium(): boolean {
  if (process.env.NODE_ENV === 'production' || typeof document === 'undefined') return false
  return readCookie('bt_dev_premium') === '1'
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
