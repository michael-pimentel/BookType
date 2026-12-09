import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'

export function UserAvatar({
  name,
  url,
  className,
}: {
  name: string | null | undefined
  url: string | null | undefined
  className?: string
}) {
  const initials = (name || '?')
    .split(/[\s_]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
  return (
    <Avatar className={cn('h-9 w-9', className)}>
      {url && <AvatarImage src={url} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">{initials || '?'}</AvatarFallback>
    </Avatar>
  )
}
