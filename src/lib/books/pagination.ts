import type { Paragraph } from '../../types'

export interface PageSlice {
  pageIndex: number
  paragraphs: Paragraph[]
  startIndex: number
}

/** Group chapter paragraphs into balanced book-style pages by target word count. */
export function paginateParagraphs(paragraphs: Paragraph[], targetWords = 260): PageSlice[] {
  if (paragraphs.length === 0) return []
  const pages: PageSlice[] = []
  let bucket: Paragraph[] = []
  let bucketStart = 0
  let words = 0

  for (let i = 0; i < paragraphs.length; i += 1) {
    const p = paragraphs[i]
    const w = p.text.trim().split(/\s+/).filter(Boolean).length
    if (bucket.length > 0 && words + w > targetWords && words >= Math.round(targetWords * 0.55)) {
      pages.push({ pageIndex: pages.length, paragraphs: bucket, startIndex: bucketStart })
      bucket = []
      bucketStart = i
      words = 0
    }
    bucket.push(p)
    words += w
  }

  if (bucket.length > 0) {
    pages.push({ pageIndex: pages.length, paragraphs: bucket, startIndex: bucketStart })
  }
  return pages
}

/** Locate the page index containing a paragraph ID. */
export function findPageForParagraph(pages: PageSlice[], paragraphId?: string): number {
  if (!paragraphId) return 0
  const idx = pages.findIndex((page) => page.paragraphs.some((p) => p.id === paragraphId))
  return idx >= 0 ? idx : 0
}
