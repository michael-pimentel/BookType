import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { BookX } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center px-4 text-center">
      <BookX className="mb-4 h-14 w-14 text-muted-foreground/40" />
      <h1 className="text-2xl font-bold text-foreground">Page not found</h1>
      <p className="mt-2 text-muted-foreground">That page, book or profile doesn&apos;t exist (or isn&apos;t shared with you).</p>
      <Button asChild className="mt-6"><Link href="/library">Go to the library</Link></Button>
    </div>
  )
}
