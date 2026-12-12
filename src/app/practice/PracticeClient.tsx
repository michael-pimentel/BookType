'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Lock, RotateCcw, Sparkles, Target } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { buildDrill } from '@/lib/drills'
import { weakestKeys, type KeyCounts } from '@/lib/keyStats'
import { RaceEngine } from '@/lib/typing/raceEngine'
import { raceWpm } from '@/lib/race'
import { readSmoothCaret } from '@/lib/appearance'
import { SmoothCaret } from '@/components/SmoothCaret'

// Used when there isn't enough typing yet to know your weak keys
const STARTER_KEYS = ['q', 'z', 'x', 'j', 'v', 'b']

export default function PracticeClient({ keys, sentences }: { keys: KeyCounts; sentences: string[] }) {
  const { premium } = useAuth()
  const weak = useMemo(() => weakestKeys(keys, 5), [keys])
  const focus = useMemo(() => (weak.length >= 2 ? weak.map((k) => k.key) : STARTER_KEYS), [weak])
  const [drill, setDrill] = useState('')
  const [round, setRound] = useState(0)
  const engineRef = useRef<RaceEngine | null>(null)
  const startedAt = useRef<number | null>(null)
  const [, setVersion] = useState(0)
  const [done, setDone] = useState<{ wpm: number; accuracy: number; focusAccuracy: number | null } | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const caretRef = useRef<HTMLSpanElement>(null)
  // Same setting as the book page (read after mount: it lives in localStorage)
  const [smooth, setSmooth] = useState(true)
  useEffect(() => setSmooth(readSmoothCaret()), [])

  // A new drill each round (after mount, so server and client render the same)
  useEffect(() => {
    const text = buildDrill(sentences, focus)
    setDrill(text)
    engineRef.current = new RaceEngine(text)
    startedAt.current = null
    setDone(null)
    requestAnimationFrame(() => inputRef.current?.focus())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, sentences])

  const finish = useCallback(() => {
    const e = engineRef.current!
    const ms = performance.now() - (startedAt.current ?? performance.now())
    let h = 0
    let m = 0
    for (const k of focus) {
      const c = e.keyCounts[k]
      if (c) {
        h += c[0]
        m += c[1]
      }
    }
    setDone({ wpm: raceWpm(e.correctChars, ms), accuracy: e.accuracy, focusAccuracy: h + m > 0 ? (h / (h + m)) * 100 : null })
    // Drills count towards your key stats too
    void supabase.rpc('add_key_stats', { p_stats: e.keyCounts }).then(() => {})
  }, [focus])

  useEffect(() => {
    const ta = inputRef.current
    if (!ta || !premium) return
    const reset = () => {
      ta.value = '    '
      ta.setSelectionRange(4, 4)
    }
    reset()
    const type = (text: string) => {
      const e = engineRef.current
      if (!e || e.finished) return
      startedAt.current ??= performance.now()
      for (const ch of text) if (e.insert(ch) === 'end') break
      setVersion((v) => v + 1)
      if (e.finished) finish()
    }
    const onBeforeInput = (ev: InputEvent) => {
      if (ev.inputType === 'insertCompositionText') return
      ev.preventDefault()
      const e = engineRef.current
      if (!e) return
      if (ev.inputType === 'insertText' || ev.inputType === 'insertReplacementText') {
        if (ev.data) type(ev.data)
      } else if (ev.inputType === 'insertLineBreak' || ev.inputType === 'insertParagraph') type(' ')
      else if (ev.inputType === 'deleteContentBackward' && e.backspace()) setVersion((v) => v + 1)
      else if (ev.inputType.startsWith('delete') && e.deleteWord()) setVersion((v) => v + 1)
    }
    const onCompositionEnd = (ev: CompositionEvent) => {
      if (ev.data) type(ev.data)
      reset()
    }
    const onInput = (ev: Event) => {
      if (!(ev as InputEvent).isComposing) reset()
    }
    ta.addEventListener('beforeinput', onBeforeInput)
    ta.addEventListener('compositionend', onCompositionEnd)
    ta.addEventListener('input', onInput)
    return () => {
      ta.removeEventListener('beforeinput', onBeforeInput)
      ta.removeEventListener('compositionend', onCompositionEnd)
      ta.removeEventListener('input', onInput)
    }
  }, [premium, finish, drill])

  const e = engineRef.current
  const focusSet = new Set(focus)

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <h1 className="flex items-center gap-2 font-display text-3xl font-semibold tracking-tight text-foreground">
        <Target className="h-7 w-7 text-primary" /> Weak-key practice
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Real sentences picked for the keys you miss most. Their letters are underlined.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">{weak.length >= 2 ? 'Your weakest keys:' : 'Not enough typing yet to know your weak keys, so these are the rarest:'}</span>
        {focus.map((k) => <kbd key={k} className="kbd">{k}</kbd>)}
      </div>

      {!premium ? (
        <div className="mt-6 rounded-2xl border bg-card p-8 text-center shadow-sm">
          <Lock className="mx-auto h-6 w-6 text-amber-500" />
          <h2 className="mt-2 font-semibold text-foreground">Drills are part of Premium</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Each drill is about a minute of typing, built from sentences packed with the letters you get wrong, so you fix
            them while you read.
          </p>
          <Button asChild className="mt-4"><Link href="/premium"><Sparkles className="h-4 w-4" /> See Premium</Link></Button>
        </div>
      ) : (
        <div className="relative mt-6">
          <textarea
            ref={inputRef}
            aria-label="Typing input"
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="absolute left-0 top-0 h-px w-px resize-none opacity-0 text-[16px]"
          />
          <div
            onMouseDown={(ev) => {
              ev.preventDefault()
              inputRef.current?.focus()
            }}
            data-smooth={smooth && !done ? '' : undefined}
            className="typing-box book-page relative cursor-text select-none rounded-[4px] px-6 py-6 font-book text-lg leading-[1.9] sm:px-10 sm:text-xl"
          >
            {done ? (
              <div className="py-4 text-center font-sans">
                <p className="text-sm font-medium uppercase tracking-[0.14em] text-muted-foreground">Drill done</p>
                <p className="mt-2 text-5xl font-semibold tabular-nums text-primary">{Math.round(done.wpm)} <span className="text-xl font-normal text-muted-foreground">wpm</span></p>
                <p className="mt-2 text-muted-foreground tabular-nums">
                  {done.accuracy.toFixed(1)}% accuracy
                  {done.focusAccuracy !== null && <> · {done.focusAccuracy.toFixed(1)}% on your focus keys</>}
                </p>
                <Button className="mt-5" onClick={() => setRound((r) => r + 1)}><RotateCcw className="h-4 w-4" /> Another drill</Button>
              </div>
            ) : (
              e && (
                <>
                  <DrillText engine={e} focus={focusSet} caretRef={caretRef} />
                  {smooth && <SmoothCaret target={caretRef} state={e.extra > 0 ? 'miss' : undefined} />}
                </>
              )
            )}
          </div>
          {!done && <p className="mt-3 text-center text-xs text-muted-foreground">Mistakes turn red: keep going, or Backspace to fix them.</p>}
        </div>
      )}
    </div>
  )
}

function DrillText({ engine, focus, caretRef }: { engine: RaceEngine; focus: Set<string>; caretRef: React.Ref<HTMLSpanElement> }) {
  const out: React.ReactNode[] = []
  for (let p = 0; p < engine.total; p++) {
    const ch = engine.charAt(p)!
    const typed = p < engine.cursor
    const isFocus = focus.has(ch.toLowerCase())
    out.push(
      <span
        key={p}
        ref={p === engine.cursor ? caretRef : undefined}
        className={cn(
          typed ? (engine.isWrong(p) ? 'wrong' : 'done') : p === engine.cursor ? cn('caret', engine.extra > 0 && 'caret-miss') : 'todo',
          !typed && isFocus && 'underline decoration-primary/60 decoration-2 underline-offset-4'
        )}
      >
        {ch}
      </span>
    )
  }
  return <p>{out}</p>
}
