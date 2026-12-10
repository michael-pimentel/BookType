// ============================================================================
// Chapter detection for normalised book text (one paragraph per line).
//
// A heading is a short line like "CHAPTER IV.", "Chapter 12: The Ball",
// "STAVE I: MARLEY'S GHOST", "BOOK II", "ACT III", "Letter 4" or
// "IV. THE RED-HEADED LEAGUE". Tables of contents list the same headings
// close together, so tight clusters of headings are thrown away.
// ============================================================================

export interface Chapter {
  /** Heading text */
  t: string
  /** Book position where the heading line starts */
  p: number
}

const WORD_NUM_LIST = [
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
]
const ORDINAL_LIST = [
  'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth',
]
const WORD_NUMS = [...WORD_NUM_LIST, ...ORDINAL_LIST, 'last', 'final'].join('|')
const NUM = `(?:[ivxlcdm]+|\\d{1,3}|(?:${WORD_NUMS})(?:[- ](?:${WORD_NUMS}))?)`
const KEYWORDS = 'chapter|chap\\.?|stave|book|part|act|canto|letter|volume|vol\\.?|section|lesson|sura|adventure|story|chapitre'

// "CHAPTER IV", "Book the First", "PART ONE — THE BEGINNING"
const KEYWORD_HEADING = new RegExp(`^(${KEYWORDS})(?:\\s+the)?\\s+(${NUM})\\b[\\s.:,\\-—]*(.*)$`, 'i')
// "PROLOGUE", "EPILOGUE" on their own
const STANDALONE = /^(?:prologue|epilogue|introduction|preface)\.?$/i
// "IV. THE RED-HEADED LEAGUE", "I -- THE TUTOR", "IV." or "IV" (Roman numerals)
const ROMAN_HEADING = /^([IVXLC]{1,7})(\.?)(?:\s*(?:--|—|:|\.)?\s+([A-Z][A-Za-z0-9'",.;:!?\- ]{1,70}))?$/
// "ONE -- The Absence of Mr Glass", "TWO. -- The Paradise of Thieves"
const WORD_HEADING = new RegExp(`^(${[...WORD_NUM_LIST].join('|')})\\.?\\s*(?:--|—|:)\\s*\\S.{0,70}$`, 'i')
// "-1-", "- 12 -"
const DASHED_NUMBER = /^-\s?(\d{1,3})\s?-$/

const MAX_HEADING_LEN = 90
/** Keyword headings can carry a long title ("CHAPTER I. IN WHICH PHILEAS FOGG…") */
const MAX_KEYWORD_HEADING_LEN = 170
/** Headings closer together than this belong to a table of contents */
const CLUSTER_GAP = 400
/** A cluster with this many headings or more is a table of contents */
const TOC_SIZE = 3

/** Strength of a heading style: books use the strongest style they have */
type Kind = 'keyword' | 'titled' | 'bare' | 'standalone'

interface Candidate extends Chapter {
  kind: Kind
  /** A bare "I": only a heading if "II" follows */
  loneI?: boolean
  /** e.g. "chapter:4" — the same heading listed in a contents page shares it */
  key: string
}

function romanToInt(r: string): number {
  const v: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 }
  let total = 0
  const s = r.toLowerCase()
  for (let i = 0; i < s.length; i++) {
    const cur = v[s[i]] ?? 0
    const next = v[s[i + 1]] ?? 0
    total += cur < next ? -cur : cur
  }
  return total
}

function numValue(n: string): number {
  const s = n.toLowerCase()
  if (/^\d+$/.test(s)) return parseInt(s, 10)
  const w = WORD_NUM_LIST.indexOf(s)
  if (w >= 0) return w + 1
  const o = ORDINAL_LIST.indexOf(s)
  if (o >= 0) return o + 1
  if (/^[ivxlcdm]+$/.test(s)) return romanToInt(s)
  return -1
}

function classify(line: string): { kind: Kind; key: string; loneI?: boolean } | null {
  if (line.length === 0 || line.length > MAX_KEYWORD_HEADING_LEN) return null
  let m = KEYWORD_HEADING.exec(line)
  if (m) {
    // "PART ONE PART TWO PART THREE" is a one-line contents list
    const kwCount = line.toLowerCase().split(new RegExp(`\\b${m[1].toLowerCase().replace('.', '\\.')}\\b`)).length - 1
    if (kwCount > 1) return null
    // "Book of Job is…" — must not read like a sentence
    if (/[a-z]{3,}[.!?]\s+[A-Z][a-z]/.test(line) || /,\s+[a-z]/.test(line.slice(0, 30))) return null
    const kw = m[1].toLowerCase().replace(/\.$/, '').replace(/^chap$/, 'chapter').replace(/^vol$/, 'volume')
    return { kind: 'keyword', key: `${kw}:${numValue(m[2])}` }
  }
  if (line.length > MAX_HEADING_LEN) return null
  if (STANDALONE.test(line)) return { kind: 'standalone', key: line.toLowerCase().replace(/\.$/, '') }
  m = ROMAN_HEADING.exec(line)
  if (m) {
    // A lone "I" is usually the pronoun; it counts only if "II" follows
    if (m[1] === 'I' && !m[2] && !m[3]) return { kind: 'bare', key: 'roman:1', loneI: true }
    return { kind: m[3] ? 'titled' : 'bare', key: `roman:${romanToInt(m[1])}` }
  }
  m = WORD_HEADING.exec(line)
  if (m) return { kind: 'titled', key: `word:${numValue(m[1])}` }
  m = DASHED_NUMBER.exec(line)
  if (m) return { kind: 'bare', key: `num:${m[1]}` }
  return null
}

function tidyTitle(line: string): string {
  const t = line.replace(/\s+/g, ' ').replace(/^-\s?(\d+)\s?-$/, 'Chapter $1').replace(/[.:,\-—\s\]]+$/, '').trim()
  // SHOUTING CAPS -> Title Case for display, keeping Roman numerals
  if (t.length > 4 && t === t.toUpperCase() && /[A-Z]{3}/.test(t)) {
    return t
      .toLowerCase()
      .replace(/(^|[\s\-"(])([a-z])/g, (_, pre, c) => pre + c.toUpperCase())
      .replace(/\b[IVXLC][ivxlc]*\b/g, (r) => (/^[ivxlc]+$/i.test(r) && romanToInt(r) > 0 && r.length <= 7 && r !== 'Li' ? r.toUpperCase() : r))
  }
  return t
}

function removeContents(candidates: Candidate[]): Candidate[] {
  const kept: Candidate[] = []
  let i = 0
  while (i < candidates.length) {
    let j = i
    while (j + 1 < candidates.length && candidates[j + 1].p - candidates[j].p < CLUSTER_GAP) j++
    const size = j - i + 1
    if (size < TOC_SIZE) {
      for (let k = i; k <= j; k++) kept.push(candidates[k])
    } else {
      // A contents page often runs straight into the first real heading
      // ("... Chapter XX / Chapter I"). Keep up to two headings from the end
      // of the cluster that are not listed again later in the book.
      const laterKeys = new Set(candidates.slice(j + 1).map((c) => c.key))
      const tail: Candidate[] = []
      for (let k = j; k > j - 2 && k > i; k--) {
        if (laterKeys.has(candidates[k].key)) break
        tail.unshift(candidates[k])
      }
      kept.push(...tail)
    }
    i = j + 1
  }
  return kept
}

export function detectChapters(text: string, max = 2000): Chapter[] {
  const candidates: Candidate[] = []
  let pos = 0
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    const c = classify(trimmed)
    if (c) candidates.push({ t: tidyTitle(trimmed), p: pos, ...c })
    pos += line.length + 1
  }

  // Drop a lone "I" unless the next heading of its style is "II"
  for (let i = candidates.length - 1; i >= 0; i--) {
    if (!candidates[i].loneI) continue
    const next = candidates.slice(i + 1).find((c) => c.kind === candidates[i].kind)
    if (!next || next.key !== 'roman:2') candidates.splice(i, 1)
  }

  // Use the strongest heading style the book has (so "II" section breaks
  // inside chapters don't count when there are "CHAPTER II" headings).
  let chosen: Candidate[] = []
  for (const kind of ['keyword', 'titled', 'bare'] as const) {
    const ofKind = removeContents(candidates.filter((c) => c.kind === kind || c.kind === 'standalone'))
    if (ofKind.filter((c) => c.kind === kind).length >= 2) {
      chosen = ofKind
      break
    }
  }

  // Headings right next to each other ("BOOK I" then "CHAPTER I") become one entry.
  const merged: Chapter[] = []
  for (const c of chosen) {
    const prev = merged[merged.length - 1]
    if (prev && c.p - prev.p < CLUSTER_GAP) prev.t = `${prev.t} · ${c.t}`.slice(0, 120)
    else merged.push({ t: c.t, p: c.p })
  }

  if (merged.length < 2) return []
  return merged.slice(0, max)
}

const FIRST_RE = new RegExp(`^(?:(?:${KEYWORDS})(?:\\s+the)?\\s+(?:i|1|one|first)\\b|i\\b|one\\b|chapter 1\\b)`, 'i')

/**
 * Where the story starts: the first "Chapter 1 / I / One"-style heading near
 * the start of the book, or failing that the first chapter that isn't a
 * preface. Returns null if there is no front matter worth skipping.
 */
export function firstChapter(chapters: Chapter[], total: number): Chapter | null {
  if (chapters.length === 0) return null
  const isIntro = (c: Chapter) => /^(?:prologue|preface|introduction)/i.test(c.t)
  let first = chapters.find((c) => FIRST_RE.test(c.t) && !isIntro(c))
  if (!first || first.p > total * 0.25) first = chapters.find((c) => !isIntro(c)) ?? chapters[0]
  return first.p > 200 ? first : null
}

/** Index of the chapter containing `pos` (-1 if before the first one) */
export function chapterIndexAt(chapters: Chapter[], pos: number): number {
  let lo = 0
  let hi = chapters.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (chapters[mid].p <= pos) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}
