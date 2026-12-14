'use client'

// The combo: a flame that starts as an ember and grows, flickers faster and
// glows brighter through each stage (lib/combo). A new stage pops; a broken
// combo fizzles with a short "Combo lost" note.

import { useEffect, useRef, useState } from 'react'
import { heatFor, heatProgress } from '@/lib/combo'
import { cn } from '@/lib/utils'

const SIZE = [0, 22, 30, 38, 46, 56]
// Outer and inner flame colours, warmer and brighter as it heats up
const OUTER = ['', '#C96A3A', '#D9692C', '#E85D24', '#F0501C', '#F7471A']
const INNER = ['', '#E9B26A', '#F2BE5E', '#F7C948', '#FCD43B', '#FFE27A']
const SPEED = [0, 1.4, 1.1, 0.8, 0.55, 0.4] // seconds per flicker

function Flame({ level }: { level: number }) {
  const s = SIZE[level]
  return (
    <svg
      width={s}
      height={s * 1.25}
      viewBox="0 0 40 50"
      aria-hidden="true"
      className="combo-flame origin-bottom"
      style={{ ['--flicker' as string]: `${SPEED[level]}s`, filter: level >= 3 ? `drop-shadow(0 0 ${level * 3}px ${OUTER[level]}aa)` : undefined }}
    >
      <path d="M20 2c4 8 16 14 16 28a16 16 0 0 1-32 0c0-7 3-11 6-14 0 5 2 8 5 9-1-9 1-16 5-23z" fill={OUTER[level]} />
      <path className="combo-core" d="M20 22c3 5 8 8 8 15a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 1 4 3 5-1-5 0-9 1-12z" fill={INNER[level]} />
    </svg>
  )
}

/** Big version for the sidebar: flame, count, stage and a bar to the next stage */
export function ComboMeter({ combo, best }: { combo: number; best: number }) {
  const heat = heatFor(combo)
  const [pop, setPop] = useState(false)
  const [lost, setLost] = useState<number | null>(null)
  const prev = useRef({ combo, level: heat.level })

  useEffect(() => {
    const p = prev.current
    prev.current = { combo, level: heat.level }
    if (heat.level > p.level) {
      setPop(true)
      const t = setTimeout(() => setPop(false), 450)
      return () => clearTimeout(t)
    }
    if (combo === 0 && p.combo >= 10) {
      setLost(p.combo)
      const t = setTimeout(() => setLost(null), 1600)
      return () => clearTimeout(t)
    }
  }, [combo, heat.level])

  return (
    <div title={`Correct keys in a row. Your best this sitting: ${best}`} className="flex items-end gap-2">
      <div className={cn('flex h-[70px] w-14 items-end justify-center', pop && 'animate-[combo-pop_0.45s_ease-out]')}>
        {heat.level > 0 ? <Flame level={heat.level} /> : <span className="mb-1 h-2 w-2 rounded-full bg-muted-foreground/30" aria-hidden="true" />}
      </div>
      <div className="min-w-0 flex-1 pb-0.5">
        <div className="flex items-baseline gap-2">
          <span
            className={cn(
              'font-display text-[28px] font-semibold leading-none tabular-nums transition-colors',
              heat.level >= 4 ? 'text-[#E85D24]' : heat.level >= 2 ? 'text-gilt-ink' : 'text-foreground'
            )}
          >
            ×{combo}
          </span>
          <span className={cn('truncate text-xs', lost !== null ? 'animate-fade-in text-destructive' : 'text-muted-foreground')}>
            {lost !== null ? `Combo lost (×${lost})` : heat.name || 'in a row'}
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
          <div
            className="h-full rounded-full transition-[width] duration-200"
            style={{
              width: `${heatProgress(combo) * 100}%`,
              background: heat.level === 0 ? 'hsl(var(--muted-foreground) / 0.4)' : `linear-gradient(90deg, ${INNER[heat.level]}, ${OUTER[heat.level]})`,
            }}
          />
        </div>
        <div className="mt-1 text-[11px] text-muted-foreground tabular-nums">
          {heat.next !== null ? `${heat.next - combo} to ${heatFor(heat.next).name.toLowerCase()}` : `Best this sitting ×${best}`}
        </div>
      </div>
    </div>
  )
}

/** Small badge on the page itself, so you can feel it without looking away */
export function ComboBadge({ combo }: { combo: number }) {
  const heat = heatFor(combo)
  if (heat.level === 0) return null
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none flex items-end gap-1 rounded-full border bg-card/95 py-1 pl-2 pr-3 shadow-sm"
    >
      <div className="flex h-7 items-end" style={{ transform: `scale(${0.5 + heat.level * 0.06})`, transformOrigin: 'bottom' }}>
        <Flame level={heat.level} />
      </div>
      <span className="font-display text-sm font-semibold tabular-nums" style={{ color: OUTER[heat.level] }}>×{combo}</span>
    </div>
  )
}

/** How warm the page glows (CSS box-shadow) at this combo */
export function pageGlow(combo: number): string | undefined {
  const l = heatFor(combo).level
  if (l < 2) return undefined
  const a = [0, 0, 0.12, 0.2, 0.3, 0.42][l]
  return `0 0 0 1px rgba(232, 93, 36, ${a * 0.8}), 0 0 ${10 + l * 8}px rgba(232, 93, 36, ${a})`
}
