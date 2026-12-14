'use client'

// Race: type one famous passage as fast as you can against a few pacers.
// Or a timed test: type as much as you can in 15-120 seconds.
// Everything stays in the browser; personal bests live in localStorage.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Award, BookOpen, Flag, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { RaceEngine } from '@/lib/typing/raceEngine'
import { cn } from '@/lib/utils'
import { newlyEarned, raceBadges, type Badge } from '@/lib/progression'
import { dailyPassage, EMPTY_RACE, mergeAccountRaces, raceTotals, readRaceSaved, todayKey, writeRaceSaved, type RaceSaved } from '@/lib/raceStore'
import { useAccountRaces } from '@/hooks/useAccountRaces'
import { RaceExtras } from './RaceExtras'
import { RunChart, RunNumbers, ShareButton } from './RunResults'
import { TimedTest } from './TimedTest'
import { FriendsEntry } from './FriendsEntry'
import { PassageText } from './PassageText'
import { ModeSwitch, type RaceMode } from './ModeSwitch'
import { SmoothCaret } from '@/components/SmoothCaret'
import { RaceTrack, type Lane } from '@/components/RaceTrack'
import { sharePath } from '@/lib/share'
import { readSmoothCaret } from '@/lib/appearance'
import { summarizeRun, TIMED_DURATIONS, type KeyEvent, type RunSummary, type TimedDuration } from '@/lib/runStats'
import { fitToPace, pacerProgress, paceFrom, pickPassage, placeOf, raceWpm, type Passage } from '@/lib/race'

const COUNTDOWN = 3
// Faster than any human sustains: don't keep it as a personal best
const MAX_BELIEVABLE_WPM = 250

const PACERS = [
  { name: 'Bookworm', wpm: 35 },
  { name: 'Clerk', wpm: 60 },
  { name: 'Stenographer', wpm: 90 },
]

/** The passage cut to about 25 seconds at `pace` wpm. */
function sized(p: Passage, pace: number): Passage {
  return { ...p, text: fitToPace(p.text, pace) }
}

type Phase = 'ready' | 'countdown' | 'racing' | 'done'

interface Result {
  wpm: number
  accuracy: number
  seconds: number
  place: number
  newBest: boolean
  previousBest: number
  badges: Badge[]
  /** Today's challenge: your best on it before this race, or null if this wasn't it */
  daily: { previous: number } | null
  summary: RunSummary
}

export default function RaceClient({ passages }: { passages: Passage[] }) {
  // Each mode mounts fresh, so neither one's keyboard handling leaks into the other
  const [mode, setMode] = useState<RaceMode>('race')
  // Share links open a timed test of the shared length: /race?mode=timed&t=30
  const [timedLength, setTimedLength] = useState<TimedDuration | undefined>(undefined)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    if (q.get('mode') === 'timed') {
      const t = Number(q.get('t'))
      if ((TIMED_DURATIONS as readonly number[]).includes(t)) setTimedLength(t as TimedDuration)
      setMode('timed')
    } else if (q.get('mode') === 'friends') setMode('friends')
  }, [])
  const modeSwitch = <ModeSwitch mode={mode} onChange={setMode} />
  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      {mode === 'race' ? (
        <PassageRace passages={passages} modeSwitch={modeSwitch} />
      ) : mode === 'timed' ? (
        <TimedTest passages={passages} modeSwitch={modeSwitch} initialDuration={timedLength} />
      ) : (
        <>
          {modeSwitch}
          <FriendsEntry />
        </>
      )}
    </div>
  )
}

function PassageRace({ passages, modeSwitch }: { passages: Passage[]; modeSwitch: React.ReactNode }) {
  const [passage, setPassage] = useState<Passage>(passages[0])
  const [phase, setPhase] = useState<Phase>('ready')
  const [count, setCount] = useState(COUNTDOWN)
  const [now, setNow] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const [saved, setSaved] = useState<RaceSaved>(EMPTY_RACE)
  // Set after mount (it depends on the date, which the server may see differently)
  const [dailyId, setDailyId] = useState<string | null>(null)
  const [, setVersion] = useState(0)

  // The input handlers read these (state in a closure can be a render behind)
  const phaseRef = useRef<Phase>('ready')
  phaseRef.current = phase
  const countRef = useRef(COUNTDOWN)
  countRef.current = count

  const engineRef = useRef(newEngine(passages[0].text))
  const startedAt = useRef(0)
  // Every key with its time, for the speed graph
  const events = useRef<KeyEvent[]>([])
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const caretRef = useRef<HTMLSpanElement>(null)
  const [smooth, setSmooth] = useState(true)
  useEffect(() => setSmooth(readSmoothCaret()), [])
  const engine = engineRef.current

  // Latest results, kept even when device storage is off so badges count this visit
  const savedRef = useRef<RaceSaved>(EMPTY_RACE)
  savedRef.current = saved
  const { load: loadAccount, save: saveToAccount } = useAccountRaces()
  useEffect(() => {
    void loadAccount().then((acct) => acct && setSaved((cur) => mergeAccountRaces(cur, acct, todayKey())))
  }, [loadAccount])

  // Random first passage after mount (keeps server and client render equal)
  useEffect(() => {
    const s = readRaceSaved()
    setSaved(s)
    setDailyId(dailyPassage(passages, todayKey()).id)
    const pace = paceFrom(s.speeds)
    // A share link names its passage (/race?p=1342-0): race that one
    const wanted = passages.find((x) => x.id === new URLSearchParams(window.location.search).get('p'))
    const p = sized(wanted ?? pickPassage(passages, s.recent, Math.random, pace), pace)
    setPassage(p)
    engineRef.current = newEngine(p.text)
    setVersion((v) => v + 1)
  }, [passages])

  const pace = paceFrom(saved.speeds)
  const load = useCallback(
    (picked: Passage, full = false) => {
      // Always start from the full passage (the one in state may already be cut).
      // Daily challenges are raced in full; other races are cut to ~25 s.
      const original = passages.find((x) => x.id === picked.id) ?? picked
      const p = full ? original : sized(original, paceFrom(readRaceSaved().speeds))
      setPassage(p)
      engineRef.current = newEngine(p.text)
      events.current = []
      setResult(null)
      setPhase('ready')
      setCount(COUNTDOWN)
      setNow(0)
      setVersion((v) => v + 1)
      requestAnimationFrame(() => inputRef.current?.focus())
    },
    [passages]
  )
  const next = useCallback(
    () => load(pickPassage(passages, [...saved.recent, passage.id], Math.random, paceFrom(readRaceSaved().speeds))),
    [load, passages, saved.recent, passage.id]
  )
  // Again at the same length (a full daily stays full)
  const again = useCallback(
    () => load(passage, passages.find((x) => x.id === passage.id)?.text === passage.text),
    [load, passage, passages]
  )

  const start = useCallback(() => {
    if (phaseRef.current !== 'ready') return
    phaseRef.current = 'countdown'
    setPhase('countdown')
    setCount(COUNTDOWN)
    inputRef.current?.focus()
  }, [])

  const go = useCallback(() => {
    if (phaseRef.current === 'racing') return
    phaseRef.current = 'racing'
    startedAt.current = performance.now()
    events.current = []
    setNow(startedAt.current)
    setPhase('racing')
  }, [])

  // 3, 2, 1, go
  useEffect(() => {
    if (phase !== 'countdown') return
    if (count === 0) {
      go()
      return
    }
    const t = setTimeout(() => setCount((c) => c - 1), 700)
    return () => clearTimeout(t)
  }, [phase, count, go])

  // Clock for the pacers
  useEffect(() => {
    if (phase !== 'racing') return
    let raf = 0
    const tick = () => {
      setNow(performance.now())
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [phase])

  const finish = useCallback(() => {
    const e = engineRef.current
    const ms = performance.now() - startedAt.current
    // Only correct characters count, so mistakes left in cost you speed
    const wpm = raceWpm(e.correctChars, ms)
    const s = savedRef.current
    const believable = wpm <= MAX_BELIEVABLE_WPM
    const today = todayKey()
    // Only the full passage counts (the same one cut short in a normal race doesn't)
    const daily = dailyPassage(passages, today)
    const isDaily = passage.id === daily.id && passage.text === daily.text
    const dailyBefore = s.daily?.date === today ? s.daily.best : 0
    const nextSaved: RaceSaved = {
      best: believable ? Math.max(s.best, Math.round(wpm)) : s.best,
      races: s.races + 1,
      recent: [...s.recent.filter((id) => id !== passage.id), passage.id].slice(-12),
      speeds: believable ? [...s.speeds, Math.round(wpm)].slice(-10) : s.speeds,
      perfect: s.perfect + (believable && e.errors === 0 ? 1 : 0),
      daily: isDaily && believable ? { date: today, best: Math.max(dailyBefore, Math.round(wpm)) } : s.daily,
      timed: s.timed,
    }
    const r: Result = {
      wpm,
      accuracy: e.accuracy,
      seconds: ms / 1000,
      place: placeOf(wpm, PACERS.map((p) => p.wpm)),
      newBest: believable && wpm > s.best,
      previousBest: s.best,
      badges: newlyEarned(raceBadges(raceTotals(s)), raceBadges(raceTotals(nextSaved))),
      daily: isDaily ? { previous: dailyBefore } : null,
      summary: summarizeRun({
        events: events.current,
        durationMs: ms,
        correctChars: e.correctChars,
        typedChars: e.keystrokes,
        wrongChars: e.wrongChars,
        extraChars: e.extraTotal,
        accuracy: e.accuracy,
      }),
    }
    writeRaceSaved(nextSaved)
    setSaved(nextSaved)
    if (believable) {
      saveToAccount({
        kind: 'race', passage_id: passage.id, seconds: null, wpm, raw_wpm: r.summary.raw, accuracy: e.accuracy,
        consistency: r.summary.consistency, duration_ms: Math.round(ms), perfect: e.errors === 0, is_daily: isDaily,
      })
    }
    setResult(r)
    setPhase('done')
  }, [passage, passages, saveToAccount])

  // Typing (same hidden-textarea approach as the book page)
  useEffect(() => {
    const ta = inputRef.current
    if (!ta) return
    const reset = () => {
      ta.value = '    '
      ta.setSelectionRange(4, 4)
    }
    reset()
    const typeText = (text: string) => {
      const phaseNow = phaseRef.current
      if (phaseNow === 'ready') {
        start()
        return
      }
      // Jumping the gun on the last beat starts the race there and then
      // (the clock starts at that key, so it's no head start)
      if (phaseNow === 'countdown' && countRef.current <= 1) go()
      else if (phaseNow !== 'racing') return
      const e = engineRef.current
      for (const ch of text) {
        const r = e.insert(ch)
        if (r === 'end') break
        events.current.push({ t: performance.now() - startedAt.current, correct: e.correctChars, typed: true, error: r === 'wrong' || r === 'extra' })
      }
      setVersion((v) => v + 1)
      if (e.finished) finish()
    }
    const onBeforeInput = (ev: InputEvent) => {
      // Accented letters from dead keys arrive on compositionend instead
      if (ev.inputType === 'insertCompositionText') return
      ev.preventDefault()
      const e = engineRef.current
      switch (ev.inputType) {
        case 'insertText':
        case 'insertReplacementText':
          if (ev.data) typeText(ev.data)
          return
        case 'insertLineBreak':
        case 'insertParagraph':
          if (phaseRef.current === 'racing') typeText(' ')
          return
        case 'deleteContentBackward':
          if (phaseRef.current === 'racing' && e.backspace()) undo()
          return
        case 'deleteWordBackward':
        case 'deleteSoftLineBackward':
        case 'deleteHardLineBackward':
          if (phaseRef.current === 'racing' && e.deleteWord()) undo()
          return
      }
    }
    const undo = () => {
      events.current.push({ t: performance.now() - startedAt.current, correct: engineRef.current.correctChars, typed: false, error: false })
      setVersion((v) => v + 1)
    }
    const onCompositionEnd = (ev: CompositionEvent) => {
      if (ev.data) typeText(ev.data)
      reset()
    }
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Tab') ev.preventDefault()
      if (ev.key === 'Enter' && phaseRef.current === 'ready') {
        ev.preventDefault()
        start()
      }
    }
    const onInput = (ev: Event) => {
      if (!(ev as InputEvent).isComposing) reset()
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
  }, [start, finish, go])

  // Results screen shortcuts; typing anywhere focuses the input otherwise
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (phase === 'done') {
        if (ev.key === 'Enter') {
          ev.preventDefault()
          next()
        } else if (ev.key === 'Escape') again()
        return
      }
      if (ev.key === 'Escape') {
        again()
        return
      }
      const tag = (document.activeElement as HTMLElement | null)?.tagName
      if (document.activeElement === inputRef.current || tag === 'INPUT' || tag === 'SELECT') return
      if ((tag === 'BUTTON' || tag === 'A') && (ev.key === ' ' || ev.key === 'Enter') && document.activeElement?.matches(':focus-visible')) return
      if (ev.key.length === 1 && !ev.metaKey && !ev.ctrlKey && !ev.altKey) inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, next, again])

  const elapsed = phase === 'racing' ? now - startedAt.current : result ? result.seconds * 1000 : 0
  const len = passage.text.length
  const liveWpm = phase === 'racing' && elapsed > 1500 ? raceWpm(engine.correctChars, elapsed) : null
  const words = useMemo(() => passage.text.split(' ').length, [passage])

  // The ghost is the best from before this race
  const ghost = phase === 'done' && result ? result.previousBest : saved.best
  // Finish times decide places: yours from the result, the others' from their pace
  const finishMs = (wpm: number) => (len / 5 / wpm) * 60_000
  const racers: (Lane & { at: number | null })[] = [
    {
      key: 'you', name: 'You', kind: 'you', progress: engine.cursor / len,
      wpm: phase === 'done' && result ? result.wpm : liveWpm,
      at: phase === 'done' && result ? result.seconds * 1000 : null,
    },
    ...(ghost > 0 ? [{ key: 'ghost', name: 'Your best', kind: 'ghost' as const, progress: pacerProgress(ghost, elapsed, len), wpm: ghost, at: finishMs(ghost) }] : []),
    ...PACERS.map((p) => ({ key: p.name, name: p.name, kind: 'pacer' as const, progress: pacerProgress(p.wpm, elapsed, len), wpm: p.wpm, at: finishMs(p.wpm) })),
  ]
  const finishedAt = (r: (typeof racers)[number]) => (r.key === 'you' ? r.at : r.at !== null && r.at <= elapsed && elapsed > 0 ? r.at : null)
  const order = racers.filter((r) => finishedAt(r) !== null).sort((a, b) => finishedAt(a)! - finishedAt(b)!)
  const lanes: Lane[] = racers.map((r) => ({ ...r, place: finishedAt(r) !== null ? order.indexOf(r) + 1 : null }))

  return (
    <>
      {modeSwitch}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Race</h1>
          <p className="text-sm text-muted-foreground">
            A famous passage sized to about 25 seconds at your speed. Beat the pacers, then beat yourself.
          </p>
        </div>
        <div className="text-right text-sm text-muted-foreground tabular-nums">
          {saved.best > 0 && (
            <>
              Best <strong className="text-foreground">{saved.best} wpm</strong> · {saved.races} {saved.races === 1 ? 'race' : 'races'}
            </>
          )}
        </div>
      </div>

      {/* Lanes */}
      <RaceTrack lanes={lanes} className="mb-6" />

      {phase === 'done' && result ? (
        <Results result={result} passage={passage} words={words} onNext={next} onAgain={again} />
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
              if (phase === 'ready') start()
            }}
            data-smooth={smooth ? '' : undefined}
            className="typing-box book-page relative cursor-text select-none rounded-[4px] px-6 py-6 font-book text-lg leading-[1.9] sm:px-10 sm:text-xl"
          >
            <PassageText engine={engine} caretRef={caretRef} />
            {smooth && <SmoothCaret target={caretRef} state={engine.extra > 0 ? 'miss' : undefined} />}
            {phase !== 'racing' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-background/75 backdrop-blur-[2px]">
                {phase === 'countdown' ? (
                  <span className="font-display text-6xl font-semibold tabular-nums text-primary">{count || 'Go'}</span>
                ) : (
                  <>
                    <Button size="lg" onClick={start}>Start race</Button>
                    <span className="mt-3 text-sm text-muted-foreground">or press any key</span>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              From <span className="font-medium text-foreground">{passage.title}</span> by {passage.author} · {words} words,
              about {Math.round(raceSeconds(passage.text.length, pace))}s at{' '}
              <span title={saved.speeds.length ? 'Your average over your last few races' : 'Races resize to your speed after your first one'}>
                {saved.speeds.length ? `your pace (${pace} wpm)` : `${pace} wpm`}
              </span>
            </span>
            <span className="flex items-center gap-3">
              <span className="hidden text-xs sm:inline">Mistakes turn red: keep going, or Backspace to fix them</span>
              <span className="text-xs"><kbd className="kbd">Esc</kbd> restart</span>
              <Button variant="ghost" size="sm" onClick={next}>
                Different passage <ArrowRight className="h-4 w-4" />
              </Button>
            </span>
          </div>
        </div>
      )}

      {phase !== 'racing' && phase !== 'countdown' && (
        <RaceExtras
          saved={saved}
          daily={dailyId ? passages.find((p) => p.id === dailyId) ?? null : null}
          onRaceDaily={() => {
            const d = passages.find((p) => p.id === dailyId)
            if (d) load(d, true)
          }}
        />
      )}
    </>
  )
}

function raceSeconds(chars: number, wpm: number) {
  return (chars / 5 / wpm) * 60
}

function newEngine(text: string) {
  return new RaceEngine(text)
}

const PLACES = ['1st', '2nd', '3rd', '4th']

function Results({
  result, passage, words, onNext, onAgain,
}: {
  result: Result; passage: Passage; words: number; onNext: () => void; onAgain: () => void
}) {
  return (
    <div className="animate-fade-in rounded-xl border bg-card p-8 text-center shadow-sm">
      <p className="text-sm font-medium uppercase tracking-[0.14em] text-muted-foreground">
        {PLACES[result.place - 1]} place{result.newBest && result.previousBest > 0 ? ' · new personal best' : ''}
      </p>
      <div className="mt-3">
        <RunNumbers summary={result.summary} />
      </div>
      <p className="mt-4 text-sm text-muted-foreground tabular-nums">
        {words} words of {passage.title}
        {result.previousBest > 0 && !result.newBest && <> · best {result.previousBest} wpm</>}
      </p>
      {result.daily && (
        <p className="mt-3 text-sm font-medium text-primary">
          Today&apos;s challenge
          {Math.round(result.wpm) > result.daily.previous && result.daily.previous > 0
            ? ` · beat your earlier ${result.daily.previous} wpm`
            : result.daily.previous > 0
            ? ` · your best today is ${result.daily.previous} wpm`
            : ' · done! Come back tomorrow for a new one'}
        </p>
      )}
      <RunChart summary={result.summary} />
      {result.badges.length > 0 && (
        <div className="mx-auto mt-5 flex max-w-md flex-wrap justify-center gap-2">
          {result.badges.map((b) => (
            <span key={b.id} className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-sm font-medium text-primary" title={b.goal}>
              <Award className="h-4 w-4" /> New badge: {b.name}
            </span>
          ))}
        </div>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button onClick={onNext}>
          Next passage <ArrowRight className="h-4 w-4" />
        </Button>
        <Button variant="outline" onClick={onAgain}>
          <RotateCcw className="h-4 w-4" /> Race this one again
        </Button>
        <ShareButton
          text={
            result.daily
              ? `I did today's BookType challenge (${passage.title}) at ${Math.round(result.wpm)} WPM. Can you beat me?`
              : `I typed ${words} words of ${passage.title} at ${Math.round(result.wpm)} WPM on BookType. Can you beat me?`
          }
          path={sharePath({ kind: result.daily ? 'daily' : 'race', passageId: passage.id, wpm: result.wpm, accuracy: result.accuracy })}
        />
        <Button variant="ghost" asChild>
          <Link href={`/type/${passage.bookId}`}>
            <BookOpen className="h-4 w-4" /> Keep reading {passage.title.length > 30 ? 'the book' : passage.title}
          </Link>
        </Button>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        <kbd className="kbd">Enter</kbd> next passage · <kbd className="kbd">Esc</kbd> race again
      </p>
    </div>
  )
}
