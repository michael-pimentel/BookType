'use client'

// The numbers and graph shared by race and timed-test results.

import { useState } from 'react'
import { Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SpeedChart } from '@/components/SpeedChart'
import type { RunSummary } from '@/lib/runStats'

function Small({ label, value, title }: { label: string; value: React.ReactNode; title?: string }) {
  return (
    <div title={title}>
      <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-display text-xl font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  )
}

export function RunNumbers({ summary }: { summary: RunSummary }) {
  const { chars } = summary
  return (
    <>
      <div className="flex flex-wrap items-end justify-center gap-x-12 gap-y-2">
        <p className="font-display text-6xl font-semibold tabular-nums text-primary">
          {Math.round(summary.wpm)}
          <span className="ml-2 text-2xl font-normal text-muted-foreground">wpm</span>
        </p>
        <p className="font-display text-6xl font-semibold tabular-nums text-foreground">
          {Math.round(summary.accuracy)}
          <span className="ml-1 text-2xl font-normal text-muted-foreground">% acc</span>
        </p>
      </div>
      <dl className="mx-auto mt-5 grid max-w-xl grid-cols-2 gap-4 sm:grid-cols-4">
        <Small label="Raw" value={Math.round(summary.raw)} title="Every character typed, mistakes included" />
        <Small label="Consistency" value={`${Math.round(summary.consistency)}%`} title="How steady your speed was from second to second" />
        <Small label="Time" value={`${summary.seconds.toFixed(summary.seconds % 1 === 0 ? 0 : 1)}s`} />
        <Small
          label="Characters"
          title="Correct / incorrect / extra"
          value={
            <>
              <span className="text-success">{chars.correct}</span>
              <span className="text-muted-foreground">/</span>
              <span className={chars.incorrect ? 'text-destructive' : undefined}>{chars.incorrect}</span>
              <span className="text-muted-foreground">/</span>
              {chars.extra}
            </>
          }
        />
      </dl>
    </>
  )
}

export function RunChart({ summary }: { summary: RunSummary }) {
  return (
    <div className="mx-auto mt-6 max-w-2xl rounded-lg border bg-background/40 p-4">
      <SpeedChart data={summary.perSecond} />
    </div>
  )
}

/** Share a result: the system share sheet where there is one, else copy it */
export function ShareButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const share = async () => {
    const url = `${window.location.origin}/race`
    if (navigator.share) {
      try {
        await navigator.share({ title: 'BookType race', text, url })
        return
      } catch {
        // Cancelled or not allowed: fall back to copying
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }
  return (
    <Button variant="outline" onClick={share}>
      <Share2 className="h-4 w-4" /> {copied ? 'Copied!' : 'Share'}
    </Button>
  )
}
