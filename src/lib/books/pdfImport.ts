export interface ExtractedPdf {
  text: string
  title?: string
  author?: string
  pageCount: number
}

export interface PdfSpan {
  str: string
  x: number
  y: number
  width: number
  height: number
}

export interface PdfLine {
  x: number
  y: number
  height: number
  text: string
}

const HEADING_RE =
  /^(?:chapter|part|night|letter|act|prologue|epilogue|morning|first|second|third|fourth|fifth)\b/i

/**
 * Group positioned PDF spans into visual lines using X gaps (so kerning/italics don't inject
 * spaces before commas, and tracked-out spans merge properly).
 */
export function buildLinesFromSpans(spans: PdfSpan[]): PdfLine[] {
  const sorted = [...spans].sort((a, b) => {
    const dy = b.y - a.y
    if (Math.abs(dy) > Math.max(4, Math.min(a.height, b.height) * 0.45)) return dy
    return a.x - b.x
  })

  const lines: PdfLine[] = []
  let group: PdfSpan[] = []

  const flush = () => {
    if (group.length === 0) return
    group.sort((a, b) => a.x - b.x)
    const first = group[0]
    let text = ''
    let prevEnd = first.x
    const avgH =
      group.reduce((s, g) => s + (g.height || 12), 0) / Math.max(1, group.length)

    for (let i = 0; i < group.length; i += 1) {
      const sp = group[i]
      if (!sp.str) continue
      const gap = sp.x - prevEnd
      const startsPunct = /^[,.;:!?)\]}’”'"]/.test(sp.str)
      const endsOpen = /[([{‘“'"]$/.test(text)
      if (i > 0 && text && !text.endsWith(' ') && !sp.str.startsWith(' ')) {
        if (gap > avgH * 0.16 && !startsPunct && !endsOpen) {
          text += ' '
        }
      }
      text += sp.str
      prevEnd = sp.x + Math.max(0, sp.width)
    }

    const cleaned = text.replace(/\s+/g, ' ').trim()
    if (cleaned && !/^\d{1,4}$/.test(cleaned)) {
      lines.push({ x: first.x, y: first.y, height: avgH, text: cleaned })
    }
    group = []
  }

  for (const sp of sorted) {
    if (group.length === 0) {
      group.push(sp)
      continue
    }
    const ref = group[0]
    const tol = Math.max(4, (ref.height || 12) * 0.45)
    if (Math.abs(sp.y - ref.y) <= tol) {
      group.push(sp)
    } else {
      flush()
      group.push(sp)
    }
  }
  flush()
  return lines
}

/**
 * Reconstruct clean paragraphs across PDF pages:
 * - Strips repeated running headers/footers appearing on >= 35% of pages
 * - Detects paragraphs from vertical Y-gaps AND first-line X-indentation
 * - Merges sentences split across page breaks
 */
export function reconstructBookText(pages: PdfLine[][]): string {
  // 1. Detect repeated running headers/footers (first or last line per page)
  const edgeCounts = new Map<string, number>()
  if (pages.length >= 4) {
    for (const lines of pages) {
      if (lines.length === 0) continue
      const firstKey = lines[0].text.toLowerCase()
      const lastKey = lines[lines.length - 1].text.toLowerCase()
      edgeCounts.set(firstKey, (edgeCounts.get(firstKey) ?? 0) + 1)
      if (lastKey !== firstKey) {
        edgeCounts.set(lastKey, (edgeCounts.get(lastKey) ?? 0) + 1)
      }
    }
  }
  const repeatThreshold = Math.max(3, Math.floor(pages.length * 0.35))
  const repeatedEdges = new Set(
    Array.from(edgeCounts.entries())
      .filter(([txt, count]) => count >= repeatThreshold && txt.length <= 80)
      .map(([txt]) => txt),
  )

  // Estimate body left margin (most common rounded X coordinate)
  const xCounts = new Map<number, number>()
  for (const lines of pages) {
    for (const ln of lines) {
      const rx = Math.round(ln.x / 2) * 2
      xCounts.set(rx, (xCounts.get(rx) ?? 0) + 1)
    }
  }
  let bodyLeft = 0
  let maxCount = 0
  for (const [rx, c] of xCounts) {
    if (c > maxCount) {
      maxCount = c
      bodyLeft = rx
    }
  }

  const allParagraphs: string[] = []

  for (const rawLines of pages) {
    const lines = rawLines.filter((ln, idx) => {
      if (idx !== 0 && idx !== rawLines.length - 1) return true
      return !repeatedEdges.has(ln.text.toLowerCase())
    })
    if (lines.length === 0) continue

    const pageParas: string[] = []
    let buf = ''
    for (let i = 0; i < lines.length; i += 1) {
      const ln = lines[i]
      const prev = i > 0 ? lines[i - 1] : null
      const gap = prev ? Math.abs(prev.y - ln.y) : 0
      const isHeading = HEADING_RE.test(ln.text) && ln.text.length < 70
      const isIndented =
        prev !== null &&
        bodyLeft > 0 &&
        ln.x - bodyLeft > ln.height * 0.65 &&
        ln.x - bodyLeft < ln.height * 4.5 &&
        /[.!?]["”’']?$/.test(buf.trim())

      if (prev && (gap > ln.height * 1.65 || isHeading || isIndented)) {
        if (buf.trim()) pageParas.push(buf.trim())
        buf = ln.text
      } else if (buf.endsWith('-') && !buf.endsWith('--')) {
        buf = buf.slice(0, -1) + ln.text
      } else {
        buf = buf ? `${buf} ${ln.text}` : ln.text
      }
    }
    if (buf.trim()) pageParas.push(buf.trim())

    // Merge first paragraph of this page with last paragraph if split mid-sentence across a page break
    if (allParagraphs.length > 0 && pageParas.length > 0) {
      const prevPara = allParagraphs[allParagraphs.length - 1]
      const nextPara = pageParas[0]
      const prevComplete = /[.!?]["”’']?$/.test(prevPara)
      const nextHeading = HEADING_RE.test(nextPara) && nextPara.length < 70
      if (!prevComplete && !nextHeading && /^[a-z“"'(,]/.test(nextPara)) {
        allParagraphs[allParagraphs.length - 1] =
          prevPara.endsWith('-') && !prevPara.endsWith('--')
            ? prevPara.slice(0, -1) + nextPara
            : `${prevPara} ${nextPara}`
        pageParas.shift()
      }
    }

    allParagraphs.push(...pageParas)
  }

  return allParagraphs.join('\n\n').trim()
}

/**
 * Extract readable, paragraph-structured text from a PDF file entirely in the browser.
 * Lazy-loads pdfjs-dist so readers who do not import PDFs pay zero bundle cost.
 */
export async function extractPdfText(
  file: File,
  onProgress?: (page: number, totalPages: number) => void,
): Promise<ExtractedPdf> {
  const [pdfjs, workerUrlMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])

  pdfjs.GlobalWorkerOptions.workerSrc = workerUrlMod.default

  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise

  let title: string | undefined
  let author: string | undefined
  try {
    const meta = await doc.getMetadata()
    const info = meta?.info as Record<string, unknown> | undefined
    if (typeof info?.Title === 'string' && info.Title.trim()) title = info.Title.trim()
    if (typeof info?.Author === 'string' && info.Author.trim()) author = info.Author.trim()
  } catch {
    // metadata optional
  }

  const pages: PdfLine[][] = []
  for (let p = 1; p <= doc.numPages; p += 1) {
    onProgress?.(p, doc.numPages)
    const page = await doc.getPage(p)
    const content = await page.getTextContent()
    const spans: PdfSpan[] = []
    for (const raw of content.items) {
      if (!('str' in raw)) continue
      const item = raw as { str: string; transform: number[]; width?: number; height?: number }
      spans.push({
        str: item.str,
        x: item.transform[4] ?? 0,
        y: item.transform[5] ?? 0,
        width: item.width ?? 0,
        height: Math.max(8, item.height || Math.abs(item.transform[3] ?? 12)),
      })
    }
    pages.push(buildLinesFromSpans(spans))
  }

  const text = reconstructBookText(pages)
  if (!text) {
    throw new Error(
      'No selectable text found in this PDF. Scanned image-only PDFs need OCR before importing.',
    )
  }

  return { text, title, author, pageCount: doc.numPages }
}
