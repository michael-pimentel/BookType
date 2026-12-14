import passages from '@/data/passages.json'
import { createAnonSupabase } from '@/lib/supabase-server'
import type { Share } from '@/lib/share'

export interface ShareInfo {
  /** "The Great Gatsby" or "30-second test" */
  what: string
  /** "F. Scott Fitzgerald", or a short line for timed tests */
  by: string | null
  /** What the score was for, for titles: "a passage of The Great Gatsby" */
  phrase: string
  cta: { label: string; href: string }
  /** For the image */
  label: string
}

/** What a share link is about, or null if its book or passage is gone */
export async function describeShare(s: Share): Promise<ShareInfo | null> {
  if (s.kind === 'race' || s.kind === 'daily') {
    const p = passages.find((x) => x.id === s.passageId)
    if (!p) return null
    return {
      what: p.title,
      by: p.author,
      phrase: `a passage of ${p.title}`,
      cta: { label: 'Race this passage', href: `/race?p=${encodeURIComponent(p.id)}` },
      label: s.kind === 'daily' ? "Today's challenge" : 'Race',
    }
  }
  if (s.kind === 'timed') {
    return {
      what: `${s.seconds}-second test`,
      by: null,
      phrase: `a ${s.seconds}-second typing test`,
      cta: { label: `Take the ${s.seconds}-second test`, href: `/race?mode=timed&t=${s.seconds}` },
      label: 'Timed test',
    }
  }
  const { data } = await createAnonSupabase().from('books').select('id, title, author').eq('id', s.bookId).eq('is_public', true).maybeSingle()
  if (!data) return null
  return {
    what: data.title,
    by: data.author,
    phrase: `the whole of ${data.title}`,
    cta: { label: `Start typing ${data.title.length > 28 ? 'this book' : data.title}`, href: `/type/${data.id}` },
    label: 'Finished the book',
  }
}
