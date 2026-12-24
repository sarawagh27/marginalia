import type { BookCover, BookMeta, Chapter, Paragraph } from '../../types'

const INDEX_KEY = 'cr:custom-books'
const bookDataKey = (id: string) => `cr:custom-book:${id}`

const COVERS: BookCover[] = ['oxblood', 'forest', 'navy', 'slate', 'ochre']

function stripGutenberg(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n')
  const startMatch = text.match(/\*\*\* ?START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*/is)
  if (startMatch && startMatch.index !== undefined) {
    text = text.slice(startMatch.index + startMatch[0].length)
  }
  const endMatch = text.match(/\*\*\* ?END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK/i)
  if (endMatch && endMatch.index !== undefined) {
    text = text.slice(0, endMatch.index)
  }
  return text.trim()
}

function toParagraphs(body: string): Paragraph[] {
  return body
    .split(/\n\s*\n/)
    .map((chunk) => chunk.replace(/\s*\n\s*/g, ' ').replace(/_/g, '').trim())
    .filter((t) => t.length > 0 && !/^\[(?:Illustration|Copyright)\b/i.test(t))
    .map((text, idx) => ({ id: `p${idx + 1}`, text }))
}

function estimateDifficulty(paragraphs: Paragraph[]): 'easy' | 'medium' | 'hard' {
  const sample = paragraphs.slice(0, 25).map((p) => p.text).join(' ')
  const words = sample.split(/\s+/).filter(Boolean).length
  const sentences = Math.max(1, sample.split(/[.!?]+/).filter((s) => s.trim().length > 0).length)
  const avg = words / sentences
  if (avg < 14) return 'easy'
  if (avg < 22) return 'medium'
  return 'hard'
}

function extractOpeningLine(paragraphs: Paragraph[]): string | undefined {
  const first = paragraphs[0]?.text.trim()
  if (!first) return undefined
  const m = first.match(/^.{15,160}?[.!?](?=\s|$)/)
  if (m) return m[0]
  return first.length > 150 ? `${first.slice(0, 147).trimEnd()}…` : first
}

export function buildImportedBook(input: {
  title: string
  author?: string
  cover?: BookCover
  chapters: Chapter[]
}): { meta: BookMeta; chapters: Chapter[] } {
  const title = input.title.trim() || 'Untitled Book'
  const author = input.author?.trim() || 'Personal Import'
  const chapters = input.chapters
    .map((c, idx) => ({
      title: c.title.trim() || `Section ${idx + 1}`,
      paragraphs: c.paragraphs.filter((p) => p.text.trim().length > 0),
    }))
    .filter((c) => c.paragraphs.length > 0)

  if (chapters.length === 0) {
    throw new Error('The file has no readable chapters or paragraphs.')
  }

  const slugBase = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32)
  const id = `custom-${slugBase || 'book'}-${Date.now().toString(36)}`

  const wordCount = chapters.reduce(
    (sum, c) => sum + c.paragraphs.reduce((n, p) => n + p.text.split(/\s+/).length, 0),
    0,
  )

  const cover = input.cover ?? COVERS[title.length % COVERS.length]
  const firstParas = chapters[0]?.paragraphs ?? []
  const meta: BookMeta = {
    id,
    title,
    author,
    year: new Date().getFullYear(),
    genre: 'My Import',
    cover,
    format: 'prose',
    wordCount,
    guidedChapters: 0,
    difficulty: estimateDifficulty(firstParas),
    editionNote: 'Personal import · stored locally on this device',
    openingLine: extractOpeningLine(firstParas),
    custom: true,
    blurb: `Imported on this device · ${chapters.length} ${chapters.length === 1 ? 'section' : 'chapters'}.`,
    chapters: chapters.map((c, idx) => ({ title: c.title, file: `chapter-${idx + 1}.json` })),
  }

  return { meta, chapters }
}

export function parseImportedBook(input: {
  title: string
  author?: string
  cover?: BookCover
  rawText: string
}): { meta: BookMeta; chapters: Chapter[] } {
  const title = input.title.trim() || 'Untitled Book'
  const clean = stripGutenberg(input.rawText)
  if (!clean) {
    throw new Error('The text is empty. Paste or choose a file with readable text.')
  }

  const headingRe =
    /^(?:(?:chapter|CHAPTER|Chapter|part|PART|Part|letter|LETTER|Letter|book|BOOK)\s+(?:[IVXLCDM]+|\d+)\b.*|(?:FIRST|SECOND|THIRD|FOURTH|FIFTH|SIXTH)\s+NIGHT\b.*|(?:PROLOGUE|EPILOGUE|MORNING)\b.*)$/gm
  const matches = Array.from(clean.matchAll(headingRe))

  const chapters: Chapter[] = []
  if (matches.length >= 2) {
    for (let i = 0; i < matches.length; i += 1) {
      const m = matches[i]
      const start = (m.index ?? 0) + m[0].length
      const end = i + 1 < matches.length ? (matches[i + 1].index ?? clean.length) : clean.length
      const body = clean.slice(start, end).trim()
      if (body.length < 80) continue
      const paragraphs = toParagraphs(body)
      if (paragraphs.length > 0) {
        chapters.push({
          title: m[0].replace(/\s+/g, ' ').trim(),
          paragraphs,
        })
      }
    }
  }

  // Fallback: split long single-section texts into ~2,200-word reading sections
  if (chapters.length === 0) {
    const allParas = toParagraphs(clean)
    const TARGET_WORDS = 2200
    let bucket: Paragraph[] = []
    let bucketWords = 0
    let part = 1
    for (const p of allParas) {
      const w = p.text.split(/\s+/).length
      bucket.push({ id: `p${bucket.length + 1}`, text: p.text })
      bucketWords += w
      if (bucketWords >= TARGET_WORDS) {
        chapters.push({ title: allParas.length > 25 ? `Part ${part}` : title, paragraphs: bucket })
        bucket = []
        bucketWords = 0
        part += 1
      }
    }
    if (bucket.length > 0) {
      chapters.push({
        title: chapters.length === 0 ? title : `Part ${part}`,
        paragraphs: bucket,
      })
    }
  }

  return buildImportedBook({
    title,
    author: input.author,
    cover: input.cover,
    chapters,
  })
}

export function loadCustomBooks(): BookMeta[] {
  try {
    const raw = localStorage.getItem(INDEX_KEY)
    if (raw) return JSON.parse(raw) as BookMeta[]
  } catch {
    // ignore
  }
  return []
}

export function saveCustomBook(meta: BookMeta, chapters: Chapter[]): BookMeta[] {
  const existing = loadCustomBooks().filter((b) => b.id !== meta.id)
  const next = [meta, ...existing]
  try {
    localStorage.setItem(bookDataKey(meta.id), JSON.stringify(chapters))
    localStorage.setItem(INDEX_KEY, JSON.stringify(next))
  } catch {
    // Roll back partial write
    try {
      localStorage.removeItem(bookDataKey(meta.id))
    } catch {
      // ignore
    }
    throw new Error('This book is too large for browser storage. Try a shorter excerpt.')
  }
  return next
}

export function deleteCustomBook(bookId: string): BookMeta[] {
  const next = loadCustomBooks().filter((b) => b.id !== bookId)
  try {
    localStorage.removeItem(bookDataKey(bookId))
    localStorage.setItem(INDEX_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
  return next
}

export function loadCustomChapter(bookId: string, chapterIndex: number): Chapter | null {
  try {
    const raw = localStorage.getItem(bookDataKey(bookId))
    if (!raw) return null
    const list = JSON.parse(raw) as Chapter[]
    return list[chapterIndex] ?? null
  } catch {
    return null
  }
}

export function loadAllCustomChapters(bookId: string): Chapter[] | null {
  try {
    const raw = localStorage.getItem(bookDataKey(bookId))
    return raw ? (JSON.parse(raw) as Chapter[]) : null
  } catch {
    return null
  }
}
