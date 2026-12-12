'use client'

// Race or timed test, as a two-way switch at the top of the page.

import { Flag, Timer, Users } from 'lucide-react'
import { cn } from '@/lib/utils'

export type RaceMode = 'race' | 'timed' | 'friends'

const MODES: { id: RaceMode; label: string; icon: typeof Flag }[] = [
  { id: 'race', label: 'Race', icon: Flag },
  { id: 'timed', label: 'Timed test', icon: Timer },
  { id: 'friends', label: 'With friends', icon: Users },
]

/** A row of pill buttons where exactly one is on (used for mode and duration) */
export function Segmented<T extends string | number>({
  label, value, options, onChange, className,
}: {
  label: string
  value: T
  options: { id: T; label: React.ReactNode }[]
  onChange: (v: T) => void
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-flex rounded-full border bg-card p-0.5 text-sm shadow-sm', className)}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onMouseDown={(e) => e.preventDefault()} // keep focus on the typing input
          onClick={() => onChange(o.id)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-colors',
            value === o.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function ModeSwitch({ mode, onChange }: { mode: RaceMode; onChange: (m: RaceMode) => void }) {
  return (
    <Segmented
      label="Mode"
      value={mode}
      onChange={onChange}
      className="mb-5"
      options={MODES.map((m) => ({
        id: m.id,
        label: (
          <>
            <m.icon className="h-3.5 w-3.5" aria-hidden="true" /> {m.label}
          </>
        ),
      }))}
    />
  )
}
