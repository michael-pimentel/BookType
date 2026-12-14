'use client'

// Timed test: type as much as you can in 15, 30, 60 or 120 seconds. Passages
// keep streaming in, so the text never runs out; the clock starts on your
// first key. Speeds are always over the full duration.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SmoothCaret } from '@/components/SmoothCaret'
import { readSmoothCaret } from '@/lib/appearance'
import { pickPassage, raceWpm, type Passage } from '@/lib/race'
import { EMPTY_RACE, mergeAccountRaces, readRaceSaved, timedBest, todayKey, writeRaceSaved, type RaceSaved } from '@/lib/raceStore'
import { useAccountRaces } from '@/hooks/useAccountRaces'
import { DEFAULT_DURATION, summarizeRun, TIMED_DURATIONS, type KeyEvent, type RunSummary, type TimedDuration } from '@/lib/runStats'
import { RaceEngine } from '@/lib/typing/raceEngine'
import { PassageText } from './PassageText'
import { RunChart, RunNumbers, ShareButton } from './RunResults'
import { sharePath } from '@/lib/share'
import { Segmented } from './ModeSwitch'

// Keep at least this much untyped text ahead of the caret
const LOOKAHEAD = 300
// Faster than any human sustains: don't keep it as a personal best
const MAX_BELIEVABLE_WPM = 250
// Lines of text in view; the caret stays on the second one
const VISIBLE_LINES = 3
const LINE_HEIGHT = 1.9

type Phase = 'ready' | 'running' | 'done'

interface Result {
  summary: RunSummary
  previousBest: number
  newBest: boolean
}

export function TimedTest({
  passages, modeSwitch, initialDuration,
}: {
  passages: Passage[]; modeSwitch: React.ReactNode; initialDuration?: TimedDuration
}) {
  const [duration, setDuration] = useState<TimedDuration>(initialDuration ?? DEFAULT_DURATION)
  const [phase, setPhase] = useState<Phase>('ready')
  const [now, setNow] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const [saved, setSaved] = useState<RaceSaved>(EMPTY_RACE)
  // Latest results, kept even when device storage is off so bests count this visit
  const savedRef = useRef<RaceSaved>(EMPTY_RACE)
  savedRef.current = saved
  const account = useAccountRaces()
  const { load: loadAccount, save: saveToAccount } = account
  const [smooth, setSmooth] = useState(true)
  const [, setVersion] = useState(0)

  const phaseRef = useRef<Phase>('ready')
  phaseRef.current = phase
  const durationRef = useRef<TimedDuration>(duration)
  durationRef.current = duration
  const engineRef = useRef(new RaceEngine(passages[0].text))
  const used = useRef<string[]>([passages[0].id])
  const startedAt = useRef(0)
  const events = useRef<KeyEvent[]>([])
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const caretRef = useRef<HTMLSpanElement>(null)
  const engine = engineRef.current

  /** Add passages until there's LOOKAHEAD of text left to type */
  const topUp = useCallback(
    (e: RaceEngine) => {
      while (e.total - e.cursor < LOOKAHEAD) {
        const p = pickPassage(passages, used.current)
        used.current = [...used.current, p.id].slice(-Math.max(1, passages.length - 1))
        e.append(p.text)
      }
    },
    [passages]
  )

  const reset = useCallback(() => {
    used.current = []
    const e = new RaceEngine('')
    topUp(e)
    engineRef.current = e
    events.current = []
    phaseRef.current = 'ready'
    setPhase('ready')
    setResult(null)
    setNow(0)
    setVersion((v) => v + 1)
    if (scrollRef.current) scrollRef.current.scrollTop = 0
    requestAnimationFrame(() => inputRef.current?.focus())
  }, [topUp])

  // Random text and saved bests after mount (keeps server and client render equal)
  useEffect(() => {
    setSaved(readRaceSaved())
    setSmooth(readSmoothCaret())
    reset()
  }, [reset])

  // Bests saved to your account (signed in), merged in when they arrive
  useEffect(() => {
    void loadAccount().then((acct) => acct && setSaved((cur) => mergeAccountRaces(cur, acct, todayKey())))
  }, [loadAccount])

  const finish = useCallback(() => {
    if (phaseRef.current !== 'running') return
    phaseRef.current = 'done'
    const ms = durationRef.current * 1000
    const e = engineRef.current
    const summary = summarizeRun({
      events: events.current,
      durationMs: ms,
      correctChars: e.correctChars,
      typedChars: e.keystrokes,
      wrongChars: e.wrongChars,
      extraChars: e.extraTotal,
      accuracy: e.accuracy,
    })
    const s = savedRef.current
    const previousBest = timedBest(s, durationRef.current)
    const wpm = Math.round(summary.wpm)
    const newBest = summary.wpm <= MAX_BELIEVABLE_WPM && wpm > previousBest
    if (newBest) {
      const next: RaceSaved = { ...s, timed: { ...s.timed, [durationRef.current]: wpm } }
      writeRaceSaved(next) // does nothing if device storage is turned off
      setSaved(next)
    }
    if (summary.wpm <= MAX_BELIEVABLE_WPM) {
      saveToAccount({
        kind: 'timed', passage_id: null, seconds: durationRef.current, wpm: summary.wpm, raw_wpm: summary.raw,
        accuracy: summary.accuracy, consistency: summary.consistency, duration_ms: ms, perfect: summary.chars.incorrect === 0 && summary.chars.extra === 0, is_daily: false,
      })
    }
    setResult({ summary, previousBest, newBest })
    setPhase('done')
  }, [saveToAccount])

  // The clock: ends the test when time is up
  useEffect(() => {
    if (phase !== 'running') return
    let raf = 0
    const tick = () => {
      const t = performance.now()
      setNow(t)
      if (t - startedAt.current >= durationRef.current * 1000) finish()
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    // Animation frames stop in a background tab; a timer still ends the test
    const timer = setTimeout(finish, Math.max(0, startedAt.current + durationRef.current * 1000 - performance.now()))
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(timer)
    }
  }, [phase, finish])

  // Typing (the same hidden-textarea approach as the race)
  useEffect(() => {
    const ta = inputRef.current
    if (!ta) return
    const clear = () => {
      ta.value = '    '
      ta.setSelectionRange(4, 4)
    }
    clear()
    /** ms into the test, or null if it's over (and ends it) */
    const clock = (): number | null => {
      const t = performance.now() - startedAt.current
      if (t >= durationRef.current * 1000) {
        finish()
        return null
      }
      return t
    }
    const typeText = (text: string) => {
      if (phaseRef.current === 'done') return
      if (phaseRef.current === 'ready') {
        // The clock starts on the first key
        startedAt.current = performance.now()
        events.current = []
        phaseRef.current = 'running'
        setNow(startedAt.current)
        setPhase('running')
      }
      const e = engineRef.current
      for (const ch of text) {
        const t = clock()
        if (t === null) return
        const r = e.insert(ch)
        if (r === 'end') break
        events.current.push({ t, correct: e.correctChars, typed: true, error: r === 'wrong' || r === 'extra' })
      }
      topUp(e)
      setVersion((v) => v + 1)
    }
    const undo = (did: boolean) => {
      if (!did) return
      const t = clock()
      if (t === null) return
      events.current.push({ t, correct: engineRef.current.correctChars, typed: false, error: false })
      setVersion((v) => v + 1)
    }
    const onBeforeInput = (ev: InputEvent) => {
      // Accented letters from dead keys arrive on compositionend instead
      if (ev.inputType === 'insertCompositionText') return
      ev.preventDefault()
      const running = phaseRef.current === 'running'
      const e = engineRef.current
      switch (ev.inputType) {
        case 'insertText':
        case 'insertReplacementText':
          if (ev.data) typeText(ev.data)
          return
        case 'insertLineBreak':
        case 'insertParagraph':
          if (running) typeText(' ')
          return
        case 'deleteContentBackward':
          if (running) undo(e.backspace())
          return
        case 'deleteWordBackward':
        case 'deleteSoftLineBackward':
        case 'deleteHardLineBackward':
          if (running) undo(e.deleteWord())
          return
      }
    }
    const onCompositionEnd = (ev: CompositionEvent) => {
      if (ev.data) typeText(ev.data)
      clear()
    }
    const onInput = (ev: Event) => {
      if (!(ev as InputEvent).isComposing) clear()
    }
    ta.addEventListener('beforeinput', onBeforeInput)
    ta.addEventListener('compositionend', onCompositionEnd)
    ta.addEventListener('input', onInput)
    return () => {
      ta.removeEventListener('beforeinput', onBeforeInput)
      ta.removeEventListener('compositionend', onCompositionEnd)
      ta.removeEventListener('input', onInput)
    }
  }, [finish, topUp, phase])

  // Tab (or Esc) restarts from anywhere; Enter does on the results; typing
  // anywhere else focuses the input
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName
      // Tab still moves between buttons and links for keyboard users
      const onControl = tag === 'BUTTON' || tag === 'A'
      if ((ev.key === 'Tab' && !onControl) || ev.key === 'Escape' || (ev.key === 'Enter' && phaseRef.current === 'done' && !onControl)) {
        ev.preventDefault()
        reset()
        return
      }
      if (phaseRef.current === 'done') return
      if (document.activeElement === inputRef.current || tag === 'INPUT' || tag === 'SELECT') return
      if ((tag === 'BUTTON' || tag === 'A') && (ev.key === ' ' || ev.key === 'Enter') && document.activeElement?.matches(':focus-visible')) return
      if (ev.key.length === 1 && !ev.metaKey && !ev.ctrlKey && !ev.altKey) inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [reset])

  // Keep the caret on the second visible line: scroll a whole line at a time
  useLayoutEffect(() => {
    const box = scrollRef.current
    const caret = caretRef.current
    if (!box || !caret) return
    const lineH = parseFloat(getComputedStyle(box).lineHeight) || 1
    const line = Math.floor(caret.offsetTop / lineH)
    box.scrollTop = Math.max(0, line - 1) * lineH
  })

  const pickDuration = (d: TimedDuration) => {
    setDuration(d)
    durationRef.current = d
    reset()
  }

  const elapsed = phase === 'running' ? Math.max(0, now - startedAt.current) : 0
  const left = phase === 'running' ? Math.max(0, Math.ceil(duration - elapsed / 1000)) : duration
  const liveWpm = phase === 'running' && elapsed > 1000 ? raceWpm(engine.correctChars, elapsed) : null
  const best = timedBest(saved, duration)

  return (
    <>
      {modeSwitch}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Timed test</h1>
          <p className="text-sm text-muted-foreground">
            Type as much as you can before the clock runs out. Famous passages keep coming, one after another.
          </p>
        </div>
        <div className="text-right text-sm text-muted-foreground tabular-nums">
          {best > 0 && (
            <>
              Best at {duration}s <strong className="text-foreground">{best} wpm</strong>
            </>
          )}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Test length"
          value={duration}
          onChange={pickDuration}
          options={TIMED_DURATIONS.map((d) => ({ id: d, label: `${d}s` }))}
        />
        {phase !== 'done' && (
          <div className="flex items-baseline gap-5 tabular-nums">
            <span className="text-sm text-muted-foreground">{liveWpm === null ? '–' : `${Math.round(liveWpm)} wpm`}</span>
            <span className="font-display text-4xl font-semibold text-primary" aria-live="off" aria-label={`${left} seconds left`}>
              {left}
            </span>
          </div>
        )}
      </div>

      {phase === 'done' && result ? (
        <TimedResults result={result} duration={duration} onRestart={reset} />
      ) : (
        <div className="relative">
          <textarea
            ref={inputRef}
            aria-label="Typing input"
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
            className="absolute left-0 top-0 h-px w-px resize-none opacity-0 text-[16px]"
          />
          <div
            onMouseDown={(e) => {
              e.preventDefault()
              inputRef.current?.focus()
            }}
            data-smooth={smooth ? '' : undefined}
            className="typing-box book-page cursor-text select-none rounded-[4px] px-6 py-6 font-book text-lg sm:px-10 sm:text-xl"
          >
            <div
              ref={scrollRef}
              className="relative overflow-hidden"
              style={{ lineHeight: LINE_HEIGHT, height: `${VISIBLE_LINES * LINE_HEIGHT}em` }}
            >
              <PassageText engine={engine} caretRef={caretRef} />
              {smooth && <SmoothCaret target={caretRef} state={engine.extra > 0 ? 'miss' : undefined} blink={phase === 'ready'} />}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>{phase === 'ready' ? 'The clock starts on your first key.' : 'Mistakes turn red: keep going, or Backspace to fix them.'}</span>
            <span className="flex items-center gap-3">
              <span className="text-xs"><kbd className="kbd">Tab</kbd> restart</span>
              <Button variant="ghost" size="sm" onClick={reset}>
                <RotateCcw className="h-4 w-4" /> Restart
              </Button>
            </span>
          </div>
        </div>
      )}
    </>
  )
}

function TimedResults({ result, duration, onRestart }: { result: Result; duration: number; onRestart: () => void }) {
  const wpm = Math.round(result.summary.wpm)
  return (
    <div className="animate-fade-in rounded-xl border bg-card p-8 text-center shadow-sm">
      <p className="text-sm font-medium uppercase tracking-[0.14em] text-muted-foreground">
        {duration} second test
        {result.newBest ? (result.previousBest > 0 ? ' · new personal best' : ' · first result at this length') : ''}
      </p>
      <div className="mt-3">
        <RunNumbers summary={result.summary} />
      </div>
      {result.previousBest > 0 && !result.newBest && (
        <p className="mt-4 text-sm text-muted-foreground tabular-nums">Your best at {duration}s is {result.previousBest} wpm</p>
      )}
      {result.newBest && result.previousBest > 0 && (
        <p className="mt-4 text-sm font-medium text-primary tabular-nums">Up from {result.previousBest} wpm</p>
      )}
      <RunChart summary={result.summary} />
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button onClick={onRestart}>
          <RotateCcw className="h-4 w-4" /> Go again
        </Button>
        <ShareButton
          text={`I typed ${wpm} WPM with ${Math.round(result.summary.accuracy)}% accuracy in a ${duration}-second test on BookType. Can you beat me?`}
          path={sharePath({ kind: 'timed', seconds: duration, wpm: result.summary.wpm, accuracy: result.summary.accuracy })}
        />
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        <kbd className="kbd">Tab</kbd> or <kbd className="kbd">Enter</kbd> go again
      </p>
    </div>
  )
}
