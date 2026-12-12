'use client'

import { useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { cleanRaceRow, parseAccountRaces, type AccountRaces, type RaceResultRow } from '@/lib/raceStore'

/**
 * Race results in your account: load the totals, and save a finished race.
 * Does nothing for guests, or before migration 006 has been run.
 */
export function useAccountRaces() {
  const { user } = useAuth()
  const userId = user?.id ?? null

  const load = useCallback(async (): Promise<AccountRaces | null> => {
    if (!userId) return null
    const { data, error } = await supabase.rpc('get_race_totals')
    return error ? null : parseAccountRaces(data)
  }, [userId])

  const save = useCallback(
    (row: RaceResultRow) => {
      if (!userId) return
      const clean = cleanRaceRow(row)
      if (clean) void supabase.from('race_results').insert(clean).then(() => {})
    },
    [userId]
  )

  return { signedIn: !!userId, load, save }
}
