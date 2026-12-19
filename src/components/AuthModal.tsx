import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import {
  BookMarked,
  Check,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  LogOut,
  Pencil,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { auth, googleProvider } from '../lib/firebase'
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

interface Props {
  open: boolean
  user: User | null
  syncStatus: SyncStatus
  syncError: string | null
  lastSyncedAt: number | null
  counts: ReaderCounts
  onBeforeSignOut: () => Promise<void>
  onAfterSignOut: () => void
  onRetrySync: () => void
  onClose: () => void
}

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code ?? ''
  if (code === 'auth/popup-closed-by-user') return 'Sign-in window closed before completing.'
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not yet authorized in Firebase Console (Authentication settings).'
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
    return 'Incorrect email or password.'
  }
  if (code === 'auth/user-not-found') {
    return 'No account found with that email.'
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Try signing in.'
  }
  if (code === 'auth/weak-password') {
    return 'Choose a password of at least 6 characters.'
  }
  if (code === 'auth/invalid-email') {
    return 'Enter a valid email address.'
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

export default function AuthModal({
  open,
  user,
  syncStatus,
  syncError,
  lastSyncedAt,
  counts,
  onBeforeSignOut,
  onAfterSignOut,
  onRetrySync,
  onClose,
}: Props) {
  const titleId = useId()
  const emailId = useId()
  const passwordId = useId()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [savedName, setSavedName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const handleGoogle = async () => {
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      await signInWithPopup(auth, googleProvider)
      onClose()
    } catch (e) {
      setError(friendlyAuthError(e))
    } finally {
      setBusy(false)
    }
  }

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) return
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      if (mode === 'signup') {
        await createUserWithEmailAndPassword(auth, email.trim(), password)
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
      await sendPasswordResetEmail(auth, email.trim())
      setNotice(`Check ${email.trim()} for a password reset email.`)
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  const handleSignOut = async () => {
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      await onBeforeSignOut()
      await signOut(auth)
      onAfterSignOut()
      onClose()
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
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

  const displayName = savedName ?? user?.displayName ?? 'Reader account'
  const usesGoogle = Boolean(user?.providerData.some((p) => p.providerId === 'google.com'))
  const memberSince = formatMemberSince(user?.metadata?.creationTime)
  const syncClock = formatSyncTime(lastSyncedAt)
  const hasLocalData =
    counts.words > 0 || counts.highlights > 0 || counts.bookmarks > 0 || counts.books > 0

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      className={`m-auto max-h-[90svh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl shadow-2xl ${
        user ? 'max-w-[27rem]' : 'max-w-[23.5rem] md:max-w-[39rem]'
      }`}
    >
      {user ? (
        <div className="p-6 text-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3.5">
              <UserAvatar user={user} size="lg" className="ring-2 ring-accent/20" />
              <div className="min-w-0">
                {editingName ? (
                  <form onSubmit={handleSaveName} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      aria-label="Display name"
                      maxLength={48}
                      autoFocus
                      className="w-40 rounded-lg border border-line bg-bg px-2 py-1 text-sm text-ink focus:border-accent focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-lg bg-accent px-2 py-1 text-xs font-medium text-bg"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingName(false)}
                      className="rounded-lg px-1.5 py-1 text-xs text-muted hover:text-ink"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <h1 id={titleId} className="font-editorial truncate text-xl font-medium leading-tight">
                      {displayName}
                    </h1>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftName(displayName === 'Reader account' ? '' : displayName)
                        setEditingName(true)
                      }}
                      aria-label="Edit display name"
                      className="rounded-md p-1 text-muted transition-colors hover:bg-raised hover:text-ink"
                    >
                      <Pencil size={12} strokeWidth={1.6} aria-hidden="true" />
                    </button>
                  </div>
                )}

                {user.email && <p className="truncate text-xs text-muted">{user.email}</p>}

                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1 rounded-md border border-line bg-bg px-1.5 py-0.5 text-ink">
                    {usesGoogle ? <GoogleIcon /> : null}
                    <span>{usesGoogle ? 'Google' : 'Email'}</span>
                  </span>
                  {user.emailVerified && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-line bg-bg px-1.5 py-0.5 text-accent">
                      <ShieldCheck size={11} strokeWidth={1.8} aria-hidden="true" />
                      <span>Verified</span>
                    </span>
                  )}
                  {memberSince && <span>Since {memberSince}</span>}
                </div>
              </div>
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

          <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-line bg-bg px-3 py-2.5">
              <span className="block text-[11px] text-muted">Saved words</span>
              <span className="font-editorial text-lg font-medium tabular-nums text-ink">
                {counts.words}
              </span>
              {counts.dueWords > 0 && (
                <span className="ml-1.5 text-[11px] font-medium text-accent">
                  · {counts.dueWords} due
                </span>
              )}
            </div>
            <div className="rounded-xl border border-line bg-bg px-3 py-2.5">
              <span className="block text-[11px] text-muted">Highlights &amp; bookmarks</span>
              <span className="font-editorial text-lg font-medium tabular-nums text-ink">
                {counts.highlights + counts.bookmarks}
              </span>
            </div>
            <div className="rounded-xl border border-line bg-bg px-3 py-2.5">
              <span className="block text-[11px] text-muted">Chapters finished</span>
              <span className="font-editorial text-lg font-medium tabular-nums text-ink">
                {counts.chaptersFinished}
              </span>
              {counts.books > 0 && (
                <span className="ml-1.5 text-[11px] text-muted">· {counts.books} imported</span>
              )}
            </div>
            <div className="rounded-xl border border-line bg-bg px-3 py-2.5">
              <span className="block text-[11px] text-muted">Reading time</span>
              <span className="font-editorial text-lg font-medium tabular-nums text-ink">
                {counts.todayMinutes} min
              </span>
              <span className="ml-1 text-[11px] text-muted">
                today{counts.totalMinutes > counts.todayMinutes ? ` · ${counts.totalMinutes}m all-time` : ''}
              </span>
            </div>
          </div>

          {counts.streakDays > 0 && (
            <p className="mt-2.5 px-1 text-[11px] text-muted">
              Current reading streak:{' '}
              <span className="font-medium text-ink">
                {counts.streakDays} {counts.streakDays === 1 ? 'day' : 'days'}
              </span>
            </p>
          )}

          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-line bg-bg px-3.5 py-2.5 text-xs">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-muted">
              {syncStatus === 'error' || syncStatus === 'offline' ? (
                <CloudOff
                  size={14}
                  strokeWidth={1.6}
                  className="shrink-0 text-accent"
                  aria-hidden="true"
                />
              ) : (
                <Cloud
                  size={14}
                  strokeWidth={1.6}
                  className="shrink-0 text-accent"
                  aria-hidden="true"
                />
              )}
              <span className="truncate">
                {syncStatus === 'syncing'
                  ? 'Syncing across devices…'
                  : syncStatus === 'synced'
                    ? syncClock
                      ? `Synced at ${syncClock}`
                      : 'Synced across your devices'
                    : syncStatus === 'offline'
                      ? 'Offline cache active'
                      : 'Sync paused'}
              </span>
            </span>
            <button
              type="button"
              onClick={onRetrySync}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-medium text-accent hover:underline"
            >
              <RefreshCw
                size={12}
                className={syncStatus === 'syncing' ? 'animate-spin' : ''}
                aria-hidden="true"
              />
              Sync now
            </button>
          </div>
          {syncError && <p className="mt-2 text-xs text-accent">{syncError}</p>}

          <p className="mt-4 text-xs leading-relaxed text-muted">
            Signing out keeps everything in your cloud account and clears this browser&apos;s copy
            for the next reader.
          </p>

          {error && <p className="mt-2 text-xs text-accent">{error}</p>}

          <button
            type="button"
            disabled={busy}
            onClick={handleSignOut}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-bg px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-raised disabled:opacity-50"
          >
            <LogOut size={14} strokeWidth={1.5} aria-hidden="true" />
            {busy ? 'Signing out…' : 'Sign out'}
          </button>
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
                  {mode === 'signin' ? 'Sign in to Marginalia' : 'Create your reader account'}
                </h1>
                <p className="mt-1 text-xs text-muted">
                  {mode === 'signin'
                    ? 'Pick up right where you left off.'
                    : 'Free private sync for your books and notes.'}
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

            <div className="mt-5 space-y-4">
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogle}
                className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-raised/55 px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-raised disabled:opacity-50"
              >
                <GoogleIcon />
                Continue with Google
              </button>

              <div className="flex items-center gap-3 text-[11px] text-muted">
                <span className="h-px flex-1 bg-line" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-line" />
              </div>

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
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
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

              <p className="border-t border-line pt-3 text-[11px] leading-relaxed text-muted md:hidden">
                {summarizeLocalCounts(counts)}
              </p>
            </div>
          </div>
        </div>
      )}
    </ModalDialog>
  )
}
