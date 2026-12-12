// Weak-key drills: short practice made of real sentences that are full of the
// letters you miss most.

export const DRILL_WORDS = 55

/** Sentences from a set of texts, trimmed, of a typeable length */
export function sentencesOf(texts: string[]): string[] {
  const out = new Set<string>()
  for (const t of texts) {
    for (const s of t.split(/(?<=[.!?]["']?)\s+/)) {
      const clean = s.replace(/\s+/g, ' ').trim()
      const words = clean.split(' ').length
      if (words >= 5 && words <= 40) out.add(clean)
    }
  }
  return [...out]
}

/** How strongly a sentence practises these keys: weak letters per character */
export function drillScore(sentence: string, keys: string[]): number {
  if (keys.length === 0) return 0
  const set = new Set(keys)
  let hits = 0
  for (const ch of sentence.toLowerCase()) if (set.has(ch)) hits++
  return hits / sentence.length
}

/**
 * A drill of about `words` words: the best-scoring sentences for `keys`, in a
 * shuffled order (`random` decides, so a fresh drill each time).
 */
export function buildDrill(sentences: string[], keys: string[], random = Math.random, words = DRILL_WORDS): string {
  const ranked = sentences
    .map((s) => ({ s, score: drillScore(s, keys) + random() * 0.02 })) // a little variety among near-equals
    .sort((a, b) => b.score - a.score)
  // Pick from the top third so drills differ, but stay on target
  const pool = ranked.slice(0, Math.max(8, Math.ceil(ranked.length / 3)))
  const picked: string[] = []
  let count = 0
  while (count < words && pool.length > 0) {
    const [{ s }] = pool.splice(Math.floor(random() * Math.min(pool.length, 6)), 1)
    picked.push(s)
    count += s.split(' ').length
  }
  return picked.join(' ')
}
