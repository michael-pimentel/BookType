'use client'

// Keeps the server in step with the typing engine.
//  - Sends cumulative totals for the current session (idempotent, so retries
//    and duplicate sends are harmless).
//  - Saves a few seconds after typing pauses, and at least every 15 s while
//    typing continuously.
//  - On tab hide / close, sends with navigator.sendBeacon so the last few
//    seconds aren't lost.

import { useCallback, useEffect, useRef, useState } from 'react'

export interface SessionPayload {
  sessionId: string
  bookId: string
  startPosition: number
  endPosition: number
  keystrokes: number
  correctKeystrokes: number
  errors: number
  activeMs: number
  skippedChars: number
}

export type SyncStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict' | 'offline'

interface Options {
  enabled: boolean
  getPayload: () => SessionPayload | null
  onSaved?: (res: { position: number; justCompleted: boolean }) => void
  onConflict?: (serverPosition: number) => void
}

const IDLE_SAVE_MS = 3000
const MAX_INTERVAL_MS = 15000

function sameTotals(a: SessionPayload | null, b: SessionPayload) {
  return (
    !!a && a.sessionId === b.sessionId && a.endPosition === b.endPosition &&
    a.keystrokes === b.keystrokes && a.activeMs === b.activeMs && a.skippedChars === b.skippedChars
  )
}

export function useSessionSync({ enabled, getPayload, onSaved, onConflict }: Options) {
  const [status, setStatus] = useState<SyncStatus>('idle')
  const lastSent = useRef<SessionPayload | null>(null)
  const inFlight = useRef<Promise<void> | null>(null)
  const dirty = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastFlushAt = useRef(Date.now())
  const retryDelay = useRef(2000)
  const halted = useRef(false)

  const cb = useRef({ getPayload, onSaved, onConflict })
  cb.current = { getPayload, onSaved, onConflict }

  const send = useCallback(async (): Promise<void> => {
    if (!enabled || halted.current) return
    const payload = cb.current.getPayload()
    if (!payload || (payload.keystrokes === 0 && payload.skippedChars === 0) || sameTotals(lastSent.current, payload)) {
      dirty.current = false
      return
    }
    dirty.current = false
    lastFlushAt.current = Date.now()
    setStatus('saving')
    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        lastSent.current = payload
        retryDelay.current = 2000
        setStatus(dirty.current ? 'pending' : 'saved')
        cb.current.onSaved?.(json.data)
      } else if (res.status === 409) {
        halted.current = true
        setStatus('conflict')
        cb.current.onConflict?.(json.position ?? 0)
      } else if (res.status === 401 || res.status === 422 || res.status === 404) {
        halted.current = true
        setStatus('error')
      } else {
        throw new Error(json.error || `HTTP ${res.status}`)
      }
    } catch {
      setStatus(navigator.onLine ? 'error' : 'offline')
      dirty.current = true
      const delay = retryDelay.current
      retryDelay.current = Math.min(delay * 2, 60000)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), delay)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled])

  const flush = useCallback(async (): Promise<void> => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
    if (inFlight.current) {
      dirty.current = true
      await inFlight.current
    }
    const p = send().finally(() => {
      inFlight.current = null
    })
    inFlight.current = p
    await p
    if (dirty.current && !halted.current && !timer.current) {
      timer.current = setTimeout(() => void flush(), IDLE_SAVE_MS)
    }
  }, [send])

  /** Call after every keystroke */
  const schedule = useCallback(() => {
    if (!enabled || halted.current) return
    dirty.current = true
    setStatus((s) => (s === 'saving' ? s : 'pending'))
    if (Date.now() - lastFlushAt.current > MAX_INTERVAL_MS) {
      void flush()
      return
    }
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), IDLE_SAVE_MS)
  }, [enabled, flush])

  // Last-chance save when the tab is hidden or closed
  useEffect(() => {
    if (!enabled) return
    const beacon = () => {
      if (halted.current) return
      const payload = cb.current.getPayload()
      if (!payload || (payload.keystrokes === 0 && payload.skippedChars === 0) || sameTotals(lastSent.current, payload)) return
      const ok = navigator.sendBeacon?.('/api/sessions', new Blob([JSON.stringify(payload)], { type: 'application/json' }))
      if (ok) lastSent.current = payload
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') beacon()
    }
    window.addEventListener('pagehide', beacon)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', beacon)
      document.removeEventListener('visibilitychange', onVisibility)
      // Navigating away inside the app (component unmount)
      beacon()
      if (timer.current) clearTimeout(timer.current)
    }
  }, [enabled])

  /** Start syncing a fresh session (after restart / rotation) */
  const resetSession = useCallback(() => {
    lastSent.current = null
    halted.current = false
    dirty.current = false
    setStatus('idle')
  }, [])

  return { status, schedule, flush, resetSession }
}
