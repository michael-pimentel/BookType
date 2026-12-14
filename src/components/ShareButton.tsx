'use client'

import { useState } from 'react'
import { Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Share a result: the device's share sheet where there is one, otherwise the
 * text and link are copied. `path` is the share page (lib/share), whose
 * picture of the result shows when the link is pasted.
 */
export function ShareButton({ text, path = '/race' }: { text: string; path?: string }) {
  const [copied, setCopied] = useState(false)
  const share = async () => {
    const url = `${window.location.origin}${path}`
    if (navigator.share) {
      try {
        await navigator.share({ title: 'BookType', text, url })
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
