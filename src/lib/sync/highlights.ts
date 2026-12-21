export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink'

export const HIGHLIGHT_COLORS: { id: HighlightColor; label: string; swatch: string }[] = [
  { id: 'yellow', label: 'Yellow', swatch: '#eab308' },
  { id: 'green', label: 'Green', swatch: '#22c55e' },
  { id: 'blue', label: 'Blue', swatch: '#3b82f6' },
  { id: 'pink', label: 'Pink', swatch: '#ec4899' },
]

export interface Highlight {
  id: string
  bookId: string
  bookTitle: string
  chapter: number
  chapterTitle: string
  paragraphId: string
  start: number
  end: number
  quote: string
  color: HighlightColor
  note?: string
  savedAt: number
}

const KEY = 'cr:highlights'

export function loadHighlights(): Highlight[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as Highlight[]
  } catch {
    // ignore
  }
  return []
}

export function saveHighlights(list: Highlight[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // ignore
  }
}

export function updateHighlightEntry(
  list: Highlight[],
  id: string,
  patch: { color?: HighlightColor; note?: string },
): Highlight[] {
  return list.map((h) => {
    if (h.id !== id) return h
    const note = patch.note !== undefined ? patch.note.trim() || undefined : h.note
    return {
      ...h,
      color: patch.color ?? h.color,
      note,
    }
  })
}
