'use client'

// Saves which keys a signed-in reader gets right and wrong (for the mistake
// heatmap and drills), in small batches: every 30 seconds, when the page is
// hidden or closed, and when the typing engine is replaced.

import { useCallback, useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'

type Counts = Record<string, [number, number]>

export function useKeyStatsSync(enabled: boolean, drain: () => Counts) {
  const pending = useRef<Counts>({})
  const drainRef = useRef(drain)
  drainRef.current = drain

  const flush = useCallback(() => {
    if (!enabled) return
    const batch = pending.current
    for (const [k, [h, m]] of Object.entries(drainRef.current())) {
      const c = batch[k] ?? [0, 0]
      batch[k] = [c[0] + h, c[1] + m]
    }
    pending.current = {}
    if (Object.keys(batch).length === 0) return
    // Fails quietly until the premium migration is in place; counts are then dropped
    void supabase.rpc('add_key_stats', { p_stats: batch }).then(({ error }) => {
      if (error && !/function|does not exist|schema cache/i.test(error.message)) {
        // A network blip: keep the counts for next time
        for (const [k, [h, m]] of Object.entries(batch)) {
          const c = pending.current[k] ?? [0, 0]
          pending.current[k] = [c[0] + h, c[1] + m]
        }
      }
    })
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    const t = setInterval(flush, 30_000)
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [enabled, flush])

  return flush
}
