'use client'

// The book menu: the ⋯ button on a book card, or right-click the card.
// Readers tidy their own list (start over, take a book off Continue typing,
// delete their own uploads); admins can also hide or delete library books.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { BookOpen, EyeOff, Info, MoreHorizontal, RotateCcw, Shield, Trash2, X } from 'lucide-react'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useIsAdmin } from '@/hooks/useIsAdmin'
import { useToast } from '@/hooks/use-toast'
import { clearGuestPosition } from '@/lib/guestProgress'
import { cn } from '@/lib/utils'
import type { BookCardData } from '@/components/BookCard'

type Confirm = 'restart' | 'delete-own' | 'admin-delete' | null

export function BookMenu({
  book, open, onOpenChange, onDetails, className,
}: {
  book: BookCardData
  open: boolean
  onOpenChange: (o: boolean) => void
  onDetails: () => void
  className?: string
}) {
  const { user } = useAuth()
  const admin = useIsAdmin()
  const router = useRouter()
  const { toast } = useToast()
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [busy, setBusy] = useState(false)

  const p = book.progress
  const started = !!p && p.position > 0
  const inProgress = started && p!.position < book.char_count
  const ownUpload = book.is_public === false

  const run = async (fn: () => PromiseLike<{ error: unknown }>, done: string) => {
    setBusy(true)
    const { error } = await fn()
    setBusy(false)
    setConfirm(null)
    if (error) toast({ title: 'That didn’t work', description: 'Please try again.', variant: 'destructive' })
    else {
      toast({ title: done })
      router.refresh()
    }
  }

  const removeFromShelf = () => {
    if (!user) {
      clearGuestPosition(book.id)
      toast({ title: 'Removed from Continue typing' })
      router.refresh()
      return
    }
    void run(() => supabase.rpc('set_book_hidden', { p_book_id: book.id, p_hidden: true }), 'Removed from Continue typing. It comes back when you type in it again.')
  }

  return (
    <>
      <DropdownMenu open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger
          aria-label={`More for ${book.title}`}
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white shadow transition-opacity hover:bg-black/70 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            open ? 'opacity-100' : 'opacity-0 group-hover/card:opacity-100 [@media(hover:none)]:opacity-100',
            className
          )}
        >
          <MoreHorizontal className="h-4 w-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuLabel className="truncate text-xs font-normal text-muted-foreground">{book.title}</DropdownMenuLabel>
          <DropdownMenuItem onSelect={onDetails}>
            <Info className="mr-2 h-4 w-4" /> Details and chapters
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => router.push(`/type/${book.id}`)}>
            <BookOpen className="mr-2 h-4 w-4" /> {inProgress ? 'Continue typing' : 'Start typing'}
          </DropdownMenuItem>
          {inProgress && (
            <DropdownMenuItem onSelect={removeFromShelf}>
              <X className="mr-2 h-4 w-4" /> Remove from Continue typing
            </DropdownMenuItem>
          )}
          {user && started && (
            <DropdownMenuItem onSelect={() => setConfirm('restart')}>
              <RotateCcw className="mr-2 h-4 w-4" /> Start over
            </DropdownMenuItem>
          )}
          {ownUpload && (
            <DropdownMenuItem onSelect={() => setConfirm('delete-own')} className="text-destructive focus:text-destructive">
              <Trash2 className="mr-2 h-4 w-4" /> Delete this upload
            </DropdownMenuItem>
          )}
          {admin && !ownUpload && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
                <Shield className="h-3.5 w-3.5" /> Admin
              </DropdownMenuLabel>
              <DropdownMenuItem
                onSelect={() =>
                  void run(() => supabase.rpc('admin_set_book_public', { p_book_id: book.id, p_public: false }), 'Hidden from the library')
                }
              >
                <EyeOff className="mr-2 h-4 w-4" /> Hide from the library
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfirm('admin-delete')} className="text-destructive focus:text-destructive">
                <Trash2 className="mr-2 h-4 w-4" /> Delete for everyone
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && !busy && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === 'restart' ? `Start ${book.title} over?` : confirm === 'delete-own' ? 'Delete this upload?' : `Delete ${book.title} for everyone?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === 'restart'
                ? 'Your place goes back to the beginning and your chapter places are cleared. Your stats, sessions and finished count are kept.'
                : confirm === 'delete-own'
                  ? 'The book and your place in it are deleted. Your typing stats are kept. This can’t be undone.'
                  : 'It disappears from the library and everyone’s place in it is lost (their typing stats are kept). This can’t be undone. To take it down without deleting, use Hide instead.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className={confirm === 'restart' ? undefined : 'bg-destructive text-destructive-foreground hover:bg-destructive/90'}
              onClick={(e) => {
                e.preventDefault()
                if (confirm === 'restart') void run(() => supabase.rpc('reset_progress', { p_book_id: book.id }), 'Back to the beginning')
                else if (confirm === 'delete-own') void run(() => supabase.from('books').delete().eq('id', book.id), 'Upload deleted')
                else if (confirm === 'admin-delete') void run(() => supabase.rpc('admin_delete_book', { p_book_id: book.id }), 'Deleted for everyone')
              }}
            >
              {confirm === 'restart' ? 'Start over' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
