'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

/**
 * Reads the book aloud with the browser's built-in voices (Web Speech API):
 * each word is spoken as soon as you finish typing it (when you type the
 * space after it). If you type faster than the voice can talk, the words that
 * pile up are said together as one phrase, so it never falls behind.
 */

const PREFERRED = /natural|neural|premium|enhanced|google|samantha|daniel|karen|moira|serena|aria|jenny|guy/i
// More than this ahead of what was last spoken means you jumped (chapter, restart)
const JUMP = 400

export function speechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
}

/** What the voice should say for a piece of book text ('' = nothing). Exported for tests. */
export function speakable(raw: string): string {
  const t = raw
    .replace(/\[(illustration|footnote|sidenote)[^\]]*\]?/gi, ' ')
    .replace(/[_*#=|<>[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return /[a-z0-9]/i.test(t) ? t : ''
}

/**
 * Of the text typed since the last spoken word, how much is finished words?
 * Returns the length up to and including the last whitespace (0 = still
 * mid-word). Exported for tests.
 */
export function completedLength(typed: string): number {
  const m = typed.match(/[\s\S]*\s/)
  return m ? m[0].length : 0
}

/** English voices first (best-sounding ones on top), then everything else. */
export function sortVoices<V extends { name: string; lang: string }>(voices: V[]): V[] {
  const score = (v: V) =>
    (/^en[-_]/i.test(v.lang) ? 0 : 10) + (PREFERRED.test(v.name) ? 0 : 2) + (/^en[-_]us/i.test(v.lang) ? 0 : 1)
  return [...voices].sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name))
}

interface Options {
  enabled: boolean
  rate: number
  /** Chosen voice (voiceURI); empty = pick a good one automatically */
  voiceURI: string
  /** Caret position in the book */
  position: number
  /** Book text between two positions (only what's loaded) */
  slice: (from: number, to: number) => string
}

export function useReadAloud({ enabled, rate, voiceURI, position, slice }: Options) {
  const [supported, setSupported] = useState(false) // decided after mount, so SSR markup matches
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [speaking, setSpeaking] = useState(false)
  const spokenUntil = useRef(-1)
  const queued = useRef('') // words waiting while the voice is busy
  const busy = useRef(false)
  const token = useRef(0)

  useEffect(() => {
    if (!speechSupported()) return
    setSupported(true)
    const load = () => setVoices(sortVoices(window.speechSynthesis.getVoices()))
    load()
    window.speechSynthesis.addEventListener('voiceschanged', load)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', load)
  }, [])

  const voice = useMemo(() => voices.find((v) => v.voiceURI === voiceURI) ?? voices[0] ?? null, [voices, voiceURI])

  // Latest settings for callbacks that outlive a render
  const settings = useRef({ voice, rate })
  settings.current = { voice, rate }

  const say = useCallback((text: string) => {
    const u = new SpeechSynthesisUtterance(text)
    const { voice: v, rate: r } = settings.current
    if (v) u.voice = v
    u.lang = v?.lang ?? 'en-US'
    u.rate = r
    const mine = ++token.current
    busy.current = true
    setSpeaking(true)
    const done = () => {
      if (mine !== token.current) return
      const next = queued.current
      queued.current = ''
      if (next) {
        say(next) // everything typed meanwhile, as one phrase
      } else {
        busy.current = false
        setSpeaking(false)
      }
    }
    u.onend = done
    u.onerror = done
    window.speechSynthesis.speak(u)
  }, [])

  const stop = useCallback(() => {
    token.current++
    busy.current = false
    queued.current = ''
    spokenUntil.current = -1
    setSpeaking(false)
    if (speechSupported()) window.speechSynthesis.cancel()
  }, [])

  // Turning it off, or leaving the page, stops the voice
  useEffect(() => {
    if (!enabled) stop()
  }, [enabled, stop])
  useEffect(() => stop, [stop])

  useEffect(() => {
    if (!enabled || !speechSupported()) return
    // Just switched on, backspaced, or jumped to a chapter: start from here
    if (spokenUntil.current < 0 || position < spokenUntil.current || position > spokenUntil.current + JUMP) {
      spokenUntil.current = position
      return
    }
    const typed = slice(spokenUntil.current, position)
    const done = completedLength(typed)
    if (done === 0) return
    spokenUntil.current += done
    const words = speakable(typed.slice(0, done))
    if (!words) return
    if (busy.current) queued.current = queued.current ? `${queued.current} ${words}` : words
    else say(words)
  }, [enabled, position, slice, say])

  /** Say a short sample in a voice (used when picking one) */
  const preview = useCallback(
    (uri: string) => {
      if (!speechSupported()) return
      token.current++
      queued.current = ''
      busy.current = false
      setSpeaking(false)
      window.speechSynthesis.cancel()
      const v = voices.find((x) => x.voiceURI === uri)
      const u = new SpeechSynthesisUtterance("Hi! I'll read each word as you type it.")
      if (v) {
        u.voice = v
        u.lang = v.lang
      }
      u.rate = rate
      window.speechSynthesis.speak(u)
    },
    [voices, rate]
  )

  return { supported, voices, voice, speaking, preview, stop }
}
