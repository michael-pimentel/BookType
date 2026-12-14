'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { TypingEngine } from '@/lib/typing/engine'
import { chapterIndexAt, firstChapter, type Chapter } from '@/lib/chapters'
import { useSessionSync, type SyncStatus } from '@/hooks/useSessionSync'
import { supabase } from '@/lib/supabase'
import { formatDuration, formatNumber } from '@/lib/text'
import { useToast } from '@/hooks/use-toast'
import { clearGuestPosition, saveGuestPosition } from '@/lib/guestProgress'
import { cn } from '@/lib/utils'
import { tagMask } from '@/lib/tags'
import { ShareButton } from '@/components/ShareButton'
import { ComboBadge, ComboMeter, pageGlow } from '@/components/ComboFlame'
import { sharePath } from '@/lib/share'
import { chapterDone, resumeAt, type ChapterMarks } from '@/lib/chapterMarks'
import { pageAt, pageCount } from '@/lib/pages'
import { DAILY_GOAL_WORDS, levelFor, liveTotals, xpFrom, XP_PER_BOOK, type ReaderSnapshot } from '@/lib/progression'
import { useProgressToasts } from '@/hooks/useProgressToasts'
import { useKeyStatsSync } from '@/hooks/useKeyStatsSync'
import { useAuth } from '@/contexts/AuthContext'
import { CARETS, DEFAULT_APPEARANCE, effectiveAppearance, readAppearance, saveAppearance, SOUNDS, THEMES, TYPING_PREFS_KEY, type Appearance, type CaretId, type SoundId, type ThemeId } from '@/lib/appearance'
import { SmoothCaret } from '@/components/SmoothCaret'
import { playKey } from '@/lib/sounds'
import {
  AlertTriangle, ArrowLeft, Check, CheckCircle2, ChevronDown, Cloud, CloudOff, FastForward, HardDrive, ListOrdered,
  Flame, Loader2, Lock, Minus, Plus, RotateCcw, Settings2, Sparkles, Trophy, X,
} from 'lucide-react'

interface Props {
  book: { id: string; title: string; author: string; charCount: number }
  chapters: Chapter[]
  /** Your place in each chapter (signed in) */
  chapterMarks?: ChapterMarks
  initialText: string
  offset: number
  position: number
  completedBefore: boolean
  timesCompleted: number
  isGuest: boolean
  /** Signed in, first visit: write the starting position once they type. */
  pendingStart: boolean
  /** Level, badges and daily goal as of page load (signed in only) */
  reader: ReaderSnapshot | null
}

// Rendering window: only a few thousand characters around the caret are in
// the DOM. The window start snaps to fixed blocks so it rarely moves.
// Fetch more text when the caret gets this close to the end of what's loaded
const PREFETCH_AT = 15000
const CHUNK = 60000
// Start a new session row after a long break (only when there are no errors)
const ROTATE_AFTER_MS = 30 * 60 * 1000

type FontChoice = 'book' | 'mono' | 'readable' | 'classic'
/** Fonts that come with Premium */
const PREMIUM_FONTS: FontChoice[] = ['readable', 'classic']
const FONT_CLASS: Record<FontChoice, string> = { book: 'font-book', mono: 'font-mono', readable: 'font-readable', classic: 'font-classic' }
interface Prefs { font: FontChoice; size: number; ignoreCase: boolean; smoothCaret: boolean }
const DEFAULT_PREFS: Prefs = { font: 'book', size: 1, ignoreCase: false, smoothCaret: true }
// Text loaded before the caret when jumping to a chapter
const LOOK_BEHIND = 2000
const SIZES = ['text-base', 'text-lg', 'text-xl', 'text-2xl']

function newEngine(text: string, offset: number, total: number, startPos: number, ignoreCase = false) {
  return new TypingEngine({ text, offset, total, startPos, ignoreCase })
}

function readPrefs(): Prefs {
  const fallback = DEFAULT_PREFS
  if (typeof window === 'undefined') return fallback
  try {
    const saved = JSON.parse(localStorage.getItem(TYPING_PREFS_KEY) || 'null')
    if (!saved) return fallback
    return {
      font: (['book', 'mono', 'readable', 'classic'] as FontChoice[]).includes(saved.font) ? saved.font : 'book',
      size: typeof saved.size === 'number' ? Math.min(Math.max(saved.size, 0), SIZES.length - 1) : 1,
      ignoreCase: saved.ignoreCase === true,
      smoothCaret: saved.smoothCaret !== false,
    }
  } catch {
    return fallback
  }
}

export default function TypingClient({
  book, chapters, chapterMarks = {}, initialText, offset, position, completedBefore, timesCompleted, isGuest, pendingStart, reader,
}: Props) {
  const router = useRouter()
  const { toast } = useToast()

  const engineRef = useRef<TypingEngine>(newEngine(initialText, offset, book.charCount, position))
  // Typing from earlier sittings on this page (the engine restarts after a long pause)
  const banked = useRef({ chars: 0, activeMs: 0 })
  // Which keys you get right and wrong, for the mistake analysis (signed in only)
  const flushKeys = useKeyStatsSync(!isGuest, () => engineRef.current.drainKeyCounts())
  const sessionIdRef = useRef<string>(crypto.randomUUID())
  const [, setVersion] = useState(0)
  const rerender = useCallback(() => setVersion((v) => v + 1), [])

  const [focused, setFocused] = useState(false)
  const [idle, setIdle] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [confirmRestart, setConfirmRestart] = useState(false)
  const [restarting, setRestarting] = useState(false)
  const [justFinished, setJustFinished] = useState(false)
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS)
  // Premium look and feel (themes, caret, sounds, focus mode)
  const { premium } = useAuth()
  const [appearance, setAppearance] = useState<Appearance>(DEFAULT_APPEARANCE)
  const look = effectiveAppearance(appearance, premium)
  const soundRef = useRef(look.sound)
  soundRef.current = look.sound
  // Focus mode: fade everything but the text while typing; it comes back when
  // you pause or move the mouse
  const [typingNow, setTypingNow] = useState(false)
  useEffect(() => {
    if (!look.focusMode) return
    let t: ReturnType<typeof setTimeout> | undefined
    const onKey = () => {
      setTypingNow(true)
      clearTimeout(t)
      t = setTimeout(() => setTypingNow(false), 2500)
    }
    const onMove = () => setTypingNow(false)
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousemove', onMove)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousemove', onMove)
    }
  }, [look.focusMode])
  useEffect(() => {
    document.body.classList.toggle('focus-typing', look.focusMode && typingNow)
    return () => document.body.classList.remove('focus-typing')
  }, [look.focusMode, typingNow])
  const updateAppearance = (a: Partial<Appearance>) =>
    setAppearance((prev) => {
      const next = { ...prev, ...a }
      saveAppearance(next)
      return next
    })
  const [jumping, setJumping] = useState(false)
  const [frontMatterDismissed, setFrontMatterDismissed] = useState(false)
  const [startReady, setStartReady] = useState(!pendingStart)
  const startRequested = useRef(!pendingStart)
  const guestSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const caretRef = useRef<HTMLSpanElement>(null)
  const prevWindowStart = useRef<number>(-1)
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const engine = engineRef.current
  const alreadyDone = position >= book.charCount
  const showText = !(engine.finished && (justFinished || engine.keystrokes > 0)) && !(alreadyDone && engine.keystrokes === 0)

  // ---- preferences ---------------------------------------------------------
  useEffect(() => {
    setPrefs(readPrefs())
    setAppearance(readAppearance())
  }, [])
  // Case sensitivity lives in the engine; re-checks what's already typed
  useEffect(() => {
    if (engineRef.current.ignoreCase !== prefs.ignoreCase) {
      engineRef.current.ignoreCase = prefs.ignoreCase
      rerender()
    }
  }, [prefs.ignoreCase, rerender])
  const updatePrefs = (p: Partial<Prefs>) =>
    setPrefs((prev) => {
      const next = { ...prev, ...p }
      localStorage.setItem(TYPING_PREFS_KEY, JSON.stringify(next))
      return next
    })

  // ---- syncing -------------------------------------------------------------
  const getPayload = useCallback(() => {
    const e = engineRef.current
    return {
      sessionId: sessionIdRef.current,
      bookId: book.id,
      startPosition: e.startPos,
      endPosition: e.verified,
      keystrokes: e.keystrokes,
      correctKeystrokes: e.correctKeystrokes,
      errors: e.errors,
      activeMs: Math.round(e.activeMs),
      skippedChars: e.stats().skippedChars,
    }
  }, [book.id])

  const { status: syncStatus, schedule, flush, resetSession } = useSessionSync({
    enabled: !isGuest && startReady,
    getPayload,
    onConflict: () => setConflict(true),
  })

  // ---- loading more text ---------------------------------------------------
  const loadingRef = useRef(false)
  const maybeLoadMore = useCallback(async () => {
    const e = engineRef.current
    if (loadingRef.current || e.fullyLoaded || e.loadedEnd - e.cursor > PREFETCH_AT) return
    loadingRef.current = true
    setLoadingMore(true)
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const { data, error } = await supabase.rpc('get_book_chunk', {
          p_book_id: book.id,
          p_from: e.loadedEnd,
          p_length: CHUNK,
        })
        if (!error && typeof data === 'string' && data.length > 0) {
          if (engineRef.current === e) e.appendText(data)
          break
        }
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)))
      }
    } finally {
      loadingRef.current = false
      setLoadingMore(false)
      rerender()
    }
  }, [book.id, rerender])

  useEffect(() => {
    void maybeLoadMore()
  }, [maybeLoadMore])

  // ---- input -------------------------------------------------------------
  const afterInput = useCallback(() => {
    const e = engineRef.current
    setIdle(false)
    if (idleTimer.current) clearTimeout(idleTimer.current)
    idleTimer.current = setTimeout(() => setIdle(true), 1500)

    rerender()
    schedule()
    void maybeLoadMore()
    if (isGuest) {
      // Remember a guest's place on this device (see lib/guestProgress)
      if (!guestSaveTimer.current) {
        guestSaveTimer.current = setTimeout(() => {
          guestSaveTimer.current = null
          saveGuestPosition(book.id, engineRef.current.verified)
        }, 1000)
      }
    } else if (!startRequested.current) {
      // First keystrokes in a book: record where they started, then sync
      startRequested.current = true
      void supabase
        .rpc('set_book_position', { p_book_id: book.id, p_position: e.startPos })
        .then(({ error }) => {
          if (error) setConflict(true)
          else {
            clearGuestPosition(book.id)
            setStartReady(true)
          }
        })
    }
    if (e.finished) {
      setJustFinished(true)
      void flush()
    }
  }, [rerender, schedule, flush, maybeLoadMore, isGuest, book.id])

  // Sync whatever was typed while the starting position was being saved
  useEffect(() => {
    if (startReady && pendingStart) schedule()
  }, [startReady, pendingStart, schedule])

  // Save a guest's place when they leave
  useEffect(() => {
    if (!isGuest) return
    const save = () => {
      const e = engineRef.current
      if (e.keystrokes > 0 || e.verified > 0) saveGuestPosition(book.id, e.verified)
    }
    window.addEventListener('pagehide', save)
    return () => {
      window.removeEventListener('pagehide', save)
      save()
    }
  }, [isGuest, book.id])

  const rotateIfStale = useCallback(
    (now: number) => {
      const e = engineRef.current
      if (e.keystrokes > 0 && e.idleFor(now) > ROTATE_AFTER_MS && e.cursor === e.verified && !isGuest) {
        void flush()
        flushKeys()
        // Keep what this sitting added to XP and the daily goal
        const st = e.stats()
        banked.current = { chars: banked.current.chars + st.charsTyped, activeMs: banked.current.activeMs + st.activeMs }
        engineRef.current = newEngine(e.slice(e.offset, e.loadedEnd), e.offset, e.total, e.verified, e.ignoreCase)
        sessionIdRef.current = crypto.randomUUID()
        resetSession()
      }
    },
    [isGuest, flush, resetSession, flushKeys]
  )

  const typeChars = useCallback(
    (chars: string) => {
      const now = performance.now()
      rotateIfStale(now)
      const e = engineRef.current
      let changed = false
      for (const ch of chars) {
        const errorsBefore = e.errors
        const r = e.insert(ch, now)
        if (r === 'ok') {
          changed = true
          playKey(soundRef.current, e.errors === errorsBefore)
        } else break
      }
      if (changed) afterInput()
      else if (e.blocked) rerender()
    },
    [afterInput, rerender, rotateIfStale]
  )

  const skipWord = useCallback(() => {
    const now = performance.now()
    rotateIfStale(now)
    const e = engineRef.current
    const r = e.skipWord(now)
    if (r === 'ok') afterInput()
    else if (r === 'blocked') {
      toast({ title: 'Fix the earlier mistake first', description: 'Tab skips the word you are on, not past a mistake.' })
      rerender()
    } else if (r === 'need-text') void maybeLoadMore()
  }, [afterInput, rerender, rotateIfStale, toast, maybeLoadMore])

  // Native beforeinput gives us inputType (React's synthetic event doesn't).
  useEffect(() => {
    const ta = textareaRef.current
    if (!ta) return
    const SENTINEL = '    '
    const resetField = () => {
      ta.value = SENTINEL
      ta.setSelectionRange(SENTINEL.length, SENTINEL.length)
    }
    resetField()

    const onBeforeInput = (ev: InputEvent) => {
      const e = engineRef.current
      if (e.finished || conflict) {
        ev.preventDefault()
        return
      }
      switch (ev.inputType) {
        case 'insertText':
        case 'insertReplacementText':
          ev.preventDefault()
          if (ev.data) typeChars(ev.data)
          break
        case 'insertLineBreak':
        case 'insertParagraph':
          ev.preventDefault()
          typeChars('\n')
          break
        case 'deleteContentBackward':
          ev.preventDefault()
          if (e.backspace(performance.now())) afterInput()
          break
        case 'deleteWordBackward':
        case 'deleteSoftLineBackward':
        case 'deleteHardLineBackward':
          ev.preventDefault()
          if (e.deleteWord(performance.now())) afterInput()
          break
        case 'insertCompositionText':
          // IME / some mobile keyboards — handled on compositionend
          break
        case 'insertFromPaste':
        case 'insertFromDrop':
          ev.preventDefault()
          toast({ title: 'No pasting', description: 'Every character has to be typed.' })
          break
        default:
          ev.preventDefault()
      }
    }
    const onCompositionEnd = (ev: CompositionEvent) => {
      if (ev.data) typeChars(ev.data)
      resetField()
    }
    // Don't clear the field mid-composition (dead keys for accents and, on
    // US-International layouts, quotes): that cancels the character
    const onInput = (ev: Event) => {
      if (!(ev as InputEvent).isComposing) resetField()
    }
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Tab') {
        ev.preventDefault()
        if (!ev.shiftKey && !engineRef.current.finished && !conflict) skipWord()
      }
    }

    ta.addEventListener('beforeinput', onBeforeInput)
    ta.addEventListener('compositionend', onCompositionEnd)
    ta.addEventListener('input', onInput)
    ta.addEventListener('keydown', onKeyDown)
    return () => {
      ta.removeEventListener('beforeinput', onBeforeInput)
      ta.removeEventListener('compositionend', onCompositionEnd)
      ta.removeEventListener('input', onInput)
      ta.removeEventListener('keydown', onKeyDown)
    }
  }, [typeChars, afterInput, skipWord, toast, conflict, showText])

  // Typing anywhere on the page focuses the input
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (document.activeElement === textareaRef.current) return
      const active = document.activeElement as HTMLElement | null
      const tag = active?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active?.closest('[role="menu"],[role="dialog"]')) return
      // Space/Enter on a focused button or link should press it
      if ((tag === 'BUTTON' || tag === 'A') && (ev.key === ' ' || ev.key === 'Enter') && document.activeElement?.matches(':focus-visible')) return
      if (ev.key.length === 1 && !ev.metaKey && !ev.ctrlKey && !ev.altKey) textareaRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const focusInput = () => textareaRef.current?.focus({ preventScroll: true })
  // Clicking the text must not move focus off the hidden input (that would
  // blur it for a moment and drop the next keystrokes). Scrollbar drags are
  // left alone.
  const keepFocus = (e: React.MouseEvent<HTMLElement>) => {
    const el = e.currentTarget
    const onScrollbar = e.nativeEvent.offsetX > el.clientWidth
    if (!onScrollbar) e.preventDefault()
    focusInput()
  }

  // ---- restart -------------------------------------------------------------
  const restart = async () => {
    setRestarting(true)
    try {
      if (!isGuest) {
        await flush()
        const { error } = await supabase.rpc('reset_progress', { p_book_id: book.id })
        if (error) throw error
        router.refresh()
      } else {
        const { data } = await supabase.rpc('get_book_chunk', { p_book_id: book.id, p_from: 0, p_length: CHUNK })
        engineRef.current = newEngine(typeof data === 'string' ? data : '', 0, book.charCount, 0, prefs.ignoreCase)
        saveGuestPosition(book.id, 0)
        sessionIdRef.current = crypto.randomUUID()
        setJustFinished(false)
        rerender()
      }
    } catch {
      toast({ title: 'Could not restart', description: 'Please try again.', variant: 'destructive' })
    } finally {
      setRestarting(false)
      setConfirmRestart(false)
    }
  }

  // ---- chapters ------------------------------------------------------------
  const storyStart = useMemo(() => firstChapter(chapters, book.charCount), [chapters, book.charCount])

  /** Move to a book position (a chapter start) without typing anything */
  const jumpTo = async (pos: number) => {
    if (jumping) return
    setJumping(true)
    try {
      if (!isGuest) {
        await flush()
        const { error } = await supabase.rpc('set_book_position', { p_book_id: book.id, p_position: pos })
        if (error) throw error
        router.refresh()
        // The page re-renders with a fresh engine at the new position
        return
      }
      const from = Math.max(0, pos - LOOK_BEHIND)
      const { data, error } = await supabase.rpc('get_book_chunk', { p_book_id: book.id, p_from: from, p_length: pos - from + CHUNK })
      if (error || typeof data !== 'string') throw error ?? new Error('no text')
      engineRef.current = newEngine(data, from, book.charCount, pos, prefs.ignoreCase)
      saveGuestPosition(book.id, pos)
      sessionIdRef.current = crypto.randomUUID()
      setJustFinished(false)
      rerender()
      setJumping(false)
      focusInput()
    } catch {
      toast({ title: 'Could not jump there', description: 'Please try again.', variant: 'destructive' })
      setJumping(false)
    }
  }

  // ---- rendering window ------------------------------------------------------
  // One page at a time: the page you're on, within the current chapter
  const cursor = engine.cursor
  const sectionIdx = chapterIndexAt(chapters, engine.verified)
  const sectionStart = sectionIdx >= 0 ? chapters[sectionIdx].p : 0
  const sectionEnd = sectionIdx + 1 < chapters.length ? chapters[sectionIdx + 1].p : book.charCount
  const page = pageAt((a, b) => engine.slice(a, b), sectionStart, sectionEnd, Math.min(engine.verified, sectionEnd - 1))
  const windowStart = Math.max(engine.offset, page.start)
  // Past the end of the page only to show mistakes typed beyond it
  const windowEnd = Math.min(engine.loadedEnd, Math.max(page.end, cursor + 1))

  // Turning the page: a quick look at how that page went
  const [pageDone, setPageDone] = useState<PageDone | null>(null)
  const pageSnap = useRef<{ start: number; index: number; engine: TypingEngine; ks: number; ok: number; ms: number; chars: number } | null>(null)
  useEffect(() => {
    const e = engineRef.current
    const st = e.stats()
    const prev = pageSnap.current
    pageSnap.current = { start: page.start, index: page.index, engine: e, ks: e.keystrokes, ok: e.correctKeystrokes, ms: st.activeMs, chars: st.charsTyped }
    // Only for pages finished by typing forward (not a jump, restart or new sitting)
    if (!prev || prev.engine !== e || page.start <= prev.start) {
      setPageDone(null)
      return
    }
    const ks = e.keystrokes - prev.ks
    const chars = st.charsTyped - prev.chars
    const ms = st.activeMs - prev.ms
    if (ks < 40 || chars < 40) {
      setPageDone(null)
      return
    }
    const ok = e.correctKeystrokes - prev.ok
    setPageDone({
      page: prev.index + 1,
      wpm: ms > 0 ? chars / 5 / (ms / 60000) : null,
      accuracy: (ok / ks) * 100,
      perfect: ok === ks,
    })
    const t = setTimeout(() => setPageDone(null), 4500)
    return () => clearTimeout(t)
  }, [page.start, page.index])

  // Started at Chapter 1: show the skipped front matter as untyped
  const muteBefore = storyStart && engine.startPos === storyStart.p ? storyStart.p : 0
  const nodes = useMemo(() => {
    const out: React.ReactNode[] = []
    const e = engine
    let run = ''
    let runClass = ''
    let key = 0

    const renderText = (s: string) => {
      if (!s.includes('\n')) return s
      const parts = s.split('\n')
      return parts.flatMap((p, i) =>
        i < parts.length - 1 ? [p, <span key={`nl${i}`} className="nl" aria-hidden="true">↵</span>, '\n'] : [p]
      )
    }
    const flush = () => {
      if (!run) return
      out.push(<span key={key++} className={runClass}>{renderText(run)}</span>)
      run = ''
    }
    const push = (ch: string, cls: string) => {
      if (cls !== runClass) {
        flush()
        runClass = cls
      }
      run += ch
    }

    // Tags in text typed in an earlier session (before startPos) are hidden too
    const earlier = tagMask(e.slice(windowStart, Math.min(e.startPos, windowEnd)), e.charAt(windowStart - 1))
    for (let p = windowStart; p < Math.min(cursor, windowEnd); p++) {
      const ch = e.charAt(p) ?? ''
      if (e.isTag(p) || earlier[p - windowStart]) continue // [Illustration], [12]... stepped over and hidden
      if (p < muteBefore) {
        push(ch, 'todo') // the title page and contents they skipped
      } else if (e.isWrong(p)) {
        push(ch, 'wrong')
      } else if (e.isSkipped(p)) {
        push(ch, 'skipped')
      } else {
        push(ch, 'done')
      }
    }
    flush()

    if (cursor < e.total) {
      const ch = e.charAt(cursor)
      out.push(
        <span key="caret" ref={caretRef} className={['caret', idle && 'caret-blink', e.blocked && 'caret-blocked'].filter(Boolean).join(' ')}>
          {ch === undefined ? ' ' : ch === '\n' ? <><span className="nl" aria-hidden="true">↵</span>{'\n'}</> : ch}
        </span>
      )
    }
    if (cursor + 1 < windowEnd) {
      // Leave out the tags ahead too, so the text reads as it will be typed
      const rest = e.slice(cursor + 1, windowEnd)
      const mask = tagMask(rest, e.charAt(cursor))
      let shown = ''
      for (let i = 0; i < rest.length; i++) if (!mask[i]) shown += rest[i]
      out.push(<span key="rest" className="todo">{renderText(shown)}</span>)
    }
    return out
    // engine is mutable; cursor/version changes drive this
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, cursor, windowStart, windowEnd, idle, engine.blocked, engine.keystrokes, muteBefore])

  // Keep the caret comfortably in view
  useLayoutEffect(() => {
    const box = boxRef.current
    const caret = caretRef.current
    if (!box || !caret) return
    const caretTop = caret.offsetTop
    const h = box.clientHeight
    const target = Math.max(0, caretTop - h * 0.35)
    const jumped = prevWindowStart.current !== windowStart
    prevWindowStart.current = windowStart
    if (jumped) {
      box.scrollTop = target
    } else if (caretTop < box.scrollTop + 8 || caretTop > box.scrollTop + h * 0.6) {
      box.scrollTo({ top: target, behavior: 'smooth' })
    }
  })

  // ---- stats -------------------------------------------------------------
  const stats = engine.stats()
  const finished = engine.finished && (justFinished || engine.keystrokes > 0)
  const live = reader
    ? liveTotals(reader, {
        chars: banked.current.chars + stats.charsTyped,
        activeMs: banked.current.activeMs + stats.activeMs,
        wpm: stats.wpm,
        finishedBook: finished && !completedBefore,
      })
    : null
  const liveXp = live ? xpFrom(live.totals) : 0
  useProgressToasts(live, liveXp)
  const pct = book.charCount > 0 ? (engine.verified / book.charCount) * 100 : 0
  const remainingWords = Math.max(0, Math.round((book.charCount - engine.verified) / 5))
  const etaMs = stats.wpm ? (remainingWords / stats.wpm) * 60000 : null

  const fontClass = FONT_CLASS[!premium && PREMIUM_FONTS.includes(prefs.font) ? 'book' : prefs.font]

  const chapterIdx = chapterIndexAt(chapters, engine.verified)
  const chapter = chapterIdx >= 0 ? chapters[chapterIdx] : null
  const chapterEnd = chapterIdx + 1 < chapters.length ? chapters[chapterIdx + 1].p : book.charCount
  const chapterWordsLeft = chapter ? Math.max(0, Math.round((chapterEnd - engine.verified) / 5)) : 0
  // A small "chapter done" moment when typing (not jumping) into the next one
  const prevChapter = useRef(chapterIdx)
  useEffect(() => {
    const prev = prevChapter.current
    prevChapter.current = chapterIdx
    if (chapterIdx !== prev + 1 || prev < 0 || engineRef.current.keystrokes === 0) return
    const wpm = engineRef.current.stats().wpm
    toast({
      title: `Finished ${chapters[prev].t.split(' · ')[0].slice(0, 60)}`,
      description: (() => {
        const nextLen = (chapterIdx + 1 < chapters.length ? chapters[chapterIdx + 1].p : book.charCount) - chapters[chapterIdx].p
        const pages = pageCount(nextLen)
        const mins = wpm ? Math.max(1, Math.round(nextLen / 5 / wpm)) : null
        return `Next: ${chapters[chapterIdx].t.split(' · ')[0].slice(0, 60)}, ${pages} ${pages === 1 ? 'page' : 'pages'}${mins ? `, about ${mins} min at your ${Math.round(wpm!)} WPM` : ''}.`
      })(),
    })
  }, [chapterIdx, chapters, toast, book.charCount])

  const showFrontMatter =
    !!storyStart && !frontMatterDismissed && engine.verified < storyStart.p && showText && !conflict

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="container mx-auto max-w-6xl px-4 py-6">
        {/* Title row */}
        <div data-focus-hide className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <Link href="/library" className="mb-1 inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="mr-1 h-4 w-4" /> Library
            </Link>
            <h1 className="truncate font-display font-semibold text-3xl tracking-tight text-foreground">{book.title}</h1>
            <p className="text-sm text-muted-foreground">
              by {book.author}
              {timesCompleted > 0 && <span className="ml-2 text-primary">· finished {timesCompleted}×</span>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {chapters.length > 0 && (
              <ChapterMenu chapters={chapters} marks={chapterMarks} current={chapterIdx} total={book.charCount} disabled={jumping} onPick={jumpTo} onClosed={focusInput} />
            )}
            <SettingsMenu
              prefs={prefs}
              onChange={updatePrefs}
              canRestart={engine.verified > 0 || engine.keystrokes > 0}
              onRestart={() => setConfirmRestart(true)}
              onClosed={focusInput}
              premium={premium}
              appearance={appearance}
              onAppearance={updateAppearance}
            />
          </div>
        </div>

        {conflict && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> This book was typed in another tab or device. Reload to continue from the latest position.</span>
            <Button size="sm" variant="outline" onClick={() => window.location.reload()}>Reload</Button>
          </div>
        )}

        {showFrontMatter && storyStart && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm">
            <span className="flex items-center gap-2 text-foreground">
              <FastForward className="h-4 w-4 shrink-0 text-primary" />
              <span>
                The story starts at <strong>{storyStart.t}</strong>. Skip the {formatNumber(Math.round((storyStart.p - engine.verified) / 5))} words of title page, contents and preface?
              </span>
            </span>
            <span className="flex items-center gap-2">
              <Button size="sm" onClick={() => void jumpTo(storyStart.p)} disabled={jumping}>
                {jumping && <Loader2 className="h-4 w-4 animate-spin" />} Start at {storyStart.t.split(' · ')[0].slice(0, 28)}
              </Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" title="Keep the front matter" onClick={() => setFrontMatterDismissed(true)}>
                <X className="h-4 w-4" />
              </Button>
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-start gap-x-8 gap-y-6">
          <div className="min-w-0 flex-[999_1_560px]">
            <div data-focus-hide className="mb-3 h-1 w-full overflow-hidden rounded-full bg-secondary" title={`${pct.toFixed(pct < 10 ? 2 : 1)}% of the book`}>
              <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${Math.min(pct, 100)}%` }} />
            </div>
            {/* Text */}
            {!showText ? (
              <CompletionCard
                bookId={book.id}
                title={book.title}
                fresh={finished}
                wpm={stats.wpm}
                accuracy={stats.accuracy}
                activeMs={stats.activeMs}
                words={Math.round(stats.charsTyped / 5)}
                isGuest={isGuest}
                firstFinish={!completedBefore}
                onAgain={() => setConfirmRestart(true)}
              />
            ) : (
              <div className="relative">
                <div className="absolute -top-4 right-4 z-10">
                  <ComboBadge combo={engine.combo} />
                </div>
                <textarea
                  ref={textareaRef}
                  aria-label="Typing input"
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  className="absolute left-0 top-0 h-px w-px resize-none opacity-0 text-[16px]"
                />
                <div
                  ref={boxRef}
                  data-theme={look.theme === 'default' ? undefined : look.theme}
                  data-caret={look.caret}
                  data-smooth={prefs.smoothCaret ? '' : undefined}
                  onMouseDown={keepFocus}
                  // The page warms up as the combo climbs
                  style={{ boxShadow: pageGlow(engine.combo) ? `${pageGlow(engine.combo)}, var(--page-shadow)` : undefined }}
                  className={cn(
                    'typing-box book-page relative max-h-[75vh] transition-shadow duration-500 min-h-[320px] cursor-text select-none overflow-y-auto whitespace-pre-wrap break-words rounded-[4px] px-6 pb-7 pt-6 leading-[1.95] sm:px-14 sm:pt-8',
                    fontClass,
                    SIZES[prefs.size],
                    focused && 'ring-2 ring-primary/15'
                  )}
                >
                  {/* Running head, like a printed book */}
                  <div aria-hidden="true" className="mb-6 flex justify-between gap-6 whitespace-normal font-sans text-[11px] uppercase leading-none tracking-[0.18em] text-[hsl(var(--type-todo))] sm:mb-8">
                    <span className="truncate">{book.title}</span>
                    {chapter && <span className="truncate">{chapter.t.split(' · ')[0].slice(0, 40)}</span>}
                  </div>
                  {page.index === 0 && chapter && (
                    <div aria-hidden="true" className="ornament mb-6 whitespace-normal"><span /></div>
                  )}
                  <span key={page.start} className="animate-fade-in">{nodes}</span>
                  {prefs.smoothCaret && <SmoothCaret target={caretRef} state={engine.blocked ? 'blocked' : undefined} blink={idle} />}
                  <div aria-hidden="true" className="mt-8 flex items-center gap-4 whitespace-normal font-sans text-sm leading-none">
                    <span className="h-px flex-1 bg-[hsl(var(--type-todo)/0.25)]" />
                    <span className="font-display italic text-[hsl(var(--type-todo))]">page {page.index + 1} of {page.count}</span>
                    <span className="h-px flex-1 bg-[hsl(var(--type-todo)/0.25)]" />
                  </div>
                  {pageDone && <PageDoneBadge done={pageDone} />}
                  {loadingMore && cursor >= engine.loadedEnd && (
                    <span className="ml-2 inline-flex items-center text-sm text-muted-foreground"><Loader2 className="mr-1 h-3 w-3 animate-spin" />Loading…</span>
                  )}
                </div>
                {!focused && (
                  <button
                    type="button"
                    onMouseDown={keepFocus}
                    onClick={focusInput}
                    className="absolute inset-0 flex items-center justify-center rounded-[4px] bg-background/70 text-base font-medium text-foreground/80 backdrop-blur-[2px]"
                  >
                    {engine.keystrokes === 0 ? 'Click here and start typing' : 'Paused. Click or press any key to continue'}
                  </button>
                )}
                {focused && engine.cursor - engine.verified >= 3 && (
                  <MistakeBanner
                    expected={engine.slice(engine.verified, engine.verified + 1)}
                    typed={engine.typedAt(engine.verified) ?? ''}
                    back={engine.cursor - engine.verified}
                    blocked={engine.blocked}
                  />
                )}
                <p data-focus-hide className="mt-3 text-center text-xs text-muted-foreground">
                  <kbd className="kbd">Tab</kbd> skips a word · <kbd className="kbd">Enter</kbd> or <kbd className="kbd">Space</kbd> at{' '}
                  <span className="font-mono">↵</span> · mistakes stay marked and you keep going ·{' '}
                  <kbd className="kbd">Backspace</kbd> fixes one if you like · accents and curly quotes
                  match their plain keys
                </p>
              </div>
            )}
          </div>

          {/* Sidebar: this sitting, today's goal, level, this book */}
          <aside data-focus-hide className="flex flex-[1_1_260px] flex-col gap-4 lg:sticky lg:top-24">
            <section className="rounded-2xl border bg-card p-5">
              <h2 className="font-display text-lg font-semibold">This sitting</h2>
              <div className="mt-4 grid grid-cols-2 gap-3 tabular-nums">
                <div title={`Net words per minute this session${stats.recentWpm !== null ? ` · ${Math.round(stats.recentWpm)} over the last few seconds` : ''}`}>
                  <div className="font-display text-[28px] font-semibold leading-none text-primary">{stats.wpm === null ? '–' : Math.round(stats.wpm)}</div>
                  <div className="mt-1.5 text-xs text-muted-foreground">wpm</div>
                </div>
                <div title="Correct keystrokes ÷ all keystrokes (fixed mistakes still count)">
                  <div className="font-display text-[28px] font-semibold leading-none">
                    {stats.accuracy === null ? '–' : <>{Math.round(stats.accuracy)}<span className="text-base">%</span></>}
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">accuracy</div>
                </div>
              </div>
              <div className="mt-4 border-t pt-4">
                <ComboMeter combo={engine.combo} best={engine.bestCombo} />
              </div>
              <p className="mt-4 flex flex-wrap gap-x-3 gap-y-1 border-t pt-3 text-xs text-muted-foreground tabular-nums">
                <span title="Active typing time (pauses over 3s aren't counted)">{formatDuration(stats.activeMs)}</span>
                <span>{formatNumber(Math.round(stats.charsTyped / 5))} words</span>
                <span>{stats.errors} {stats.errors === 1 ? 'mistake' : 'mistakes'}</span>
              </p>
            </section>

            {live ? (
              <>
                <GoalCard words={live.todayWords} streak={live.streak} frozen={reader?.frozen ?? 0} />
                <LevelCard xp={liveXp} />
              </>
            ) : (
              isGuest && (
                <section className="rounded-2xl bg-[#2B2118] p-5 text-[#F4ECDD] dark:border dark:bg-card dark:text-foreground">
                  <h2 className="font-display text-lg font-semibold">Keep your place</h2>
                  <p className="mt-1.5 text-sm leading-relaxed opacity-85">
                    Make a free account to save your place on every device, earn levels and badges, and keep a daily streak.
                  </p>
                  <Button asChild size="sm" className="mt-4 bg-gilt text-gilt-foreground hover:bg-gilt/90">
                    <Link href={`/login?mode=signup&next=${encodeURIComponent(`/type/${book.id}`)}`}>Sign up free</Link>
                  </Button>
                </section>
              )
            )}

            <section className="rounded-2xl border bg-card p-5 text-sm">
              <h2 className="font-display text-lg font-semibold">This book</h2>
              <dl className="mt-3 space-y-1.5 text-muted-foreground">
                {chapter && (
                  <div className="flex justify-between gap-3">
                    <dt>Chapter</dt>
                    <dd className="truncate text-right text-foreground">{chapter.t.split(' · ')[0].slice(0, 32)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-3"><dt>Page</dt><dd className="text-foreground tabular-nums">{page.index + 1} of {page.count}</dd></div>
                {chapter && chapterWordsLeft > 0 && (
                  <div className="flex justify-between gap-3"><dt>Left in chapter</dt><dd className="text-foreground tabular-nums">{formatNumber(chapterWordsLeft)} words</dd></div>
                )}
                <div className="flex justify-between gap-3"><dt>Whole book</dt><dd className="text-foreground tabular-nums">{pct.toFixed(pct < 10 ? 2 : 1)}%</dd></div>
                {etaMs !== null && remainingWords > 0 && (
                  <div className="flex justify-between gap-3"><dt>To the end</dt><dd className="text-foreground tabular-nums">~{formatDuration(etaMs)}</dd></div>
                )}
              </dl>
              <div className="mt-4 border-t pt-3 text-xs text-muted-foreground [&>span]:flex-wrap [&>span]:justify-start">
                <SaveIndicator status={syncStatus} guest={isGuest} bookId={book.id} />
              </div>
            </section>
          </aside>
        </div>
      </div>

      <AlertDialog open={confirmRestart} onOpenChange={setConfirmRestart}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start this book over?</AlertDialogTitle>
            <AlertDialogDescription>
              Your position goes back to the first page. Your stats, sessions and completions are kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={restarting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void restart() }} disabled={restarting}>
              {restarting && <Loader2 className="h-4 w-4 animate-spin" />} Start over
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function ChapterMenu({
  chapters, marks, current, total, disabled, onPick, onClosed,
}: {
  chapters: Chapter[]; marks: ChapterMarks; current: number; total: number; disabled: boolean; onPick: (pos: number) => void; onClosed: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" disabled={disabled}>
          <ListOrdered className="h-4 w-4" /> Chapters <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-[60vh] w-80 overflow-y-auto"
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          onClosed()
        }}
      >
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Pick a chapter: you carry on where you left off in it.
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {chapters[0]?.p > 0 && (
          <DropdownMenuItem onSelect={() => onPick(0)} className="flex items-start gap-2">
            <Check className={cn('mt-0.5 h-4 w-4 shrink-0 text-primary', current < 0 ? 'opacity-100' : 'opacity-0')} />
            <span className="text-sm">Title page and contents</span>
          </DropdownMenuItem>
        )}
        {chapters.map((c, i) => {
          const end = i + 1 < chapters.length ? chapters[i + 1].p : total
          const words = Math.round((end - c.p) / 5)
          const done = chapterDone(marks, c.p, end)
          return (
            <DropdownMenuItem key={c.p} onSelect={() => { if (i !== current) onPick(resumeAt(marks, c.p, end)) }} className="flex items-start gap-2">
              <Check className={cn('mt-0.5 h-4 w-4 shrink-0 text-primary', i === current ? 'opacity-100' : 'opacity-0')} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm">{c.t}</span>
                <span className="text-xs text-muted-foreground">
                  {done >= 0.995 ? (
                    <span className="text-success">Done</span>
                  ) : done > 0 ? (
                    <>{Math.round(done * 100)}% typed · carry on</>
                  ) : (
                    <>{formatNumber(words)} words · ~{formatDuration((words / 40) * 60000)}</>
                  )}
                </span>
              </span>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function SaveIndicator({ status, guest, bookId }: { status: SyncStatus; guest: boolean; bookId: string }) {
  if (guest) {
    return (
      <span className="flex items-center justify-end gap-1">
        <HardDrive className="h-3 w-3" /> Saved on this device ·{' '}
        <Link href={`/login?mode=signup&next=${encodeURIComponent(`/type/${bookId}`)}`} className="font-medium text-primary underline-offset-2 hover:underline">
          sign up to keep it
        </Link>
      </span>
    )
  }
  switch (status) {
    case 'saving':
      return <span className="flex items-center justify-end gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Saving</span>
    case 'pending':
      return <span className="flex items-center justify-end gap-1"><Cloud className="h-3 w-3" /> Unsaved changes</span>
    case 'saved':
      return <span className="flex items-center justify-end gap-1 text-primary"><Cloud className="h-3 w-3" /> Saved</span>
    case 'offline':
      return <span className="flex items-center justify-end gap-1 text-amber-700 dark:text-amber-400"><CloudOff className="h-3 w-3" /> Offline, will retry</span>
    case 'error':
      return <span className="flex items-center justify-end gap-1 text-destructive"><CloudOff className="h-3 w-3" /> Couldn&apos;t save</span>
    case 'conflict':
      return <span className="text-destructive">Out of date</span>
    default:
      return <span className="flex items-center justify-end gap-1"><Cloud className="h-3 w-3" /> Saves as you type</span>
  }
}

function SettingsMenu({
  prefs, onChange, canRestart, onRestart, onClosed, premium, appearance, onAppearance,
}: {
  prefs: Prefs; onChange: (p: Partial<Prefs>) => void; canRestart: boolean; onRestart: () => void; onClosed: () => void
  premium: boolean; appearance: Appearance; onAppearance: (a: Partial<Appearance>) => void
}) {
  const keepOpen = (e: Event) => e.preventDefault()
  // Premium options: free members are taken to the Premium page instead
  const gated = (apply: () => void) => {
    if (premium) apply()
    else window.location.href = '/premium'
  }
  const lock = !premium && <Lock className="ml-auto h-3 w-3 text-amber-500" aria-label="Premium" />
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm">
          <Settings2 className="h-4 w-4" /> Settings <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-64"
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          onClosed()
        }}
      >
        <DropdownMenuCheckboxItem checked={prefs.ignoreCase} onSelect={keepOpen} onCheckedChange={(v) => onChange({ ignoreCase: v === true })}>
          Capital letters optional
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem checked={prefs.smoothCaret} onSelect={keepOpen} onCheckedChange={(v) => onChange({ smoothCaret: v === true })}>
          Smooth caret
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Font</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={!premium && PREMIUM_FONTS.includes(prefs.font) ? 'book' : prefs.font}
          onValueChange={(v) => {
            const font = v as FontChoice
            if (PREMIUM_FONTS.includes(font)) gated(() => onChange({ font }))
            else onChange({ font })
          }}
        >
          <DropdownMenuRadioItem value="book" onSelect={keepOpen} className="font-book">Book (serif)</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="mono" onSelect={keepOpen} className="font-mono">Monospace</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="classic" onSelect={keepOpen} className="font-classic">Classic (Garamond) {lock}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="readable" onSelect={keepOpen} className="font-readable">Easy reading {lock}</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <div className="flex items-center justify-between px-2 py-1 text-sm">
          <span>Text size</span>
          <span className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Smaller text" disabled={prefs.size === 0}
              onClick={() => onChange({ size: prefs.size - 1 })}><Minus className="h-3.5 w-3.5" /></Button>
            <span className="w-4 text-center tabular-nums text-muted-foreground">{prefs.size + 1}</span>
            <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Larger text" disabled={prefs.size === SIZES.length - 1}
              onClick={() => onChange({ size: prefs.size + 1 })}><Plus className="h-3.5 w-3.5" /></Button>
          </span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
          <Sparkles className="h-3 w-3 text-amber-500" /> Premium
        </DropdownMenuLabel>
        <MenuChoice label="Theme" value={premium ? appearance.theme : 'default'} options={THEMES} onPick={(v) => gated(() => onAppearance({ theme: v as ThemeId }))} locked={!premium} />
        <MenuChoice label="Caret" value={premium ? appearance.caret : 'line'} options={CARETS} onPick={(v) => gated(() => onAppearance({ caret: v as CaretId }))} locked={!premium} />
        <MenuChoice
          label="Sounds"
          value={premium ? appearance.sound : 'off'}
          options={SOUNDS}
          onPick={(v) =>
            gated(() => {
              onAppearance({ sound: v as SoundId })
              playKey(v as SoundId, true) // a preview (this click also unlocks audio)
            })
          }
          locked={!premium}
        />
        <DropdownMenuCheckboxItem
          checked={premium && appearance.focusMode}
          onSelect={keepOpen}
          onCheckedChange={(v) => gated(() => onAppearance({ focusMode: v === true }))}
        >
          Focus mode {lock}
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={!canRestart} onSelect={onRestart}>
          <RotateCcw className="h-4 w-4" /> Start the book over
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function CompletionCard({
  bookId, title, fresh, wpm, accuracy, activeMs, words, isGuest, firstFinish, onAgain,
}: {
  bookId: string; title: string; fresh: boolean; wpm: number | null; accuracy: number | null; activeMs: number; words: number
  isGuest: boolean; firstFinish: boolean; onAgain: () => void
}) {
  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardContent className="py-10 text-center">
        <CheckCircle2 className="mx-auto mb-4 h-14 w-14 text-primary" />
        <h2 className="mb-2 text-2xl font-bold text-foreground">
          {fresh ? `You finished ${title}!` : `You've finished ${title}`}
        </h2>
        {fresh && (
          <p className="mb-6 text-foreground/80">
            This session: <strong>{wpm ? Math.round(wpm) : '–'} WPM</strong> ·{' '}
            <strong>{accuracy ? accuracy.toFixed(1) : '–'}%</strong> accuracy · {formatNumber(words)} words in {formatDuration(activeMs)}
          </p>
        )}
        {fresh && !isGuest && firstFinish && (
          <p className="-mt-3 mb-6 text-sm font-medium text-primary">+{XP_PER_BOOK} XP for finishing the book</p>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild><Link href="/library">Pick another book</Link></Button>
          {!isGuest && (
            <Button asChild variant="outline"><Link href="/leaderboard"><Trophy className="h-4 w-4" /> Leaderboard</Link></Button>
          )}
          <Button variant="outline" onClick={onAgain}><RotateCcw className="h-4 w-4" /> Type it again</Button>
          {fresh && wpm !== null && wpm >= 1 && (
            <ShareButton
              text={`I just finished typing ${title} on BookType at ${Math.round(wpm)} WPM.`}
              path={sharePath({ kind: 'book', bookId, wpm, accuracy: accuracy ?? 0 })}
            />
          )}
        </div>
        {isGuest && (
          <p className="mt-6 text-sm text-muted-foreground">
            <Link href="/login?mode=signup" className="font-medium text-primary hover:underline">Make a free account</Link> to
            keep your stats, earn XP and badges, and show up on the leaderboard.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

interface PageDone {
  page: number
  wpm: number | null
  accuracy: number
  perfect: boolean
}

/** The little "page done" note in the corner of the page */
function PageDoneBadge({ done }: { done: PageDone }) {
  return (
    <span
      role="status"
      className={cn(
        'pointer-events-none absolute right-4 top-3 inline-flex animate-fade-in items-center gap-1.5 rounded-full border px-3 py-1 font-sans text-xs font-medium shadow-sm',
        done.perfect ? 'border-amber-400/50 bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-card text-foreground'
      )}
    >
      {done.perfect ? <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> : <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />}
      {done.perfect ? 'Perfect page' : `Page ${done.page} done`}
      {done.wpm !== null && <span className="tabular-nums">· {Math.round(done.wpm)} wpm</span>}
      {!done.perfect && <span className="tabular-nums">· {done.accuracy.toFixed(0)}%</span>}
    </span>
  )
}

/** A compact "Label: [choice]" row that cycles through the options when clicked */
function MenuChoice({
  label, value, options, onPick, locked,
}: {
  label: string; value: string; options: Record<string, string>; onPick: (v: string) => void; locked: boolean
}) {
  const ids = Object.keys(options)
  const next = ids[(ids.indexOf(value) + 1) % ids.length]
  return (
    <DropdownMenuItem
      onSelect={(e) => {
        e.preventDefault()
        onPick(next)
      }}
      title={locked ? 'Premium' : `Click for ${options[next]}`}
    >
      <span>{label}</span>
      <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
        {options[value]}
        {locked && <Lock className="h-3 w-3 text-amber-500" aria-label="Premium" />}
      </span>
    </DropdownMenuItem>
  )
}

/** Shown when you've typed past a mistake: what went wrong and how to fix it. */
function MistakeBanner({ expected, typed, back, blocked }: { expected: string; typed: string; back: number; blocked: boolean }) {
  const show = (ch: string) => (ch === '\n' ? 'Enter' : ch === ' ' ? 'Space' : ch)
  return (
    <div
      role="status"
      className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-4"
    >
      <p
        className={cn(
          'animate-fade-in rounded-md border bg-card px-3 py-1.5 text-center text-sm shadow-sm',
          blocked ? 'border-destructive text-destructive' : 'border-destructive/40 text-foreground'
        )}
      >
        The book has <kbd className="kbd mx-0.5 text-foreground">{show(expected)}</kbd> but you typed{' '}
        <kbd className="kbd mx-0.5 text-foreground">{show(typed)}</kbd>. Press Backspace {back}× to fix it.
      </p>
    </div>
  )
}

/** Today's words as a gold ring, with the streak */
function GoalCard({ words, streak, frozen }: { words: number; streak: number; frozen: number }) {
  const goal = DAILY_GOAL_WORDS
  const frac = Math.min(1, words / goal)
  const r = 30
  const c = 2 * Math.PI * r
  const left = Math.max(0, goal - words)
  return (
    <section className="flex items-center gap-4 rounded-2xl border bg-card p-5">
      <svg width="76" height="76" viewBox="0 0 76 76" role="img" aria-label={`Daily goal ${Math.round(frac * 100)} percent done`} className="shrink-0">
        <circle cx="38" cy="38" r={r} fill="none" strokeWidth="7" className="stroke-secondary" />
        <circle
          cx="38" cy="38" r={r} fill="none" strokeWidth="7" strokeLinecap="round"
          strokeDasharray={`${frac * c} ${c}`} transform="rotate(-90 38 38)"
          className="stroke-gilt transition-[stroke-dasharray] duration-500"
        />
        <text x="38" y="43" textAnchor="middle" className="fill-foreground font-display text-[15px] font-semibold">{Math.round(frac * 100)}%</text>
      </svg>
      <div className="min-w-0 text-sm">
        <h2 className="font-display text-lg font-semibold">Daily goal</h2>
        <p className="mt-0.5 leading-snug text-muted-foreground tabular-nums">
          {formatNumber(Math.min(words, 99_999))} of {formatNumber(goal)} words.{' '}
          {left > 0 ? `${formatNumber(left)} to go.` : 'Done for today.'}
        </p>
        {(streak > 0 || frozen > 0) && (
          <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-gilt-ink">
            <Flame className="h-3.5 w-3.5" aria-hidden="true" /> {streak}-day streak
            {frozen > 0 && <span className="font-normal text-muted-foreground"> · a freeze saved it</span>}
          </p>
        )}
      </div>
    </section>
  )
}

/** Level and XP on a dark leather card */
function LevelCard({ xp }: { xp: number }) {
  const l = levelFor(xp)
  return (
    <section className="rounded-2xl bg-[#2B2118] p-5 text-[#F4ECDD] dark:border dark:bg-card dark:text-foreground">
      <h2 className="font-display text-lg font-semibold">Level {l.level} · {l.title}</h2>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
        <div className="h-full rounded-full bg-gilt transition-[width] duration-500" style={{ width: `${Math.min(100, (l.into / l.span) * 100)}%` }} />
      </div>
      <p className="mt-2 text-xs tabular-nums opacity-80">
        {formatNumber(l.toNext)} XP to level {l.level + 1} · 1 XP a word, 250 a book
      </p>
    </section>
  )
}
