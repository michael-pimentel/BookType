import Link from 'next/link'

export function SiteFooter() {
  return (
    <footer className="border-t bg-card">
      <div className="container mx-auto flex flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <span>
          © {new Date().getFullYear()} BookType · Public-domain books from Project Gutenberg (not affiliated)
        </span>
        <nav className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Legal">
          <Link href="/premium" className="hover:text-foreground">Premium</Link>
          <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link href="/terms" className="hover:text-foreground">Terms</Link>
          <Link href="/cookies" className="hover:text-foreground">Cookies</Link>
        </nav>
      </div>
    </footer>
  )
}
