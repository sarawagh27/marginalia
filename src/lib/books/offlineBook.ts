import type { BookMeta } from '../../types'
import { appBaseUrl } from '../sync/routes'

export const OFFLINE_BOOKS_CACHE = 'offline-books-v1'

export function isOfflineCacheSupported(): boolean {
  return typeof window !== 'undefined' && 'caches' in window
}

function chapterUrls(book: BookMeta): string[] {
  const base = `${appBaseUrl()}books/${book.id}/`
  return book.chapters.map((c) => new URL(`${base}${c.file}`, window.location.href).href)
}

export async function isBookDownloaded(book: BookMeta): Promise<boolean> {
  if (!isOfflineCacheSupported() || book.chapters.length === 0) return false
  try {
    const cache = await window.caches.open(OFFLINE_BOOKS_CACHE)
    const matches = await Promise.all(chapterUrls(book).map((u) => cache.match(u)))
    return matches.every(Boolean)
  } catch {
    return false
  }
}

export function formatStorageError(err: unknown): string {
  if (err instanceof DOMException && err.name === 'QuotaExceededError') {
    return 'Storage is full. Free up device space or remove a downloaded book.'
  }
  if (err instanceof Error && err.message) return err.message
  return 'Could not save chapters for offline reading. Please try again.'
}

export async function downloadBook(
  book: BookMeta,
  onProgress: (done: number, total: number) => void,
): Promise<void> {
  if (!isOfflineCacheSupported()) {
    throw new Error('Offline storage is not supported in this browser.')
  }
  const urls = chapterUrls(book)
  const total = urls.length
  onProgress(0, total)

  const cache = await window.caches.open(OFFLINE_BOOKS_CACHE)
  const BATCH = 4
  let done = 0

  for (let i = 0; i < urls.length; i += BATCH) {
    const chunk = urls.slice(i, i + BATCH)
    await Promise.all(
      chunk.map(async (url) => {
        const res = await fetch(url)
        if (!res.ok) throw new Error(`Download failed (${res.status}). Check your connection.`)
        await cache.put(url, res)
        done += 1
        onProgress(done, total)
      }),
    )
  }
}

export async function removeBookDownload(book: BookMeta): Promise<void> {
  if (!isOfflineCacheSupported()) return
  const cache = await window.caches.open(OFFLINE_BOOKS_CACHE)
  await Promise.all(chapterUrls(book).map((u) => cache.delete(u)))
}
