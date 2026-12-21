import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/react'
import {
  getRedirectResult,
  isSignInWithEmailLink,
  onAuthStateChanged,
  signInWithEmailLink,
  type User,
} from 'firebase/auth'
import { ArrowLeft, Bookmark, Command, Search, SlidersHorizontal, User as UserIcon } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BookMeta, Chapter } from './types'
import {
  clearAllReaderData,
  DEFAULT_SETTINGS,
  loadAllProgress,
  loadOnboarded,
  loadProgress,
  loadSettings,
  saveAllProgress,
  saveOnboarded,
  saveSettings,
  type AmbientSound,
  type ModernMode,
  type Progress,
  type Settings,
} from './lib/sync/storage'
import { gradeEntry, isDue, loadVocab, saveVocab, type VocabEntry } from './lib/language/vocab'
import { loadBookmarks, saveBookmarks, type Bookmark as BookmarkItem } from './lib/sync/bookmarks'
import {
  loadHighlights,
  saveHighlights,
  updateHighlightEntry,
  type Highlight,
  type HighlightColor,
} from './lib/sync/highlights'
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
import { auth, EMAIL_LINK_STORAGE_KEY, firebaseConfigured } from './lib/sync/firebase'
import {
  fetchRemoteSnapshot,
  mergeSnapshots,
  pushActivityCloud,
  pushBookmarkCloud,
  pushCustomBookCloud,
  pushHighlightCloud,
  pushProgressCloud,
  pushSettingsCloud,
  pushVocabEntryCloud,
  removeBookmarkCloud,
  removeCustomBookCloud,
  removeHighlightCloud,
  removeVocabEntryCloud,
  subscribeUserCloud,
  uploadMergedDeltas,
} from './lib/sync/cloudSync'
import { buildDocumentTitle, buildPath, parseRoute, appBaseUrl } from './lib/app/routes'
import { useReadingTimer } from './lib/app/useReadingTimer'
import type { SyncStatus } from './components/modals/AuthModal'
import BrandMark from './components/ui/BrandMark'
import type { CommandItem } from './components/modals/CommandPalette'
import Library from './components/library/Library'
import { LibraryLoadError, LibrarySkeleton } from './components/library/LibrarySkeleton'
import Toast from './components/ui/Toast'
import UserAvatar from './components/ui/UserAvatar'

const AboutModal = lazy(() => import('./components/modals/AboutModal'))
const AuthModal = lazy(() => import('./components/modals/AuthModal'))
const CommandPalette = lazy(() => import('./components/modals/CommandPalette'))
const ImportBookModal = lazy(() => import('./components/library/ImportBookModal'))
const IntroView = lazy(() => import('./components/intro/IntroView'))
const MyStuffView = lazy(() => import('./components/views/MyStuffView'))
const OnboardingView = lazy(() => import('./components/intro/OnboardingView'))
const PassageView = lazy(() => import('./components/views/PassageView'))
const Reader = lazy(() => import('./components/reader/Reader'))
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
  const [showPalette, setShowPalette] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const toastTimerRef = useRef<number | undefined>(undefined)
  const [showIntro, setShowIntro] = useState<boolean>(initialRoute.kind === 'about')
  const [passageId, setPassageId] = useState<string | null>(
    initialRoute.kind === 'passage' ? initialRoute.passageId : null,
  )
  const [pendingEmailLink, setPendingEmailLink] = useState<boolean>(() => {
    if (!firebaseConfigured || typeof window === 'undefined') return false
    return (
      isSignInWithEmailLink(auth, window.location.href) &&
      !window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY)
    )
  })
  const [showAuth, setShowAuth] = useState<boolean>(pendingEmailLink)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [open, setOpen] = useState<Open | null>(null)
  const [vocab, setVocab] = useState<VocabEntry[]>(loadVocab)
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(loadBookmarks)
  const [highlights, setHighlights] = useState<Highlight[]>(loadHighlights)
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
  const [user, setUser] = useState<User | null>(() => auth.currentUser)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('guest')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)
  const [syncNonce, setSyncNonce] = useState(0)
  const [view, setView] = useState<View>(initialRoute.kind === 'saved' ? 'saved' : 'read')
  const savedScroll = useRef(0)
  const nonce = useRef(0)
  const appliedInitialReadRef = useRef(false)
  const lastRouteBookIdRef = useRef<string | null>(null)
  const skippingUrlSyncRef = useRef(false)
  const pressedTriggerWhileOpenAt = useRef(0)
  const settingsUpdatedAtRef = useRef<number>(0)
  const dirtyActivityRef = useRef(false)
  const progressPushTimerRef = useRef<number | undefined>(undefined)

  const latestRef = useRef({
    settings,
    stats,
    freezes,
    completed,
    vocab,
    bookmarks,
    highlights,
    customBooks,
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
    }
  }, [settings, stats, freezes, completed, vocab, bookmarks, highlights, customBooks])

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

  useEffect(() => saveVocab(vocab), [vocab])
  useEffect(() => saveBookmarks(bookmarks), [bookmarks])
  useEffect(() => saveHighlights(highlights), [highlights])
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

  // Complete Google redirect sign-in if a browser fell back to redirect mode
  useEffect(() => {
    if (!firebaseConfigured || typeof window === 'undefined') return
    void getRedirectResult(auth).catch(() => {})
  }, [])

  // Complete passwordless email magic-link sign-in when returning with ?oobCode=...
  useEffect(() => {
    if (!firebaseConfigured || typeof window === 'undefined') return
    if (!isSignInWithEmailLink(auth, window.location.href)) return
    const savedEmail = window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY)
    if (!savedEmail) return
    let cancelled = false
    void signInWithEmailLink(auth, savedEmail, window.location.href)
      .then(() => {
        window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY)
        window.history.replaceState({}, '', window.location.pathname || '/')
      })
      .catch(() => {
        if (!cancelled) {
          setPendingEmailLink(true)
          setShowAuth(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Observe Firebase Auth and run initial merge + realtime cross-device sync
  useEffect(() => {
    if (!firebaseConfigured) return
    let unsubCloud: (() => void) | null = null
    let cancelled = false

    const stopCloud = () => {
      if (unsubCloud) {
        unsubCloud()
        unsubCloud = null
      }
    }

    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      stopCloud()
      setUser(nextUser)
      if (!nextUser) {
        setSyncStatus('guest')
        setSyncError(null)
        setLastSyncedAt(null)
        return
      }

      setSyncStatus(navigator.onLine ? 'syncing' : 'offline')
      setSyncError(null)

      void (async () => {
        try {
          const remote = await fetchRemoteSnapshot(nextUser.uid)
          if (cancelled) return
          const cur = latestRef.current
          const mergeResult = mergeSnapshots(
            { ...cur, progress: loadAllProgress() },
            remote,
            settingsUpdatedAtRef.current,
          )
          const { merged } = mergeResult
          setSettings(merged.settings)
          setStats(merged.stats)
          setFreezes(merged.freezes)
          setCompleted(merged.completed)
          setVocab(merged.vocab)
          setBookmarks(merged.bookmarks)
          setHighlights(merged.highlights)
          setCustomBooks(merged.customBooks)
          saveAllProgress(merged.progress)
          if (
            remote.settings !== null ||
            Object.keys(remote.progress).length > 0 ||
            remote.vocab.length > 0
          ) {
            saveOnboarded(true)
            setShowOnboarding(false)
          }

          await uploadMergedDeltas(nextUser.uid, mergeResult, loadAllCustomChapters)
          if (cancelled) return

          unsubCloud = subscribeUserCloud(nextUser.uid, {
            onSettings: (s) => setSettings(s),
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
          })

          setSyncStatus(navigator.onLine ? 'synced' : 'offline')
          if (navigator.onLine) setLastSyncedAt(Date.now())
        } catch (err) {
          if (cancelled) return
          setSyncStatus(navigator.onLine ? 'error' : 'offline')
          if (navigator.onLine) {
            setSyncError(err instanceof Error ? err.message : 'Cloud sync unavailable')
          }
        }
      })()
    })

    return () => {
      cancelled = true
      stopCloud()
      unsubAuth()
    }
  }, [syncNonce])

  // Flush reading timer activity periodically & on backgrounding when signed in
  useEffect(() => {
    if (!user) return
    const flush = () => {
      if (!dirtyActivityRef.current) return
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
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setShowPalette((v) => !v)
        return
      }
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

  const commandItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      ...(book
        ? [
            {
              id: 'nav-library',
              group: 'Navigate' as const,
              label: 'Back to library',
              keywords: 'home shelf books',
              onSelect: () => {
                setView('read')
                setOpen(null)
              },
            },
          ]
        : []),
      {
        id: 'nav-saved',
        group: 'Navigate',
        label: 'Open saved notes & reading ledger',
        keywords: 'bookmarks highlights ledger words',
        onSelect: () => goView('saved'),
      },
      {
        id: 'layout-toggle',
        group: 'Reader',
        label:
          settings.readingLayout === 'paginated'
            ? 'Switch to scrolling layout'
            : 'Switch to book pages layout',
        hint: settings.readingLayout === 'paginated' ? 'Currently Book pages' : 'Currently Scroll',
        keywords: 'paginated scroll pages',
        onSelect: () => {
          const nextLayout = settings.readingLayout === 'paginated' ? 'scroll' : 'paginated'
          updateSettings((s) => ({ ...s, readingLayout: nextLayout }))
          notify(nextLayout === 'paginated' ? 'Book pages layout' : 'Scroll layout')
        },
      },
      ...(book
        ? [
            {
              id: 'reader-modern',
              group: 'Reader' as const,
              label: 'Cycle plain-English notes mode',
              hint: settings.modern,
              onSelect: () => {
                const order: ModernMode[] = ['off', 'tap', 'always']
                const next = order[(order.indexOf(settings.modern) + 1) % order.length]
                updateSettings((s) => ({ ...s, modern: next }))
                notify(`Plain English: ${next}`)
              },
            },
            {
              id: 'reader-focus',
              group: 'Reader' as const,
              label: settings.focusMode ? 'Exit focus mode' : 'Enter focus mode',
              onSelect: () => updateSettings((s) => ({ ...s, focusMode: !s.focusMode })),
            },
          ]
        : []),
      ...(
        [
          ['light', 'Paper room (daylight)'],
          ['sepia', 'Sepia room (aged folio)'],
          ['dark', 'Dark room (evening lamp)'],
          ['midnight', 'Midnight room (deep slate)'],
        ] as const
      ).map(([id, label]) => ({
        id: `room-${id}`,
        group: 'Reading room' as const,
        label,
        hint: settings.theme === id ? 'Active' : undefined,
        onSelect: () => {
          updateSettings((s) => ({ ...s, theme: id }))
          notify(label)
        },
      })),
      ...(
        [
          ['off', 'Turn off room ambience'],
          ['rain', 'Ambience: Rain on glass'],
          ['hearth', 'Ambience: Hearth crackle'],
          ['library', 'Ambience: Quiet library'],
          ['sea', 'Ambience: Night sea waves'],
        ] as [AmbientSound, string][]
      ).map(([sound, label]) => ({
        id: `ambient-${sound}`,
        group: 'Ambience' as const,
        label,
        hint: settings.ambientSound === sound ? 'Active' : undefined,
        onSelect: () => {
          updateSettings((s) => ({ ...s, ambientSound: sound }))
          notify(sound === 'off' ? 'Ambience off' : `Ambience: ${sound}`)
        },
      })),
      ...(book
        ? book.chapters.map((ch, idx) => ({
            id: `chap-${book.id}-${idx}`,
            group: 'Chapters' as const,
            label: `${idx + 1}. ${ch.title}`,
            hint: open?.chapter === idx ? 'Current' : undefined,
            keywords: book.title,
            onSelect: () => {
              setOpen((o) =>
                o ? { ...o, chapter: idx, scroll: 0, paragraphId: undefined } : o,
              )
              window.scrollTo(0, 0)
            },
          }))
        : []),
      ...(books ?? []).map((b) => ({
        id: `book-${b.id}`,
        group: 'Library' as const,
        label: b.title,
        hint: b.author,
        keywords: `${b.genre ?? ''} ${b.year}`,
        onSelect: () => openBook(b.id),
      })),
    ]
    return items
  }, [
    book,
    books,
    open?.chapter,
    settings.theme,
    settings.ambientSound,
    settings.readingLayout,
    settings.modern,
    settings.focusMode,
    goView,
    updateSettings,
    notify,
    openBook,
  ])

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
      progressPushTimerRef.current = window.setTimeout(() => {
        void pushProgressCloud(user.uid, bookId, progress).catch(() => {})
      }, 1500)
    },
    [user],
  )

  const handleBeforeSignOut = async () => {
    if (!user) return
    if (dirtyActivityRef.current) {
      dirtyActivityRef.current = false
      const cur = latestRef.current
      await pushActivityCloud(user.uid, cur.stats, cur.freezes, cur.completed).catch(() => {})
    }
  }

  const handleAfterSignOut = () => {
    clearAllReaderData()
    setVocab([])
    setBookmarks([])
    setHighlights([])
    setStats({})
    setFreezes([])
    setCompleted([])
    setCustomBooks([])
    setSettings(DEFAULT_SETTINGS)
    setOpen(null)
    setView('read')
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
    if (!books || appliedInitialReadRef.current) return
    appliedInitialReadRef.current = true
    if (initialRoute.kind !== 'read') return
    const target = books.find((b) => b.id === initialRoute.bookId)
    if (!target) return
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
  }, [books, initialRoute])

  useEffect(() => {
    const onPopState = () => {
      skippingUrlSyncRef.current = true
      const next = parseRoute(window.location.pathname)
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
    'inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-raised sm:px-3'
  const passageActive = passageId !== null && books !== null && book === null && view === 'read'
  const introActive = !passageActive && showIntro && books !== null && book === null && view === 'read'
  const onboardingActive =
    !passageActive && !introActive && showOnboarding && books !== null && book === null && view === 'read'
  const hideHeader =
    passageActive || introActive || onboardingActive || (settings.focusMode && view === 'read' && book !== null)

  // Keep browser URL & document title synchronized with the active route
  useEffect(() => {
    if (typeof window === 'undefined' || !books) return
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
  }, [books, introActive, onboardingActive, passageActive, passageId, view, book, open])
  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  const speedInsightsRoute = passageActive
    ? '/p'
    : introActive
      ? '/about'
    : onboardingActive
      ? '/welcome'
      : view === 'saved'
        ? '/saved'
        : view === 'search'
          ? '/search'
          : book
            ? `/read/${book.custom ? 'custom' : book.id}`
            : '/library'

  return (
    <div className="min-h-screen bg-bg text-ink">
      <a
        href="#main-content"
        className="skip-link fixed left-3 top-3 z-50 rounded-lg bg-accent px-3 py-2 text-xs font-medium text-bg"
      >
        Skip to content
      </a>

      {!hideHeader && (
        <header className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4 sm:px-6">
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
            ) : (
              <BrandMark className="h-7 w-7 shrink-0" />
            )}

            <h1 className="font-editorial min-w-0 flex-1 truncate text-lg font-medium sm:text-xl">
              {book ? book.title : 'Marginalia'}
            </h1>

            {book && (
              <button
                type="button"
                aria-label="Search"
                onClick={() => goView(view === 'search' ? 'read' : 'search')}
                aria-pressed={view === 'search'}
                className={headerButton}
              >
                <Search size={14} strokeWidth={1.5} aria-hidden="true" />
                <span className="hidden sm:inline">Search</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Quick actions"
              onClick={() => setShowPalette(true)}
              className={`${headerButton} max-md:hidden`}
            >
              <Command size={13} strokeWidth={1.5} aria-hidden="true" />
              <span className="text-[11px] text-muted">K</span>
            </button>

            <button
              type="button"
              onClick={() => goView(view === 'saved' ? 'read' : 'saved')}
              aria-pressed={view === 'saved'}
              className={headerButton}
            >
              <Bookmark size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>Saved</span>
            </button>

            <button
              type="button"
              aria-label="Reading settings"
              aria-expanded={showSettings}
              aria-pressed={showSettings}
              onPointerDown={markStudioTriggerPress}
              onPointerCancel={clearStudioTriggerPress}
              onClick={toggleStudio}
              className={`${headerButton} ${showSettings ? 'border-accent bg-raised text-accent' : ''}`}
            >
              <SlidersHorizontal size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>Aa</span>
            </button>

            <button
              type="button"
              aria-label="Account and cloud sync"
              onPointerEnter={() => void import('./components/modals/AuthModal')}
              onFocus={() => void import('./components/modals/AuthModal')}
              onClick={() => setShowAuth(true)}
              className={`${headerButton} whitespace-nowrap ${user ? 'border-accent/50' : ''}`}
            >
              {user ? (
                <>
                  <UserAvatar user={user} size="sm" />
                  <span className="hidden sm:inline">
                    {user.displayName?.split(' ')[0] || 'Account'}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${
                      syncStatus === 'offline' || syncStatus === 'error'
                        ? 'bg-muted'
                        : 'bg-accent'
                    }`}
                  />
                </>
              ) : (
                <>
                  <UserIcon size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span className="hidden sm:inline">Sign in</span>
                </>
              )}
            </button>
          </div>
        </header>
      )}

      <Suspense fallback={null}>
        {showSettings && (
          <SettingsPanel
            open={showSettings}
            settings={settings}
            todayMinutes={minutesToday(stats)}
            inBook={book !== null && view === 'read'}
            onChange={(next) => {
              if (next.focusMode && !settings.focusMode) setShowSettings(false)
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
              setPendingEmailLink(false)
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
            onRetrySync={() => setSyncNonce((n) => n + 1)}
            onClose={() => setShowAuth(false)}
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

        {showPalette && (
          <CommandPalette
            open={showPalette}
            items={commandItems}
            onClose={() => setShowPalette(false)}
          />
        )}
      </Suspense>

      {view === 'saved' && (
        <Suspense fallback={<LibrarySkeleton />}>
          <MyStuffView
            vocab={vocab}
            bookmarks={bookmarks}
            highlights={highlights}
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
        <Suspense fallback={<LibrarySkeleton />}>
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
        {!books && !loadFailed && <LibrarySkeleton />}

        {books && !book && passageActive && passageId && (
          <Suspense fallback={<LibrarySkeleton />}>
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
          <Suspense fallback={<LibrarySkeleton />}>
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
          <Suspense fallback={<LibrarySkeleton />}>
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

        {books && !book && !introActive && !onboardingActive && (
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
          <Suspense fallback={<LibrarySkeleton />}>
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
