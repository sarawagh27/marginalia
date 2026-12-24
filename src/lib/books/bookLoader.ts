import type { BookMeta, Chapter } from '../../types'
import { fetchAllCustomChaptersCloud, fetchCustomChapterCloud } from '../sync/lazyCloud'
import { loadAllCustomChapters, loadCustomChapter } from './customBooks'
import { appBaseUrl } from '../sync/routes'

async function signedInUid(): Promise<string | undefined> {
  const { auth } = await import('../sync/firebase')
  await auth.authStateReady()
  return auth.currentUser?.uid
}

export async function fetchBookChapter(book: BookMeta, chapterIndex: number): Promise<Chapter> {
  if (book.custom) {
    const ch = loadCustomChapter(book.id, chapterIndex)
    if (ch) return ch
    const uid = await signedInUid()
    if (uid) {
      const remote = await fetchCustomChapterCloud(uid, book.id, chapterIndex)
      if (remote) return remote
    }
    throw new Error('Imported chapter not found')
  }
  const file = book.chapters[chapterIndex]?.file
  if (!file) throw new Error('Chapter not found')
  const res = await fetch(`${appBaseUrl()}books/${book.id}/${file}`)
  if (!res.ok) throw new Error(String(res.status))
  return res.json() as Promise<Chapter>
}

export async function fetchAllBookChapters(book: BookMeta): Promise<Chapter[]> {
  if (book.custom) {
    const local = loadAllCustomChapters(book.id)
    if (local && local.length > 0) return local
    const uid = await signedInUid()
    if (uid) {
      return fetchAllCustomChaptersCloud(uid, book.id)
    }
    return []
  }
  return Promise.all(book.chapters.map((_, i) => fetchBookChapter(book, i)))
}
