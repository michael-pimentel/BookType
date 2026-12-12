import type { MetadataRoute } from 'next'
import { createClient } from '@supabase/supabase-js'
import { SUPABASE_ANON_KEY, SUPABASE_URL, siteUrl } from '@/lib/env'

// Rebuilt once a day: every public book gets its own page in search results
export const revalidate = 86400

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl()
  const pages: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/library`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/race`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/leaderboard`, changeFrequency: 'daily', priority: 0.6 },
    { url: `${base}/privacy`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${base}/terms`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${base}/cookies`, changeFrequency: 'yearly', priority: 0.2 },
  ]
  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } })
    const { data } = await supabase.from('books').select('id, updated_at').eq('is_public', true).limit(5000)
    for (const b of (data ?? []) as { id: string; updated_at: string | null }[]) {
      pages.push({
        url: `${base}/type/${b.id}`,
        lastModified: b.updated_at ? new Date(b.updated_at) : undefined,
        changeFrequency: 'monthly',
        priority: 0.7,
      })
    }
  } catch {
    // The fixed pages are still worth listing
  }
  return pages
}
