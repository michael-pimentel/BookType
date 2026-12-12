import { cn } from '@/lib/utils'

/**
 * The BookType mark, "the reading room": an arched library window with a
 * shelf of books inside, one of them leaning.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn('h-9 w-9 shrink-0', className)} aria-hidden="true">
      <path d="M7 45V20.5a17 17 0 0 1 34 0V45z" className="fill-[#7A2A24] dark:fill-[#B24A3F]" />
      <path d="M11.5 41V21a12.5 12.5 0 0 1 25 0v20z" fill="#F4E3C1" />
      <rect x="13.2" y="27.5" width="3.6" height="13.5" rx=".6" fill="#7A2A24" />
      <rect x="17.3" y="24.5" width="3.2" height="16.5" rx=".6" fill="#2B2118" />
      <rect x="21" y="29" width="4.2" height="12" rx=".6" fill="#D4A64F" />
      <rect x="26.6" y="26.5" width="3.4" height="14.6" rx=".6" fill="#3F6B4E" transform="rotate(14 28.3 41)" />
      <rect x="31.4" y="28.5" width="3.4" height="12.5" rx=".6" fill="#7A2A24" />
      <rect x="9.5" y="41" width="29" height="2.4" rx=".6" fill="#D4A64F" />
      <path d="M21.6 4.2h4.8l-.9 4h-3z" fill="#D4A64F" />
    </svg>
  )
}

/** Mark plus wordmark */
export function Logo({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <LogoMark className={markClassName} />
      <span className="font-display text-[23px] font-bold tracking-[-0.02em] text-foreground">BookType</span>
    </span>
  )
}
