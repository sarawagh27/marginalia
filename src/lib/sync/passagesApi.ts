import type { BookCover } from '../../types'
import type { QuoteCardTheme } from './quoteCard'

export interface SharedPassageInput {
  bookId: string
  bookTitle: string
  author?: string
  chapterIndex: number
  chapterTitle: string
  paragraphId?: string
  quote: string
  note?: string
  cover?: BookCover
  theme?: QuoteCardTheme
}

export interface SharedPassageRecord extends SharedPassageInput {
  id: string
  views?: number
  createdAt?: string
  storage: 'postgres' | 'stateless'
}

interface CompactPassagePayload {
  b: string
  t: string
  a?: string
  ci: number
  ct: string
  p?: string
  q: string
  n?: string
  c?: BookCover
  th?: QuoteCardTheme
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(raw: string): Uint8Array {
  const padded = raw.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((raw.length + 3) % 4)
  const bin = atob(padded)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i)
  return out
}

export function encodeStatelessPassage(input: SharedPassageInput): string {
  const compact: CompactPassagePayload = {
    b: input.bookId.slice(0, 64),
    t: input.bookTitle.slice(0, 180),
    ...(input.author ? { a: input.author.slice(0, 140) } : {}),
    ci: Math.max(0, Math.floor(input.chapterIndex)),
    ct: input.chapterTitle.slice(0, 180),
    ...(input.paragraphId ? { p: input.paragraphId.slice(0, 64) } : {}),
    q: input.quote.trim().slice(0, 900),
    ...(input.note?.trim() ? { n: input.note.trim().slice(0, 400) } : {}),
    ...(input.cover ? { c: input.cover } : {}),
    ...(input.theme ? { th: input.theme } : {}),
  }
  const bytes = new TextEncoder().encode(JSON.stringify(compact))
  return `s-${bytesToBase64Url(bytes)}`
}

export function decodeStatelessPassage(id: string): SharedPassageRecord | null {
  if (!id.startsWith('s-')) return null
  try {
    const json = new TextDecoder().decode(base64UrlToBytes(id.slice(2)))
    const p = JSON.parse(json) as Partial<CompactPassagePayload>
    if (!p.b || !p.t || !p.q) return null
    return {
      id,
      bookId: String(p.b),
      bookTitle: String(p.t),
      author: p.a ? String(p.a) : undefined,
      chapterIndex: typeof p.ci === 'number' && p.ci >= 0 ? p.ci : 0,
      chapterTitle: p.ct ? String(p.ct) : 'Passage',
      paragraphId: p.p ? String(p.p) : undefined,
      quote: String(p.q),
      note: p.n ? String(p.n) : undefined,
      cover: p.c,
      theme: p.th,
      storage: 'stateless',
    }
  } catch {
    return null
  }
}

export async function createShareablePassage(
  input: SharedPassageInput,
): Promise<{ id: string; path: string; storage: 'postgres' | 'stateless'; deleteKey?: string }> {
  try {
    const res = await fetch('/api/passages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    if (res.ok) {
      const data = (await res.json()) as { id?: string; path?: string; deleteKey?: string }
      if (data.id) {
        return {
          id: data.id,
          path: data.path ?? `/p/${data.id}`,
          storage: 'postgres',
          deleteKey: data.deleteKey,
        }
      }
    }
  } catch {
    // Offline or local Vite server without serverless API -> stateless permalink fallback
  }

  const id = encodeStatelessPassage(input)
  return { id, path: `/p/${id}`, storage: 'stateless' }
}

/** Take a shared link down for everyone. A link that is already gone counts as deleted. */
export async function deleteSharedPassage(id: string, key: string): Promise<void> {
  const res = await fetch(`/api/passages/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${key}` },
  }).catch(() => null)
  if (res?.status === 429) {
    throw new Error('Too many links deleted at once. Try again in a minute.')
  }
  if (!res?.ok && res?.status !== 404) {
    throw new Error('Could not delete the shared link. Check your connection and try again.')
  }
}

interface ApiPassageRow {
  id: string
  book_id: string
  book_title: string
  author?: string | null
  chapter_index: number
  chapter_title: string
  paragraph_id?: string | null
  quote: string
  note?: string | null
  cover?: BookCover | null
  theme?: QuoteCardTheme | null
  views?: number
  created_at?: string
}

/** null when there is no such passage; 'busy' when this address has opened too many just now. */
export async function fetchSharedPassage(id: string): Promise<SharedPassageRecord | 'busy' | null> {
  if (id.startsWith('s-')) {
    return decodeStatelessPassage(id)
  }
  try {
    const res = await fetch(`/api/passages/${encodeURIComponent(id)}`)
    if (res.status === 429) return 'busy'
    if (!res.ok) return null
    const data = (await res.json()) as { passage?: ApiPassageRow }
    const row = data.passage
    if (!row) return null
    return {
      id: row.id,
      bookId: row.book_id,
      bookTitle: row.book_title,
      author: row.author ?? undefined,
      chapterIndex: row.chapter_index,
      chapterTitle: row.chapter_title,
      paragraphId: row.paragraph_id ?? undefined,
      quote: row.quote,
      note: row.note ?? undefined,
      cover: row.cover ?? undefined,
      theme: row.theme ?? undefined,
      views: typeof row.views === 'number' ? row.views : undefined,
      createdAt: row.created_at,
      storage: 'postgres',
    }
  } catch {
    return null
  }
}
