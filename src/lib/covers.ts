// Covers and blurbs for Gutenberg books. Used by the import route and the
// backfill script, so it must not import 'server-only'.
import type { SupabaseClient } from '@supabase/supabase-js'

export const COVER_BUCKET = 'covers'
const MAX_COVER_BYTES = 2 * 1024 * 1024

/** Gutenberg's cover for a book (real cover art for most popular titles). */
export function gutenbergCoverUrl(id: number, formats?: Record<string, string>): string {
  return formats?.['image/jpeg'] ?? `https://www.gutenberg.org/cache/epub/${id}/pg${id}.cover.medium.jpg`
}

/** Gutendex "summaries" -> a clean blurb, or null. */
export function cleanSummary(summaries: string[] | undefined): string | null {
  const raw = summaries?.find((s) => s && s.trim().length > 40)
  if (!raw) return null
  const text = raw
    .replace(/\s*\(This is an automatically generated summary\.?\)\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > 40 ? text.slice(0, 1500) : null
}

/**
 * Copy a cover into our public bucket (so we don't hotlink gutenberg.org) and
 * return its public URL, or null if there isn't one. Needs the service role.
 */
export async function storeCover(db: SupabaseClient, gutenbergId: number, source: string): Promise<string | null> {
  try {
    const res = await fetch(source, { signal: AbortSignal.timeout(20_000), cache: 'no-store' })
    const type = res.headers.get('content-type') ?? ''
    if (!res.ok || !/^image\/(jpeg|png|webp)/.test(type)) return null
    const buf = await res.arrayBuffer()
    if (buf.byteLength < 1000 || buf.byteLength > MAX_COVER_BYTES) return null
    const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg'
    const path = `gutenberg/${gutenbergId}.${ext}`
    const { error } = await db.storage
      .from(COVER_BUCKET)
      .upload(path, buf, { contentType: type.split(';')[0], upsert: true, cacheControl: '31536000' })
    if (error) return null
    return db.storage.from(COVER_BUCKET).getPublicUrl(path).data.publicUrl
  } catch {
    return null
  }
}
