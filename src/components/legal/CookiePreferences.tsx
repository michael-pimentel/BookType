'use client'

import { useEffect, useState } from 'react'
import { CONSENT_EVENT, readConsent, saveConsent } from '@/lib/consent'
import { cn } from '@/lib/utils'

export function CookiePreferences() {
  const [device, setDevice] = useState<boolean | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const update = () => setDevice(readConsent().device)
    update()
    window.addEventListener(CONSENT_EVENT, update)
    return () => window.removeEventListener(CONSENT_EVENT, update)
  }, [])

  const set = (v: boolean) => {
    saveConsent(v)
    setSaved(true)
  }

  return (
    <div className="space-y-3 rounded-xl border bg-card p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium text-foreground">Essential</p>
          <p className="text-sm text-muted-foreground">Signing in, your theme and typing settings, and remembering this choice. Always on.</p>
        </div>
        <span className="shrink-0 text-sm text-muted-foreground">Always on</span>
      </div>
      <div className="flex items-start justify-between gap-4 border-t pt-3">
        <div>
          <label htmlFor="device-storage" className="font-medium text-foreground">Remember progress on this device</label>
          <p className="text-sm text-muted-foreground">
            Your place in each book and your race history, kept in this browser when you aren&apos;t signed in.
            Turning this off deletes what&apos;s stored. Signed-in progress is saved to your account either way.
          </p>
        </div>
        <button
          id="device-storage"
          type="button"
          role="switch"
          aria-checked={!!device}
          disabled={device === null}
          onClick={() => set(!device)}
          className={cn(
            'relative mt-1 h-6 w-11 shrink-0 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            device ? 'bg-primary' : 'bg-muted-foreground/30'
          )}
        >
          <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-background shadow transition-[left]', device ? 'left-[1.375rem]' : 'left-0.5')} />
        </button>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">{saved ? 'Saved.' : ''}</p>
    </div>
  )
}
