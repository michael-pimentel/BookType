'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/contexts/AuthContext'
import { UserAvatar } from '@/components/UserAvatar'
import { ThemeToggle } from '@/components/ThemeToggle'
import { cn } from '@/lib/utils'
import { PremiumMark } from '@/components/PremiumMark'
import { Logo } from '@/components/Logo'
import { useReaderBadge } from '@/hooks/useReaderBadge'
import { BarChart3, Flag, Flame, Library, Users, Trophy, User, Settings, Sparkles, Target, LogOut, Menu, X } from 'lucide-react'

const NAV = [
  { href: '/library', label: 'Library', icon: Library },
  { href: '/race', label: 'Race', icon: Flag },
  { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { href: '/friends', label: 'Friends', icon: Users },
]

export default function Header() {
  const { user, profile, signOut, premium } = useAuth()
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const badge = useReaderBadge(user?.id ?? null)

  useEffect(() => setMenuOpen(false), [pathname])

  const name = profile?.display_name || profile?.username || user?.email?.split('@')[0]
  const loginHref = `/login?next=${encodeURIComponent(pathname || '/library')}`

  return (
    <header data-focus-hide className="fixed top-0 z-50 w-full border-b border-border/70 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link href={user ? '/library' : '/'} className="group flex items-center gap-2.5 rounded-md" aria-label="BookType home">
          <Logo />
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main navigation">
          <div className="hidden md:flex items-center gap-1">
            {NAV.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  'flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors hover:text-foreground',
                  pathname?.startsWith(href) ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary/60'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </Link>
            ))}
          </div>

          <ThemeToggle />

          {user && badge && badge.streak > 0 && (
            <span
              className="hidden items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-sm font-semibold tabular-nums sm:inline-flex"
              title={`${badge.streak}-day streak. Type any day to keep it going.`}
            >
              <Flame className="h-3.5 w-3.5 text-gilt-ink" aria-hidden="true" /> {badge.streak}
              <span className="sr-only">day streak</span>
            </span>
          )}

          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-10 w-10 rounded-full p-0" aria-label="Account menu">
                  <span className="relative">
                    <UserAvatar name={name} url={profile?.avatar_url} />
                    {badge && (
                      <span
                        className="absolute -bottom-1 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-background bg-primary px-1 font-display text-[10px] font-bold leading-none text-primary-foreground"
                        aria-label={`Level ${badge.level}`}
                        title={`Level ${badge.level} · ${badge.title}`}
                      >
                        {badge.level}
                      </span>
                    )}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="end">
                <DropdownMenuLabel className="font-normal">
                  <p className="flex items-center gap-1.5 text-sm font-medium leading-none">
                    <span className="truncate">{name}</span>
                    {premium && <PremiumMark />}
                  </p>
                  {profile && <p className="mt-1 text-xs text-muted-foreground truncate">@{profile.username}</p>}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {profile && (
                  <DropdownMenuItem asChild>
                    <Link href={`/profile/${profile.username}`} className="cursor-pointer">
                      <User className="mr-2 h-4 w-4" /> Profile & stats
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild>
                  <Link href="/stats" className="cursor-pointer">
                    <BarChart3 className="mr-2 h-4 w-4" /> Mistake analysis
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/practice" className="cursor-pointer">
                    <Target className="mr-2 h-4 w-4" /> Weak-key practice
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/settings" className="cursor-pointer">
                    <Settings className="mr-2 h-4 w-4" /> Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/premium" className="cursor-pointer">
                    <Sparkles className="mr-2 h-4 w-4 text-amber-500" /> {premium ? 'Your Premium' : 'Get Premium'}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut} className="cursor-pointer text-destructive focus:text-destructive">
                  <LogOut className="mr-2 h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" className="hidden sm:inline-flex">
                <Link href={loginHref}>Sign in</Link>
              </Button>
              <Button asChild>
                <Link href="/login?mode=signup">Sign up free</Link>
              </Button>
            </div>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </nav>
      </div>

      {menuOpen && (
        <div className="md:hidden border-t bg-card">
          <div className="container mx-auto flex flex-col px-4 py-2">
            {NAV.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className="flex items-center gap-3 rounded-md px-2 py-3 text-sm font-medium hover:bg-accent">
                <Icon className="h-4 w-4" /> {label}
              </Link>
            ))}
            {!user && (
              <Link href={loginHref} className="flex items-center gap-3 rounded-md px-2 py-3 text-sm font-medium hover:bg-accent">
                <User className="h-4 w-4" /> Sign in
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
