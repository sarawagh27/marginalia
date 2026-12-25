/** A passage link this reader created, with the key that lets them delete it. */
export interface ShareLink {
  /** Passage id: the link is /p/<id> */
  id: string
  key: string
  bookTitle: string
  chapterTitle: string
  snippet: string
  savedAt: number
}

const KEY = 'cr:shares'

function isShareLink(value: unknown): value is ShareLink {
  const s = value as Partial<ShareLink> | null
  return (
    typeof s?.id === 'string' &&
    typeof s.key === 'string' &&
    typeof s.bookTitle === 'string' &&
    typeof s.chapterTitle === 'string' &&
    typeof s.snippet === 'string' &&
    typeof s.savedAt === 'number'
  )
}

export function loadShares(): ShareLink[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isShareLink) : []
  } catch {
    return []
  }
}

export function saveShares(list: ShareLink[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // ignore
  }
}
