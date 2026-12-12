'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/lib/supabase'
import { Check, Loader2, MailCheck, X } from 'lucide-react'

export type AuthMode = 'signin' | 'signup' | 'forgot'

// Google is enabled in Supabase for this project; set NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=false to hide it.
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_ENABLE_GOOGLE_AUTH !== 'false'
const USERNAME_RE = /^[A-Za-z0-9_]{3,30}$/

function friendlyError(message: string): string {
  if (/invalid login credentials/i.test(message))
    return 'Wrong email or password. If you signed up with Google, use "Continue with Google" below (you can pick any Google account), or use "Forgot password?" to set a password for this email.'
  if (/already registered|already exists/i.test(message)) return 'An account with this email already exists. Try signing in.'
  if (/email not confirmed/i.test(message)) return 'Please confirm your email first. Check your inbox for the link.'
  if (/rate limit|too many/i.test(message)) return 'Too many attempts. Please wait a minute and try again.'
  if (/database error saving new user/i.test(message)) return 'Could not create your account. Try a different username.'
  return message
}

export function AuthForm({ initialMode = 'signin', next = '/library' }: { initialMode?: AuthMode; next?: string }) {
  const router = useRouter()
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [usernameState, setUsernameState] = useState<'idle' | 'checking' | 'ok' | 'taken' | 'invalid'>('idle')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState<{ email: string; kind: 'confirm' | 'reset' } | null>(null)
  const checkRef = useRef(0)

  useEffect(() => setError(''), [mode])

  // Live username availability
  useEffect(() => {
    if (mode !== 'signup' || !username) return setUsernameState('idle')
    if (!USERNAME_RE.test(username)) return setUsernameState('invalid')
    setUsernameState('checking')
    const id = ++checkRef.current
    const t = setTimeout(async () => {
      const { data, error } = await supabase.rpc('username_available', { p_username: username })
      if (id !== checkRef.current) return
      setUsernameState(error ? 'idle' : data ? 'ok' : 'taken')
    }, 350)
    return () => clearTimeout(t)
  }, [username, mode])

  const callbackUrl = (dest: string) =>
    `${window.location.origin}/auth/callback?next=${encodeURIComponent(dest)}`

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (mode === 'signup') {
        if (!USERNAME_RE.test(username)) throw new Error('Usernames are 3–30 letters, numbers or underscores.')
        if (usernameState === 'taken') throw new Error('That username is taken.')
        if (password.length < 8) throw new Error('Use at least 8 characters for your password.')
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { username, display_name: username },
            emailRedirectTo: callbackUrl(next),
          },
        })
        if (error) throw error
        // Supabase returns a user with no identities when the email is taken
        if (data.user && data.user.identities?.length === 0) {
          throw new Error('An account with this email already exists. Try signing in.')
        }
        if (data.session) {
          router.push(next)
          router.refresh()
        } else {
          setSentTo({ email, kind: 'confirm' })
        }
      } else if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        router.push(next)
        router.refresh()
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: callbackUrl('/reset-password'),
        })
        if (error) throw error
        setSentTo({ email, kind: 'reset' })
      }
    } catch (err) {
      setError(friendlyError(err instanceof Error ? err.message : 'Something went wrong'))
    } finally {
      setLoading(false)
    }
  }

  const handleGoogle = async () => {
    setLoading(true)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: callbackUrl(next),
        // Always show Google's account picker, so you can choose a different
        // account (or "Use another account") on a shared or borrowed computer
        queryParams: { prompt: 'select_account' },
      },
    })
    if (error) {
      setError(friendlyError(error.message))
      setLoading(false)
    }
  }

  if (sentTo) {
    return (
      <div className="text-center space-y-4">
        <MailCheck className="h-12 w-12 text-primary mx-auto" />
        <h2 className="text-xl font-semibold">Check your email</h2>
        <p className="text-sm text-muted-foreground">
          We sent a {sentTo.kind === 'confirm' ? 'confirmation' : 'password reset'} link to{' '}
          <strong className="text-foreground">{sentTo.email}</strong>.
          {sentTo.kind === 'confirm' ? ' Click it to finish creating your account.' : ' Click it to choose a new password.'}
        </p>
        <p className="text-xs text-muted-foreground">Can&apos;t find it? Check your spam folder.</p>
        <Button variant="outline" className="w-full" onClick={() => { setSentTo(null); setMode('signin') }}>
          Back to sign in
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1 text-center">
        <h1 className="font-display font-semibold text-3xl tracking-tight">
          {mode === 'signup' ? 'Create your account' : mode === 'signin' ? 'Welcome back' : 'Reset your password'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {mode === 'signup'
            ? 'Free forever. Your progress saves as you type.'
            : mode === 'signin'
            ? 'Sign in to pick up where you left off.'
            : "Enter your email and we'll send you a reset link."}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'signup' && (
          <div className="space-y-2">
            <Label htmlFor="username">Username</Label>
            <div className="relative">
              <Input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value.trim())}
                autoComplete="username"
                placeholder="e.g. speedy_reader"
                maxLength={30}
                required
                className="pr-9"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2">
                {usernameState === 'checking' && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                {usernameState === 'ok' && <Check className="h-4 w-4 text-primary" />}
                {(usernameState === 'taken' || usernameState === 'invalid') && <X className="h-4 w-4 text-destructive" />}
              </span>
            </div>
            {usernameState === 'taken' && <p className="text-xs text-destructive">That username is taken.</p>}
            {usernameState === 'invalid' && (
              <p className="text-xs text-destructive">3–30 characters: letters, numbers and underscores only.</p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </div>

        {mode !== 'forgot' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              {mode === 'signin' && (
                <button type="button" className="text-xs text-primary hover:underline" onClick={() => setMode('forgot')}>
                  Forgot password?
                </button>
              )}
            </div>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              minLength={mode === 'signup' ? 8 : undefined}
              required
            />
            {mode === 'signup' && <p className="text-xs text-muted-foreground">At least 8 characters.</p>}
          </div>
        )}

        {error && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">{error}</div>}

        <Button type="submit" className="w-full" disabled={loading}>
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {mode === 'signup' ? 'Create account' : mode === 'signin' ? 'Sign in' : 'Send reset link'}
        </Button>
      </form>

      {GOOGLE_ENABLED && mode !== 'forgot' && (
        <>
          <div className="relative">
            <div className="absolute inset-0 flex items-center"><span className="w-full border-t" /></div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">or</span>
            </div>
          </div>
          <Button variant="outline" className="w-full" onClick={handleGoogle} disabled={loading}>
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            Continue with Google
          </Button>
        </>
      )}

      {mode !== 'forgot' && (
        <p className="text-center text-xs text-muted-foreground">
          By continuing, you agree to the{' '}
          <Link href="/terms" className="underline hover:text-foreground">Terms</Link> and{' '}
          <Link href="/privacy" className="underline hover:text-foreground">Privacy policy</Link>, and confirm you are 13 or older.
        </p>
      )}

      <p className="text-center text-sm text-muted-foreground">
        {mode === 'signup' ? (
          <>Already have an account? <button type="button" className="text-primary font-medium hover:underline" onClick={() => setMode('signin')}>Sign in</button></>
        ) : mode === 'signin' ? (
          <>New here? <button type="button" className="text-primary font-medium hover:underline" onClick={() => setMode('signup')}>Create an account</button></>
        ) : (
          <button type="button" className="text-primary font-medium hover:underline" onClick={() => setMode('signin')}>Back to sign in</button>
        )}
      </p>
      {mode === 'signup' && (
        <p className="text-center text-xs text-muted-foreground">
          Just looking? <Link href="/library" className="underline">Browse the library</Link> and try typing first.
        </p>
      )}
    </div>
  )
}
