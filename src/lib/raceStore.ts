// Race results kept in this browser (races aren't saved to an account yet)

import type { RaceTotals } from '@/lib/progression'
import { deviceStorageAllowed } from '@/lib/consent'

export const RACE_STORE_KEY = 'bt_race'

export interface RaceSaved {
  best: number
  races: number
  recent: string[] // passage ids, newest last
  speeds: number[] // recent race speeds, newest last: sets how long races are
  perfect: number // races with no wrong keys
}

export const EMPTY_RACE: RaceSaved = { best: 0, races: 0, recent: [], speeds: [], perfect: 0 }

export function readRaceSaved(): RaceSaved {
  try {
    const s = JSON.parse(localStorage.getItem(RACE_STORE_KEY) || 'null')
    if (s && typeof s.best === 'number' && typeof s.races === 'number' && Array.isArray(s.recent)) {
      const speeds = Array.isArray(s.speeds) ? s.speeds.filter((n: unknown) => typeof n === 'number' && n > 0) : []
      const perfect = typeof s.perfect === 'number' && s.perfect >= 0 ? s.perfect : 0
      return { best: s.best, races: s.races, recent: s.recent, speeds, perfect }
    }
  } catch {}
  return { ...EMPTY_RACE }
}

export function writeRaceSaved(s: RaceSaved) {
  if (!deviceStorageAllowed()) return // turned off in cookie preferences
  try {
    localStorage.setItem(RACE_STORE_KEY, JSON.stringify(s))
  } catch {}
}

export const raceTotals = (s: RaceSaved): RaceTotals => ({ races: s.races, best: s.best, perfect: s.perfect })
