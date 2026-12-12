'use client'

// "With friends" on the race page: make a room and send the link, or join
// one with a code.

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Link2, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cleanRoomCode, isRoomCode, newRoomCode } from '@/lib/liveRace'

export function FriendsEntry() {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [error, setError] = useState(false)
  return (
    <>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Race with friends</h1>
        <p className="text-sm text-muted-foreground">Everyone types the same passage at the same time and watches each other race down the track.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="flex flex-col rounded-2xl border bg-card p-6 shadow-sm">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-display text-xl font-semibold">Start a room</h2>
          <p className="mt-1 flex-1 text-sm text-muted-foreground">
            You get a link to send to friends. They can join without an account, and you start the race when everyone&apos;s in.
          </p>
          <Button className="mt-5 self-start" onClick={() => router.push(`/race/live/${newRoomCode()}`)}>
            Create a room <ArrowRight className="h-4 w-4" />
          </Button>
        </section>
        <section className="flex flex-col rounded-2xl border bg-card p-6 shadow-sm">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gilt/25 text-gilt-ink">
            <Link2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-display text-xl font-semibold">Join a room</h2>
          <p className="mt-1 text-sm text-muted-foreground">Got a code or a link from a friend? Paste it here.</p>
          <form
            className="mt-5 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const c = cleanRoomCode(code)
              if (isRoomCode(c)) router.push(`/race/live/${c}`)
              else setError(true)
            }}
          >
            <label htmlFor="room-code" className="sr-only">Room code or link</label>
            <Input
              id="room-code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setError(false)
              }}
              placeholder="e.g. K7MQ2P"
              aria-invalid={error}
              aria-describedby={error ? 'room-code-error' : undefined}
              className="font-mono uppercase"
            />
            <Button type="submit" variant="outline">Join</Button>
          </form>
          {error && <p id="room-code-error" className="mt-2 text-sm text-destructive">That isn&apos;t a room code. Codes are 6 letters and numbers.</p>}
        </section>
      </div>
    </>
  )
}
