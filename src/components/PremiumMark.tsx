import { Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

/** The small gold mark shown next to Premium members' names */
export function PremiumMark({ className }: { className?: string }) {
  return (
    <span title="Premium member" className={cn('inline-flex shrink-0 align-middle text-amber-500', className)}>
      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="sr-only">Premium member</span>
    </span>
  )
}
