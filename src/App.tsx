import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import type { User } from 'firebase/auth'
import { ArrowLeft, Bookmark, LibraryBig, Search, SlidersHorizontal, User as UserIcon } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BookMeta, Chapter } from './types'
import {
  beginSignOutCleanup,
  belongsToAnotherAccount,
  loadAllProgress,
  loadOnboarded,
  loadProgress,
  loadSettings,
  saveAllProgress,
  saveDataOwner,
  saveOnboarded,
  saveSettings,
  SIGN_OUT_KEY,
  signOutCleanupPending,
  type ModernMode,
  type Progress,
  type Settings,
} from './lib/sync/storage'
import { ambientAudio } from './lib/reader/ambientAudio'
import { gradeEntry, isDue, loadVocab, saveVocab, type VocabEntry } from './lib/reader/vocab'
import { loadBookmarks, saveBookmarks, type Bookmark as BookmarkItem } from './lib/sync/bookmarks'
import {
  loadHighlights,
  saveHighlights,
  updateHighlightEntry,
  type Highlight,
  type HighlightColor,
} from './lib/sync/highlights'
import { deleteSharedPassage } from './lib/sync/passagesApi'
import { loadShares, saveShares, type ShareLink } from './lib/sync/shares'
import {
  deleteCustomBook,
  loadAllCustomChapters,
  loadCustomBooks,
  saveCustomBook,
} from './lib/books/customBooks'
import {
  addSeconds,
  loadCompleted,
  loadFreezes,
  loadStats,
  markChapterFinished,
  minutesToday,
  saveCompleted,
  saveFreezes,
  saveStats,
  streak,
  totalMinutesRead,
  type CompletedChapter,
  type DayLog,
} from './lib/sync/stats'
import {
  pushActivityCloud,
  pushBookmarkCloud,
  pushCustomBookCloud,
  pushHighlightCloud,
  pushProgressCloud,
  pushSettingsCloud,
  pushShareCloud,
  pushVocabEntryCloud,
  removeBookmarkCloud,
  removeCustomBookCloud,
  removeHighlightCloud,
  removeShareCloud,
  removeVocabEntryCloud,
} from './lib/sync/lazyCloud'
import NotFound from './components/shared/NotFound'
import { buildDocumentTitle, buildPath, parseRoute, appBaseUrl } from './lib/sync/routes'
import { useReadingTimer } from './lib/sync/useReadingTimer'
import type { SyncStatus } from './components/shared/AuthModal'
import BrandMark from './components/shared/BrandMark'
import Library from './components/library/Library'
import { LibraryLoadError, LibrarySkeleton, PageSkeleton } from './components/library/LibrarySkeleton'
import Toast from './components/shared/Toast'
import UserAvatar from './components/shared/UserAvatar'

const AboutModal = lazy(() => import('./components/shared/AboutModal'))
const AccountSwitchDialog = lazy(() => import('./components/shared/AccountSwitchDialog'))
const AuthModal = lazy(() => import('./components/shared/AuthModal'))
const ImportBookModal = lazy(() => import('./components/library/ImportBookModal'))
const IntroView = lazy(() => import('./components/intro/IntroView'))
const MyStuffView = lazy(() => import('./components/shared/MyStuffView'))
const OnboardingView = lazy(() => import('./components/intro/OnboardingView'))
const PassageView = lazy(() => import('./components/library/PassageView'))
/** Kept because navigating can drop an emailed link's ?oobCode=... before Firebase has loaded */
const landingUrl = window.location.href
const loadReader = () => import('./components/reader/Reader')
const Reader = lazy(loadReader)
// Opened straight from a book link: fetch the reader alongside the catalog
if (window.location.pathname.includes('/read/')) void loadReader()
const SearchView = lazy(() => import('./components/reader/SearchView'))
const SettingsPanel = lazy(() => import('./components/reader/SettingsPanel'))

interface Open {
  bookId: string
  chapter: number
  scroll: number
  paragraphId?: string
  nonce: number
}

type View = 'read' | 'saved' | 'search'

const THEME_BAR_COLORS: Record<Settings['theme'], string> = {
  light: '#f8f5ef',
  sepia: '#f3ebd9',
  dark: '#171614',
  midnight: '#0c0e14',
}

export default function App() {
  const initialRoute = useMemo(
    () => parseRoute(typeof window !== 'undefined' ? window.location.pathname : '/'),
    [],
  )
  const [builtInBooks, setBuiltInBooks] = useState<BookMeta[] | null>(null)
  const [customBooks, setCustomBooks] = useState<BookMeta[]>(loadCustomBooks)
  const [loadFailed, setLoadFailed] = useState(false)
  const [loadNonce, setLoadNonce] = useState(0)
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [showSettings, setShowSettings] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [showAbout, setShowAbout] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const toastTimerRef = useRef<number | undefined>(undefined)
  const [showIntro, setShowIntro] = useState<boolean>(initialRoute.kind === 'about')
  const [passageId, setPassageId] = useState<string | null>(
    initialRoute.kind === 'passage' ? initialRoute.passageId : null,
  )
  const [missing, setMissing] = useState(initialRoute.kind === 'missing')
  const [pendingEmailLink, setPendingEmailLink] = useState<string | null>(null)
  const [showAuth, setShowAuth] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [open, setOpen] = useState<Open | null>(null)
  const [vocab, setVocab] = useState<VocabEntry[]>(loadVocab)
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(loadBookmarks)
  const [highlights, setHighlights] = useState<Highlight[]>(loadHighlights)
  const [shares, setShares] = useState<ShareLink[]>(loadShares)
  const [stats, setStats] = useState<DayLog>(loadStats)
  const [freezes, setFreezes] = useState<string[]>(loadFreezes)
  const [completed, setCompleted] = useState<CompletedChapter[]>(loadCompleted)
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (
      initialRoute.kind === 'read' ||
      initialRoute.kind === 'saved' ||
      initialRoute.kind === 'passage'
    ) {
      saveOnboarded(true)
      return false
    }
    if (loadOnboarded()) return false
    const hasActivity =
      Object.keys(loadStats()).length > 0 ||
      loadVocab().length > 0 ||
      loadBookmarks().length > 0 ||
      loadHighlights().length > 0 ||
      loadCustomBooks().length > 0 ||
      Object.keys(loadAllProgress()).length > 0
    if (hasActivity) {
      saveOnboarded(true)
      return false
    }
    return true
  })
  const [user, setUser] = useState<User | null>(null)
  /** Signed in, but this browser holds another account's data: nothing syncs until the reader chooses */
  const [switchingTo, setSwitchingTo] = useState<User | null>(null)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('guest')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)
  const [syncNonce, setSyncNonce] = useState(0)
  // Firebase is large, so guests only download it if they open sign-in
  const [cloudWanted, setCloudWanted] = useState(
    () => landingUrl.includes('oobCode') || signOutCleanupPending(),
  )
  if (showAuth && !cloudWanted) setCloudWanted(true)
  const [view, setView] = useState<View>(initialRoute.kind === 'saved' ? 'saved' : 'read')
  const savedScroll = useRef(0)
  const nonce = useRef(0)
  const [initialReadPending, setInitialReadPending] = useState(initialRoute.kind === 'read')
  const lastRouteBookIdRef = useRef<string | null>(null)
  const skippingUrlSyncRef = useRef(false)
  const pressedTriggerWhileOpenAt = useRef(0)
  const settingsUpdatedAtRef = useRef<number>(0)
  const dirtyActivityRef = useRef(false)
  const checkedReturnRef = useRef(false)
  const progressPushTimerRef = useRef<number | undefined>(undefined)
  const pendingProgressRef = useRef<{ bookId: string; progress: Progress } | null>(null)
  /** Account whose first merge has fully uploaded; until then this device may hold the only copy */
  const uploadedUidRef = useRef<string | null>(null)
  /** Set while an account is being deleted, so background sync can't write data back */
  const deletingRef = useRef(false)

  const latestRef = useRef({
    settings,
    stats,
    freezes,
    completed,
    vocab,
    bookmarks,
    highlights,
    customBooks,
    shares,
  })
  useEffect(() => {
    latestRef.current = {
      settings,
      stats,
      freezes,
      completed,
      vocab,
      bookmarks,
      highlights,
      customBooks,
      shares,
    }
  }, [settings, stats, freezes, completed, vocab, bookmarks, highlights, customBooks, shares])

  useEffect(() => {
    let cancelled = false
    fetch(`${appBaseUrl()}books/index.json`)
      .then((r) => r.json() as Promise<{ books: BookMeta[] }>)
      .then((d) => {
        if (!cancelled) {
          setLoadFailed(false)
          setBuiltInBooks(d.books)
        }
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [loadNonce])

  const books = useMemo(() => {
    if (!builtInBooks) return null
    return [...customBooks, ...builtInBooks]
  }, [builtInBooks, customBooks])

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', THEME_BAR_COLORS[settings.theme])
    saveSettings(settings)
  }, [settings])

  useEffect(() => {
    if (showIntro) ambientAudio.stop()
  }, [showIntro])

  useEffect(() => saveVocab(vocab), [vocab])
  useEffect(() => saveBookmarks(bookmarks), [bookmarks])
  useEffect(() => saveHighlights(highlights), [highlights])
  useEffect(() => saveShares(shares), [shares])
  useEffect(() => saveStats(stats), [stats])
  useEffect(() => saveFreezes(freezes), [freezes])
  useEffect(() => saveCompleted(completed), [completed])

  const book = books?.find((b) => b.id === open?.bookId) ?? null

  const onSeconds = useCallback((s: number) => {
    dirtyActivityRef.current = true
    setStats((log) => addSeconds(log, s))
  }, [])
  useReadingTimer(view === 'read' && book !== null, onSeconds)

  const notify = useCallback((message: string) => {
    setToastMessage(message)
    window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2200)
  }, [])

  // Signed in before? Firebase keeps the session in its own database in this browser.
  useEffect(() => {
    if (cloudWanted) return
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const dbs = await indexedDB.databases()
          if (dbs.some((d) => d.name === 'firebaseLocalStorageDb')) setCloudWanted(true)
        } catch {
          setCloudWanted(true) // Can't tell in this browser, so check with Firebase
        }
      })()
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [cloudWanted])

  // Signed out in another tab: reload so this one drops the old reader's data too
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SIGN_OUT_KEY && e.newValue === 'data') window.location.reload()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // Load Firebase, observe Auth and run initial merge + realtime cross-device sync
  useEffect(() => {
    if (!cloudWanted) return
    let unsubCloud: (() => void) | null = null
    let unsubAuth: (() => void) | null = null
    let cancelled = false

    const stopCloud = () => {
      if (unsubCloud) {
        unsubCloud()
        unsubCloud = null
      }
    }

    const start = async () => {
      const [
        { auth, clearSignedOutCache, firebaseConfigured, EMAIL_LINK_STORAGE_KEY },
        fb,
        cloud,
      ] = await Promise.all([
        import('./lib/sync/firebase'),
        import('firebase/auth'),
        import('./lib/sync/cloudSync'),
      ])
      if (cancelled || !firebaseConfigured) return
      await clearSignedOutCache()
      if (cancelled) return

      if (!checkedReturnRef.current) {
        checkedReturnRef.current = true
        // Complete Google redirect sign-in if a browser fell back to redirect mode
        void fb.getRedirectResult(auth).catch(() => {})

        // Complete passwordless email magic-link sign-in when returning with ?oobCode=...
        if (fb.isSignInWithEmailLink(auth, landingUrl)) {
          const askForEmail = () => {
            setPendingEmailLink(landingUrl)
            setShowAuth(true)
          }
          const savedEmail = window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY)
          if (!savedEmail) askForEmail()
          else {
            void fb
              .signInWithEmailLink(auth, savedEmail, landingUrl)
              .then(() => {
                window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY)
                window.history.replaceState({}, '', window.location.pathname || '/')
              })
              .catch(askForEmail)
          }
        }
      }

      unsubAuth = fb.onAuthStateChanged(auth, (nextUser) => {
        stopCloud()
        // Checked before setUser, because every change is sent to `user` from then on
        const blocked = nextUser !== null && belongsToAnotherAccount(nextUser.uid)
        setSwitchingTo(blocked ? nextUser : null)
        setUser(blocked ? null : nextUser)
        if (blocked) setShowAuth(false)
        if (!nextUser || blocked) {
          setSyncStatus('guest')
          setSyncError(null)
          setLastSyncedAt(null)
          return
        }
        saveDataOwner(nextUser.uid)

        setSyncStatus(navigator.onLine ? 'syncing' : 'offline')
        setSyncError(null)
        // The reader may sign out or switch account while the first sync is still running
        const stale = () => cancelled || auth.currentUser?.uid !== nextUser.uid

        void (async () => {
          try {
            const remote = await cloud.fetchRemoteSnapshot(nextUser.uid)
            if (stale()) return
            const cur = latestRef.current
            const mergeResult = cloud.mergeSnapshots(
              { ...cur, progress: loadAllProgress() },
              remote,
              settingsUpdatedAtRef.current,
            )
            const { merged } = mergeResult
            setSettings((prev) => ({ ...merged.settings, ambientSound: prev.ambientSound }))
            setStats(merged.stats)
            setFreezes(merged.freezes)
            setCompleted(merged.completed)
            setVocab(merged.vocab)
            setBookmarks(merged.bookmarks)
            setHighlights(merged.highlights)
            setCustomBooks(merged.customBooks)
            setShares(merged.shares)
            saveAllProgress(merged.progress)
            if (
              remote.settings !== null ||
              Object.keys(remote.progress).length > 0 ||
              remote.vocab.length > 0
            ) {
              saveOnboarded(true)
              setShowOnboarding(false)
            }

            await cloud.uploadMergedDeltas(nextUser.uid, mergeResult, loadAllCustomChapters)
            if (stale()) return
            uploadedUidRef.current = nextUser.uid

            unsubCloud = cloud.subscribeUserCloud(nextUser.uid, {
              onSettings: (s) => setSettings((prev) => ({ ...s, ambientSound: prev.ambientSound })),
              onActivity: (nextStats, nextFreezes, nextCompleted) => {
                setStats(nextStats)
                setFreezes(nextFreezes)
                setCompleted(nextCompleted)
              },
              onProgress: (p) => saveAllProgress(p),
              onVocab: (v) => setVocab(v),
              onBookmarks: (b) => setBookmarks(b),
              onHighlights: (h) => setHighlights(h),
              onCustomBooks: (cb) => setCustomBooks(cb),
              onShares: (list) => setShares(list),
            })

            setSyncStatus(navigator.onLine ? 'synced' : 'offline')
            if (navigator.onLine) setLastSyncedAt(Date.now())
          } catch (err) {
            if (stale()) return
            setSyncStatus(navigator.onLine ? 'error' : 'offline')
            if (navigator.onLine) {
              setSyncError(err instanceof Error ? err.message : 'Cloud sync unavailable')
            }
          }
        })()
      })
    }

    void start().catch(() => {})

    return () => {
      cancelled = true
      stopCloud()
      unsubAuth?.()
    }
  }, [syncNonce, cloudWanted])

  // Flush reading timer activity periodically & on backgrounding when signed in
  useEffect(() => {
    if (!user) return
    const flush = () => {
      if (!dirtyActivityRef.current || deletingRef.current) return
      dirtyActivityRef.current = false
      const cur = latestRef.current
      void pushActivityCloud(user.uid, cur.stats, cur.freezes, cur.completed).catch(() => {
        dirtyActivityRef.current = true
      })
    }
    const timer = window.setInterval(flush, 20000)
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    const onOnline = () => {
      flush()
      setSyncStatus('synced')
      setLastSyncedAt(Date.now())
    }
    const onOffline = () => setSyncStatus('offline')

    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [user])

  const goView = useCallback(
    (next: View) => {
      if (view === 'read' && next !== 'read') {
        savedScroll.current = window.scrollY
        window.scrollTo(0, 0)
      }
      if (view !== 'read' && next === 'read') {
        const y = savedScroll.current
        requestAnimationFrame(() => window.scrollTo(0, y))
      }
      setView(next)
    },
    [view],
  )

  const updateSettings = useCallback(
    (updater: Settings | ((prev: Settings) => Settings)) => {
      setSettings((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater
        settingsUpdatedAtRef.current = Date.now()
        if (user) {
          void pushSettingsCloud(user.uid, next).catch(() => {})
        }
        return next
      })
    },
    [user],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (e.key === 'Escape') {
        if (settings.focusMode && !showSettings) updateSettings((s) => ({ ...s, focusMode: false }))
        return
      }
      if (view !== 'read' || !book || !open) return
      const allowArrowChapters = settings.readingLayout !== 'paginated'
      if (e.key === 'j' || (allowArrowChapters && e.key === 'ArrowRight')) {
        if (open.chapter < book.chapters.length - 1) {
          setOpen((o) =>
            o ? { ...o, chapter: o.chapter + 1, scroll: 0, paragraphId: undefined } : o,
          )
          window.scrollTo(0, 0)
        }
      } else if (e.key === 'k' || (allowArrowChapters && e.key === 'ArrowLeft')) {
        if (open.chapter > 0) {
          setOpen((o) =>
            o ? { ...o, chapter: o.chapter - 1, scroll: 0, paragraphId: undefined } : o,
          )
          window.scrollTo(0, 0)
        }
      } else if (e.key === '/') {
        e.preventDefault()
        goView('search')
      } else if (e.key === 't') {
        e.preventDefault()
        setDrawerOpen((v) => !v)
      } else if (e.key === 'r') {
        e.preventDefault()
        updateSettings((s) => ({ ...s, readingRuler: !s.readingRuler }))
      } else if (e.key === 'm') {
        const order: ModernMode[] = ['off', 'tap', 'always']
        updateSettings((s) => ({ ...s, modern: order[(order.indexOf(s.modern) + 1) % order.length] }))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    view,
    book,
    open,
    settings.focusMode,
    settings.readingLayout,
    showSettings,
    goView,
    updateSettings,
  ])

  const profileSummary = useMemo(() => {
    if (!books) return { currentBook: null, goalMinutes: settings.goalMinutes }
    const recent = books
      .map((b) => ({ book: b, progress: loadProgress(b.id) }))
      .filter(
        (x): x is { book: BookMeta; progress: NonNullable<ReturnType<typeof loadProgress>> } =>
          x.progress !== null,
      )
      .sort((a, b) => (b.progress.at ?? 0) - (a.progress.at ?? 0))[0]
    if (!recent) return { currentBook: null, goalMinutes: settings.goalMinutes }
    const doneSet = new Set(
      completed.filter((c) => c.bookId === recent.book.id).map((c) => c.chapter),
    )
    const pct = Math.min(
      100,
      Math.round((doneSet.size / Math.max(1, recent.book.chapters.length)) * 100),
    )
    return {
      currentBook: {
        id: recent.book.id,
        title: recent.book.title,
        author: recent.book.author,
        cover: recent.book.cover,
        chapterTitle:
          recent.book.chapters[recent.progress.chapter]?.title ??
          `Chapter ${recent.progress.chapter + 1}`,
        pct,
      },
      goalMinutes: settings.goalMinutes,
    }
  }, [books, completed, settings.goalMinutes])

  const markStudioTriggerPress = () => {
    pressedTriggerWhileOpenAt.current = showSettings ? Date.now() : 0
  }

  const clearStudioTriggerPress = () => {
    pressedTriggerWhileOpenAt.current = 0
  }

  const toggleStudio = () => {
    const justDismissed =
      pressedTriggerWhileOpenAt.current > 0 &&
      Date.now() - pressedTriggerWhileOpenAt.current < 600
    pressedTriggerWhileOpenAt.current = 0
    if (justDismissed) {
      setShowSettings(false)
      return
    }
    setShowSettings((v) => !v)
  }

  const openBook = useCallback((bookId: string) => {
    const p = loadProgress(bookId)
    nonce.current += 1
    setView('read')
    setOpen({ bookId, chapter: p?.chapter ?? 0, scroll: p?.scroll ?? 0, nonce: nonce.current })
  }, [])

  const jumpTo = (bookId: string, chapter: number, paragraphId?: string) => {
    if (!books?.some((b) => b.id === bookId)) return
    nonce.current += 1
    savedScroll.current = 0
    setOpen({ bookId, chapter, scroll: 0, paragraphId, nonce: nonce.current })
    setView('read')
  }

  const saveWord = (entry: VocabEntry) => {
    setVocab((list) => [entry, ...list.filter((v) => v.word !== entry.word)])
    if (user) void pushVocabEntryCloud(user.uid, entry).catch(() => {})
  }
  const removeWord = (word: string) => {
    setVocab((list) => list.filter((v) => v.word !== word))
    if (user) void removeVocabEntryCloud(user.uid, word).catch(() => {})
  }
  const gradeWord = (word: string, knewIt: boolean) => {
    setVocab((list) =>
      list.map((v) => {
        if (v.word !== word) return v
        const updated = gradeEntry(v, knewIt)
        if (user) void pushVocabEntryCloud(user.uid, updated).catch(() => {})
        return updated
      }),
    )
  }

  const toggleBookmark = (bm: BookmarkItem) => {
    setBookmarks((list) => {
      const exists = list.some((b) => b.id === bm.id)
      if (user) {
        if (exists) void removeBookmarkCloud(user.uid, bm.id).catch(() => {})
        else void pushBookmarkCloud(user.uid, bm).catch(() => {})
      }
      return exists ? list.filter((b) => b.id !== bm.id) : [bm, ...list]
    })
  }
  const removeBookmark = (id: string) => {
    setBookmarks((list) => list.filter((b) => b.id !== id))
    if (user) void removeBookmarkCloud(user.uid, id).catch(() => {})
  }
  const addHighlight = (hl: Highlight) => {
    setHighlights((list) => [hl, ...list])
    if (user) void pushHighlightCloud(user.uid, hl).catch(() => {})
  }
  const updateHighlight = (id: string, patch: { color?: HighlightColor; note?: string }) => {
    setHighlights((list) => {
      const next = updateHighlightEntry(list, id, patch)
      if (user) {
        const updated = next.find((h) => h.id === id)
        if (updated) void pushHighlightCloud(user.uid, updated).catch(() => {})
      }
      return next
    })
  }
  const removeHighlight = (id: string) => {
    setHighlights((list) => list.filter((h) => h.id !== id))
    if (user) void removeHighlightCloud(user.uid, id).catch(() => {})
  }
  const addShare = (share: ShareLink) => {
    setShares((list) => [share, ...list])
    if (user) void pushShareCloud(user.uid, share).catch(() => {})
  }
  /** Rejects if the link is still up, so the reader keeps the key and can try again */
  const deleteShare = async (share: ShareLink) => {
    await deleteSharedPassage(share.id, share.key)
    setShares((list) => list.filter((s) => s.id !== share.id))
    if (user) void removeShareCloud(user.uid, share.id).catch(() => {})
  }
  const useFreeze = (key: string) => {
    setFreezes((list) => {
      if (list.includes(key)) return list
      const next = [key, ...list]
      if (user) {
        const cur = latestRef.current
        void pushActivityCloud(user.uid, cur.stats, next, cur.completed).catch(() => {})
      }
      return next
    })
  }
  const finishChapter = useCallback(
    (chapterIndex: number) => {
      if (!open) return
      setCompleted((list) => {
        const next = markChapterFinished(list, open.bookId, chapterIndex)
        if (user && next !== list) {
          const cur = latestRef.current
          void pushActivityCloud(user.uid, cur.stats, cur.freezes, next).catch(() => {})
        }
        return next
      })
    },
    [open, user],
  )

  const handleImportBook = (meta: BookMeta, chapters: Chapter[]) => {
    let next: BookMeta[]
    try {
      next = saveCustomBook(meta, chapters)
    } catch (err) {
      if (!user) throw err
      next = [meta, ...customBooks.filter((b) => b.id !== meta.id)]
    }
    setCustomBooks(next)
    if (user) void pushCustomBookCloud(user.uid, meta, chapters).catch(() => {})
    nonce.current += 1
    setOpen({ bookId: meta.id, chapter: 0, scroll: 0, nonce: nonce.current })
  }

  const handleDeleteCustomBook = (bookId: string) => {
    setCustomBooks(deleteCustomBook(bookId))
    if (user) void removeCustomBookCloud(user.uid, bookId).catch(() => {})
    if (open?.bookId === bookId) setOpen(null)
  }

  const handleSaveProgress = useCallback(
    (bookId: string, progress: Progress) => {
      if (!user) return
      window.clearTimeout(progressPushTimerRef.current)
      pendingProgressRef.current = { bookId, progress }
      progressPushTimerRef.current = window.setTimeout(() => {
        pendingProgressRef.current = null
        if (deletingRef.current) return
        void pushProgressCloud(user.uid, bookId, progress).catch(() => {})
      }, 1500)
    },
    [user],
  )

  /** Sends anything unsent. Resolves to whether the account now has everything on this device. */
  const handleBeforeSignOut = async (): Promise<boolean> => {
    if (!user) return true
    const cloud = await import('./lib/sync/cloudSync')
    // Not awaited one by one: offline, a Firestore write never settles. waitForWrites has a time limit.
    window.clearTimeout(progressPushTimerRef.current)
    const pending = pendingProgressRef.current
    pendingProgressRef.current = null
    if (pending) {
      void cloud.pushProgressCloud(user.uid, pending.bookId, pending.progress).catch(() => {})
    }
    if (dirtyActivityRef.current) {
      dirtyActivityRef.current = false
      const cur = latestRef.current
      void cloud.pushActivityCloud(user.uid, cur.stats, cur.freezes, cur.completed).catch(() => {
        dirtyActivityRef.current = true
      })
    }
    return (await cloud.waitForWrites()) && uploadedUidRef.current === user.uid
  }

  const handleDeleteCloudData = async (alsoLinks: boolean) => {
    if (!user) return
    deletingRef.current = true
    try {
      // Links first: their keys are part of the data about to be deleted.
      // Each leaves the list as it goes, so a retry after a failure carries on from there.
      if (alsoLinks) for (const share of shares) await deleteShare(share)
      const cloud = await import('./lib/sync/cloudSync')
      await cloud.deleteUserCloud(user.uid)
    } catch (err) {
      deletingRef.current = false
      throw err
    }
  }

  /** Wipe this browser's reader data and start again, as whoever is signed in now */
  const handleAfterSignOut = () => {
    beginSignOutCleanup()
    // A fresh page is the only point where Firestore lets its offline copy be deleted
    window.location.reload()
  }

  /** Back out of a sign-in, leaving the other account's data as it was */
  const cancelAccountSwitch = async () => {
    const [{ auth }, { signOut }] = await Promise.all([
      import('./lib/sync/firebase'),
      import('firebase/auth'),
    ])
    await signOut(auth)
  }

  const finishOnboarding = useCallback((openBookId?: string) => {
    saveOnboarded(true)
    setShowOnboarding(false)
    if (openBookId) {
      const p = loadProgress(openBookId)
      nonce.current += 1
      setOpen({ bookId: openBookId, chapter: p?.chapter ?? 0, scroll: p?.scroll ?? 0, nonce: nonce.current })
    }
  }, [])

  useEffect(() => {
    if (!books || !initialReadPending || initialRoute.kind !== 'read') return
    const target = books.find((b) => b.id === initialRoute.bookId)
    if (target) {
      const saved = loadProgress(target.id)
      const maxChap = Math.max(0, target.chapters.length - 1)
      const chap = Math.min(maxChap, initialRoute.chapterIndex ?? saved?.chapter ?? 0)
      nonce.current += 1
      setOpen({
        bookId: target.id,
        chapter: chap,
        scroll: initialRoute.chapterIndex !== undefined ? 0 : (saved?.scroll ?? 0),
        nonce: nonce.current,
      })
    } else {
      setMissing(true)
    }
    setInitialReadPending(false)
  }, [books, initialRoute, initialReadPending])

  useEffect(() => {
    const onPopState = () => {
      skippingUrlSyncRef.current = true
      const next = parseRoute(window.location.pathname)
      setMissing(
        next.kind === 'missing' ||
          (next.kind === 'read' && books !== null && !books.some((b) => b.id === next.bookId)),
      )
      setShowIntro(next.kind === 'about')
      setPassageId(next.kind === 'passage' ? next.passageId : null)
      setView(next.kind === 'saved' ? 'saved' : 'read')
      if (next.kind === 'read' && books) {
        const target = books.find((b) => b.id === next.bookId)
        if (target) {
          const saved = loadProgress(target.id)
          const maxChap = Math.max(0, target.chapters.length - 1)
          const chap = Math.min(maxChap, next.chapterIndex ?? saved?.chapter ?? 0)
          nonce.current += 1
          setOpen({ bookId: target.id, chapter: chap, scroll: 0, nonce: nonce.current })
          return
        }
      }
      if (next.kind === 'library' || next.kind === 'about' || next.kind === 'passage') {
        setOpen(null)
      }
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [books])

  const openIntro = useCallback(() => {
    setView('read')
    setShowIntro(true)
    window.scrollTo(0, 0)
  }, [])

  const closeIntro = useCallback((openBookId?: string) => {
    setShowIntro(false)
    saveOnboarded(true)
    setShowOnboarding(false)
    if (openBookId) {
      const p = loadProgress(openBookId)
      nonce.current += 1
      setOpen({ bookId: openBookId, chapter: p?.chapter ?? 0, scroll: p?.scroll ?? 0, nonce: nonce.current })
    } else {
      window.scrollTo(0, 0)
    }
  }, [])

  const headerButton =
    'inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-card px-2.5 text-xs font-medium text-ink transition-colors hover:bg-raised sm:min-h-9 sm:px-3'
  const headerButtonOn = 'border-accent! bg-raised! text-accent!'
  // Outside a book, phones get these as tabs along the bottom edge instead
  const headerOnly = book ? '' : 'max-sm:hidden'
  const places = [
    { id: 'read' as const, label: 'Library', Icon: LibraryBig },
    { id: 'saved' as const, label: 'Saved', Icon: Bookmark },
  ]
  const accountIcon = user ? (
    <UserAvatar user={user} size="sm" />
  ) : (
    <UserIcon size={14} strokeWidth={1.5} aria-hidden="true" />
  )
  const accountLabel = user ? user.displayName?.split(' ')[0] || 'Account' : 'Sign in'
  const tabButton =
    'flex min-h-14 flex-1 cursor-pointer flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors'
  const passageActive = passageId !== null && books !== null && book === null && view === 'read'
  const introActive = !passageActive && showIntro && books !== null && book === null && view === 'read'
  const onboardingActive =
    !passageActive && !introActive && showOnboarding && books !== null && book === null && view === 'read'
  // Full-screen routes own their chrome: don't flash the library header while the catalog loads
  const fullScreenPending =
    !books &&
    !loadFailed &&
    view === 'read' &&
    initialRoute.kind !== 'read' &&
    (showIntro || passageId !== null || showOnboarding)
  const hideHeader =
    fullScreenPending || passageActive || introActive || onboardingActive || (settings.focusMode && view === 'read' && book !== null)
  const showTabs = !hideHeader && !book

  // Keep browser URL & document title synchronized with the active route
  useEffect(() => {
    if (typeof window === 'undefined' || !books || missing || initialReadPending) return
    const chapterTitle = book && open ? book.chapters[open.chapter]?.title : undefined
    document.title = buildDocumentTitle({
      introActive,
      onboardingActive,
      passageActive,
      view,
      bookTitle: book?.title,
      chapterTitle,
    })

    const nextPath = passageActive && passageId
      ? buildPath({ kind: 'passage', passageId })
      : introActive
        ? buildPath({ kind: 'about' })
        : view === 'saved'
          ? buildPath({ kind: 'saved' })
          : book && open
            ? buildPath({ kind: 'read', bookId: book.id, chapterIndex: open.chapter })
            : buildPath({ kind: 'library' })

    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/'
    if (skippingUrlSyncRef.current) {
      skippingUrlSyncRef.current = false
      lastRouteBookIdRef.current = book?.id ?? null
      return
    }
    if (currentPath !== nextPath) {
      const sameBookChapterChange =
        book !== null &&
        lastRouteBookIdRef.current === book.id &&
        currentPath.startsWith(`/read/${encodeURIComponent(book.id)}`)
      if (sameBookChapterChange) {
        window.history.replaceState({}, '', nextPath)
      } else {
        window.history.pushState({}, '', nextPath)
      }
    }
    lastRouteBookIdRef.current = book?.id ?? null
  }, [books, missing, initialReadPending, introActive, onboardingActive, passageActive, passageId, view, book, open])
  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  const speedInsightsRoute = passageActive
    ? '/p'
    : introActive
      ? '/'
    : onboardingActive
      ? '/welcome'
      : view === 'saved'
        ? '/saved'
        : view === 'search'
          ? '/search'
          : book
            ? `/read/${book.custom ? 'custom' : book.id}`
            : '/library'

  if (missing) return <NotFound />

  return (
    <div className={`min-h-screen bg-bg text-ink ${showTabs ? 'max-sm:pb-20' : ''}`}>
      <a
        href="#main-content"
        className="skip-link fixed left-3 top-3 z-50 rounded-lg bg-accent px-3 py-2 text-xs font-medium text-bg"
      >
        Skip to content
      </a>

      {!hideHeader && (
        <header className="sticky top-0 z-20 border-b border-line bg-bg">
          <div
            className={`mx-auto flex h-14 items-center gap-2 px-4 sm:px-6 ${book ? 'max-w-6xl' : 'max-w-5xl'}`}
          >
            {book ? (
              <button
                type="button"
                onClick={() => {
                  setView('read')
                  setOpen(null)
                }}
                aria-label="Back to library"
                className={headerButton}
              >
                <ArrowLeft size={14} strokeWidth={1.5} aria-hidden="true" />
                <span className="hidden sm:inline" aria-hidden="true">
                  Library
                </span>
              </button>
            ) : null}

            <h1
              className={`font-editorial font-medium sm:text-xl ${book ? 'min-w-0 flex-1 truncate text-base' : 'shrink-0 text-lg'}`}
            >
              {book ? (
                book.title
              ) : (
                <button
                  type="button"
                  onClick={openIntro}
                  aria-label="Marginalia main page"
                  title="Main page"
                  className="-ml-1 flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-1 transition-opacity hover:opacity-80"
                >
                  <BrandMark className="h-7 w-7 shrink-0" />
                  <span>Marginalia</span>
                </button>
              )}
            </h1>

            {!book && (
              <nav aria-label="Main" className="ml-4 mr-auto flex self-stretch max-sm:hidden">
                {places.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => goView(id)}
                    aria-current={view === id ? 'page' : undefined}
                    className={`cursor-pointer border-b-2 px-3 pt-0.5 text-sm transition-colors ${
                      view === id
                        ? 'border-accent font-medium text-ink'
                        : 'border-transparent text-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            )}

            {book && (
              <button
                type="button"
                aria-label="Search"
                onClick={() => goView(view === 'search' ? 'read' : 'search')}
                aria-pressed={view === 'search'}
                className={`${headerButton} ${view === 'search' ? headerButtonOn : ''}`}
              >
                <Search size={14} strokeWidth={1.5} aria-hidden="true" />
                <span className="hidden sm:inline">Search</span>
              </button>
            )}

            {book && (
              <button
                type="button"
                aria-label="Saved"
                onClick={() => goView(view === 'saved' ? 'read' : 'saved')}
                aria-pressed={view === 'saved'}
                className={`${headerButton} ${view === 'saved' ? headerButtonOn : ''}`}
              >
                <Bookmark size={14} strokeWidth={1.5} aria-hidden="true" />
                <span className="hidden sm:inline">Saved</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Reading settings"
              aria-expanded={showSettings}
              aria-pressed={showSettings}
              onPointerDown={markStudioTriggerPress}
              onPointerCancel={clearStudioTriggerPress}
              onClick={toggleStudio}
              className={`${headerButton} ${headerOnly} ${showSettings ? headerButtonOn : ''}`}
            >
              <SlidersHorizontal size={14} className="max-sm:hidden" strokeWidth={1.5} aria-hidden="true" />
              <span>Aa</span>
            </button>

            <button
              type="button"
              aria-label={`${accountLabel}: account and cloud sync`}
              onPointerEnter={() => void import('./components/shared/AuthModal')}
              onFocus={() => void import('./components/shared/AuthModal')}
              onClick={() => setShowAuth(true)}
              className={`${headerButton} whitespace-nowrap max-sm:hidden ${user ? 'border-accent/50' : ''}`}
            >
              {accountIcon}
              <span className="hidden sm:inline">{accountLabel}</span>
              {user && (
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    syncStatus === 'offline' || syncStatus === 'error' ? 'bg-muted' : 'bg-accent'
                  }`}
                />
              )}
            </button>
          </div>
        </header>
      )}

      {showTabs && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] sm:hidden"
        >
          {places.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => goView(id)}
              aria-current={view === id ? 'page' : undefined}
              className={`${tabButton} ${view === id ? 'text-accent' : 'text-muted'}`}
            >
              <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
              {label}
            </button>
          ))}
          <button
            type="button"
            aria-label="Reading settings"
            aria-expanded={showSettings}
            onPointerDown={markStudioTriggerPress}
            onPointerCancel={clearStudioTriggerPress}
            onClick={toggleStudio}
            className={`${tabButton} ${showSettings ? 'text-accent' : 'text-muted'}`}
          >
            <SlidersHorizontal size={20} strokeWidth={1.5} aria-hidden="true" />
            Settings
          </button>
          <button
            type="button"
            aria-label={`${accountLabel}: account and cloud sync`}
            onClick={() => setShowAuth(true)}
            className={`${tabButton} text-muted`}
          >
            {user ? accountIcon : <UserIcon size={20} strokeWidth={1.5} aria-hidden="true" />}
            <span className="max-w-full truncate px-1">{accountLabel}</span>
          </button>
        </nav>
      )}

      <Suspense fallback={null}>
        {showSettings && (
          <SettingsPanel
            open={showSettings}
            settings={settings}
            todayMinutes={minutesToday(stats)}
            inBook={book !== null && view === 'read'}
            book={book}
            onChange={(next) => {
              if (next.focusMode && !settings.focusMode) setShowSettings(false)
              // In a book the reader plays the room sound; elsewhere, start it as it is picked
              if (
                (book === null || view !== 'read') &&
                (next.ambientSound !== settings.ambientSound ||
                  next.ambientVolume !== settings.ambientVolume)
              ) {
                ambientAudio.set(next.ambientSound, next.ambientVolume)
              }
              updateSettings(next)
            }}
            onClose={() => setShowSettings(false)}
          />
        )}

        {showAuth && (
          <AuthModal
            open={showAuth}
            user={user}
            syncStatus={syncStatus}
            syncError={syncError}
            lastSyncedAt={lastSyncedAt}
            pendingEmailLink={pendingEmailLink}
            onCompleteEmailLink={() => {
              setPendingEmailLink(null)
              window.history.replaceState({}, '', window.location.pathname || '/')
            }}
            counts={{
              words: vocab.length,
              dueWords: vocab.filter((v) => isDue(v)).length,
              highlights: highlights.length,
              bookmarks: bookmarks.length,
              books: customBooks.length,
              chaptersFinished: completed.length,
              todayMinutes: minutesToday(stats),
              totalMinutes: totalMinutesRead(stats),
              streakDays: streak(stats, settings.goalMinutes, freezes),
            }}
            goalMinutes={profileSummary.goalMinutes}
            currentBook={profileSummary.currentBook}
            onResumeBook={(bookId) => {
              setShowAuth(false)
              openBook(bookId)
            }}
            onOpenSaved={() => {
              setShowAuth(false)
              goView('saved')
            }}
            onBeforeSignOut={handleBeforeSignOut}
            onAfterSignOut={handleAfterSignOut}
            shareCount={shares.length}
            onDeleteCloudData={handleDeleteCloudData}
            onRetrySync={() => setSyncNonce((n) => n + 1)}
            onClose={() => setShowAuth(false)}
          />
        )}

        {switchingTo && (
          <AccountSwitchDialog
            email={switchingTo.email}
            onRemove={handleAfterSignOut}
            onCancel={cancelAccountSwitch}
          />
        )}

        {showImport && (
          <ImportBookModal
            open={showImport}
            onClose={() => setShowImport(false)}
            onImport={handleImportBook}
          />
        )}

        {showAbout && <AboutModal open={showAbout} onClose={() => setShowAbout(false)} />}
      </Suspense>

      {view === 'saved' && (
        <Suspense fallback={<PageSkeleton />}>
          <MyStuffView
            vocab={vocab}
            bookmarks={bookmarks}
            highlights={highlights}
            shares={shares}
            onShared={addShare}
            onDeleteShare={deleteShare}
            books={books ?? []}
            completed={completed}
            totalMinutes={totalMinutesRead(stats)}
            onGrade={gradeWord}
            onRemoveWord={removeWord}
            onRemoveBookmark={removeBookmark}
            onUpdateHighlight={updateHighlight}
            onRemoveHighlight={removeHighlight}
            onJump={(b) => jumpTo(b.bookId, b.chapter, b.paragraphId)}
            onClose={() => goView('read')}
          />
        </Suspense>
      )}

      {view === 'search' && book && (
        <Suspense fallback={<PageSkeleton />}>
          <SearchView
            book={book}
            onJump={(chapter, paragraphId) => jumpTo(book.id, chapter, paragraphId)}
            onClose={() => goView('read')}
          />
        </Suspense>
      )}

      {/* Keep the reader mounted (just hidden) so position and state survive a visit to Saved or Search. */}
      <div hidden={view !== 'read'}>
        {loadFailed && (
          <LibraryLoadError
            onRetry={() => {
              setLoadFailed(false)
              setLoadNonce((n) => n + 1)
            }}
          />
        )}
        {!books &&
          !loadFailed &&
          !fullScreenPending &&
          (initialRoute.kind === 'read' ? <PageSkeleton /> : <LibrarySkeleton />)}

        {books && !book && passageActive && passageId && (
          <Suspense fallback={<PageSkeleton />}>
            <PassageView
              passageId={passageId}
              books={books}
              onOpenPassage={(targetBookId, chapterIndex, paragraphId) => {
                setPassageId(null)
                saveOnboarded(true)
                setShowOnboarding(false)
                jumpTo(targetBookId, chapterIndex, paragraphId)
              }}
              onOpenLibrary={() => {
                setPassageId(null)
                saveOnboarded(true)
                setShowOnboarding(false)
                setShowIntro(false)
                window.scrollTo(0, 0)
              }}
            />
          </Suspense>
        )}

        {books && !book && introActive && (
          <Suspense fallback={null}>
            <IntroView
              books={books}
              theme={settings.theme}
              onChangeTheme={(theme) => updateSettings({ ...settings, theme })}
              onOpenLibrary={() => closeIntro()}
              onStartBook={(bookId) => closeIntro(bookId)}
              onOpenAbout={() => setShowAbout(true)}
            />
          </Suspense>
        )}

        {books && !book && onboardingActive && (
          <Suspense fallback={null}>
            <OnboardingView
              books={books}
              settings={settings}
              user={user}
              onChangeSettings={updateSettings}
              onOpenAuth={() => setShowAuth(true)}
              onStartBook={(bookId) => finishOnboarding(bookId)}
              onFinish={() => finishOnboarding()}
            />
          </Suspense>
        )}

        {books && !book && initialReadPending && <PageSkeleton />}

        {books && !book && !initialReadPending && !introActive && !onboardingActive && (
          <Library
            books={books}
            stats={stats}
            freezes={freezes}
            completed={completed}
            vocab={vocab}
            goalMinutes={settings.goalMinutes}
            preferredGenres={settings.preferredGenres}
            onOpen={openBook}
            onOpenChapter={(bookId, chapterIndex) => jumpTo(bookId, chapterIndex)}
            onUseFreeze={useFreeze}
            onOpenImport={() => setShowImport(true)}
            onDeleteCustomBook={handleDeleteCustomBook}
            onOpenOnboarding={() => setShowOnboarding(true)}
            onOpenIntro={openIntro}
            onOpenAbout={() => setShowAbout(true)}
          />
        )}

        {books && book && open && (
          <Suspense fallback={<PageSkeleton />}>
            <Reader
              key={`${open.bookId}:${open.nonce}`}
              book={book}
              chapterIndex={open.chapter}
              settings={settings}
              initialScroll={open.scroll}
              initialParagraph={open.paragraphId}
              vocab={vocab}
              bookmarks={bookmarks}
              highlights={highlights}
              completed={completed}
              drawerOpen={drawerOpen}
              onSetDrawerOpen={setDrawerOpen}
              onSaveWord={saveWord}
              onRemoveWord={removeWord}
              onToggleBookmark={toggleBookmark}
              onAddHighlight={addHighlight}
              onUpdateHighlight={updateHighlight}
              onRemoveHighlight={removeHighlight}
              onFinishChapter={finishChapter}
              onOpenSaved={() => goView('saved')}
              onChapterChange={(i) =>
                setOpen((o) => (o ? { ...o, chapter: i, scroll: 0, paragraphId: undefined } : o))
              }
              onRateChange={(readAloudRate) => updateSettings((s) => ({ ...s, readAloudRate }))}
              onVoiceChange={(readAloudVoice) => updateSettings((s) => ({ ...s, readAloudVoice }))}
              onSaveProgress={handleSaveProgress}
              onShared={addShare}
              onOpenSettings={toggleStudio}
              onSettingsTriggerPointerDown={markStudioTriggerPress}
              onExitFocus={() => updateSettings((s) => ({ ...s, focusMode: false }))}
              onUpdateSettings={updateSettings}
              onNotify={notify}
            />
          </Suspense>
        )}
      </div>
      <Toast message={toastMessage} />
      {!isLocalHost && <Analytics route={speedInsightsRoute} path={speedInsightsRoute} />}
      <SpeedInsights route={isLocalHost ? null : speedInsightsRoute} />
    </div>
  )
}
