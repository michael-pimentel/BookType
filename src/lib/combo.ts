// The combo heats up in stages: each one makes the flame bigger, faster and
// brighter, and warms the page around the text.

export interface Heat {
  /** 0 = cold (no flame) … 5 = blazing */
  level: number
  name: string
  /** Combo where this stage starts, and where the next one does (null at the top) */
  from: number
  next: number | null
}

const STAGES: [number, string][] = [
  [0, ''],
  [10, 'Warming up'],
  [25, 'Heating up'],
  [50, 'On a roll'],
  [100, 'On fire'],
  [200, 'Blazing'],
]

export function heatFor(combo: number): Heat {
  let i = 0
  while (i + 1 < STAGES.length && combo >= STAGES[i + 1][0]) i++
  return { level: i, name: STAGES[i][1], from: STAGES[i][0], next: i + 1 < STAGES.length ? STAGES[i + 1][0] : null }
}

/** 0–1 of the way to the next stage (1 at the top) */
export function heatProgress(combo: number): number {
  const h = heatFor(combo)
  return h.next === null ? 1 : (combo - h.from) / (h.next - h.from)
}
