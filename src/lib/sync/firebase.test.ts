// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'

const clear = vi.hoisted(() => vi.fn<() => Promise<void>>())
vi.mock('firebase/app', () => ({ getApps: () => [], getApp: vi.fn(), initializeApp: vi.fn() }))
vi.mock('firebase/auth', () => ({ getAuth: vi.fn(), GoogleAuthProvider: class {} }))
vi.mock('firebase/firestore', () => ({
  clearIndexedDbPersistence: clear,
  getFirestore: vi.fn(),
  initializeFirestore: vi.fn(),
  persistentLocalCache: vi.fn(),
  persistentMultipleTabManager: vi.fn(),
}))

import { clearSignedOutCache, EMAIL_LINK_STORAGE_KEY } from './firebase'
import { beginSignOutCleanup, finishSignOutCleanup, SIGN_OUT_KEY } from './storage'

beforeEach(() => {
  localStorage.clear()
  clear.mockReset()
})

it('wipes reader data once, then leaves only the cache to clear', () => {
  localStorage.setItem('cr:vocab', '[1]')
  localStorage.setItem('cr:settings', '{}')
  localStorage.setItem('cr:onboarded', '1')
  localStorage.setItem(EMAIL_LINK_STORAGE_KEY, 'reader@example.test') // a link never opened
  beginSignOutCleanup()
  expect(Object.keys(localStorage).sort()).toEqual(['cr:onboarded', SIGN_OUT_KEY])

  localStorage.setItem('cr:progress:hamlet', '{}') // a late write before the reload
  finishSignOutCleanup()
  expect(localStorage.getItem('cr:progress:hamlet')).toBeNull()

  localStorage.setItem('cr:vocab', '[2]') // the next reader, cache still not cleared
  finishSignOutCleanup()
  expect(localStorage.getItem('cr:vocab')).toBe('[2]')
})

it('touches nothing without a deliberate sign-out', async () => {
  localStorage.setItem('cr:vocab', '[1]')
  finishSignOutCleanup()
  await clearSignedOutCache()
  expect(localStorage.getItem('cr:vocab')).toBe('[1]')
  expect(clear).not.toHaveBeenCalled()
})

it('drops the marker once the cache is cleared', async () => {
  localStorage.setItem(SIGN_OUT_KEY, 'cache')
  clear.mockResolvedValue()
  await clearSignedOutCache()
  expect(localStorage.getItem(SIGN_OUT_KEY)).toBeNull()
})

it('keeps the marker when clearing fails or is blocked by another tab', async () => {
  localStorage.setItem(SIGN_OUT_KEY, 'cache')
  clear.mockRejectedValueOnce(new Error('in use'))
  await clearSignedOutCache()
  clear.mockReturnValueOnce(new Promise(() => {}))
  await clearSignedOutCache(10)
  expect(localStorage.getItem(SIGN_OUT_KEY)).toBe('cache')
})
