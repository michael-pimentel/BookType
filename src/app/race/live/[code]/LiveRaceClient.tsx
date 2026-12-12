'use client'

// A live race room: share the link, everyone who opens it shows up in the
// lobby, the host starts a countdown and you all type the same passage while
// watching each other move down the track. Runs on Supabase Realtime only
// (presence = who's here, broadcast = start and progress), so guests can join.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, Copy, Crown, Loader2, Pencil, Play, Share2, Users } from 'lucide-react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { RaceEngine } from '@/lib/typing/raceEngine'
import { fitToPace, pickPassage, raceWpm, type Passage } from '@/lib/race'
import { cleanName, guestName, hostOf, standings, type RacerProgress, type RoomMember } from '@/lib/liveRace'
import { RaceTrack, type Lane } from '@/components/RaceTrack'
import { PassageText } from '../../PassageText'
import { SmoothCaret } from '@/components/SmoothCaret'
import { readSmoothCaret } from '@/lib/appearance'
import { useAccountRaces } from '@/hooks/useAccountRaces'
import { cn } from '@/lib/utils'

type Phase = 'lobby' | 'countdown' | 'racing' | 'done'

/** Room races are sized for a mixed group: about 30 s at 55 wpm */
const ROOM_PACE = 55
const COUNTDOWN_MS = 3000
const SEND_EVERY_MS = 200
const NAME_KEY = 'bt_race_name'
const GUEST_ID_KEY = 'bt_race_guest'

interface StartMessage {
  round: number
  passageId: string
  text: string
  title: string
  author: string
}

export default function LiveRaceClient({ code, passages }: { code: string; passages: Passage[] }) {
  const { user, profile } = useAuth()

  // ---- who I am ---------------------------------------------------------------
  // A guest keeps one id for the whole browser tab, so a refresh doesn't make a new racer
  const myId = useMemo(() => {
    if (user?.id) return user.id
    try {
      const saved = sessionStorage.getItem(GUEST_ID_KEY)
      if (saved) return saved
      const id = `guest-${crypto.randomUUID()}`
      sessionStorage.setItem(GUEST_ID_KEY, id)
      return id
    } catch {
      return `guest-${crypto.randomUUID()}`
    }
  }, [user?.id])
  const joinedAt = useRef(Date.now())
  const [name, setName] = useState('')
  const [editingName, setEditingName] = useState(false)
  useEffect(() => {
    if (profile) {
      setName(profile.display_name || profile.username)
      return
    }
    let saved = ''
    try {
      saved = sessionStorage.getItem(NAME_KEY) ?? ''
    } catch {}
    setName((n) => n || saved || guestName())
  }, [profile])
  const avatar = profile?.avatar_url ?? null

  // ---- the room ---------------------------------------------------------------
  const channelRef = useRef<RealtimeChannel | null>(null)
  const [connected, setConnected] = useState(false)
  const [members, setMembers] = useState<RoomMember[]>([])
  const [racers, setRacers] = useState<Record<string, RacerProgress & { name: string }>>({})
  const isHost = hostOf(members) === myId

  // ---- the round --------------------------------------------------------------
  const [phase, setPhase] = useState<Phase>('lobby')
  const phaseRef = useRef<Phase>('lobby')
  phaseRef.current = phase
  const [round, setRound] = useState<StartMessage | null>(null)
  const roundRef = useRef<StartMessage | null>(null)
  roundRef.current = round
  /** I'm in the race on screen (not someone who joined while it was running) */
  const [inRound, setInRound] = useState(false)
  const engineRef = useRef(new RaceEngine(' '))
  const startedAt = useRef(0)
  const [, setVersion] = useState(0)
  const [now, setNow] = useState(0)
  const lastSent = useRef(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const caretRef = useRef<HTMLSpanElement>(null)
  const [smooth, setSmooth] = useState(true)
  useEffect(() => setSmooth(readSmoothCaret()), [])
  const { save: saveToAccount } = useAccountRaces()

  const nameRef = useRef(name)
  nameRef.current = name

  const sendProgress = useCallback(
    (force = false) => {
      const ch = channelRef.current
      const r = roundRef.current
      if (!ch || !r) return
      const t = performance.now()
      if (!force && t - lastSent.current < SEND_EVERY_MS) return
      lastSent.current = t
      const e = engineRef.current
      const elapsed = t - startedAt.current
      const mine: RacerProgress & { name: string } = {
        id: myId,
        name: nameRef.current,
        round: r.round,
        progress: e.cursor / Math.max(1, e.total),
        wpm: elapsed > 1500 ? raceWpm(e.correctChars, elapsed) : null,
        accuracy: e.accuracy,
        finishMs: e.finished ? Math.round(elapsed) : null,
      }
      setRacers((cur) => ({ ...cur, [myId]: mine }))
      void ch.send({ type: 'broadcast', event: 'progress', payload: mine })
    },
    [myId]
  )

  const beginRound = useCallback(
    (msg: StartMessage) => {
      setRound(msg)
      roundRef.current = msg
      engineRef.current = new RaceEngine(msg.text)
      setRacers({})
      setInRound(true)
      setPhase('countdown')
      setTimeout(() => {
        startedAt.current = performance.now()
        setNow(startedAt.current)
        setPhase('racing')
        phaseRef.current = 'racing'
        sendProgress(true)
        requestAnimationFrame(() => inputRef.current?.focus())
      }, COUNTDOWN_MS)
    },
    [sendProgress]
  )

  // Join the room
  useEffect(() => {
    if (!name) return
    const ch = supabase.channel(`bt-race-${code}`, { config: { presence: { key: myId }, broadcast: { self: false } } })
    channelRef.current = ch
    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState<RoomMember>()
      setMembers(Object.values(state).map((metas) => metas[0]).filter(Boolean))
    })
    ch.on('broadcast', { event: 'start' }, ({ payload }) => beginRound(payload as StartMessage))
    ch.on('broadcast', { event: 'progress' }, ({ payload }) => {
      const p = payload as RacerProgress & { name: string }
      // Progress from the race on screen, or the one running when you joined
      if (roundRef.current && p.round !== roundRef.current.round) return
      setRacers((cur) => ({ ...cur, [p.id]: p }))
    })
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        setConnected(true)
        void ch.track({ id: myId, name: nameRef.current, avatar, joinedAt: joinedAt.current } satisfies RoomMember)
      }
    })
    return () => {
      setConnected(false)
      void supabase.removeChannel(ch)
      channelRef.current = null
    }
    // Re-joins only for a new room or identity; name changes re-track below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, myId, !!name, beginRound])

  // A new name: tell the room
  useEffect(() => {
    const ch = channelRef.current
    if (!ch || !connected || !name) return
    void ch.track({ id: myId, name, avatar, joinedAt: joinedAt.current } satisfies RoomMember)
    if (!user) {
      try {
        sessionStorage.setItem(NAME_KEY, name)
      } catch {}
    }
  }, [name, connected, myId, avatar, user])

  // Host: start a round for everyone
  const startRound = useCallback(() => {
    const ch = channelRef.current
    if (!ch || !isHost) return
    const p = pickPassage(passages, round ? [round.passageId] : [], Math.random, ROOM_PACE)
    const msg: StartMessage = {
      round: (round?.round ?? 0) + 1,
      passageId: p.id,
      text: fitToPace(p.text, ROOM_PACE),
      title: p.title,
      author: p.author,
    }
    void ch.send({ type: 'broadcast', event: 'start', payload: msg })
    beginRound(msg)
  }, [isHost, passages, round, beginRound])

  // Clock for the live speed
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
    if (phaseRef.current !== 'racing') return
    phaseRef.current = 'done'
    setPhase('done')
    sendProgress(true)
    const e = engineRef.current
    const ms = performance.now() - startedAt.current
    const wpm = raceWpm(e.correctChars, ms)
    if (wpm <= 250 && roundRef.current) {
      saveToAccount({
        kind: 'race', passage_id: roundRef.current.passageId, seconds: null, wpm, raw_wpm: null, accuracy: e.accuracy,
        consistency: null, duration_ms: Math.round(ms), perfect: e.errors === 0, is_daily: false,
      })
    }
  }, [sendProgress, saveToAccount])

  // The typing box only exists while you're in a race
  const boxShown = !!round && inRound && phase !== 'lobby'

  // Typing (the same hidden-textarea approach as the other typing pages)
  useEffect(() => {
    const ta = inputRef.current
    if (!ta) return
    const reset = () => {
      ta.value = '    '
      ta.setSelectionRange(4, 4)
    }
    reset()
    const typeText = (text: string) => {
      if (phaseRef.current !== 'racing') return
      const e = engineRef.current
      for (const ch of text) if (e.insert(ch) === 'end') break
      setVersion((v) => v + 1)
      if (e.finished) finish()
      else sendProgress()
    }
    const onBeforeInput = (ev: InputEvent) => {
      if (ev.inputType === 'insertCompositionText') return
      ev.preventDefault()
      const e = engineRef.current
      if (phaseRef.current !== 'racing') return
      switch (ev.inputType) {
        case 'insertText':
        case 'insertReplacementText':
          if (ev.data) typeText(ev.data)
          return
        case 'insertLineBreak':
        case 'insertParagraph':
          typeText(' ')
          return
        case 'deleteContentBackward':
          if (e.backspace()) setVersion((v) => v + 1)
          return
        case 'deleteWordBackward':
        case 'deleteSoftLineBackward':
        case 'deleteHardLineBackward':
          if (e.deleteWord()) setVersion((v) => v + 1)
          return
      }
    }
    const onCompositionEnd = (ev: CompositionEvent) => {
      if (ev.data) typeText(ev.data)
      reset()
    }
    const onInput = (ev: Event) => {
      if (!(ev as InputEvent).isComposing) reset()
    }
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
  }, [finish, sendProgress, boxShown])

  // Typing anywhere during the race goes to the input
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (phaseRef.current !== 'racing' || document.activeElement === inputRef.current) return
      const tag = (document.activeElement as HTMLElement | null)?.tagName
      if (tag === 'INPUT') return
      if (ev.key.length === 1 && !ev.metaKey && !ev.ctrlKey && !ev.altKey) inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ---- what's on screen ---------------------------------------------------------
  const engine = engineRef.current
  const elapsed = phase === 'racing' ? now - startedAt.current : 0
  const here = new Set(members.map((m) => m.id))
  const ranked = standings(Object.values(racers))
  const finishers = ranked.filter((r) => r.finishMs !== null)
  // Shown for your race, or the one already running when you joined
  const lanes: Lane[] = ranked.length > 0
    ? [
        // Everyone in this round, you first; people who are here but not racing aren't shown
        ...ranked
          .filter((r) => r.id === myId)
          .concat(ranked.filter((r) => r.id !== myId))
          .map((r) => ({
            key: r.id,
            name: r.name,
            kind: r.id === myId ? ('you' as const) : ('friend' as const),
            progress: r.id === myId && phase === 'racing' ? engine.cursor / Math.max(1, engine.total) : r.progress,
            wpm: r.id === myId && phase === 'racing' && elapsed > 1500 ? raceWpm(engine.correctChars, elapsed) : r.wpm,
            place: r.finishMs !== null ? finishers.indexOf(r) + 1 : null,
            gone: !here.has(r.id),
          })),
      ]
    : []
  const everyoneDone = ranked.length > 0 && ranked.every((r) => r.finishMs !== null || !here.has(r.id))
  const roomLink = typeof window !== 'undefined' ? `${window.location.origin}/race/live/${code}` : `/race/live/${code}`

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <Link href="/race" className="mb-3 inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-1 h-4 w-4" /> Race
      </Link>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Race with friends</h1>
          <p className="text-sm text-muted-foreground">
            Room <span className="font-mono font-semibold tracking-wider text-foreground">{code.toUpperCase()}</span> · send the link, then
            the host starts the race for everyone.
          </p>
        </div>
        <InviteButtons link={roomLink} />
      </div>

      {/* Who's here */}
      <section className="mb-6 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Users className="h-4 w-4 text-muted-foreground" /> In the room
            <span className="text-sm font-normal text-muted-foreground">{members.length}</span>
          </h2>
          {!connected && (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Connecting
            </span>
          )}
        </div>
        <ul className="flex flex-wrap gap-2">
          {members.map((m) => (
            <li
              key={m.id}
              className={cn('flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm', m.id === myId ? 'border-primary/40 bg-primary/5' : 'bg-background')}
            >
              {hostOf(members) === m.id && <Crown className="h-3.5 w-3.5 text-gilt-ink" aria-label="Host" />}
              <span className="max-w-[12rem] truncate">{m.name}</span>
              {m.id === myId && !user && !editingName && (
                <button type="button" onClick={() => setEditingName(true)} className="text-muted-foreground hover:text-foreground" aria-label="Change your name">
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {editingName && (
          <form
            className="mt-3 flex max-w-sm gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const v = cleanName(new FormData(e.currentTarget).get('name')?.toString() ?? '')
              if (v) setName(v)
              setEditingName(false)
            }}
          >
            <label htmlFor="race-name" className="sr-only">Your name</label>
            <Input id="race-name" name="name" defaultValue={name} maxLength={24} autoFocus />
            <Button type="submit" size="sm">Save</Button>
          </form>
        )}
        {members.length <= 1 && connected && (
          <p className="mt-3 text-sm text-muted-foreground">Nobody else yet. Send the link to a friend; they don&apos;t need an account.</p>
        )}
      </section>

      {lanes.length > 0 && <RaceTrack lanes={lanes} className="mb-6" />}

      {/* The race */}
      {boxShown && round ? (
        <div className="relative">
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
            onMouseDown={(e) => {
              e.preventDefault()
              inputRef.current?.focus()
            }}
            data-smooth={smooth ? '' : undefined}
            className="typing-box book-page relative cursor-text select-none rounded-[4px] px-6 py-6 font-book text-lg leading-[1.9] sm:px-10 sm:text-xl"
          >
            <PassageText engine={engine} caretRef={caretRef} />
            {smooth && phase === 'racing' && <SmoothCaret target={caretRef} state={engine.extra > 0 ? 'miss' : undefined} />}
            {phase === 'countdown' && <Countdown />}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            From <span className="font-medium text-foreground">{round.title}</span> by {round.author}
          </p>
        </div>
      ) : null}

      {/* Lobby, waiting and results */}
      <div className="mt-6">
        {phase === 'done' && round && (
          <Podium ranked={ranked} myId={myId} />
        )}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-center">
          {(phase === 'lobby' || phase === 'done') &&
            (isHost ? (
              phase === 'done' && !everyoneDone ? (
                <p className="flex flex-wrap items-center justify-center gap-2 text-sm text-muted-foreground">
                  Waiting for the others to finish…
                  <Button variant="ghost" size="sm" onClick={startRound}>Start the next one anyway</Button>
                </p>
              ) : (
                <Button size="lg" onClick={startRound} disabled={!connected}>
                  <Play className="h-4 w-4" /> {round ? 'Next race' : 'Start the race'}
                </Button>
              )
            ) : (
              <p className="text-sm text-muted-foreground">
                {phase === 'done' && !everyoneDone
                  ? 'Waiting for the others to finish…'
                  : `Waiting for ${members.find((m) => m.id === hostOf(members))?.name ?? 'the host'} to start${round ? ' the next race' : ''}…`}
              </p>
            ))}
          {phase === 'lobby' && !inRound && ranked.length > 0 && !everyoneDone && (
            <p className="w-full text-sm text-muted-foreground">A race is on. You&apos;re in the next one.</p>
          )}
        </div>
        {phase === 'done' && !user && (
          <div className="mx-auto mt-6 max-w-md rounded-2xl bg-[#2B2118] p-5 text-center text-[#F4ECDD] dark:border dark:bg-card dark:text-foreground">
            <p className="font-display text-lg font-semibold">Keep this race</p>
            <p className="mt-1 text-sm opacity-85">Make a free account to save your races, earn badges and get on the leaderboard.</p>
            <Button asChild size="sm" className="mt-3 bg-gilt text-gilt-foreground hover:bg-gilt/90">
              <Link href={`/login?mode=signup&next=${encodeURIComponent(`/race/live/${code}`)}`}>Sign up free</Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

function Countdown() {
  const [n, setN] = useState(3)
  useEffect(() => {
    const t = setInterval(() => setN((x) => x - 1), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="absolute inset-0 flex items-center justify-center rounded-[4px] bg-background/75 backdrop-blur-[2px]">
      <span key={n} className="animate-fade-in font-display text-7xl font-semibold tabular-nums text-primary">{n > 0 ? n : 'Go'}</span>
    </div>
  )
}

function Podium({ ranked, myId }: { ranked: (RacerProgress & { name: string })[]; myId: string }) {
  const done = ranked.filter((r) => r.finishMs !== null)
  const top = done.slice(0, 3)
  const heights = ['h-24', 'h-16', 'h-12']
  const order = [1, 0, 2].filter((i) => top[i]) // 2nd, 1st, 3rd
  const me = ranked.findIndex((r) => r.id === myId)
  return (
    <section className="rounded-2xl border bg-card p-6 text-center shadow-sm">
      <p className="text-sm font-medium uppercase tracking-[0.14em] text-muted-foreground">
        {me >= 0 && ranked[me].finishMs !== null ? `You came ${me + 1}${['st', 'nd', 'rd'][me] ?? 'th'}` : 'Results'}
      </p>
      <div className="mx-auto mt-5 flex max-w-md items-end justify-center gap-3">
        {order.map((i) => (
          <div key={top[i].id} className="flex w-28 flex-col items-center">
            <span className={cn('max-w-full truncate text-sm', top[i].id === myId ? 'font-semibold' : 'text-muted-foreground')}>{top[i].name}</span>
            <span className="font-display text-2xl font-semibold tabular-nums">{top[i].wpm === null ? '–' : Math.round(top[i].wpm!)}</span>
            <span className="mb-1 text-xs text-muted-foreground">wpm</span>
            <div
              className={cn(
                'flex w-full items-start justify-center rounded-t-lg pt-2 font-display text-xl font-semibold',
                heights[i],
                i === 0 ? 'bg-gilt text-gilt-foreground' : i === 1 ? 'bg-[#C9CED6] text-[#2B2118]' : 'bg-[#C98B5A] text-[#2B2118]'
              )}
            >
              {i + 1}
            </div>
          </div>
        ))}
      </div>
      {ranked.length > 3 && (
        <ol start={4} className="mx-auto mt-4 max-w-xs space-y-1 text-left text-sm text-muted-foreground">
          {ranked.slice(3).map((r) => (
            <li key={r.id} className="flex justify-between">
              <span className="truncate">{r.name}</span>
              <span className="tabular-nums">{r.finishMs !== null && r.wpm !== null ? `${Math.round(r.wpm)} wpm` : `${Math.round(r.progress * 100)}%`}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function InviteButtons({ link }: { link: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }
  const share = async () => {
    try {
      await navigator.share({ title: 'Race me on BookType', text: 'Race me typing a famous passage on BookType!', url: link })
    } catch {}
  }
  return (
    <div className="flex gap-2">
      <Button variant="outline" onClick={copy}>
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? 'Copied' : 'Copy invite link'}
      </Button>
      {typeof navigator !== 'undefined' && 'share' in navigator && (
        <Button variant="outline" size="icon" onClick={share} aria-label="Share invite link">
          <Share2 className="h-4 w-4" />
        </Button>
      )}
    </div>
  )
}
