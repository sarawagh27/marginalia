import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  linkWithCredential,
  linkWithPopup,
  linkWithRedirect,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import {
  ArrowRight,
  BookMarked,
  Check,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Flame,
  Loader2,
  LogOut,
  Mail,
  Pencil,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { auth, EMAIL_LINK_STORAGE_KEY, googleProvider } from '../../lib/sync/firebase'
import type { BookCover as CoverTone } from '../../types'
import BookCover from '../library/BookCover'
import BrandMark from './BrandMark'
import ModalDialog from './ModalDialog'
import UserAvatar from './UserAvatar'

export type SyncStatus = 'guest' | 'syncing' | 'synced' | 'offline' | 'error'

export interface ReaderCounts {
  words: number
  dueWords: number
  highlights: number
  bookmarks: number
  books: number
  chaptersFinished: number
  todayMinutes: number
  totalMinutes: number
  streakDays: number
}

interface CurrentBookSummary {
  id: string
  title: string
  author: string
  cover?: CoverTone
  chapterTitle: string
  pct: number
}

interface Props {
  open: boolean
  user: User | null
  syncStatus: SyncStatus
  syncError: string | null
  lastSyncedAt: number | null
  counts: ReaderCounts
  goalMinutes?: number
  currentBook?: CurrentBookSummary | null
  /** Emailed sign-in link waiting for the reader's address. The current URL may have lost its code. */
  pendingEmailLink?: string | null
  onCompleteEmailLink?: () => void
  onResumeBook?: (bookId: string) => void
  onOpenSaved?: () => void
  /** Resolves to false when some changes could not be saved to the account */
  onBeforeSignOut: () => Promise<boolean>
  onAfterSignOut: () => void
  shareCount: number
  /** Delete everything stored in the cloud for the signed-in account, and its shared links if asked */
  onDeleteCloudData: (alsoLinks: boolean) => Promise<void>
  onRetrySync: () => void
  onClose: () => void
}

/** Firebase only deletes accounts that signed in within the last 5 minutes; leave time to finish. */
const RECENT_SIGN_IN_MS = 4 * 60_000

/** For new passwords only: older accounts may have 6. Set the same minimum in Firebase's password policy. */
const MIN_NEW_PASSWORD = 8

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code ?? ''
  if (code === 'auth/popup-closed-by-user') return 'Sign-in window closed before completing.'
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not yet authorized in Firebase Console (Authentication settings).'
  }
  // One message for all three, so it doesn't reveal which emails have accounts
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Incorrect email or password.'
  }
  if (code === 'auth/email-already-in-use' || code === 'auth/credential-already-in-use') {
    return 'An account with this login already exists. Sign out of the guest pass and sign in with that account instead.'
  }
  if (code === 'auth/user-mismatch') {
    return 'That is a different account. Choose the one you are signed in with.'
  }
  if (code === 'auth/requires-recent-login') {
    return 'Please sign out, sign in again, and then try once more.'
  }
  if (code === 'auth/provider-already-linked') {
    return 'This login method is already connected to your account.'
  }
  if (code === 'auth/weak-password') {
    return `Choose a password of at least ${MIN_NEW_PASSWORD} characters.`
  }
  if (code === 'auth/invalid-email') {
    return 'Enter a valid email address.'
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email link sign-in needs to be enabled in Firebase Console under Authentication sign-in methods.'
  }
  if (code === 'auth/too-many-requests' || code === 'auth/quota-exceeded') {
    return 'Too many sign-in emails requested right now. Wait a moment or continue with Google.'
  }
  if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
    return 'This sign-in link has expired or already been used. Send a fresh link below.'
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists for this email with another sign-in method.'
  }
  if (code === 'auth/network-request-failed') {
    return 'You appear to be offline. You can keep reading and sign in when online.'
  }
  return err instanceof Error ? err.message : 'Could not complete sign-in.'
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3V6.6H1.3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.7c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l4 3.1c.9-2.9 3.6-5 6.7-5Z"
      />
    </svg>
  )
}

function summarizeLocalCounts(c: ReaderCounts): string {
  const parts: string[] = []
  if (c.words > 0) parts.push(`${c.words} ${c.words === 1 ? 'word' : 'words'}`)
  if (c.highlights > 0) parts.push(`${c.highlights} ${c.highlights === 1 ? 'highlight' : 'highlights'}`)
  if (c.bookmarks > 0) parts.push(`${c.bookmarks} ${c.bookmarks === 1 ? 'bookmark' : 'bookmarks'}`)
  if (c.books > 0) parts.push(`${c.books} imported ${c.books === 1 ? 'book' : 'books'}`)
  if (parts.length === 0) return 'Start reading offline or sign in to keep every note with you.'
  return `${parts.join(', ')} saved on this device will merge into your account.`
}

function formatMemberSince(creationTime?: string): string | null {
  if (!creationTime) return null
  const date = new Date(creationTime)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
}

function formatSyncTime(ts: number | null): string | null {
  if (!ts) return null
  return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

function readerStanding(c: ReaderCounts): string {
  if (c.chaptersFinished >= 25 || c.totalMinutes >= 300) return 'Night Scholar'
  if (c.chaptersFinished >= 8 || c.totalMinutes >= 90) return 'Folio Collector'
  if (c.chaptersFinished >= 1 || c.totalMinutes >= 10) return 'Steady Reader'
  return 'New Reader'
}

export default function AuthModal({
  open,
  user,
  syncStatus,
  syncError,
  lastSyncedAt,
  counts,
  goalMinutes = 10,
  currentBook = null,
  pendingEmailLink = null,
  onCompleteEmailLink,
  onResumeBook,
  onOpenSaved,
  onBeforeSignOut,
  onAfterSignOut,
  shareCount,
  onDeleteCloudData,
  onRetrySync,
  onClose,
}: Props) {
  const titleId = useId()
  const emailId = useId()
  const passwordId = useId()
  const [mode, setMode] = useState<'signin' | 'signup' | 'link'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [savedName, setSavedName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [busyProvider, setBusyProvider] = useState<'google' | 'guest' | 'email' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [deleteLinks, setDeleteLinks] = useState(true)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [linkingEmail, setLinkingEmail] = useState(false)
  const [, setLinkRevision] = useState(0)

  const handleGoogle = async () => {
    setError(null)
    setNotice(null)
    setBusy(true)
    setBusyProvider('google')
    try {
      await signInWithPopup(auth, googleProvider)
      onClose()
    } catch (e) {
      const code = (e as { code?: string } | null)?.code ?? ''
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        try {
          await signInWithRedirect(auth, googleProvider)
          return
        } catch (redirectErr) {
          setError(friendlyAuthError(redirectErr))
          return
        }
      }
      setError(friendlyAuthError(e))
    } finally {
      setBusy(false)
      setBusyProvider(null)
    }
  }

  const handleAnonymous = async () => {
    setError(null)
    setNotice(null)
    setBusy(true)
    setBusyProvider('guest')
    try {
      await signInAnonymously(auth)
      onClose()
    } catch (e) {
      setError(friendlyAuthError(e))
    } finally {
      setBusy(false)
      setBusyProvider(null)
    }
  }

  const handleLinkGoogle = async () => {
    if (!user) return
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      await linkWithPopup(user, googleProvider)
      await user.reload()
      setLinkRevision((n) => n + 1)
      onRetrySync()
      setNotice('Connected Google to your reader account. Everything stays backed up.')
    } catch (err) {
      const code = (err as { code?: string } | null)?.code ?? ''
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        try {
          await linkWithRedirect(user, googleProvider)
          return
        } catch (redirectErr) {
          setError(friendlyAuthError(redirectErr))
          return
        }
      }
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleLinkEmail = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !email.trim() || !password) return
    if (password.length < MIN_NEW_PASSWORD) {
      setError(friendlyAuthError({ code: 'auth/weak-password' }))
      return
    }
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const cred = EmailAuthProvider.credential(email.trim(), password)
      await linkWithCredential(user, cred)
      void sendEmailVerification(user).catch(() => {})
      await user.reload()
      setPassword('')
      setLinkingEmail(false)
      setLinkRevision((n) => n + 1)
      onRetrySync()
      setNotice(`Connected ${email.trim()} to your reader account.`)
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleEmailLinkSend = async (e: FormEvent) => {
    e.preventDefault()
    const clean = email.trim()
    if (!clean) return
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      await sendSignInLinkToEmail(auth, clean, {
        url: window.location.origin,
        handleCodeInApp: true,
      })
      window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, clean)
      setNotice(`Sent a sign-in link to ${clean}. Open that email on this device to finish signing in.`)
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleEmailLinkComplete = async (e: FormEvent) => {
    e.preventDefault()
    const clean = email.trim()
    if (!clean || !pendingEmailLink) return
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      await signInWithEmailLink(auth, clean, pendingEmailLink)
      window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY)
      onCompleteEmailLink?.()
      onClose()
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) return
    // minLength alone misses passwords filled in by scripts
    if (mode === 'signup' && password.length < MIN_NEW_PASSWORD) {
      setError(friendlyAuthError({ code: 'auth/weak-password' }))
      return
    }
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      if (mode === 'signup') {
        const { user: created } = await createUserWithEmailAndPassword(auth, email.trim(), password)
        setPassword('')
        // Stay open: the account view shows this notice and a way to resend
        await sendEmailVerification(created).then(
          () => setNotice(`Account created. Open the link we sent to ${created.email} to confirm it.`),
          () => setNotice('Account created. We could not send the confirmation email, so try Resend.'),
        )
        return
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password)
      }
      setPassword('')
      onClose()
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleResetPassword = async () => {
    setError(null)
    setNotice(null)
    if (!email.trim()) {
      setError('Enter your email first, then click Forgot password.')
      return
    }
    setBusy(true)
    try {
      await sendPasswordResetEmail(auth, email.trim()).catch((err: unknown) => {
        // Same notice either way, so it doesn't reveal which emails have accounts
        if ((err as { code?: string } | null)?.code !== 'auth/user-not-found') throw err
      })
      setNotice(`If ${email.trim()} has an account, a password reset email is on its way.`)
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleSignOut = async (force = false) => {
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      if (!force && !(await onBeforeSignOut())) {
        setConfirmSignOut(true)
        return
      }
      await signOut(auth)
      onAfterSignOut()
      onClose()
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleVerifyEmail = async () => {
    if (!user) return
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      await user.reload() // It may have been confirmed in another tab or on another device
      if (user.emailVerified) setNotice('Your email is confirmed.')
      else {
        await sendEmailVerification(user)
        setNotice(`Sent a confirmation link to ${user.email}.`)
      }
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault()
    if (!user) return
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      // Confirm identity before touching data, or a refusal would leave an emptied account behind
      if (usesGoogle) await reauthenticateWithPopup(user, googleProvider)
      else if (user.email && password) {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password))
      } else if (user.email) {
        const { authTime } = await user.getIdTokenResult()
        if (Date.now() - Date.parse(authTime) > RECENT_SIGN_IN_MS) {
          setError(
            'Enter your password. If you use email links instead, sign out, sign in with a new link, and delete within a few minutes.',
          )
          return
        }
      }
      await onDeleteCloudData(deleteLinks)
      try {
        await deleteUser(user)
      } catch (err) {
        // A guest pass can't confirm its identity. Its data is gone and the leftover login is anonymous.
        if (!isGuestPass || (err as { code?: string }).code !== 'auth/requires-recent-login') throw err
        await signOut(auth)
      }
      onAfterSignOut()
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setPassword('')
      setBusy(false)
    }
  }

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault()
    if (!user) return
    const next = draftName.trim()
    if (!next) return
    setError(null)
    setBusy(true)
    try {
      await updateProfile(user, { displayName: next })
      setSavedName(next)
      setEditingName(false)
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const usesGoogle = Boolean(user?.providerData.some((p) => p.providerId === 'google.com'))
  const isGuestPass = Boolean(user?.isAnonymous && !usesGoogle && !user?.email)
  const displayName =
    savedName ?? user?.displayName ?? (isGuestPass ? 'Guest cloud pass' : 'Reader account')
  const memberSince = formatMemberSince(user?.metadata?.creationTime)
  const syncClock = formatSyncTime(lastSyncedAt)
  const hasLocalData =
    counts.words > 0 || counts.highlights > 0 || counts.bookmarks > 0 || counts.books > 0

  const goalPct = Math.min(100, Math.round((counts.todayMinutes / Math.max(1, goalMinutes)) * 100))
  const standing = readerStanding(counts)

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      className="m-auto max-h-[90svh] w-[calc(100%-2rem)] max-w-[23.5rem] overflow-y-auto rounded-2xl shadow-2xl md:max-w-[39rem]"
    >
      {user ? (
        <div className="relative text-sm md:grid md:grid-cols-[15.5rem_minmax(0,1fr)]">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account dialog"
            className="absolute right-4 top-4 z-10 rounded-lg p-1.5 text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            <X size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>

          {/* Left Ex-Libris bookplate column */}
          <aside className="flex flex-col justify-between gap-6 border-b border-line bg-raised/40 p-6 md:border-b-0 md:border-r">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-muted">
                <BrandMark className="h-4 w-4 shrink-0" />
                <span className="font-medium text-ink">Ex libris</span>
                <span>·</span>
                <span>{standing}</span>
              </div>

              <div className="flex items-center gap-3.5 md:flex-col md:items-start md:gap-3">
                <UserAvatar
                  user={user}
                  size="lg"
                  className="ring-1 ring-line shadow-xs"
                />
                <div className="min-w-0 flex-1 md:w-full">
                  {editingName ? (
                    <form onSubmit={handleSaveName} className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        aria-label="Display name"
                        maxLength={48}
                        autoFocus
                        className="w-full rounded-lg border border-line bg-bg px-2.5 py-1 text-sm text-ink focus:border-accent focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-lg bg-accent px-2.5 py-1 text-xs font-medium text-bg"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingName(false)}
                        className="rounded-lg px-2 py-1 text-xs text-muted hover:text-ink"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <h1
                        id={titleId}
                        className="font-editorial truncate text-2xl font-medium leading-tight tracking-tight text-ink"
                      >
                        {displayName}
                      </h1>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftName(
                            displayName === 'Reader account' || displayName === 'Guest cloud pass'
                              ? ''
                              : displayName,
                          )
                          setEditingName(true)
                        }}
                        aria-label="Edit display name"
                        className="shrink-0 rounded-md p-1 text-muted transition-colors hover:bg-bg/80 hover:text-ink"
                      >
                        <Pencil size={12} strokeWidth={1.6} aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {user.email && <p className="mt-0.5 truncate text-xs text-muted">{user.email}</p>}

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1 text-ink">
                      {usesGoogle ? <GoogleIcon /> : null}
                      <span>{usesGoogle ? 'Google' : isGuestPass ? 'Guest pass' : 'Email'}</span>
                    </span>
                    {user.emailVerified && (
                      <span className="inline-flex items-center gap-1 text-accent">
                        <ShieldCheck size={11} strokeWidth={1.8} aria-hidden="true" />
                        <span>Verified</span>
                      </span>
                    )}
                    {user.email && !user.emailVerified && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleVerifyEmail()}
                        className="font-medium text-accent hover:underline disabled:opacity-50"
                      >
                        Confirm email
                      </button>
                    )}
                    {memberSince && <span>Since {memberSince}</span>}
                  </div>
                </div>
              </div>
            </div>

            {/* Quiet cloud sync & sign out anchored at plate foot */}
            <div className="space-y-3 border-t border-line pt-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-muted">
                  {syncStatus === 'error' || syncStatus === 'offline' ? (
                    <CloudOff
                      size={13}
                      strokeWidth={1.6}
                      className="shrink-0 text-accent"
                      aria-hidden="true"
                    />
                  ) : (
                    <Cloud
                      size={13}
                      strokeWidth={1.6}
                      className="shrink-0 text-accent"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">
                    {syncStatus === 'syncing'
                      ? 'Syncing…'
                      : syncStatus === 'synced'
                        ? syncClock
                          ? `Synced ${syncClock}`
                          : 'Synced'
                        : syncStatus === 'offline'
                          ? 'Offline cache'
                          : 'Sync paused'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={onRetrySync}
                  className="inline-flex shrink-0 items-center gap-1 font-medium text-accent hover:underline"
                >
                  <RefreshCw
                    size={11}
                    className={syncStatus === 'syncing' ? 'animate-spin' : ''}
                    aria-hidden="true"
                  />
                  <span>Sync</span>
                </button>
              </div>
              {syncError && <p className="text-[11px] text-accent">{syncError}</p>}

              {confirmSignOut ? (
                <div role="alert" className="space-y-2 text-xs">
                  <p className="leading-relaxed text-ink">
                    Some changes haven’t been saved to your account yet. Signing out now will lose
                    them.
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-2 font-medium">
                    <button
                      type="button"
                      onClick={() => setConfirmSignOut(false)}
                      className="text-accent hover:underline"
                    >
                      Stay signed in
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSignOut(true)}
                      className="text-muted transition-colors hover:text-ink disabled:opacity-50"
                    >
                      Sign out anyway
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-ink disabled:opacity-50"
                >
                  <LogOut size={13} strokeWidth={1.5} aria-hidden="true" />
                  <span>{busy ? 'Signing out…' : 'Sign out'}</span>
                </button>
              )}
            </div>
          </aside>

          {/* Right reading desk column */}
          <div className="flex flex-col justify-between gap-5 p-6 md:pt-8">
            <div className="space-y-5">
              {/* Daily reading pace */}
              <div>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-ink">
                    {counts.todayMinutes} of {goalMinutes} min today
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums text-muted">
                    <Flame
                      size={12}
                      strokeWidth={1.6}
                      className={counts.streakDays > 0 ? 'text-accent' : 'text-muted'}
                      aria-hidden="true"
                    />
                    {counts.streakDays > 0
                      ? `${counts.streakDays}-day streak`
                      : `${counts.totalMinutes} min all-time`}
                  </span>
                </div>
                <div
                  className="mt-2 h-1 overflow-hidden rounded-full bg-raised"
                  role="progressbar"
                  aria-valuenow={goalPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Daily reading goal"
                >
                  <div
                    className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-300"
                    style={{ transform: `scaleX(${goalPct / 100})` }}
                  />
                </div>
              </div>

              {/* Active book spotlight */}
              {currentBook && (
                <div className="border-t border-line pt-5">
                  <button
                    type="button"
                    onClick={() => onResumeBook?.(currentBook.id)}
                    className="group flex w-full items-center gap-4 text-left"
                  >
                    <BookCover
                      bookId={currentBook.id}
                      title={currentBook.title}
                      author={currentBook.author}
                      cover={currentBook.cover}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-accent">Currently reading</p>
                      <p className="font-editorial mt-0.5 truncate text-lg font-medium leading-snug text-ink transition-colors group-hover:text-accent">
                        {currentBook.title}
                      </p>
                      <p className="truncate text-xs text-muted">{currentBook.author}</p>
                      <p className="mt-2 truncate text-xs text-muted">
                        {currentBook.chapterTitle} · <span className="tabular-nums">{currentBook.pct}%</span>
                      </p>
                    </div>
                    <ArrowRight
                      size={16}
                      strokeWidth={1.6}
                      className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              )}

              {/* Typographic hairline ledger */}
              <div className="grid grid-cols-3 divide-x divide-line border-y border-line py-3.5 text-xs">
                <button
                  type="button"
                  onClick={onOpenSaved}
                  className="group pr-3 text-left"
                >
                  <span className="block text-[11px] text-muted">Saved words</span>
                  <span className="font-editorial mt-0.5 block text-2xl font-medium tabular-nums text-ink transition-colors group-hover:text-accent">
                    {counts.words}
                  </span>
                  {counts.dueWords > 0 && (
                    <span className="mt-0.5 block text-[11px] font-medium text-accent">
                      {counts.dueWords} due
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenSaved}
                  className="group px-3.5 text-left"
                >
                  <span className="block text-[11px] text-muted">Notes</span>
                  <span className="font-editorial mt-0.5 block text-2xl font-medium tabular-nums text-ink transition-colors group-hover:text-accent">
                    {counts.highlights + counts.bookmarks}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSaved}
                  className="group pl-3.5 text-left"
                >
                  <span className="block text-[11px] text-muted">Chapters</span>
                  <span className="font-editorial mt-0.5 block text-2xl font-medium tabular-nums text-ink transition-colors group-hover:text-accent">
                    {counts.chaptersFinished}
                  </span>
                </button>
              </div>

              {isGuestPass && (
                <div className="space-y-2.5 rounded-xl border border-accent/30 bg-raised/40 p-3.5 text-xs">
                  <p className="font-medium text-ink">Keep this backup across devices</p>
                  <p className="leading-relaxed text-muted">
                    Connect Google or email anytime so you can sign in on another phone or computer.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleLinkGoogle}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-card px-3 py-2 font-medium text-ink transition-colors hover:border-accent hover:bg-raised disabled:opacity-50"
                    >
                      <GoogleIcon />
                      Connect Google
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setError(null)
                        setNotice(null)
                        setLinkingEmail((v) => !v)
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-card px-3 py-2 font-medium text-ink transition-colors hover:border-accent hover:bg-raised disabled:opacity-50"
                    >
                      <Mail size={13} strokeWidth={1.6} className="text-accent" aria-hidden="true" />
                      Add email
                    </button>
                  </div>
                  {linkingEmail && (
                    <form onSubmit={handleLinkEmail} className="space-y-2 border-t border-line pt-2.5">
                      <input
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="reader@example.com"
                        aria-label="Email address"
                        className="w-full rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs text-ink"
                      />
                      <input
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={MIN_NEW_PASSWORD}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={`Choose a password (${MIN_NEW_PASSWORD}+ chars)`}
                        aria-label="Password"
                        className="w-full rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs text-ink"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-bg disabled:opacity-50"
                      >
                        {busy ? 'Connecting…' : 'Connect email & keep notes'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {notice && <p className="text-xs text-ink">{notice}</p>}
              {error && <p className="text-xs text-accent">{error}</p>}
            </div>

            {confirmDelete ? (
              <form onSubmit={handleDeleteAccount} className="space-y-2.5 border-t border-line pt-4 text-xs">
                <p className="font-medium text-ink">Delete this account?</p>
                <p className="leading-relaxed text-muted">
                  This permanently deletes your synced words, notes, progress and imported books, here
                  and in the cloud. To keep a copy, download a backup from Saved first.
                </p>
                {shareCount > 0 && (
                  <label className="flex items-center gap-2 text-ink">
                    <input
                      type="checkbox"
                      checked={deleteLinks}
                      onChange={(e) => setDeleteLinks(e.target.checked)}
                      className="accent-accent"
                    />
                    Also delete my {shareCount} shared {shareCount === 1 ? 'link' : 'links'}
                  </label>
                )}
                <p className="leading-relaxed text-muted">
                  Any other passage links you have shared stay public.
                </p>
                {!usesGoogle && user.email && (
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Your password"
                    aria-label="Your password"
                    className="w-full rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs text-ink"
                  />
                )}
                <div className="flex flex-wrap gap-4 font-medium">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setPassword('')
                      setConfirmDelete(false)
                    }}
                    className="text-accent hover:underline disabled:opacity-50"
                  >
                    Keep account
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="text-muted transition-colors hover:text-ink disabled:opacity-50"
                  >
                    {busy ? 'Deleting…' : 'Delete permanently'}
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setError(null)
                  setNotice(null)
                  setPassword('')
                  setLinkingEmail(false)
                  setConfirmDelete(true)
                }}
                className="self-start text-[11px] text-muted hover:text-ink hover:underline disabled:opacity-50"
              >
                Delete account
              </button>
            )}

            <p className="text-[11px] leading-relaxed text-muted">
              {isGuestPass
                ? "Signing out clears this browser's copy unless you connect Google or email first."
                : "Signing out keeps everything backed up in your cloud account and clears this browser's local copy."}
            </p>
          </div>
        </div>
      ) : (
        <div className="md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
          {/* Left editorial bookplate column */}
          <aside className="hidden flex-col justify-between border-r border-line bg-raised/40 p-6 md:flex">
            <div>
              <div className="flex items-center gap-2.5">
                <BrandMark className="h-7 w-7 shrink-0" />
                <span className="font-editorial text-lg font-medium text-ink">Marginalia</span>
              </div>
              <p className="font-editorial mt-5 text-xl font-medium leading-snug text-ink">
                Your library, waiting on every shelf.
              </p>
              <ul className="mt-4 space-y-2.5 text-xs leading-relaxed text-muted">
                <li className="flex items-start gap-2">
                  <Check size={13} strokeWidth={2} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                  <span>Resume the exact paragraph on phone and desktop</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={13} strokeWidth={2} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                  <span>Keep flashcards, highlights, and margin notes backed up</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check size={13} strokeWidth={2} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                  <span>Open your imported PDFs on any device</span>
                </li>
              </ul>
            </div>

            <div className="mt-6 border-t border-line pt-4 text-[11px] leading-relaxed text-muted">
              <div className="mb-1 flex items-center gap-1.5 font-medium text-ink">
                <BookMarked size={12} strokeWidth={1.6} className="text-accent" aria-hidden="true" />
                <span>{hasLocalData ? 'Ready on this device' : 'Works offline anytime'}</span>
              </div>
              <p>{summarizeLocalCounts(counts)}</p>
            </div>
          </aside>

          {/* Right auth form */}
          <div className="p-6 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 id={titleId} className="font-editorial text-xl font-medium leading-tight">
                  {pendingEmailLink
                    ? 'Confirm your email link'
                    : mode === 'signup'
                      ? 'Create your reader account'
                      : 'Sign in to Marginalia'}
                </h1>
                <p className="mt-1 text-xs text-muted">
                  {pendingEmailLink
                    ? 'Re-enter the email address you used to request this sign-in link.'
                    : mode === 'signup'
                      ? 'Free private sync for your books and notes.'
                      : mode === 'link'
                        ? 'We will email a one-tap link so you do not need a password.'
                        : 'Pick up right where you left off.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close account dialog"
                className="rounded-lg p-1.5 text-muted transition-colors hover:bg-raised hover:text-ink"
              >
                <X size={18} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>

            {pendingEmailLink ? (
              <form onSubmit={handleEmailLinkComplete} className="mt-5 space-y-3">
                <div>
                  <label htmlFor={emailId} className="mb-1 block text-xs font-medium text-muted">
                    Email
                  </label>
                  <input
                    id={emailId}
                    type="email"
                    autoComplete="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="reader@example.com"
                    className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-ink transition-colors placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                </div>
                {error && <p className="text-xs text-accent">{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center rounded-xl bg-accent px-4 py-2.5 text-xs font-medium text-bg transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? 'Finishing sign-in…' : 'Finish sign-in'}
                </button>
              </form>
            ) : (
            <div className="mt-5 space-y-4">
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogle}
                  className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-raised/55 px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-raised disabled:opacity-50"
                >
                  {busyProvider === 'google' ? (
                    <>
                      <Loader2 size={15} className="animate-spin text-accent" aria-hidden="true" />
                      Connecting to Google…
                    </>
                  ) : (
                    <>
                      <GoogleIcon />
                      Continue with Google
                    </>
                  )}
                </button>

                {mode !== 'link' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setError(null)
                      setNotice(null)
                      setMode('link')
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-bg px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-raised disabled:opacity-50"
                  >
                    <Mail size={15} strokeWidth={1.6} className="text-accent" aria-hidden="true" />
                    Email me a sign-in link (no password)
                  </button>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAnonymous}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-bg px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-raised disabled:opacity-50"
                >
                  {busyProvider === 'guest' ? (
                    <>
                      <Loader2 size={15} className="animate-spin text-accent" aria-hidden="true" />
                      Starting guest pass…
                    </>
                  ) : (
                    <>
                      <Cloud size={15} strokeWidth={1.6} className="text-accent" aria-hidden="true" />
                      Start 1-click guest backup (no email)
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center gap-3 text-[11px] text-muted">
                <span className="h-px flex-1 bg-line" />
                <span>{mode === 'link' ? 'magic sign-in link' : 'or with password'}</span>
                <span className="h-px flex-1 bg-line" />
              </div>

              {mode === 'link' ? (
                <form onSubmit={handleEmailLinkSend} className="space-y-3">
                  <div>
                    <label htmlFor={emailId} className="mb-1 block text-xs font-medium text-muted">
                      Email
                    </label>
                    <input
                      id={emailId}
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="reader@example.com"
                      className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-ink transition-colors placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                    />
                  </div>

                  {error && <p className="text-xs text-accent">{error}</p>}
                  {notice && (
                    <p className="rounded-xl border border-accent/35 bg-accent/10 px-3 py-2 text-xs leading-relaxed text-ink">
                      {notice}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex w-full items-center justify-center rounded-xl bg-accent px-4 py-2.5 text-xs font-medium text-bg transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {busy ? 'Sending link…' : 'Send sign-in link'}
                  </button>

                  <p className="text-center text-xs text-muted">
                    Prefer a password?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setError(null)
                        setNotice(null)
                        setMode('signin')
                      }}
                      className="font-medium text-accent hover:underline"
                    >
                      Sign in with password
                    </button>
                  </p>
                </form>
              ) : (
                <>
                  <form onSubmit={handleEmailSubmit} className="space-y-3">
                    <div>
                      <label htmlFor={emailId} className="mb-1 block text-xs font-medium text-muted">
                        Email
                      </label>
                      <input
                        id={emailId}
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="reader@example.com"
                        className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-ink transition-colors placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <label htmlFor={passwordId} className="text-xs font-medium text-muted">
                          Password
                        </label>
                        {mode === 'signin' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleResetPassword}
                            className="whitespace-nowrap text-[11px] font-medium text-accent hover:underline"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          id={passwordId}
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                          required
                          minLength={mode === 'signup' ? MIN_NEW_PASSWORD : undefined}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={mode === 'signup' ? `At least ${MIN_NEW_PASSWORD} characters` : 'Your password'}
                          className="w-full rounded-xl border border-line bg-bg py-2 pl-3 pr-9 text-sm text-ink transition-colors placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted hover:text-ink"
                        >
                          {showPassword ? (
                            <EyeOff size={15} strokeWidth={1.5} aria-hidden="true" />
                          ) : (
                            <Eye size={15} strokeWidth={1.5} aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    {error && <p className="text-xs text-accent">{error}</p>}
                    {notice && <p className="text-xs text-ink">{notice}</p>}

                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex w-full items-center justify-center rounded-xl bg-accent px-4 py-2.5 text-xs font-medium text-bg transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
                    </button>
                  </form>

                  <p className="text-center text-xs text-muted">
                    {mode === 'signin' ? (
                      <>
                        New reader?{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setError(null)
                            setNotice(null)
                            setMode('signup')
                          }}
                          className="font-medium text-accent hover:underline"
                        >
                          Create an account
                        </button>
                      </>
                    ) : (
                      <>
                        Already have an account?{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setError(null)
                            setNotice(null)
                            setMode('signin')
                          }}
                          className="font-medium text-accent hover:underline"
                        >
                          Sign in
                        </button>
                      </>
                    )}
                  </p>
                </>
              )}

              <p className="border-t border-line pt-3 text-[11px] leading-relaxed text-muted md:hidden">
                {summarizeLocalCounts(counts)}
              </p>
            </div>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  )
}
