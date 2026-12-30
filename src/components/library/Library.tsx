import {
  ArrowRight,
  BookOpenText,
  Check,
  ChevronDown,
  Download,
  Flame,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import type { BookMeta, Difficulty } from '../../types'
import { loadProgress } from '../../lib/sync/storage'
import { getDailyPassage } from '../../lib/books/dailyPassage'
import {
  bookProgressPct,
  chaptersThisWeek,
  dailyActivitySeries,
  freezableYesterdayKey,
  minutesThisWeek,
  minutesToday,
  streak,
  totalMinutesRead,
  wordsThisWeek,
  type CompletedChapter,
  type DayLog,
} from '../../lib/sync/stats'
import type { VocabEntry } from '../../lib/reader/vocab'
import { useInstallPrompt } from '../../lib/sync/useInstallPrompt'
import {
  downloadBook,
  formatStorageError,
  isBookDownloaded,
  isOfflineCacheSupported,
  removeBookDownload,
} from '../../lib/books/offlineBook'
import { searchKey } from '../../lib/books/searchKey'
import ModalDialog from '../shared/ModalDialog'
import BookCover from './BookCover'

interface Props {
  books: BookMeta[]
  stats: DayLog
  freezes: string[]
  completed: CompletedChapter[]
  vocab: VocabEntry[]
  goalMinutes: number
  preferredGenres?: string[]
  onOpen: (bookId: string) => void
  onOpenChapter?: (bookId: string, chapterIndex: number) => void
  onUseFreeze: (dateKey: string) => void
  onOpenImport: () => void
  onDeleteCustomBook: (bookId: string) => void
  onOpenOnboarding?: () => void
  onOpenIntro?: () => void
  onOpenAbout: () => void
}

type Filter = 'all' | 'for-you' | 'short' | 'guided' | 'plays' | 'custom'

interface ReadingPath {
  id: string
  title: string
  subtitle: string
  bookIds: string[]
}

const READING_PATHS: ReadingPath[] = [
  {
    id: 'first-classic',
    title: 'Your first classic',
    subtitle: 'Welcoming places to start if you are new to classics.',
    bookIds: [
      'white-nights',
      'the-great-gatsby',
      'alice-in-wonderland',
      'sherlock-holmes',
    ],
  },
  {
    id: 'weekend',
    title: 'Finish in a weekend',
    subtitle: 'Compact novellas and plays you can finish across two or three evenings.',
    bookIds: [
      'white-nights',
      'the-metamorphosis',
      'alice-in-wonderland',
      'romeo-and-juliet',
      'the-awakening',
    ],
  },
  {
    id: 'russian',
    title: 'Russian nights',
    subtitle: 'Dostoevsky from Petersburg cellars to philosophical reckoning.',
    bookIds: [
      'white-nights',
      'notes-from-underground',
      'crime-and-punishment',
      'the-brothers-karamazov',
    ],
  },
  {
    id: 'gothic',
    title: 'Gothic & mystery',
    subtitle: 'Wind-torn moors, haunted castles, and Victorian unease.',
    bookIds: [
      'wuthering-heights',
      'frankenstein',
      'dracula',
      'hamlet',
      'macbeth',
      'dorian-gray',
      'sherlock-holmes',
    ],
  },
  {
    id: 'society',
    title: 'Society & longing',
    subtitle: 'Manners, ambition, and quiet rebellion across parlors and manor halls.',
    bookIds: [
      'pride-and-prejudice',
      'great-expectations',
      'jane-eyre',
      'the-great-gatsby',
      'the-awakening',
    ],
  },
  {
    id: 'myth-stage',
    title: 'Myth & tragedy',
    subtitle: 'Ancient sea voyages and Shakespearean courts haunted by fate and vengeance.',
    bookIds: ['the-odyssey', 'hamlet', 'macbeth', 'romeo-and-juliet'],
  },
  {
    id: 'human-mind',
    title: 'Inside the human mind',
    subtitle: 'Guilt, alienation, and awakening, told from the inside.',
    bookIds: [
      'notes-from-underground',
      'crime-and-punishment',
      'the-metamorphosis',
      'the-awakening',
    ],
  },
]

type OfflineState =
  | { status: 'idle' }
  | { status: 'downloading'; done: number; total: number }
  | { status: 'downloaded' }
  | { status: 'error'; message: string }

function formatReadingTime(wordCount?: number): string | null {
  if (!wordCount) return null
  const mins = Math.max(1, Math.round(wordCount / 200))
  if (mins < 60) return `~${mins} min`
  const hrs = Math.floor(mins / 60)
  const rem = mins % 60
  return rem >= 10 ? `~${hrs}h ${rem}m` : `~${hrs}h`
}

function difficultyLabel(difficulty?: Difficulty, format?: BookMeta['format']): string | null {
  if (!difficulty) return null
  if (format === 'play' && difficulty === 'hard') return 'Classic verse'
  if (difficulty === 'easy') return 'Accessible prose'
  if (difficulty === 'medium') return 'Moderate prose'
  return 'Rich prose'
}

function readingAidSummary(book: BookMeta): string | null {
  const guided = book.guidedChapters ?? 0
  if (guided > 0 && guided >= book.chapters.length) {
    return `Complete guide (all ${book.chapters.length} chapters)`
  }
  if (guided > 1) {
    return `Ch. 1–${guided} guided with plain English`
  }
  if (guided === 1) {
    return 'Ch. 1 guided with plain English'
  }
  return null
}

/** Shelf state kept while a book is open, so coming back lands where the reader left off. */
const shelfMemory: { filter: Filter; pathId: string | null; query: string; scrollY: number } = {
  filter: 'all',
  pathId: null,
  query: '',
  scrollY: 0,
}

const CHIP_ROW =
  'cr-no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0'

export default function Library({
  books,
  stats,
  freezes,
  completed,
  vocab,
  goalMinutes,
  preferredGenres = [],
  onOpen: openBook,
  onOpenChapter: openChapter,
  onUseFreeze,
  onOpenImport,
  onDeleteCustomBook,
  onOpenOnboarding,
  onOpenIntro,
  onOpenAbout,
}: Props) {
  const install = useInstallPrompt()
  const canCache = isOfflineCacheSupported()
  const [offline, setOffline] = useState<Record<string, OfflineState>>({})
  const [chosenFilter, setFilter] = useState<Filter>(shelfMemory.filter)
  const [activePathId, setActivePathId] = useState<string | null>(shelfMemory.pathId)
  const [query, setQuery] = useState(shelfMemory.query)
  const [pendingRemoval, setPendingRemoval] = useState<BookMeta | null>(null)
  const [openPreviews, setOpenPreviews] = useState<Record<string, boolean>>({})
  const [hoveredDayKey, setHoveredDayKey] = useState<string | null>(null)

  useLayoutEffect(() => {
    if (shelfMemory.scrollY > 0) window.scrollTo(0, shelfMemory.scrollY)
    shelfMemory.scrollY = 0
  }, [])

  useEffect(() => {
    Object.assign(shelfMemory, { filter: chosenFilter, pathId: activePathId, query })
  }, [chosenFilter, activePathId, query])

  const onOpen = (bookId: string) => {
    shelfMemory.scrollY = window.scrollY
    openBook(bookId)
  }
  const onOpenChapter = (bookId: string, chapterIndex: number) => {
    shelfMemory.scrollY = window.scrollY
    if (openChapter) openChapter(bookId, chapterIndex)
    else openBook(bookId)
  }

  useEffect(() => {
    if (!canCache) return
    let cancelled = false
    const builtIn = books.filter((b) => !b.custom)
    void Promise.all(builtIn.map(async (b) => [b.id, await isBookDownloaded(b)] as const)).then(
      (results) => {
        if (cancelled) return
        setOffline((prev) => {
          const next = { ...prev }
          for (const [id, ok] of results) {
            if (!next[id] && ok) next[id] = { status: 'downloaded' }
          }
          return next
        })
      },
    )
    return () => {
      cancelled = true
    }
  }, [books, canCache])

  const handleDownload = async (book: BookMeta) => {
    setOffline((prev) => ({
      ...prev,
      [book.id]: { status: 'downloading', done: 0, total: book.chapters.length },
    }))
    try {
      await downloadBook(book, (done, total) => {
        setOffline((prev) => ({
          ...prev,
          [book.id]: { status: 'downloading', done, total },
        }))
      })
      setOffline((prev) => ({ ...prev, [book.id]: { status: 'downloaded' } }))
    } catch (err) {
      setOffline((prev) => ({
        ...prev,
        [book.id]: { status: 'error', message: formatStorageError(err) },
      }))
    }
  }

  const handleRemove = async (book: BookMeta) => {
    try {
      await removeBookDownload(book)
      setOffline((prev) => ({ ...prev, [book.id]: { status: 'idle' } }))
    } catch (err) {
      setOffline((prev) => ({
        ...prev,
        [book.id]: { status: 'error', message: formatStorageError(err) },
      }))
    }
  }

  const today = minutesToday(stats)
  const days = streak(stats, goalMinutes, freezes)
  const goalPct = Math.min(100, Math.round((today / goalMinutes) * 100))
  const freezeKey = freezableYesterdayKey(stats, goalMinutes, freezes)
  const weekMins = minutesThisWeek(stats)
  const weekChaps = chaptersThisWeek(completed)
  const weekWords = wordsThisWeek(vocab)
  const allTimeMins = totalMinutesRead(stats)
  const activity = useMemo(() => dailyActivitySeries(stats, goalMinutes, 14), [stats, goalMinutes])
  const maxBarMins = Math.max(goalMinutes, ...activity.map((d) => d.minutes), 1)

  const activeDays14 = activity.filter((d) => d.minutes > 0).length
  const goalLineBottomPct = Math.min(100, Math.max(12, Math.round((goalMinutes / maxBarMins) * 100)))
  const inspectedDay = hoveredDayKey ? activity.find((d) => d.key === hoveredDayKey) ?? null : null

  const recent = books
    .map((b) => ({ book: b, progress: loadProgress(b.id) }))
    .filter(
      (x): x is { book: BookMeta; progress: NonNullable<ReturnType<typeof loadProgress>> } =>
        x.progress !== null &&
        bookProgressPct(x.book.id, x.book.chapters.length, completed) < 100,
    )
    .sort((a, b) => (b.progress.at ?? 0) - (a.progress.at ?? 0))[0]

  const recentPct = recent
    ? bookProgressPct(recent.book.id, recent.book.chapters.length, completed)
    : 0

  const customCount = books.filter((b) => b.custom).length
  const filterOptions: { id: Filter; label: string }[] = [
    { id: 'all', label: `All (${books.length})` },
    ...(preferredGenres.length > 0 ? [{ id: 'for-you' as const, label: 'For you' }] : []),
    { id: 'short', label: 'Short reads' },
    { id: 'guided', label: 'Guided editions' },
    { id: 'plays', label: 'Plays' },
    ...(customCount > 0 ? [{ id: 'custom' as const, label: `My imports (${customCount})` }] : []),
  ]
  // A remembered filter can lose its chip (e.g. the last import was removed)
  const filter = filterOptions.some((f) => f.id === chosenFilter) ? chosenFilter : 'all'

  const activePath = useMemo(
    () => READING_PATHS.find((p) => p.id === activePathId) ?? null,
    [activePathId],
  )
  const dailyPassage = useMemo(() => getDailyPassage(books), [books])

  const filteredBooks = useMemo(() => {
    const q = searchKey(query)
    return books.filter((b) => {
      if (filter === 'for-you' && !(b.genre && preferredGenres.includes(b.genre))) return false
      if (filter === 'short' && !(b.wordCount && b.wordCount <= 30000)) return false
      if (filter === 'guided' && !(b.guidedChapters && b.guidedChapters > 0)) return false
      if (filter === 'plays' && b.format !== 'play') return false
      if (filter === 'custom' && !b.custom) return false
      if (activePath && !activePath.bookIds.includes(b.id)) return false
      if (q) {
        const hay = searchKey(
          `${b.title} ${b.author} ${b.genre ?? ''} ${b.translator ?? ''} ${b.themes?.join(' ') ?? ''}`,
        )
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [books, filter, activePath, query, preferredGenres])

  const isNarrowed = filter !== 'all' || activePath !== null || query.trim() !== ''
  const resetShelf = () => {
    setFilter('all')
    setActivePathId(null)
    setQuery('')
  }

  return (
    <main id="main-content" className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Compact top habit bar + Continue Reading so books sit above the fold */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-2.5 text-xs max-sm:mb-5 max-sm:gap-x-2 max-sm:px-3.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 max-sm:gap-x-3">
          <span className="font-medium text-ink tabular-nums">
            {today} of {goalMinutes} min today
          </span>
          <span className="inline-flex items-center gap-1 text-muted">
            <Flame
              size={13}
              strokeWidth={1.5}
              className={days > 0 ? 'text-accent' : 'text-muted'}
              aria-hidden="true"
            />
            {days > 0 ? `${days}-day streak` : 'Read at your pace'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {freezeKey && (
            <button
              type="button"
              onClick={() => onUseFreeze(freezeKey)}
              className="rounded-lg border border-line bg-bg px-2.5 py-1 font-medium text-ink hover:bg-raised"
            >
              Use weekly freeze
            </button>
          )}
          <div
            className="h-1.5 w-14 overflow-hidden sm:w-24 rounded-full bg-ink/15"
            role="progressbar"
            aria-valuenow={goalPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Daily goal progress"
          >
            <div
              className="h-full w-full origin-left bg-accent transition-transform duration-300"
              style={{ transform: `scaleX(${goalPct / 100})` }}
            />
          </div>
        </div>
      </div>

      {recent && (
        <section aria-label="Continue reading" className="mb-7">
          <button
            type="button"
            onClick={() => onOpen(recent.book.id)}
            className="group flex w-full items-center gap-4 rounded-2xl border border-accent/25 bg-card p-4 text-left shadow-sm transition-colors hover:border-accent sm:p-5"
          >
            <div className="transition-transform duration-200 group-hover:-translate-y-0.5">
              <BookCover
                bookId={recent.book.id}
                title={recent.book.title}
                author={recent.book.author}
                year={recent.book.year}
                cover={recent.book.cover}
                size="sm"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-accent">Continue reading</p>
              <p className="font-editorial mt-0.5 truncate text-xl font-medium text-ink sm:text-2xl">
                {recent.book.title}
              </p>
              <p className="truncate text-sm text-muted">
                {recent.book.chapters[recent.progress.chapter]?.title ??
                  `Chapter ${recent.progress.chapter + 1}`}{' '}
                · {recentPct > 0 ? `${recentPct}% finished` : 'Just started'}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-3.5 py-2 text-xs font-medium text-bg transition-opacity group-hover:opacity-90">
              <span className="hidden sm:inline">Resume</span>
              <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
            </span>
          </button>
        </section>
      )}

      <div className="mb-4 flex items-center justify-between gap-4 max-sm:mb-3 sm:flex-wrap sm:items-end">
        <div>
          <h2 className="font-editorial text-3xl font-medium tracking-tight sm:text-4xl">
            Your library
          </h2>
          <p className="mt-1 hidden text-sm text-muted sm:block">
            Margin glossaries, plain-English notes, studio audio, and offline editions
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenImport}
          aria-label="Import EPUB / PDF / text"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-raised pointer-coarse:min-h-10"
        >
          <Plus size={15} strokeWidth={1.5} aria-hidden="true" />
          <span>
            Import<span className="hidden sm:inline"> EPUB / PDF / text</span>
          </span>
        </button>
      </div>

      <div className="mb-2 flex flex-col gap-3 max-sm:mb-1 max-sm:gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className={CHIP_ROW} role="group" aria-label="Filter library">
          {filterOptions.map((f) => {
            const active = filter === f.id
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.id)}
                className={`shrink-0 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors pointer-coarse:min-h-10 ${
                  active
                    ? 'border-accent bg-accent text-bg'
                    : 'border-line bg-card text-muted hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            )
          })}
        </div>

        <div className="relative w-full max-sm:order-first sm:w-64">
          <Search
            size={14}
            strokeWidth={1.5}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Title, author, or genre"
            aria-label="Search books by title, author, or genre"
            className="w-full rounded-lg border border-line bg-card py-1.5 pl-8 pr-3 text-xs text-ink pointer-coarse:min-h-11 pointer-coarse:text-base"
          />
        </div>
      </div>

      <section aria-label="Curated reading paths" className="mb-6 max-sm:mb-4">
        <div className={CHIP_ROW}>
          <span className="mr-1 shrink-0 text-xs font-medium text-muted">Reading paths:</span>
          {READING_PATHS.map((path) => {
            const active = activePathId === path.id
            return (
              <button
                key={path.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActivePathId((cur) => (cur === path.id ? null : path.id))}
                className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors pointer-coarse:min-h-10 ${
                  active
                    ? 'border-accent bg-accent text-bg'
                    : 'border-line bg-card text-muted hover:border-accent/50 hover:text-ink'
                }`}
              >
                {path.title}
              </button>
            )
          })}
        </div>
        <div role="status">
          {isNarrowed && filteredBooks.length > 0 && (
            <p className="mt-2 text-xs text-muted">
              {activePath && `${activePath.subtitle} `}
              <span className="tabular-nums">
                Showing {filteredBooks.length} of {books.length}.
              </span>{' '}
              <button
                type="button"
                onClick={resetShelf}
                className="ml-1 font-medium text-accent hover:underline"
              >
                Show full shelf
              </button>
            </p>
          )}
        </div>
      </section>

      {filteredBooks.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card p-8 text-center text-sm text-muted">
          <p>
            {query.trim()
              ? `Nothing on this shelf matches “${query.trim()}”.`
              : 'No books match these filters together.'}
          </p>
          <button
            type="button"
            onClick={resetShelf}
            className="mt-4 rounded-xl border border-line bg-bg px-4 py-2 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-raised"
          >
            Show full shelf
          </button>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
          {filteredBooks.map((b) => {
            const progress = loadProgress(b.id)
            const bookPct = bookProgressPct(b.id, b.chapters.length, completed)
            const hasStarted = progress !== null || bookPct > 0
            const state = offline[b.id] ?? { status: 'idle' }
            const estTime = formatReadingTime(b.wordCount)
            const diffText = difficultyLabel(b.difficulty, b.format)
            const provenance = b.translator ? `Translated by ${b.translator}` : b.editionNote
            const previewOpen = Boolean(openPreviews[b.id])
            const openLabel = bookPct >= 100 ? 'Revisit' : progress ? 'Continue' : 'Start reading'

            return (
              <li
                key={b.id}
                className="group relative isolate flex h-full flex-col justify-between rounded-2xl border border-line bg-card p-5 transition-colors hover:border-accent/60 max-sm:p-4"
              >
                <div className="flex w-full flex-1 flex-col">
                  <div className="flex w-full gap-4">
                    <BookCover
                      bookId={b.id}
                      title={b.title}
                      author={b.author}
                      year={b.year}
                      cover={b.cover}
                      edition={b.edition}
                      ribbon={hasStarted && bookPct < 100}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-editorial text-xl font-medium leading-snug">{b.title}</h3>
                        {bookPct >= 100 ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-1.5 py-0.5 text-[10px] font-medium text-accent">
                            <Check size={10} strokeWidth={2.2} aria-hidden="true" />
                            Finished
                          </span>
                        ) : (
                          bookPct > 0 && (
                            <span className="shrink-0 text-xs tabular-nums text-muted">{bookPct}%</span>
                          )
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {b.author} · {b.year}
                      </p>
                      {provenance && (
                        <p className="mt-0.5 truncate text-[11px] text-muted">{provenance}</p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                        {b.genre && (
                          <span className="rounded-md bg-raised px-2 py-0.5 text-ink">{b.genre}</span>
                        )}
                        {diffText && (
                          <span className="rounded-md border border-line px-2 py-0.5 text-ink">
                            {diffText}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-[11px] text-muted">
                        {estTime ? `${estTime} · ` : ''}
                        {b.chapters.length} {b.format === 'play' ? 'scenes' : 'chapters'}
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-muted max-sm:line-clamp-2">{b.blurb}</p>

                  {readingAidSummary(b) && (
                    <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
                      <BookOpenText size={12} strokeWidth={1.6} aria-hidden="true" />
                      {readingAidSummary(b)}
                    </p>
                  )}

                  {bookPct > 0 && bookPct < 100 && (
                    <div
                      className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-ink/15"
                      role="progressbar"
                      aria-valuenow={bookPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${b.title} progress`}
                    >
                      <div
                        className="h-full w-full origin-left bg-accent transition-transform duration-300"
                        style={{ transform: `scaleX(${bookPct / 100})` }}
                      />
                    </div>
                  )}

                  {progress && (
                    <p className="mt-2 truncate text-[11px] text-muted">
                      {bookPct >= 100 ? 'Last open at' : 'You’re at'}{' '}
                      {b.chapters[progress.chapter]?.title ?? `Chapter ${progress.chapter + 1}`}
                    </p>
                  )}
                </div>

                <div className="mt-3 space-y-2.5 border-t border-line pt-3 text-xs">
                  {previewOpen && b.openingLine && (
                    <blockquote className="rounded-xl bg-bg px-3 py-2 font-editorial text-xs italic leading-relaxed text-ink">
                      “{b.openingLine}”
                    </blockquote>
                  )}

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 sm:gap-x-4">
                    {/* Its ::after covers the card, so a click anywhere opens the book. No press transform:
                        that would shrink the ::after to the button mid-click and lose the click. */}
                    <button
                      type="button"
                      aria-label={`${openLabel} ${b.title}`}
                      onClick={() => onOpen(b.id)}
                      className="mr-auto inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 font-medium text-bg transition-colors after:absolute after:inset-0 after:z-10 after:rounded-2xl hover:bg-accent/90 active:transform-none! pointer-coarse:min-h-10"
                    >
                      {openLabel}
                      <ArrowRight
                        size={13}
                        strokeWidth={1.5}
                        className="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </button>

                    <div className="relative z-20 flex items-center">
                      {b.openingLine && (
                        <button
                          type="button"
                          aria-expanded={previewOpen}
                          onClick={() =>
                            setOpenPreviews((prev) => ({ ...prev, [b.id]: !prev[b.id] }))
                          }
                          className="inline-flex items-center gap-1 text-muted transition-colors hover:text-ink pointer-coarse:min-h-10"
                        >
                          <span>{previewOpen ? 'Hide opening' : 'First lines'}</span>
                          <ChevronDown
                            size={13}
                            strokeWidth={1.5}
                            className={`transition-transform ${previewOpen ? 'rotate-180' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </div>

                    {b.custom ? (
                      <button
                        type="button"
                        aria-label={`Remove imported book ${b.title}`}
                        onClick={() => setPendingRemoval(b)}
                        className="relative z-20 inline-flex items-center gap-1 text-muted hover:text-ink pointer-coarse:min-h-10"
                      >
                        <Trash2 size={13} strokeWidth={1.5} aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    ) : (
                      canCache && (
                        <div className="relative z-20 flex items-center gap-2">
                          {state.status === 'idle' && (
                            <button
                              type="button"
                              aria-label={`Save offline: ${b.title}`}
                              onClick={() => void handleDownload(b)}
                              className="inline-flex items-center gap-1 text-muted transition-colors hover:text-ink pointer-coarse:min-h-10"
                            >
                              <Download size={13} strokeWidth={1.5} aria-hidden="true" />
                              <span>Save offline</span>
                            </button>
                          )}
                          {state.status === 'downloading' && (
                            <span className="text-muted tabular-nums" aria-live="polite">
                              Saving… {state.done}/{state.total}
                            </span>
                          )}
                          {state.status === 'downloaded' && (
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1 font-medium text-accent">
                                <Check size={13} strokeWidth={1.5} aria-hidden="true" />
                                Offline
                              </span>
                              <button
                                type="button"
                                aria-label={`Remove offline copy of ${b.title}`}
                                onClick={() => void handleRemove(b)}
                                className="text-muted hover:text-ink pointer-coarse:min-h-10"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                          {state.status === 'error' && (
                            <button
                              type="button"
                              onClick={() => void handleDownload(b)}
                              className="text-accent underline hover:opacity-80"
                              title={state.message}
                            >
                              Retry offline
                            </button>
                          )}
                        </div>
                      )
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {dailyPassage && (
        <section
          aria-label="Passage of the day"
          className="mt-10 rounded-2xl border border-line bg-card p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-accent">
              Passage of the day
            </span>
            <span className="text-xs text-muted">
              {dailyPassage.book.title} · {dailyPassage.book.author}
            </span>
          </div>
          <blockquote className="font-editorial mt-2.5 text-lg italic leading-relaxed text-ink">
            “{dailyPassage.quote}”
          </blockquote>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-xs text-muted">
              {dailyPassage.book.chapters[dailyPassage.chapterIndex]?.title ?? 'Opening'}
            </span>
            <button
              type="button"
              onClick={() => onOpenChapter(dailyPassage.book.id, dailyPassage.chapterIndex)}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              Read excerpt
              <ArrowRight size={13} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Weekly reading insights below the catalog */}
      <section
        className="mt-10 rounded-2xl border border-line bg-card p-5 sm:p-6"
        aria-label="Weekly summary"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-accent">
              Reading ledger
            </p>
            <h2 className="font-editorial mt-0.5 text-xl font-medium tracking-tight text-ink">
              Reading activity
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-3 py-1 text-xs font-medium text-muted tabular-nums">
            <BookOpenText size={12} strokeWidth={1.6} className="text-accent" aria-hidden="true" />
            {allTimeMins} min all-time
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 divide-x divide-line rounded-xl border border-line bg-bg/75">
          <div className="px-3.5 py-3 sm:px-4 sm:py-3.5">
            <p className="font-editorial text-2xl font-medium leading-none tracking-tight tabular-nums text-ink sm:text-[1.75rem]">
              {weekMins}
            </p>
            <p className="mt-1.5 text-[11px] text-muted">Minutes this week</p>
          </div>
          <div className="px-3.5 py-3 sm:px-4 sm:py-3.5">
            <p className="font-editorial text-2xl font-medium leading-none tracking-tight tabular-nums text-ink sm:text-[1.75rem]">
              {weekWords}
            </p>
            <p className="mt-1.5 text-[11px] text-muted">Words learned</p>
          </div>
          <div className="px-3.5 py-3 sm:px-4 sm:py-3.5">
            <p className="font-editorial text-2xl font-medium leading-none tracking-tight tabular-nums text-ink sm:text-[1.75rem]">
              {weekChaps}
            </p>
            <p className="mt-1.5 text-[11px] text-muted">Chapters finished</p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-line/80 bg-bg/45 px-3.5 pb-3 pt-3.5 sm:px-4">
          <div className="mb-3 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-ink">
              {inspectedDay ? (
                <>
                  {inspectedDay.key === activity[activity.length - 1]?.key
                    ? 'Today'
                    : inspectedDay.label}{' '}
                  ({inspectedDay.key}) ·{' '}
                  <span className="text-accent tabular-nums">{inspectedDay.minutes} min</span>
                </>
              ) : (
                <span className="text-muted">
                  Last 14 days · {activeDays14} {activeDays14 === 1 ? 'day' : 'days'} read
                </span>
              )}
            </span>
            <span className="tabular-nums text-muted">Daily goal: {goalMinutes}m</span>
          </div>

          <div
            className="relative grid grid-cols-7 items-end gap-x-1.5 gap-y-3 pt-2 sm:grid-cols-14"
            role="group"
            aria-label="14-day reading activity"
            onMouseLeave={() => setHoveredDayKey(null)}
          >
            {/* Dashed line at the daily reading goal; on phones the days take two rows, so it is hidden */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-[22px] h-14 max-sm:hidden"
            >
              <div
                className="absolute inset-x-0 border-t border-dashed border-accent/35"
                style={{ bottom: `${goalLineBottomPct}%` }}
              />
            </div>

            {activity.map((day, idx) => {
              const isToday = idx === activity.length - 1
              const barPct =
                day.minutes > 0 ? Math.max(18, Math.round((day.minutes / maxBarMins) * 100)) : 0
              const isHovered = hoveredDayKey === day.key

              return (
                <button
                  key={day.key}
                  type="button"
                  onMouseEnter={() => setHoveredDayKey(day.key)}
                  onFocus={() => setHoveredDayKey(day.key)}
                  onBlur={() => setHoveredDayKey(null)}
                  title={`${day.label} (${day.key}): ${day.minutes} min`}
                  aria-label={`${isToday ? 'Today' : day.label} ${day.key}: ${day.minutes} minutes`}
                  className="group flex flex-col items-center gap-1.5 rounded-md py-0.5 focus:outline-none"
                >
                  <div className="flex h-14 w-full items-end justify-center">
                    {day.minutes > 0 ? (
                      <span
                        className={`w-2 rounded-full transition-opacity sm:w-2.5 ${
                          day.metGoal ? 'bg-accent' : 'bg-accent/65'
                        } ${isHovered ? 'opacity-100 ring-2 ring-accent/25' : 'opacity-90 group-hover:opacity-100'}`}
                        style={{ height: `${barPct}%` }}
                      />
                    ) : (
                      <span
                        className={`mb-0.5 h-1.5 w-1.5 rounded-full transition-colors ${
                          isHovered || isToday ? 'bg-ink/35' : 'bg-ink/15'
                        }`}
                      />
                    )}
                  </div>
                  <span
                    className={`text-[10px] leading-none tabular-nums ${
                      isToday
                        ? 'font-semibold text-accent'
                        : isHovered
                          ? 'font-medium text-ink'
                          : 'text-muted'
                    }`}
                  >
                    {day.label.slice(0, 1)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {(install.canInstall || install.showIosHint) && (
        <section className="mt-6 rounded-2xl border border-line bg-card p-5 text-sm">
          <h2 className="mb-1 font-semibold">Keep Marginalia on your home screen</h2>
          {install.canInstall ? (
            <button
              type="button"
              onClick={() => void install.install()}
              className="mt-2 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg"
            >
              Install app
            </button>
          ) : (
            <p className="text-xs text-muted">
              On iPhone or iPad, tap Share and then “Add to Home Screen”.
            </p>
          )}
        </section>
      )}

      <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5 text-xs text-muted">
        <p>
          Marginalia, public-domain books stored privately on this device.{' '}
          <a
            href="https://wordnet.princeton.edu/"
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-ink"
          >
            WordNet 3.1
          </a>
        </p>
        <div className="flex items-center gap-4">
          {onOpenIntro && (
            <button
              type="button"
              onClick={onOpenIntro}
              className="cr-tap font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
            >
              Showcase
            </button>
          )}
          {onOpenOnboarding && (
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="cr-tap font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
            >
              Personalize desk
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAbout}
            className="cr-tap font-medium text-ink underline-offset-2 hover:underline"
          >
            About &amp; licenses
          </button>
        </div>
      </footer>

      <ModalDialog
        open={pendingRemoval !== null}
        onClose={() => setPendingRemoval(null)}
        labelledBy="remove-book-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl shadow-xl"
      >
        <div className="p-5">
          <h2 id="remove-book-title" className="font-editorial text-xl font-medium text-ink">
            Remove “{pendingRemoval?.title}”?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            This deletes your imported copy. You would need the original file to add it again.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingRemoval(null)}
              className="rounded-xl border border-line bg-card px-4 py-2 text-xs font-medium text-ink transition-colors hover:bg-raised"
            >
              Keep book
            </button>
            <button
              type="button"
              onClick={() => {
                if (pendingRemoval) onDeleteCustomBook(pendingRemoval.id)
                setPendingRemoval(null)
              }}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg transition-opacity hover:opacity-90"
            >
              Remove book
            </button>
          </div>
        </div>
      </ModalDialog>
    </main>
  )
}
