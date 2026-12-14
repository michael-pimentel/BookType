import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { parseShare, partsOf } from '@/lib/share'
import { describeShare } from './describe'

interface Props {
  params: Promise<{ kind: string; id: string; wpm: string; acc: string }>
}

async function load(params: Props['params']) {
  const share = parseShare(partsOf(await params))
  if (!share) return null
  const info = await describeShare(share)
  return info ? { share, info } : null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const loaded = await load(params)
  if (!loaded) return { title: 'Not found' }
  const { share, info } = loaded
  const title = `${share.wpm} WPM on ${info.what}. Can you beat it?`
  const description = `Someone typed ${info.phrase} at ${share.wpm} words per minute with ${share.accuracy}% accuracy on BookType. Have a go, no account needed.`
  return {
    title,
    description,
    robots: { index: false },
    openGraph: { title, description, type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function SharePage({ params }: Props) {
  const loaded = await load(params)
  if (!loaded) notFound()
  const { share, info } = loaded
  return (
    <div className="container mx-auto flex min-h-[calc(100vh-10rem)] max-w-2xl flex-col items-center justify-center px-4 py-12 text-center">
      <p className="text-sm font-medium uppercase tracking-[0.16em] text-muted-foreground">{info.label}</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
        Someone typed {info.what} at <span className="text-primary">{share.wpm} WPM</span>
      </h1>
      <p className="mt-4 text-lg text-muted-foreground">
        {info.by ? <>{info.by} · </> : null}
        {share.accuracy}% accuracy. Think you can beat it?
      </p>
      <div className="ornament my-8"><span /></div>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild size="lg">
          <Link href={info.cta.href}>
            {info.cta.label} <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/library">Browse 800+ classic books</Link>
        </Button>
      </div>
      <p className="mt-6 text-sm text-muted-foreground">
        BookType is typing practice with real books: race famous passages, or type a whole novel a page at a time. Free, no account needed.
      </p>
    </div>
  )
}
