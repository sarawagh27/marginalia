// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const fb = vi.hoisted(() => ({
  signInWithEmailAndPassword: vi.fn<() => Promise<unknown>>(),
  createUserWithEmailAndPassword: vi.fn<() => Promise<unknown>>(),
  sendPasswordResetEmail: vi.fn<() => Promise<void>>(),
  signInWithEmailLink: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}))
vi.mock('firebase/auth', async (original) => ({
  ...(await original<typeof import('firebase/auth')>()),
  ...fb,
}))
vi.mock('../../lib/sync/firebase', () => ({
  auth: {},
  googleProvider: {},
  EMAIL_LINK_STORAGE_KEY: 'test',
}))

import AuthModal from './AuthModal'

const props: ComponentProps<typeof AuthModal> = {
  open: true,
  user: null,
  syncStatus: 'guest',
  syncError: null,
  lastSyncedAt: null,
  counts: {
    words: 0,
    dueWords: 0,
    highlights: 0,
    bookmarks: 0,
    books: 0,
    chaptersFinished: 0,
    todayMinutes: 0,
    totalMinutes: 0,
    streakDays: 0,
  },
  shareCount: 0,
  onBeforeSignOut: async () => true,
  onAfterSignOut: () => {},
  onDeleteCloudData: async () => {},
  onRetrySync: () => {},
  onClose: () => {},
}

let root: Root

const type = (selector: string, value: string) => {
  const input = document.querySelector<HTMLInputElement>(selector)!
  // React only notices a change made through the native setter
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  const host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => root.render(<AuthModal {...props} />))
  await act(async () => {
    type('input[type="email"]', 'reader@example.test')
    type('input[type="password"]', 'secret-password')
  })
})

afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

const signIn = () =>
  act(async () => document.querySelector<HTMLInputElement>('input[type="password"]')!.form!.requestSubmit())
const resetPassword = () =>
  act(async () =>
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Forgot password'))!
      .click(),
  )

it.each(['auth/user-not-found', 'auth/wrong-password', 'auth/invalid-credential'])(
  'gives the same sign-in error for %s',
  async (code) => {
    fb.signInWithEmailAndPassword.mockRejectedValueOnce({ code })
    await signIn()
    expect(document.body.textContent).toContain('Incorrect email or password.')
  },
)

it('gives the same reset notice whether or not the account exists', async () => {
  const notice = 'If reader@example.test has an account, a password reset email is on its way.'
  fb.sendPasswordResetEmail.mockResolvedValueOnce()
  await resetPassword()
  expect(document.body.textContent).toContain(notice)

  fb.sendPasswordResetEmail.mockRejectedValueOnce({ code: 'auth/user-not-found' })
  await resetPassword()
  expect(document.body.textContent).toContain(notice)
  expect(document.body.textContent).not.toContain('Incorrect email')
})

it('still reports a reset that could not be sent', async () => {
  fb.sendPasswordResetEmail.mockRejectedValueOnce({ code: 'auth/network-request-failed' })
  await resetPassword()
  expect(document.body.textContent).toContain('You appear to be offline')
  expect(document.body.textContent).not.toContain('is on its way')
})

it('finishes an emailed sign-in with the link from landing, not the current address', async () => {
  const link = 'https://example.test/?mode=signIn&oobCode=abc'
  fb.signInWithEmailLink.mockResolvedValueOnce({})
  await act(async () => root.render(<AuthModal {...props} pendingEmailLink={link} />))
  await act(async () => document.querySelector<HTMLInputElement>('input[type="email"]')!.form!.requestSubmit())
  expect(fb.signInWithEmailLink).toHaveBeenCalledWith({}, 'reader@example.test', link)
})

it('asks for 8 characters in a new password but still accepts an older 6-character one', async () => {
  fb.signInWithEmailAndPassword.mockClear()
  fb.signInWithEmailAndPassword.mockResolvedValueOnce({})
  await act(async () => type('input[type="password"]', 'sixsix'))
  await signIn()
  expect(fb.signInWithEmailAndPassword).toHaveBeenCalledOnce()

  await act(async () =>
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Create an account'))!
      .click(),
  )
  await act(async () => type('input[type="password"]', 'seven77'))
  await signIn()
  expect(fb.createUserWithEmailAndPassword).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain('at least 8 characters')

  fb.createUserWithEmailAndPassword.mockRejectedValueOnce({ code: 'auth/network-request-failed' })
  await act(async () => type('input[type="password"]', 'eight888'))
  await signIn()
  expect(fb.createUserWithEmailAndPassword).toHaveBeenCalledOnce()
})
