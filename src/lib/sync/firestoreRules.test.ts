// Needs the Firestore emulator: run with `npm run test:rules`
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { collectionGroup, doc, getDoc, getDocs, setDoc, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import rules from '../../../config/firebase/firestore.rules?raw'

const current = vi.hoisted(() => ({ db: null as unknown }))
vi.mock('./firebase', () => ({
  get db() {
    return current.db
  },
}))

import * as cloud from './cloudSync'
import { DEFAULT_SETTINGS } from './storage'

describe.skipIf(!import.meta.env.FIRESTORE_EMULATOR_HOST)('firestore.rules', () => {
  let env: RulesTestEnvironment
  const as = (uid: string | null) =>
    (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore() as unknown as Firestore

  /** Write one of everything through the app's own sync code */
  const seed = async (uid: string) => {
    current.db = as(uid)
    const place = { bookId: 'hamlet', bookTitle: 'Hamlet', chapter: 0, chapterTitle: 'Act I', paragraphId: 'p1', savedAt: 1 }
    await cloud.pushSettingsCloud(uid, DEFAULT_SETTINGS)
    await cloud.pushActivityCloud(uid, { '2026-01-01': 60 }, [], [{ bookId: 'hamlet', chapter: 0, finishedAt: 1 }])
    await cloud.pushProgressCloud(uid, 'hamlet', { chapter: 1, scroll: 10, at: 1 })
    await cloud.pushVocabEntryCloud(uid, { word: 'wit', meaning: 'm', context: '', bookTitle: 'Hamlet', chapter: 'Act I', savedAt: 1 })
    await cloud.pushBookmarkCloud(uid, { ...place, id: 'b1', snippet: 's' })
    await cloud.pushHighlightCloud(uid, { ...place, id: 'h1', start: 0, end: 4, quote: 'Word', color: 'yellow', note: 'n' })
    await cloud.pushCustomBookCloud(
      uid,
      { id: 'custom-1', title: 'T', author: 'A', year: 2026, blurb: '', custom: true, chapters: [{ title: 'One', file: 'custom' }] },
      [{ title: 'One', paragraphs: [{ id: 'p1', text: 'Hello' }] }],
    )
  }

  const count = async () => {
    let total = 0
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore() as unknown as Firestore
      for (const name of ['state', 'progress', 'vocab', 'bookmarks', 'highlights', 'customBooks', 'customBookChapters']) {
        total += (await getDocs(collectionGroup(db, name))).size
      }
    })
    return total
  }

  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: 'demo-marginalia',
      firestore: { rules },
    })
  })
  beforeEach(() => env.clearFirestore())
  afterAll(() => env?.cleanup())

  it("accepts everything the app writes to the reader's own account", async () => {
    await seed('alice')
    expect(await count()).toBe(8)
    expect((await cloud.fetchRemoteSnapshot('alice')).highlights).toHaveLength(1)
  })

  it('keeps other readers and signed-out visitors out', async () => {
    await seed('alice')
    for (const db of [as('bob'), as(null)]) {
      for (const path of ['state/settings', 'highlights/h1', 'customBookChapters/custom-1__ch_0']) {
        await assertFails(getDoc(doc(db, `users/alice/${path}`)))
      }
      await assertFails(setDoc(doc(db, 'users/alice/progress/hamlet'), { bookId: 'hamlet', chapter: 0, scroll: 0, at: 1, updatedAt: 1 }))
    }
  })

  it('rejects malformed data and unknown places', async () => {
    const db = as('alice')
    const good = { bookId: 'hamlet', chapter: 0, scroll: 0, at: 1, updatedAt: 1 }
    const ref = doc(db, 'users/alice/progress/hamlet')
    await assertSucceeds(setDoc(ref, good))
    await assertFails(setDoc(ref, { ...good, extra: true }))
    await assertFails(setDoc(ref, { ...good, chapter: -1 }))
    await assertFails(setDoc(ref, { ...good, bookId: 'other' }))
    await assertFails(setDoc(doc(db, 'users/alice/other/x'), { a: 1 }))
    await assertFails(setDoc(doc(db, 'public/x'), { a: 1 }))
  })

  it("deletes all of one reader's data and nobody else's", async () => {
    await seed('bob')
    await seed('alice')
    current.db = as('alice')
    await cloud.deleteUserCloud('alice')
    expect(await count()).toBe(8)
    await assertSucceeds(getDoc(doc(as('bob'), 'users/bob/highlights/h1')))
  })
})
