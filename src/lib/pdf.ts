/**
 * Turns a PDF into plain text in the browser (nothing is uploaded until the
 * user saves the book).
 *  - Paragraphs are rebuilt from the layout: an indented first line, a bigger
 *    gap than normal line spacing, or a short line that ends a sentence.
 *  - Running headers/footers and page numbers are dropped so they don't land
 *    in the middle of sentences, and words hyphenated across lines are joined.
 * Scanned PDFs (images only) have no text layer and come back empty.
 */
export interface PdfLine {
  text: string
  x: number
  y: number
  right: number
}

export interface PdfText {
  text: string
  title: string
  author: string
  pages: number
}

export async function extractPdfText(file: File, onProgress?: (done: number, total: number) => void): Promise<PdfText> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()

  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const pages: PdfLine[][] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const lines: PdfLine[] = []
    let cur: PdfLine | null = null
    for (const item of content.items) {
      if (!('str' in item)) continue
      const x = item.transform[4]
      const y = item.transform[5]
      if (!cur) cur = { text: '', x, y, right: x }
      cur.text += item.str
      cur.right = Math.max(cur.right, x + item.width)
      if (item.hasEOL) {
        lines.push(cur)
        cur = null
      }
    }
    if (cur) lines.push(cur)
    pages.push(
      lines
        .map((l) => ({ ...l, text: l.text.replace(/\s+/g, ' ').trim() }))
        .filter((l) => l.text.length > 0)
    )
    page.cleanup()
    onProgress?.(i, doc.numPages)
  }

  const meta = await doc.getMetadata().catch(() => null)
  const info = (meta?.info ?? {}) as { Title?: string; Author?: string }
  await doc.destroy()

  return {
    text: joinPages(pages),
    title: (info.Title ?? '').trim(),
    author: (info.Author ?? '').trim(),
    pages: pages.length,
  }
}

function median(xs: number[]): number {
  if (xs.length === 0) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor((s.length - 1) / 2)]
}

function mode(xs: number[]): number {
  const counts = new Map<number, number>()
  for (const x of xs) counts.set(Math.round(x), (counts.get(Math.round(x)) ?? 0) + 1)
  let best = 0
  let bestN = -1
  for (const [x, n] of counts) if (n > bestN) [best, bestN] = [x, n]
  return best
}

/** Lines → text with a blank line between paragraphs. Exported for tests. */
export function joinPages(pages: PdfLine[][]): string {
  // Headers/footers: the same line (digits ignored) at the top or bottom of
  // a good share of pages.
  const key = (l: string) => l.toLowerCase().replace(/\d+/g, '#')
  const edgeCounts = new Map<string, number>()
  for (const lines of pages) {
    const edges = new Set([...lines.slice(0, 2), ...lines.slice(-2)].map((l) => key(l.text)))
    for (const k of edges) edgeCounts.set(k, (edgeCounts.get(k) ?? 0) + 1)
  }
  const threshold = Math.max(3, pages.length * 0.3)
  const isFurniture = (l: string, idx: number, len: number) => {
    if (l.length <= 12 && /^[\divxlc\s\-.|]*$/i.test(l)) return true // bare page number
    const nearEdge = idx < 2 || idx >= len - 2
    return nearEdge && (edgeCounts.get(key(l)) ?? 0) >= threshold
  }

  const body = pages.map((lines) => lines.filter((l, i) => !isFurniture(l.text, i, lines.length)))
  const all = body.flat()
  const left = mode(all.map((l) => l.x))
  const maxRight = median(all.map((l) => l.right).filter((r) => r > 0).sort((a, b) => b - a).slice(0, Math.max(1, Math.floor(all.length / 2))))
  const gaps: number[] = []
  for (const lines of body) for (let i = 1; i < lines.length; i++) gaps.push(Math.abs(lines[i - 1].y - lines[i].y))
  const lineGap = median(gaps.filter((g) => g > 0)) || 12

  const out: string[] = []
  let prev: PdfLine | null = null
  for (const lines of body) {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      let newPara = false
      if (prev) {
        const indented = l.x > left + 6
        const bigGap = i > 0 && Math.abs(lines[i - 1].y - l.y) > lineGap * 1.6
        const shortEnd = maxRight > 0 && prev.right < maxRight * 0.8 && /[.!?:"')\]]$/.test(prev.text)
        newPara = indented || bigGap || shortEnd
      }
      const last = out[out.length - 1]
      if (newPara || !last) {
        out.push(l.text)
      } else if (/[a-z]-$/.test(last) && /^[a-z]/.test(l.text)) {
        out[out.length - 1] = last.slice(0, -1) + l.text // "won-" + "derful"
      } else {
        out[out.length - 1] = `${last} ${l.text}`
      }
      prev = l
    }
  }
  return out.join('\n\n')
}
