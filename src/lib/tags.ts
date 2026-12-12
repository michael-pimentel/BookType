// ============================================================================
// Editorial tags in book texts: things like [Illustration], [Footnote: ...],
// [139], {12}, [page 4] or [nb01v10.txt] that Project Gutenberg editions carry
// but that aren't part of the story. Nobody wants to type them, so the typing
// page hides them and steps over them, and new imports leave them out.
//
// Stage directions in plays ([Exit.], [Aside.]) are part of the text and are
// left alone.
// ============================================================================

// Named editorial blocks; the body can run to a long footnote
const NAMED =
  /\[(?:Illustrations?|Footnotes?|Notes?|Sidenote|Side-note|Transcriber['’]?s? [Nn]otes?|Editor['’]?s [Nn]otes?|Fig(?:ure)?\.?|Picture|Image|Plate|Frontispiece|Decoration|Copyright|Blank [Pp]age|[Pp]age|Pg\.?|Greek|Hebrew|Arabic)(?=[\s:.,\]\d])[^\]]{0,3000}\]/y
// Reference marks and page numbers: [12] [12a] [*] [ 3 ] [,] [NB01] {12} {3a} {12.} {Greek}
const REF =
  /(?:\[ ?(?:\d{1,4}[a-z]?|[*†‡§]|,|[A-Z]{2}#?\d{1,3}|[a-z]{2}\d{2}[a-z]\d{2}\.txt) ?\]|\{(?:\d{1,4}[a-z]?\.?|Greek|Hebrew)\})/y

const isGap = (c: string | undefined) => c === ' ' || c === '\n'

function matchAt(re: RegExp, text: string, i: number): number {
  re.lastIndex = i
  const m = re.exec(text)
  return m ? m[0].length : 0
}

/**
 * Length of the tag (or run of tags) starting at `i`, plus one space or line
 * break after it when the tag stood between two gaps, so removing it doesn't
 * leave a double space. 0 if there's no tag at `i`.
 * `before` is the character just before `i` (it may not be in `text`).
 */
export function tagLengthAt(text: string, i: number, before?: string): number {
  const c = text[i]
  if (c !== '[' && c !== '{') return 0
  let end = i
  for (;;) {
    const n = matchAt(NAMED, text, end) || matchAt(REF, text, end)
    if (!n) break
    end += n
  }
  if (end === i) return 0
  const prev = i > 0 ? text[i - 1] : before
  if ((prev === undefined || isGap(prev)) && isGap(text[end])) end++
  return end - i
}

/** Remove every tag from a text (for new imports) */
export function stripTags(text: string): string {
  // Copies runs between tags in one go and tracks the last character kept:
  // reading the end of a string built one character at a time makes the
  // engine flatten it every step, which hung on long books.
  const parts: string[] = []
  let last: string | undefined
  let runStart = 0
  for (let i = 0; i < text.length; ) {
    const c = text[i]
    const n = c === '[' || c === '{' ? tagLengthAt(text, i, i > runStart ? text[i - 1] : last) : 0
    if (n) {
      if (i > runStart) {
        parts.push(text.slice(runStart, i))
        last = text[i - 1]
      }
      i += n
      runStart = i
    } else i++
  }
  if (runStart < text.length) parts.push(text.slice(runStart))
  return parts.join('')
}

/** Positions inside tags in `text`, as a mask (true = hide) */
export function tagMask(text: string, before?: string): Uint8Array {
  const mask = new Uint8Array(text.length)
  for (let i = 0; i < text.length; ) {
    const n = tagLengthAt(text, i, i === 0 ? before : undefined)
    if (n) {
      mask.fill(1, i, i + n)
      i += n
    } else i++
  }
  return mask
}
