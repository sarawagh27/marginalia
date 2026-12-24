export interface Bookmark {
  /** `${bookId}:${chapterIndex}:${paragraphId}` */
  id: string
  bookId: string
  bookTitle: string
  chapter: number
  chapterTitle: string
  paragraphId: string
  snippet: string
  savedAt: number
}

const KEY = 'cr:bookmarks'

export function bookmarkId(bookId: string, chapter: number, paragraphId: string): string {
  return `${bookId}:${chapter}:${paragraphId}`
}

export function loadBookmarks(): Bookmark[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as Bookmark[]
  } catch {
    // ignore
  }
  return []
}

export function saveBookmarks(list: Bookmark[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // ignore
  }
}

export function makeSnippet(text: string, max = 140): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max).trimEnd()}…` : t
}
