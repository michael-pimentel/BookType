'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { CONSENT_EVENT, readConsent, saveConsent } from '@/lib/consent'

/** One-time notice about what BookType keeps in the browser */
export function CookieNotice() {
  const [show, setShow] = useState(false)
  const path = usePathname()

  useEffect(() => {
    const update = () => setShow(!readConsent().decided)
    update()
    window.addEventListener(CONSENT_EVENT, update)
    return () => window.removeEventListener(CONSENT_EVENT, update)
  }, [])

  // The cookie page has the full controls
  if (!show || path === '/cookies') return null
  return (
    <div
      role="region"
      aria-label="Cookie notice"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-xl border bg-card p-4 text-sm shadow-lg sm:left-4 sm:right-auto"
    >
      <p className="text-foreground/90">
        BookType uses cookies and browser storage only to run the site: keeping you signed in, and remembering your
        settings and where you got to. No ads, no tracking.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => saveConsent(true)}>OK</Button>
        <Button size="sm" variant="outline" onClick={() => saveConsent(false)}>Essential only</Button>
        <Link href="/cookies" className="ml-1 text-xs text-muted-foreground underline hover:text-foreground">Cookie settings</Link>
      </div>
    </div>
  )
}
