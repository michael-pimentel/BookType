import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { AuthForm, type AuthMode } from '@/components/AuthForm'
import { getServerUser } from '@/lib/supabase-server'
import { Award, BookMarked, Flame, Trophy } from 'lucide-react'

const PERKS = [
  { icon: BookMarked, title: 'Your place in every book', text: 'Pick up on any device exactly where you stopped.' },
  { icon: Award, title: 'Levels and badges', text: 'Earn XP for every word and unlock badges as you go.' },
  { icon: Flame, title: 'Streaks and a daily goal', text: 'A little every day adds up to whole novels.' },
  { icon: Trophy, title: 'Leaderboards and friends', text: 'See how you stack up, or just race the people you know.' },
]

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
      <div className="grid w-full max-w-4xl items-center gap-10 lg:grid-cols-[1fr_28rem]">
        <section className="hidden lg:block" aria-label="What you get with an account">
          <h2 className="font-display text-3xl font-semibold tracking-tight text-foreground">A free account keeps it all</h2>
          <p className="mt-2 text-muted-foreground">Typing works without one. Signing up means none of it is lost.</p>
          <ul className="mt-6 space-y-4">
            {PERKS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-medium text-foreground">{title}</span>
                  <span className="text-sm text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
        <Card className="w-full max-w-md justify-self-center shadow-lg">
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
    </div>
  )
}
