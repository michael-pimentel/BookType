'use client'

// A Google AdSense unit. Renders nothing until ads are switched on with
// NEXT_PUBLIC_ADSENSE_CLIENT (ca-pub-...) and a slot id, so pages never show
// an empty box. The AdSense script is added in the root layout at the same time.

import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/contexts/AuthContext'

import { ADSENSE_CLIENT } from '@/lib/site'

declare global {
  interface Window {
    adsbygoogle?: unknown[]
  }
}

export function AdSlot({ slot, className }: { slot: string | undefined; className?: string }) {
  const pushed = useRef(false)
  const { premium } = useAuth()
  useEffect(() => {
    if (!ADSENSE_CLIENT || !slot || pushed.current || premium) return
    pushed.current = true
    try {
      ;(window.adsbygoogle = window.adsbygoogle || []).push({})
    } catch {}
  }, [slot, premium])
  // Premium members never see ads
  if (!ADSENSE_CLIENT || !slot || premium) return null
  return (
    <div className={cn('overflow-hidden', className)}>
      <p className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground/70">Advertisement</p>
      <ins
        className="adsbygoogle block"
        style={{ display: 'block' }}
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  )
}
