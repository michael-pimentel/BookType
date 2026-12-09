'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Check, Copy, Share2 } from 'lucide-react'

export function InviteLink({ username }: { username: string }) {
  const [url, setUrl] = useState(`/invite/${username}`)
  const [copied, setCopied] = useState(false)
  const [canShare, setCanShare] = useState(false)

  useEffect(() => {
    setUrl(`${window.location.origin}/invite/${username}`)
    setCanShare(typeof navigator.share === 'function')
  }, [username])

  const copy = async () => {
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const share = () =>
    navigator.share({ title: 'BookType', text: 'Race me typing classic books on BookType', url }).catch(() => {})

  return (
    <div className="flex gap-2">
      <Input readOnly value={url} onFocus={(e) => e.target.select()} className="font-mono text-sm" aria-label="Invite link" />
      <Button variant="outline" onClick={copy} className="shrink-0">
        {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />} {copied ? 'Copied' : 'Copy'}
      </Button>
      {canShare && (
        <Button variant="outline" size="icon" onClick={share} aria-label="Share invite link" className="shrink-0">
          <Share2 className="h-4 w-4" />
        </Button>
      )}
    </div>
  )
}
