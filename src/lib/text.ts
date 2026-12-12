// ============================================================================
// Book text helpers shared by the server (import / add book) and the client
// (the typing engine). Kept dependency-free so it runs anywhere.
// ============================================================================

import { stripTags } from '@/lib/tags'

/**
 * Characters on a typing page (about 260 words). Lives here rather than in
 * lib/pages so the library cards don't import lib/pages: sharing that module
 * between the cards and the typing page made Next.js leave the typing page
 * out of its client manifest, and every book page failed to load.
 */
export const PAGE_CHARS = 1300

/** Characters (as typed) that count as a match for a given book character. */
const FOLD_MAP: Record<string, string> = {
  '\u2018': "'", '\u2019': "'", '\u201A': "'", '\u201B': "'", '\u2032': "'", '`': "'", '\u00B4': "'",
  '\u201C': '"', '\u201D': '"', '\u201E': '"', '\u201F': '"', '\u2033': '"', '\u00AB': '"', '\u00BB': '"',
  '\u2010': '-', '\u2011': '-', '\u2012': '-', '\u2013': '-', '\u2014': '-', '\u2015': '-', '\u2212': '-',
  '\u00A0': ' ', '\u2007': ' ', '\u202F': ' ',
  '\u00E6': 'a', '\u00C6': 'A', '\u0153': 'o', '\u0152': 'O', '\u00DF': 's', '\u00F8': 'o', '\u00D8': 'O',
  '\u017F': 's', '\u00B9': '1', '\u00B2': '2', '\u00B3': '3', '\u00F0': 'd', '\u00D0': 'D',
  '\uFF0C': ',', '\u3002': '.', '\uFF1A': ':', '\uFF1B': ';', '\uFF1F': '?', '\uFF01': '!', '\uFE54': ';',
}

/** Can this character be typed on a plain keyboard (after folding)? */
export function isTypeable(ch: string): boolean {
  if (ch === '\n') return true
  const code = foldChar(ch).charCodeAt(0)
  return code >= 32 && code <= 126
}

const foldCache = new Map<string, string>()

/** Reduce a single character to the plain-keyboard character it stands for. */
export function foldChar(ch: string): string {
  const cached = foldCache.get(ch)
  if (cached !== undefined) return cached
  let out = FOLD_MAP[ch]
  if (out === undefined) {
    // Strip accents: é -> e, ñ -> n
    out = ch.normalize('NFD').replace(/[\u0300-\u036F]/g, '')
    if (out.length !== 1) out = ch
  }
  foldCache.set(ch, out)
  return out
}

/**
 * Does the typed character count as the expected book character?
 * - exact match, or
 * - same character once accents / curly quotes / dashes are folded, or
 * - a space typed at a paragraph break (Enter also works), and Enter
 *   typed for a space, or
 * - any key for a character a normal keyboard can't type.
 */
export function charsMatch(typed: string, expected: string): boolean {
  if (typed === expected) return true
  if (expected === '\n') return typed === ' '
  if (expected === ' ' && typed === '\n') return true // Enter where a line happens to wrap
  if (foldChar(typed) === foldChar(expected)) return true
  // Characters no keyboard has (Greek letters, £, °, ½, þ...): any key will do,
  // except a space or Enter, which would put you out of step with the words.
  return !isTypeable(expected) && typed !== ' ' && typed !== '\n'
}

/**
 * Normalise text before it is stored as a book:
 *  - unify line endings, drop control / zero-width / astral characters
 *    (so JavaScript and Postgres agree on string length)
 *  - turn typographic punctuation into keyboard punctuation
 *  - strip Gutenberg-style _italics_ markers
 *  - re-flow hard-wrapped lines: each paragraph becomes one line, and
 *    paragraphs are separated by a single "\n" (typed with Enter or Space)
 */
export function normalizeBookText(raw: string): string {
  let s = raw
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, ' ')
    // astral-plane characters (emoji etc.) — keep BMP only
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
    .replace(/[\uD800-\uDFFF]/g, '')
    // zero-width / BOM / soft hyphen / other invisible format characters
    .replace(/[\u00AD\u200B-\u200F\u2028\u2029\u2060-\u206F\uFEFF]/g, '')
    // control characters other than newline
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, '')
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/[\u2010\u2011\u2012\u2013\u2212]/g, '-')
    .replace(/[\u2014\u2015]/g, '--')
    .replace(/\u2026/g, '...')
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/\uFB01/g, 'fi')
    .replace(/\uFB02/g, 'fl')
    .replace(/\uFB00/g, 'ff')

  const paragraphs = s
    .split(/\n[ ]*\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    // _italic_ -> italic (Gutenberg plain-text convention); after re-flowing,
    // so markers around words on different lines are caught too
    .map((p) => p.replace(/_([^_]+)_/g, '$1'))
    .filter((p) => p.length > 0)

  // Leave out [Illustration], [12], {3}, [Footnote: ...] and similar (on the
  // joined text, so a footnote running over several paragraphs goes too)
  return stripTags(paragraphs.join('\n')).replace(/^\n+|\n+$/g, '')
}

/** Strip the Project Gutenberg licence header and footer from a raw .txt. */
export function stripGutenbergBoilerplate(input: string): string {
  const raw = input.replace(/\r\n?/g, '\n')
  const start = raw.match(/\*{3}\s*START OF (THE|THIS) PROJECT GUTENBERG E-?BOOK[^\n]*\*{3}/i)
  const end = raw.match(/\*{3}\s*END OF (THE|THIS) PROJECT GUTENBERG E-?BOOK[^\n]*\*{3}/i)
  let body = raw
  if (start && start.index !== undefined) {
    const bodyStart = start.index + start[0].length
    const bodyEnd = end?.index !== undefined && end.index > bodyStart ? end.index : raw.length
    body = raw.slice(bodyStart, bodyEnd)
  }
  // Drop a leading "Produced by ..." credit paragraph (just that paragraph).
  const paragraphs = body.trim().split(/\n[ \t]*\n/)
  if (paragraphs.length > 1 && /^(Produced by|E-text prepared by|Transcribed from)/i.test(paragraphs[0].trim())) {
    paragraphs.shift()
  }
  return paragraphs.join('\n\n').trim()
}

/** Rough reading/typing figures for display. */
export function estimateWords(charCount: number): number {
  return Math.round(charCount / 5)
}

export function formatDuration(ms: number): string {
  const totalMin = Math.round(ms / 60000)
  if (totalMin < 1) return `${Math.max(0, Math.round(ms / 1000))}s`
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

export function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`
  if (n >= 10_000) return `${Math.round(n / 1000)}k`
  return n.toLocaleString('en-US')
}
