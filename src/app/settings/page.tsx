'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { UserAvatar } from '@/components/UserAvatar'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useToast } from '@/hooks/use-toast'
import { Camera, Loader2, Trash2 } from 'lucide-react'

const USERNAME_RE = /^[A-Za-z0-9_]{3,30}$/

export default function SettingsPage() {
  const { user, profile, refreshProfile, loading } = useAuth()
  const router = useRouter()
  const { toast } = useToast()

  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [bio, setBio] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [savingPw, setSavingPw] = useState(false)
  const [pwError, setPwError] = useState('')

  const [confirmText, setConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (profile) {
      setUsername(profile.username)
      setDisplayName(profile.display_name ?? '')
      setBio(profile.bio ?? '')
    }
  }, [profile])

  if (loading || !user || !profile) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
  }

  const providers = (user.app_metadata?.providers as string[] | undefined) ?? [user.app_metadata?.provider as string]
  const usesGoogle = providers.includes('google')

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileError('')
    if (!USERNAME_RE.test(username)) return setProfileError('Usernames are 3–30 letters, numbers or underscores.')
    setSavingProfile(true)
    if (username.toLowerCase() !== profile.username.toLowerCase()) {
      const { data: available } = await supabase.rpc('username_available', { p_username: username })
      if (!available) {
        setSavingProfile(false)
        return setProfileError('That username is taken.')
      }
    }
    const { error } = await supabase
      .from('profiles')
      .update({ username, display_name: displayName.trim().slice(0, 50) || null, bio: bio.trim().slice(0, 300) || null })
      .eq('id', user.id)
    setSavingProfile(false)
    if (error) return setProfileError(error.code === '23505' ? 'That username is taken.' : error.message)
    await refreshProfile()
    router.refresh()
    toast({ title: 'Profile saved' })
  }

  const uploadAvatar = async (file: File) => {
    if (!file.type.startsWith('image/')) return toast({ title: 'Please choose an image', variant: 'destructive' })
    if (file.size > 2 * 1024 * 1024) return toast({ title: 'Image must be under 2 MB', variant: 'destructive' })
    setUploading(true)
    try {
      const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '')
      const path = `${user.id}/avatar-${Date.now()}.${ext}`
      const { error: upErr } = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type })
      if (upErr) throw upErr
      const { data } = supabase.storage.from('avatars').getPublicUrl(path)
      const { error } = await supabase.from('profiles').update({ avatar_url: data.publicUrl }).eq('id', user.id)
      if (error) throw error
      await refreshProfile()
      toast({ title: 'Photo updated' })
    } catch (err) {
      toast({ title: 'Upload failed', description: err instanceof Error ? err.message : undefined, variant: 'destructive' })
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const removeAvatar = async () => {
    await supabase.from('profiles').update({ avatar_url: null }).eq('id', user.id)
    await refreshProfile()
  }

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPwError('')
    if (password.length < 8) return setPwError('Use at least 8 characters.')
    if (password !== password2) return setPwError("Passwords don't match.")
    setSavingPw(true)
    const { error } = await supabase.auth.updateUser({ password })
    setSavingPw(false)
    if (error) return setPwError(error.message)
    setPassword('')
    setPassword2('')
    toast({ title: 'Password updated' })
  }

  const deleteAccount = async () => {
    setDeleting(true)
    const { error } = await supabase.rpc('delete_my_account')
    if (error) {
      setDeleting(false)
      return toast({ title: 'Could not delete account', description: error.message, variant: 'destructive' })
    }
    await supabase.auth.signOut()
    window.location.href = '/'
  }

  const name = displayName || username

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="container mx-auto max-w-2xl space-y-6 px-4 py-8">
        <h1 className="font-display font-semibold text-3xl tracking-tight text-foreground sm:text-4xl">Settings</h1>

        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>This is what friends see on the leaderboard and your profile.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center gap-4">
              <UserAvatar name={name} url={profile.avatar_url} className="h-20 w-20 text-xl" />
              <div className="flex flex-wrap gap-2">
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden"
                  onChange={(e) => e.target.files?.[0] && uploadAvatar(e.target.files[0])} />
                <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} Change photo
                </Button>
                {profile.avatar_url && <Button variant="ghost" onClick={removeAvatar}>Remove</Button>}
              </div>
            </div>

            <form onSubmit={saveProfile} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username">Username</Label>
                <Input id="username" value={username} onChange={(e) => setUsername(e.target.value.trim())} maxLength={30} />
                <p className="text-xs text-muted-foreground">Your profile lives at /profile/{username || '…'}</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="display">Display name</Label>
                <Input id="display" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={50} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bio">Bio</Label>
                <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} rows={3} placeholder="Currently typing Moby-Dick, one whale at a time." />
                <p className="text-right text-xs text-muted-foreground">{bio.length}/300</p>
              </div>
              {profileError && <p className="text-sm text-destructive">{profileError}</p>}
              <Button type="submit" disabled={savingProfile}>{savingProfile && <Loader2 className="h-4 w-4 animate-spin" />} Save profile</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Password</CardTitle>
            <CardDescription>
              Signed in as {user.email}
              {usesGoogle && (
                <>
                  {' '}with Google. Set a password to also sign in with this email and password, for example on a
                  computer that isn&apos;t signed in to your Google account.
                </>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={changePassword} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="pw">New password</Label>
                  <Input id="pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pw2">Confirm</Label>
                  <Input id="pw2" type="password" autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} />
                </div>
              </div>
              {pwError && <p className="text-sm text-destructive">{pwError}</p>}
              <Button type="submit" variant="outline" disabled={savingPw || !password}>{savingPw && <Loader2 className="h-4 w-4 animate-spin" />} Update password</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border-destructive/30">
          <CardHeader>
            <CardTitle className="text-destructive">Delete account</CardTitle>
            <CardDescription>Permanently deletes your profile, progress, stats, friends and private books. This can&apos;t be undone.</CardDescription>
          </CardHeader>
          <CardContent>
            <AlertDialog onOpenChange={() => setConfirmText('')}>
              <AlertDialogTrigger asChild>
                <Button variant="destructive"><Trash2 className="h-4 w-4" /> Delete my account</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Everything is removed immediately and can&apos;t be recovered. Type <strong>{profile.username}</strong> to confirm.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder={profile.username} />
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    disabled={confirmText !== profile.username || deleting}
                    onClick={(e) => { e.preventDefault(); void deleteAccount() }}
                  >
                    {deleting && <Loader2 className="h-4 w-4 animate-spin" />} Delete forever
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
