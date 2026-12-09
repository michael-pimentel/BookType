'use client'

import type { User } from '@supabase/supabase-js'
import { AuthProvider } from '@/contexts/AuthContext'
import { Toaster } from '@/components/ui/toaster'

export function Providers({ children, initialUser }: { children: React.ReactNode; initialUser: User | null }) {
  return (
    <AuthProvider initialUser={initialUser}>
      {children}
      <Toaster />
    </AuthProvider>
  )
}
