// Per-key typing stats: miss rates, the weakest keys, and the bins the
// keyboard heatmap is coloured by.

export type KeyCounts = Record<string, [number, number]> // key -> [right, wrong]

export interface KeyRate {
  key: string
  presses: number
  misses: number
  /** misses / presses, 0-1 */
  rate: number
}

/** Fewer presses than this and a key's rate is too noisy to judge */
export const MIN_PRESSES = 20

export function keyRates(stats: KeyCounts): KeyRate[] {
  return Object.entries(stats)
    .map(([key, [h, m]]) => ({ key, presses: h + m, misses: m, rate: h + m > 0 ? m / (h + m) : 0 }))
    .filter((r) => r.presses > 0)
}

/** The keys you miss most often (with enough presses to be sure), worst first */
export function weakestKeys(stats: KeyCounts, n = 6, minPresses = MIN_PRESSES): KeyRate[] {
  return keyRates(stats)
    .filter((r) => r.presses >= minPresses && r.misses > 0 && r.key !== ' ')
    .sort((a, b) => b.rate - a.rate || b.misses - a.misses)
    .slice(0, n)
}

/** Heatmap bins by miss rate: 0 = under 1%, then 1-2%, 2-4%, 4-8%, 8%+ */
export const RATE_BINS = [0.01, 0.02, 0.04, 0.08]
export const BIN_LABELS = ['Under 1%', '1–2%', '2–4%', '4–8%', '8% or more']

export function rateBin(rate: number): number {
  let b = 0
  while (b < RATE_BINS.length && rate >= RATE_BINS[b]) b++
  return b
}

export function totals(stats: KeyCounts): { presses: number; misses: number } {
  let presses = 0
  let misses = 0
  for (const [h, m] of Object.values(stats)) {
    presses += h + m
    misses += m
  }
  return { presses, misses }
}
