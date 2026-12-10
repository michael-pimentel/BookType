import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { AuthForm, type AuthMode } from '@/components/AuthForm'
import { getServerUser } from '@/lib/supabase-server'

export const metadata: Metadata = { title: 'Sign in' }

interface Props {
  searchParams: Promise<{ mode?: string; next?: string; error?: string }>
}

export default async function LoginPage({ searchParams }: Props) {
  const { mode, next: rawNext, error } = await searchParams
  const next = rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/library'

  const { user } = await getServerUser()
  if (user) redirect(next)

  const initialMode: AuthMode = mode === 'signup' ? 'signup' : mode === 'forgot' ? 'forgot' : 'signin'

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center bg-gradient-to-br from-primary/10 via-background to-primary/5 px-4 py-10">
      <Card className="w-full max-w-md shadow-lg">
        <CardContent className="pt-6">
          {error && (
            <div className="mb-4 rounded-md bg-amber-50 dark:bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
              That link didn&apos;t finish signing you in. It may have expired, or been opened in a different
              browser from the one you signed up in. If you were confirming your email, it&apos;s probably confirmed
              already, so just sign in below.
            </div>
          )}
          <AuthForm initialMode={initialMode} next={next} />
        </CardContent>
      </Card>
    </div>
  )
}
