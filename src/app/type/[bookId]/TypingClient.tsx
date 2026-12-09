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
import { TypingEngine } from '@/lib/typing/engine'
import { useSessionSync, type SyncStatus } from '@/hooks/useSessionSync'
import { supabase } from '@/lib/supabase'
import { formatDuration, formatNumber } from '@/lib/text'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import {
  AlertTriangle, ArrowLeft, CheckCircle2, Cloud, CloudOff, Loader2, Minus, Plus, RotateCcw, Type, Trophy,
} from 'lucide-react'

interface Props {
  book: { id: string; title: string; author: string; charCount: number }
  initialText: string
  offset: number
  position: number
  completedBefore: boolean
  timesCompleted: number
  isGuest: boolean
}

// Rendering window: only a few thousand characters around the caret are in
// the DOM. The window start snaps to fixed blocks so it rarely moves.
const BLOCK = 1500
const BEHIND = 400
const WINDOW = 4500
// Fetch more text when the caret gets this close to the end of what's loaded
const PREFETCH_AT = 15000
const CHUNK = 60000
// Start a new session row after a long break (only when there are no errors)
const ROTATE_AFTER_MS = 30 * 60 * 1000

type FontChoice = 'book' | 'mono'
interface Prefs { font: FontChoice; size: number }
const SIZES = ['text-base', 'text-lg', 'text-xl', 'text-2xl']
const PREFS_KEY = 'bt_typing_prefs'

function newEngine(text: string, offset: number, total: number, startPos: number) {
  return new TypingEngine({ text, offset, total, startPos })
}

export default function TypingClient({
  book, initialText, offset, position, completedBefore, timesCompleted, isGuest,
}: Props) {
  const router = useRouter()
  const { toast } = useToast()

  const engineRef = useRef<TypingEngine>(newEngine(initialText, offset, book.charCount, position))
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
  const [prefs, setPrefs] = useState<Prefs>({ font: 'book', size: 1 })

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
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null')
      if (saved && (saved.font === 'book' || saved.font === 'mono') && typeof saved.size === 'number') {
        setPrefs({ font: saved.font, size: Math.min(Math.max(saved.size, 0), SIZES.length - 1) })
      }
    } catch {}
  }, [])
  const updatePrefs = (p: Partial<Prefs>) =>
    setPrefs((prev) => {
      const next = { ...prev, ...p }
      localStorage.setItem(PREFS_KEY, JSON.stringify(next))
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
    }
  }, [book.id])

  const { status: syncStatus, schedule, flush, resetSession } = useSessionSync({
    enabled: !isGuest,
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
    if (e.finished) {
      setJustFinished(true)
      void flush()
    }
  }, [rerender, schedule, flush, maybeLoadMore])

  const rotateIfStale = useCallback(
    (now: number) => {
      const e = engineRef.current
      if (e.keystrokes > 0 && e.idleFor(now) > ROTATE_AFTER_MS && e.cursor === e.verified && !isGuest) {
        void flush()
        engineRef.current = newEngine(e.slice(e.offset, e.loadedEnd), e.offset, e.total, e.verified)
        sessionIdRef.current = crypto.randomUUID()
        resetSession()
      }
    },
    [isGuest, flush, resetSession]
  )

  const typeChars = useCallback(
    (chars: string) => {
      const now = performance.now()
      rotateIfStale(now)
      const e = engineRef.current
      let changed = false
      for (const ch of chars) {
        const r = e.insert(ch, now)
        if (r === 'ok') changed = true
        else break
      }
      if (changed) afterInput()
      else if (e.blocked) rerender()
    },
    [afterInput, rerender, rotateIfStale]
  )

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
    const onInput = () => resetField()
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Tab') ev.preventDefault()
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
  }, [typeChars, afterInput, toast, conflict, showText])

  // Typing anywhere on the page focuses the input
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (document.activeElement === textareaRef.current) return
      const tag = (document.activeElement as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') return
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
        engineRef.current = newEngine(typeof data === 'string' ? data : '', 0, book.charCount, 0)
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

  // ---- rendering window ------------------------------------------------------
  const cursor = engine.cursor
  const windowStart = useMemo(() => {
    let start = Math.max(engine.offset, Math.floor(Math.max(0, cursor - BEHIND) / BLOCK) * BLOCK)
    if (start > engine.offset) {
      // begin on a word boundary
      const text = engine.slice(start, start + 200)
      const sp = text.search(/[\s]/)
      if (sp >= 0 && start + sp + 1 <= cursor) start += sp + 1
    }
    return start
  }, [cursor, engine])
  const windowEnd = Math.min(engine.loadedEnd, windowStart + WINDOW)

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

    for (let p = windowStart; p < Math.min(cursor, windowEnd); p++) {
      const ch = e.charAt(p) ?? ''
      if (e.isWrong(p)) {
        // show what they typed where it helps (letters), keep spacing intact
        push(ch === ' ' || ch === '\n' ? ch : ch, 'wrong')
      } else {
        push(ch, 'done')
      }
    }
    flush()

    if (cursor < e.total) {
      const ch = e.charAt(cursor)
      out.push(
        <span key="caret" ref={caretRef} className={cn('caret', idle && 'caret-blink', e.blocked && 'caret-blocked')}>
          {ch === undefined ? ' ' : ch === '\n' ? <><span className="nl" aria-hidden="true">↵</span>{'\n'}</> : ch}
        </span>
      )
    }
    if (cursor + 1 < windowEnd) {
      out.push(<span key="rest" className="todo">{renderText(e.slice(cursor + 1, windowEnd))}</span>)
    }
    return out
    // engine is mutable; cursor/version changes drive this
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, cursor, windowStart, windowEnd, idle, engine.blocked, engine.keystrokes])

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
  const pct = book.charCount > 0 ? (engine.verified / book.charCount) * 100 : 0
  const remainingWords = Math.max(0, Math.round((book.charCount - engine.verified) / 5))
  const etaMs = stats.wpm ? (remainingWords / stats.wpm) * 60000 : null
  const finished = engine.finished && (justFinished || engine.keystrokes > 0)

  const fontClass = prefs.font === 'mono' ? 'font-mono' : 'font-book'

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gradient-to-b from-stone-50 to-stone-100">
      <div className="container mx-auto max-w-6xl px-4 py-6">
        {/* Title row */}
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <Link href="/library" className="mb-1 inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="mr-1 h-4 w-4" /> Library
            </Link>
            <h1 className="truncate text-2xl font-bold text-gray-900">{book.title}</h1>
            <p className="text-sm text-muted-foreground">
              by {book.author}
              {timesCompleted > 0 && <span className="ml-2 text-green-700">· finished {timesCompleted}×</span>}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost" size="sm" title="Switch font"
              onClick={() => updatePrefs({ font: prefs.font === 'book' ? 'mono' : 'book' })}
            >
              <Type className="h-4 w-4" /> {prefs.font === 'book' ? 'Serif' : 'Mono'}
            </Button>
            <Button variant="ghost" size="icon" title="Smaller text" disabled={prefs.size === 0}
              onClick={() => updatePrefs({ size: prefs.size - 1 })}><Minus className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" title="Larger text" disabled={prefs.size === SIZES.length - 1}
              onClick={() => updatePrefs({ size: prefs.size + 1 })}><Plus className="h-4 w-4" /></Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmRestart(true)} disabled={engine.verified === 0 && engine.keystrokes === 0}>
              <RotateCcw className="h-4 w-4" /> Restart
            </Button>
          </div>
        </div>

        {isGuest && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>You&apos;re typing as a guest, so your progress and stats won&apos;t be saved.</span>
            <Button asChild size="sm">
              <Link href={`/login?mode=signup&next=${encodeURIComponent(`/type/${book.id}`)}`}>Sign up free to save</Link>
            </Button>
          </div>
        )}

        {conflict && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
            <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> This book was typed in another tab or device. Reload to continue from the latest position.</span>
            <Button size="sm" variant="outline" onClick={() => window.location.reload()}>Reload</Button>
          </div>
        )}

        {/* Stats bar */}
        <div className="mb-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
          <Stat label="WPM" value={stats.wpm === null ? '–' : Math.round(stats.wpm)} hint="Net words per minute this session" accent />
          <Stat label="Recent" value={stats.recentWpm === null ? '–' : Math.round(stats.recentWpm)} hint="Speed over the last ~10 seconds of typing" />
          <Stat label="Accuracy" value={stats.accuracy === null ? '–' : `${stats.accuracy.toFixed(1)}%`} hint="Correct keystrokes ÷ all keystrokes (fixed mistakes still count)" />
          <Stat label="Mistakes" value={stats.errors} hint="Wrong keys pressed this session" />
          <Stat label="Time" value={formatDuration(stats.activeMs)} hint="Active typing time (pauses over 3s aren't counted)" />
          <Stat label="Words" value={formatNumber(Math.round(stats.charsTyped / 5))} hint="Words typed this session (5 characters = 1 word)" />
        </div>

        {/* Progress */}
        <div className="mb-4">
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {pct.toFixed(pct < 10 ? 2 : 1)}% · {formatNumber(remainingWords)} words left
              {etaMs !== null && remainingWords > 0 && <> · ~{formatDuration(etaMs)} at this pace</>}
            </span>
            <SaveIndicator status={isGuest ? 'idle' : syncStatus} guest={isGuest} />
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200">
            <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${Math.min(pct, 100)}%` }} />
          </div>
        </div>

        {/* Text */}
        {!showText ? (
          <CompletionCard
            title={book.title}
            fresh={finished}
            wpm={stats.wpm}
            accuracy={stats.accuracy}
            activeMs={stats.activeMs}
            words={Math.round(stats.charsTyped / 5)}
            isGuest={isGuest}
            onAgain={() => setConfirmRestart(true)}
          />
        ) : (
          <div className="relative">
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
              onMouseDown={keepFocus}
              className={cn(
                'typing-box relative h-[55vh] min-h-[320px] cursor-text select-none overflow-y-auto whitespace-pre-wrap break-words rounded-xl border bg-white px-6 py-5 leading-[1.9] shadow-sm sm:px-10',
                fontClass,
                SIZES[prefs.size],
                focused ? 'border-primary/40 ring-2 ring-primary/15' : 'border-stone-200'
              )}
            >
              {windowStart > 0 && <span className="todo">… </span>}
              {nodes}
              {windowEnd < book.charCount && <span className="todo"> …</span>}
              {loadingMore && cursor >= engine.loadedEnd && (
                <span className="ml-2 inline-flex items-center text-sm text-muted-foreground"><Loader2 className="mr-1 h-3 w-3 animate-spin" />Loading…</span>
              )}
            </div>
            {!focused && (
              <button
                type="button"
                onMouseDown={keepFocus}
                onClick={focusInput}
                className="absolute inset-0 flex items-center justify-center rounded-xl bg-white/60 backdrop-blur-[2px] text-base font-medium text-gray-700"
              >
                {engine.keystrokes === 0 && engine.verified === 0 ? 'Click here and start typing' : 'Paused. Click or press any key to continue'}
              </button>
            )}
            {engine.blocked && (
              <p className="mt-2 text-center text-sm text-red-600">Fix the mistake (Backspace) to keep going.</p>
            )}
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Press <kbd className="kbd">Enter</kbd> or <kbd className="kbd">Space</kbd> at <span className="font-mono">↵</span> ·{' '}
              <kbd className="kbd">Backspace</kbd> fixes mistakes · <kbd className="kbd">Ctrl/⌥ + Backspace</kbd> deletes a word ·
              accents and curly quotes match their plain keys
            </p>
          </div>
        )}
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

function Stat({ label, value, hint, accent }: { label: string; value: React.ReactNode; hint: string; accent?: boolean }) {
  return (
    <div className="rounded-lg border bg-white px-3 py-2 text-center shadow-sm" title={hint}>
      <div className={cn('text-xl font-bold tabular-nums sm:text-2xl', accent ? 'text-primary' : 'text-gray-900')}>{value}</div>
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
    </div>
  )
}

function SaveIndicator({ status, guest }: { status: SyncStatus; guest: boolean }) {
  if (guest) return <span>Not saved (guest)</span>
  switch (status) {
    case 'saving':
      return <span className="flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Saving</span>
    case 'pending':
      return <span className="flex items-center gap-1"><Cloud className="h-3 w-3" /> Unsaved changes</span>
    case 'saved':
      return <span className="flex items-center gap-1 text-green-700"><Cloud className="h-3 w-3" /> Saved</span>
    case 'offline':
      return <span className="flex items-center gap-1 text-amber-700"><CloudOff className="h-3 w-3" /> Offline, will retry</span>
    case 'error':
      return <span className="flex items-center gap-1 text-red-600"><CloudOff className="h-3 w-3" /> Couldn&apos;t save</span>
    case 'conflict':
      return <span className="text-red-600">Out of date</span>
    default:
      return <span className="flex items-center gap-1"><Cloud className="h-3 w-3" /> Progress saves automatically</span>
  }
}

function CompletionCard({
  title, fresh, wpm, accuracy, activeMs, words, isGuest, onAgain,
}: {
  title: string; fresh: boolean; wpm: number | null; accuracy: number | null; activeMs: number; words: number
  isGuest: boolean; onAgain: () => void
}) {
  return (
    <Card className="border-green-200 bg-gradient-to-br from-green-50 to-emerald-50">
      <CardContent className="py-10 text-center">
        <CheckCircle2 className="mx-auto mb-4 h-14 w-14 text-green-600" />
        <h2 className="mb-2 text-2xl font-bold text-green-900">
          {fresh ? `You finished ${title}!` : `You've finished ${title}`}
        </h2>
        {fresh && (
          <p className="mb-6 text-green-800">
            This session: <strong>{wpm ? Math.round(wpm) : '–'} WPM</strong> ·{' '}
            <strong>{accuracy ? accuracy.toFixed(1) : '–'}%</strong> accuracy · {formatNumber(words)} words in {formatDuration(activeMs)}
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild><Link href="/library">Pick another book</Link></Button>
          {!isGuest && (
            <Button asChild variant="outline"><Link href="/leaderboard"><Trophy className="h-4 w-4" /> Leaderboard</Link></Button>
          )}
          <Button variant="outline" onClick={onAgain}><RotateCcw className="h-4 w-4" /> Type it again</Button>
        </div>
      </CardContent>
    </Card>
  )
}
