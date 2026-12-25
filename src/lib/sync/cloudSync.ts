import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  setDoc,
  waitForPendingWrites,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore'
import type { BookMeta, Chapter } from '../../types'
import type { Bookmark } from './bookmarks'
import type { Highlight } from './highlights'
import type { ShareLink } from './shares'
import type { CompletedChapter, DayLog } from './stats'
import type { Progress, Settings } from './storage'
import type { VocabEntry } from '../reader/vocab'
import { db } from './firebase'

export interface CloudUserSnapshot {
  settings: Settings
  stats: DayLog
  freezes: string[]
  completed: CompletedChapter[]
  progress: Record<string, Progress>
  vocab: VocabEntry[]
  bookmarks: Bookmark[]
  highlights: Highlight[]
  customBooks: BookMeta[]
  shares: ShareLink[]
}

export interface RemoteUserSnapshot {
  settings: Settings | null
  settingsUpdatedAt: number
  stats: DayLog
  freezes: string[]
  completed: CompletedChapter[]
  progress: Record<string, Progress>
  vocab: VocabEntry[]
  bookmarks: Bookmark[]
  highlights: Highlight[]
  customBooks: BookMeta[]
  /** null when the project's rules don't cover shares yet */
  shares: ShareLink[] | null
}

export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as T
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) out[k] = stripUndefined(v)
    }
    return out as T
  }
  return value
}

export function safeDocId(raw: string): string {
  return encodeURIComponent(raw.trim().toLowerCase()).replace(/%/g, '_').slice(0, 120) || 'item'
}

export function chapterDocId(bookId: string, chapterIndex: number): string {
  return `${bookId}__ch_${chapterIndex}`
}

function mergeById<T extends { savedAt: number }>(
  local: T[],
  remote: T[],
  keyOf: (item: T) => string,
): { merged: T[]; toUpload: T[] } {
  const map = new Map<string, T>()
  for (const item of remote) map.set(keyOf(item), item)

  const toUpload: T[] = []
  for (const item of local) {
    const key = keyOf(item)
    const prev = map.get(key)
    if (!prev) {
      map.set(key, item)
      toUpload.push(item)
    } else if (item.savedAt > prev.savedAt) {
      map.set(key, item)
      toUpload.push(item)
    }
  }
  const merged = Array.from(map.values()).sort((a, b) => b.savedAt - a.savedAt)
  return { merged, toUpload }
}

/**
 * Pure merge helper combining local guest/device state with remote Firestore state.
 * Returns the unified state for the client plus only the deltas that need uploading.
 */
export function mergeSnapshots(
  local: CloudUserSnapshot,
  remote: RemoteUserSnapshot,
  localSettingsUpdatedAt = 0,
): {
  merged: CloudUserSnapshot
  pushSettings: boolean
  pushActivity: boolean
  progressToUpload: Record<string, Progress>
  vocabToUpload: VocabEntry[]
  bookmarksToUpload: Bookmark[]
  highlightsToUpload: Highlight[]
  booksToUpload: BookMeta[]
  sharesToUpload: ShareLink[]
} {
  const pushSettings =
    remote.settings === null || localSettingsUpdatedAt > remote.settingsUpdatedAt
  const settings = pushSettings ? local.settings : (remote.settings ?? local.settings)

  const stats: DayLog = { ...remote.stats }
  let pushActivity = Object.keys(remote.stats).length === 0 && Object.keys(local.stats).length > 0
  for (const [day, secs] of Object.entries(local.stats)) {
    const prev = stats[day] ?? 0
    if (secs > prev) {
      stats[day] = secs
      pushActivity = true
    }
  }

  const freezeSet = new Set([...remote.freezes, ...local.freezes])
  if (freezeSet.size > remote.freezes.length) pushActivity = true
  const freezes = Array.from(freezeSet)

  const completedMap = new Map<string, CompletedChapter>()
  for (const c of remote.completed) completedMap.set(`${c.bookId}:${c.chapter}`, c)
  for (const c of local.completed) {
    const k = `${c.bookId}:${c.chapter}`
    if (!completedMap.has(k)) {
      completedMap.set(k, c)
      pushActivity = true
    }
  }
  const completed = Array.from(completedMap.values()).sort((a, b) => b.finishedAt - a.finishedAt)

  const progress: Record<string, Progress> = { ...remote.progress }
  const progressToUpload: Record<string, Progress> = {}
  for (const [bookId, lp] of Object.entries(local.progress)) {
    const rp = remote.progress[bookId]
    if (!rp || (lp.at ?? 0) > (rp.at ?? 0)) {
      progress[bookId] = lp
      progressToUpload[bookId] = lp
    }
  }

  // For vocab, keep whichever copy has higher mastery box or newer savedAt
  const vocabMap = new Map<string, VocabEntry>()
  for (const v of remote.vocab) vocabMap.set(v.word.toLowerCase(), v)
  const vocabToUpload: VocabEntry[] = []
  for (const v of local.vocab) {
    const k = v.word.toLowerCase()
    const prev = vocabMap.get(k)
    const localWins =
      !prev ||
      (v.box ?? 0) > (prev.box ?? 0) ||
      ((v.box ?? 0) === (prev.box ?? 0) && (v.due ?? 0) > (prev.due ?? 0)) ||
      v.savedAt > prev.savedAt
    if (localWins) {
      vocabMap.set(k, v)
      vocabToUpload.push(v)
    }
  }
  const vocab = Array.from(vocabMap.values()).sort((a, b) => b.savedAt - a.savedAt)

  const { merged: bookmarks, toUpload: bookmarksToUpload } = mergeById(
    local.bookmarks,
    remote.bookmarks,
    (b) => b.id,
  )
  const { merged: highlights, toUpload: highlightsToUpload } = mergeById(
    local.highlights,
    remote.highlights,
    (h) => h.id,
  )

  const bookMap = new Map<string, BookMeta>()
  for (const b of remote.customBooks) bookMap.set(b.id, b)
  const booksToUpload: BookMeta[] = []
  for (const b of local.customBooks) {
    if (!bookMap.has(b.id)) {
      bookMap.set(b.id, b)
      booksToUpload.push(b)
    }
  }
  const customBooks = Array.from(bookMap.values())

  const { merged: shares, toUpload: sharesToUpload } = mergeById(
    local.shares,
    remote.shares ?? [],
    (s) => s.id,
  )

  return {
    merged: {
      settings,
      stats,
      freezes,
      completed,
      progress,
      vocab,
      bookmarks,
      highlights,
      customBooks,
      shares,
    },
    pushSettings,
    pushActivity,
    progressToUpload,
    vocabToUpload,
    bookmarksToUpload,
    highlightsToUpload,
    booksToUpload,
    sharesToUpload: remote.shares ? sharesToUpload : [],
  }
}

const isDenied = (err: unknown) => (err as { code?: string } | null)?.code === 'permission-denied'

/**
 * Shares were added after the other collections. If the published rules are older than the app,
 * only the link list goes without sync, instead of everything.
 */
async function fetchShares(uid: string): Promise<ShareLink[] | null> {
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'shares'))
    return snap.docs.map((d) => toShare(d.data()))
  } catch (err) {
    if (isDenied(err)) return null
    throw err
  }
}

function toShare(data: unknown): ShareLink {
  const { updatedAt: _ignored, ...share } = data as ShareLink & { updatedAt?: number }
  return share
}

export async function fetchRemoteSnapshot(uid: string): Promise<RemoteUserSnapshot> {
  const [
    settingsSnap,
    activitySnap,
    progressSnap,
    vocabSnap,
    bookmarksSnap,
    highlightsSnap,
    booksSnap,
    shares,
  ] = await Promise.all([
    getDoc(doc(db, 'users', uid, 'state', 'settings')),
    getDoc(doc(db, 'users', uid, 'state', 'activity')),
    getDocs(collection(db, 'users', uid, 'progress')),
    getDocs(collection(db, 'users', uid, 'vocab')),
    getDocs(collection(db, 'users', uid, 'bookmarks')),
    getDocs(collection(db, 'users', uid, 'highlights')),
    getDocs(collection(db, 'users', uid, 'customBooks')),
    fetchShares(uid),
  ])

  const settingsData = settingsSnap.exists()
    ? (settingsSnap.data() as { settings?: Settings; updatedAt?: number })
    : null
  const activityData = activitySnap.exists()
    ? (activitySnap.data() as {
        stats?: DayLog
        freezes?: string[]
        completed?: CompletedChapter[]
      })
    : null

  const progress: Record<string, Progress> = {}
  progressSnap.forEach((d) => {
    const data = d.data() as Progress & { bookId?: string }
    const bookId = data.bookId || d.id
    progress[bookId] = { chapter: data.chapter, scroll: data.scroll, at: data.at }
  })

  const vocab: VocabEntry[] = []
  vocabSnap.forEach((d) => {
    const { updatedAt: _ignored, ...entry } = d.data() as VocabEntry & { updatedAt?: number }
    vocab.push(entry)
  })
  vocab.sort((a, b) => b.savedAt - a.savedAt)

  const bookmarks: Bookmark[] = []
  bookmarksSnap.forEach((d) => {
    const { updatedAt: _ignored, ...bm } = d.data() as Bookmark & { updatedAt?: number }
    bookmarks.push(bm)
  })
  bookmarks.sort((a, b) => b.savedAt - a.savedAt)

  const highlights: Highlight[] = []
  highlightsSnap.forEach((d) => {
    const { updatedAt: _ignored, ...hl } = d.data() as Highlight & { updatedAt?: number }
    highlights.push(hl)
  })
  highlights.sort((a, b) => b.savedAt - a.savedAt)

  const customBooks: BookMeta[] = []
  booksSnap.forEach((d) => {
    const data = d.data() as { meta?: BookMeta }
    if (data.meta) customBooks.push(data.meta)
  })

  return {
    settings: settingsData?.settings ?? null,
    settingsUpdatedAt: settingsData?.updatedAt ?? 0,
    stats: activityData?.stats ?? {},
    freezes: activityData?.freezes ?? [],
    completed: activityData?.completed ?? [],
    progress,
    vocab,
    bookmarks,
    highlights,
    customBooks,
    shares,
  }
}

/** True once the server has every write made so far; false if that takes too long (e.g. offline). */
export async function waitForWrites(timeoutMs = 5000): Promise<boolean> {
  return Promise.race([
    waitForPendingWrites(db).then(
      () => true,
      () => false,
    ),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
  ])
}

export async function pushSettingsCloud(uid: string, settings: Settings): Promise<void> {
  await setDoc(
    doc(db, 'users', uid, 'state', 'settings'),
    // The room sound belongs to the device: rain on the laptop, quiet on the phone
    stripUndefined({ settings: { ...settings, ambientSound: undefined }, updatedAt: Date.now() }),
  )
}

export async function pushActivityCloud(
  uid: string,
  stats: DayLog,
  freezes: string[],
  completed: CompletedChapter[],
): Promise<void> {
  await setDoc(
    doc(db, 'users', uid, 'state', 'activity'),
    stripUndefined({ stats, freezes, completed, updatedAt: Date.now() }),
  )
}

export async function pushProgressCloud(
  uid: string,
  bookId: string,
  progress: Progress,
): Promise<void> {
  const now = Date.now()
  await setDoc(
    doc(db, 'users', uid, 'progress', bookId),
    stripUndefined({
      bookId,
      chapter: progress.chapter,
      scroll: progress.scroll,
      at: progress.at ?? now,
      updatedAt: now,
    }),
  )
}

export async function pushVocabEntryCloud(uid: string, entry: VocabEntry): Promise<void> {
  await setDoc(
    doc(db, 'users', uid, 'vocab', safeDocId(entry.word)),
    stripUndefined({ ...entry, updatedAt: Date.now() }),
  )
}

export async function removeVocabEntryCloud(uid: string, word: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'vocab', safeDocId(word)))
}

export async function pushBookmarkCloud(uid: string, bookmark: Bookmark): Promise<void> {
  await setDoc(
    doc(db, 'users', uid, 'bookmarks', bookmark.id),
    stripUndefined({ ...bookmark, updatedAt: Date.now() }),
  )
}

export async function removeBookmarkCloud(uid: string, bookmarkId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'bookmarks', bookmarkId))
}

export async function pushHighlightCloud(uid: string, highlight: Highlight): Promise<void> {
  await setDoc(
    doc(db, 'users', uid, 'highlights', highlight.id),
    stripUndefined({ ...highlight, updatedAt: Date.now() }),
  )
}

export async function removeHighlightCloud(uid: string, highlightId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'highlights', highlightId))
}

export async function pushShareCloud(uid: string, share: ShareLink): Promise<void> {
  await setDoc(doc(db, 'users', uid, 'shares', share.id), { ...share, updatedAt: Date.now() })
}

export async function removeShareCloud(uid: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'shares', id))
}

export async function pushCustomBookCloud(
  uid: string,
  meta: BookMeta,
  chapters: Chapter[],
): Promise<void> {
  const now = Date.now()
  await setDoc(
    doc(db, 'users', uid, 'customBooks', meta.id),
    stripUndefined({ id: meta.id, meta, updatedAt: now }),
  )

  const CHUNK = 300
  for (let start = 0; start < chapters.length; start += CHUNK) {
    const batch = writeBatch(db)
    const slice = chapters.slice(start, start + CHUNK)
    slice.forEach((ch, offset) => {
      const idx = start + offset
      batch.set(
        doc(db, 'users', uid, 'customBookChapters', chapterDocId(meta.id, idx)),
        stripUndefined({
          bookId: meta.id,
          chapterIndex: idx,
          title: ch.title,
          paragraphs: ch.paragraphs,
          updatedAt: now,
        }),
      )
    })
    await batch.commit()
  }
}

export async function removeCustomBookCloud(uid: string, bookId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'customBooks', bookId))
  const snap = await getDocs(
    query(collection(db, 'users', uid, 'customBookChapters'), where('bookId', '==', bookId)),
  )
  const docs = snap.docs
  const CHUNK = 400
  for (let i = 0; i < docs.length; i += CHUNK) {
    const batch = writeBatch(db)
    for (const d of docs.slice(i, i + CHUNK)) batch.delete(d.ref)
    await batch.commit()
  }
}

const USER_COLLECTIONS = [
  'state',
  'progress',
  'vocab',
  'bookmarks',
  'highlights',
  'customBooks',
  'customBookChapters',
  'shares',
]

/** Delete everything stored for an account. Reads from the server so nothing uncached is missed. */
export async function deleteUserCloud(uid: string): Promise<void> {
  const CHUNK = 400
  for (const name of USER_COLLECTIONS) {
    // The rules allow 'state' documents by name only, so that collection can't be listed
    const refs =
      name === 'state'
        ? ['settings', 'activity'].map((id) => doc(db, 'users', uid, 'state', id))
        : await getDocsFromServer(collection(db, 'users', uid, name)).then(
            (snap) => snap.docs.map((d) => d.ref),
            (err) => {
              // Rules older than the app: nothing can have been stored there
              if (name === 'shares' && isDenied(err)) return []
              throw err
            },
          )
    for (let i = 0; i < refs.length; i += CHUNK) {
      const batch = writeBatch(db)
      for (const ref of refs.slice(i, i + CHUNK)) batch.delete(ref)
      await batch.commit()
    }
  }
}

export async function fetchCustomChapterCloud(
  uid: string,
  bookId: string,
  chapterIndex: number,
): Promise<Chapter | null> {
  const snap = await getDoc(doc(db, 'users', uid, 'customBookChapters', chapterDocId(bookId, chapterIndex)))
  if (!snap.exists()) return null
  const data = snap.data() as { title: string; paragraphs: Chapter['paragraphs'] }
  return { title: data.title, paragraphs: data.paragraphs }
}

export async function fetchAllCustomChaptersCloud(
  uid: string,
  bookId: string,
): Promise<Chapter[]> {
  const snap = await getDocs(
    query(collection(db, 'users', uid, 'customBookChapters'), where('bookId', '==', bookId)),
  )
  const items: { chapterIndex: number; chapter: Chapter }[] = []
  snap.forEach((d) => {
    const data = d.data() as {
      chapterIndex: number
      title: string
      paragraphs: Chapter['paragraphs']
    }
    items.push({
      chapterIndex: data.chapterIndex,
      chapter: { title: data.title, paragraphs: data.paragraphs },
    })
  })
  return items.sort((a, b) => a.chapterIndex - b.chapterIndex).map((i) => i.chapter)
}

export interface CloudListeners {
  onSettings: (settings: Settings) => void
  onActivity: (stats: DayLog, freezes: string[], completed: CompletedChapter[]) => void
  onProgress: (progress: Record<string, Progress>) => void
  onVocab: (vocab: VocabEntry[]) => void
  onBookmarks: (bookmarks: Bookmark[]) => void
  onHighlights: (highlights: Highlight[]) => void
  onCustomBooks: (books: BookMeta[]) => void
  onShares: (shares: ShareLink[]) => void
}

export async function uploadMergedDeltas(
  uid: string,
  result: ReturnType<typeof mergeSnapshots>,
  getLocalChapters: (bookId: string) => Chapter[] | null,
): Promise<void> {
  const tasks: Promise<unknown>[] = []
  if (result.pushSettings) {
    tasks.push(pushSettingsCloud(uid, result.merged.settings))
  }
  if (result.pushActivity) {
    tasks.push(
      pushActivityCloud(
        uid,
        result.merged.stats,
        result.merged.freezes,
        result.merged.completed,
      ),
    )
  }
  for (const [bookId, p] of Object.entries(result.progressToUpload)) {
    tasks.push(pushProgressCloud(uid, bookId, p))
  }
  for (const v of result.vocabToUpload) {
    tasks.push(pushVocabEntryCloud(uid, v))
  }
  for (const bm of result.bookmarksToUpload) {
    tasks.push(pushBookmarkCloud(uid, bm))
  }
  for (const hl of result.highlightsToUpload) {
    tasks.push(pushHighlightCloud(uid, hl))
  }
  for (const meta of result.booksToUpload) {
    const chapters = getLocalChapters(meta.id) ?? []
    tasks.push(pushCustomBookCloud(uid, meta, chapters))
  }
  for (const share of result.sharesToUpload) {
    tasks.push(pushShareCloud(uid, share))
  }
  await Promise.all(tasks)
}

export function subscribeUserCloud(uid: string, listeners: CloudListeners): Unsubscribe {
  const unsubs: Unsubscribe[] = []

  unsubs.push(
    onSnapshot(doc(db, 'users', uid, 'state', 'settings'), (snap) => {
      if (snap.metadata.hasPendingWrites || !snap.exists()) return
      const data = snap.data() as { settings?: Settings }
      if (data.settings) listeners.onSettings(data.settings)
    }),
  )

  unsubs.push(
    onSnapshot(doc(db, 'users', uid, 'state', 'activity'), (snap) => {
      if (snap.metadata.hasPendingWrites || !snap.exists()) return
      const data = snap.data() as {
        stats?: DayLog
        freezes?: string[]
        completed?: CompletedChapter[]
      }
      listeners.onActivity(data.stats ?? {}, data.freezes ?? [], data.completed ?? [])
    }),
  )

  unsubs.push(
    onSnapshot(collection(db, 'users', uid, 'progress'), (snap) => {
      if (snap.metadata.hasPendingWrites) return
      const out: Record<string, Progress> = {}
      snap.forEach((d) => {
        const data = d.data() as Progress & { bookId?: string }
        out[data.bookId || d.id] = { chapter: data.chapter, scroll: data.scroll, at: data.at }
      })
      listeners.onProgress(out)
    }),
  )

  unsubs.push(
    onSnapshot(collection(db, 'users', uid, 'vocab'), (snap) => {
      if (snap.metadata.hasPendingWrites) return
      const list: VocabEntry[] = []
      snap.forEach((d) => {
        const { updatedAt: _ignored, ...entry } = d.data() as VocabEntry & { updatedAt?: number }
        list.push(entry)
      })
      list.sort((a, b) => b.savedAt - a.savedAt)
      listeners.onVocab(list)
    }),
  )

  unsubs.push(
    onSnapshot(collection(db, 'users', uid, 'bookmarks'), (snap) => {
      if (snap.metadata.hasPendingWrites) return
      const list: Bookmark[] = []
      snap.forEach((d) => {
        const { updatedAt: _ignored, ...bm } = d.data() as Bookmark & { updatedAt?: number }
        list.push(bm)
      })
      list.sort((a, b) => b.savedAt - a.savedAt)
      listeners.onBookmarks(list)
    }),
  )

  unsubs.push(
    onSnapshot(collection(db, 'users', uid, 'highlights'), (snap) => {
      if (snap.metadata.hasPendingWrites) return
      const list: Highlight[] = []
      snap.forEach((d) => {
        const { updatedAt: _ignored, ...hl } = d.data() as Highlight & { updatedAt?: number }
        list.push(hl)
      })
      list.sort((a, b) => b.savedAt - a.savedAt)
      listeners.onHighlights(list)
    }),
  )

  unsubs.push(
    onSnapshot(collection(db, 'users', uid, 'customBooks'), (snap) => {
      if (snap.metadata.hasPendingWrites) return
      const list: BookMeta[] = []
      snap.forEach((d) => {
        const data = d.data() as { meta?: BookMeta }
        if (data.meta) list.push(data.meta)
      })
      listeners.onCustomBooks(list)
    }),
  )

  unsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'shares'),
      (snap) => {
        if (snap.metadata.hasPendingWrites) return
        const list = snap.docs.map((d) => toShare(d.data()))
        list.sort((a, b) => b.savedAt - a.savedAt)
        listeners.onShares(list)
      },
      () => {}, // Not in the published rules yet: keep this device's list
    ),
  )

  return () => {
    for (const u of unsubs) u()
  }
}
