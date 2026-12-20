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
import { useEffect, useMemo, useState } from 'react'
import type { BookMeta, Difficulty } from '../types'
import { loadProgress } from '../lib/storage'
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
} from '../lib/stats'
import type { VocabEntry } from '../lib/vocab'
import { useInstallPrompt } from '../lib/useInstallPrompt'
import {
  downloadBook,
  formatStorageError,
  isBookDownloaded,
  isOfflineCacheSupported,
  removeBookDownload,
} from '../lib/offlineBook'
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
  onUseFreeze: (dateKey: string) => void
  onOpenImport: () => void
  onDeleteCustomBook: (bookId: string) => void
  onOpenOnboarding?: () => void
  onOpenIntro?: () => void
  onOpenAbout: () => void
}

type Filter = 'all' | 'for-you' | 'short' | 'guided' | 'plays' | 'custom'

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

export default function Library({
  books,
  stats,
  freezes,
  completed,
  vocab,
  goalMinutes,
  preferredGenres = [],
  onOpen,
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
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [openPreviews, setOpenPreviews] = useState<Record<string, boolean>>({})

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

  const recent = books
    .map((b) => ({ book: b, progress: loadProgress(b.id) }))
    .filter(
      (x): x is { book: BookMeta; progress: NonNullable<ReturnType<typeof loadProgress>> } =>
        x.progress !== null,
    )
    .sort((a, b) => (b.progress.at ?? 0) - (a.progress.at ?? 0))[0]

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase()
    return books.filter((b) => {
      if (filter === 'for-you' && !(b.genre && preferredGenres.includes(b.genre))) return false
      if (filter === 'short' && !(b.wordCount && b.wordCount <= 30000)) return false
      if (filter === 'guided' && !(b.guidedChapters && b.guidedChapters > 0)) return false
      if (filter === 'plays' && b.format !== 'play') return false
      if (filter === 'custom' && !b.custom) return false
      if (q) {
        const hay = `${b.title} ${b.author} ${b.genre ?? ''} ${b.translator ?? ''} ${b.themes?.join(' ') ?? ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [books, filter, query, preferredGenres])

  const customCount = books.filter((b) => b.custom).length

  return (
    <main id="main-content" className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Compact top habit bar + Continue Reading so books sit above the fold */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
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
            className="h-1.5 w-24 overflow-hidden rounded-full bg-raised"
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
                · {bookProgressPct(recent.book.id, recent.book.chapters.length, completed)}% finished
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-3.5 py-2 text-xs font-medium text-bg transition-opacity group-hover:opacity-90">
              Resume
              <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
            </span>
          </button>
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-editorial text-3xl font-medium tracking-tight sm:text-4xl">
            Your library
          </h2>
          <p className="mt-1 text-sm text-muted">
            Margin glossaries, plain-English notes, studio audio, and offline editions
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenImport}
          className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-raised"
        >
          <Plus size={15} strokeWidth={1.5} aria-hidden="true" />
          Import PDF / text
        </button>
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter library">
          {(
            [
              { id: 'all', label: `All (${books.length})` },
              ...(preferredGenres.length > 0
                ? [{ id: 'for-you' as const, label: 'For you' }]
                : []),
              { id: 'short', label: 'Short reads' },
              { id: 'guided', label: 'Guided editions' },
              { id: 'plays', label: 'Plays' },
              ...(customCount > 0
                ? [{ id: 'custom' as const, label: `My imports (${customCount})` }]
                : []),
            ] as const
          ).map((f) => {
            const active = filter === f.id
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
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

        <div className="relative w-full sm:w-56">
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
            placeholder="Filter title or author"
            aria-label="Filter books by title or author"
            className="w-full rounded-lg border border-line bg-card py-1.5 pl-8 pr-3 text-xs text-ink"
          />
        </div>
      </div>

      {filteredBooks.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card p-8 text-center text-sm text-muted">
          No books match that filter.
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {filteredBooks.map((b) => {
            const progress = loadProgress(b.id)
            const bookPct = bookProgressPct(b.id, b.chapters.length, completed)
            const hasStarted = progress !== null || bookPct > 0
            const state = offline[b.id] ?? { status: 'idle' }
            const estTime = formatReadingTime(b.wordCount)
            const diffText = difficultyLabel(b.difficulty, b.format)
            const provenance = b.translator ? `Translated by ${b.translator}` : b.editionNote
            const previewOpen = Boolean(openPreviews[b.id])

            return (
              <li
                key={b.id}
                className="flex h-full flex-col justify-between rounded-2xl border border-line bg-card p-5 transition-colors hover:border-accent/60"
              >
                <button type="button" onClick={() => onOpen(b.id)} className="group w-full text-left">
                  <div className="flex gap-4">
                    <div className="transition-transform duration-200 group-hover:-translate-y-0.5">
                      <BookCover
                        bookId={b.id}
                        title={b.title}
                        author={b.author}
                        cover={b.cover}
                        edition={b.edition}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-editorial text-xl font-medium leading-snug">{b.title}</h3>
                        {hasStarted && (
                          <span className="shrink-0 text-xs tabular-nums text-muted">{bookPct}%</span>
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
                          <span className="rounded-md bg-bg px-2 py-0.5 text-ink">{b.genre}</span>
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

                  <p className="mt-3 text-sm leading-relaxed text-muted">{b.blurb}</p>

                  {readingAidSummary(b) && (
                    <p className="mt-2.5 flex items-center gap-1.5 text-[11px] font-medium text-accent">
                      <BookOpenText size={12} strokeWidth={1.6} aria-hidden="true" />
                      {readingAidSummary(b)}
                    </p>
                  )}

                  {hasStarted && (
                    <div
                      className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised"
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

                  <p className="mt-3 flex items-center gap-1 text-sm font-medium text-accent">
                    {progress
                      ? `Continue · ${b.chapters[progress.chapter]?.title ?? `Chapter ${progress.chapter + 1}`}`
                      : 'Start reading'}
                    <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
                  </p>
                </button>

                <div className="mt-3 space-y-2.5 border-t border-line pt-3 text-xs">
                  {previewOpen && b.openingLine && (
                    <blockquote className="rounded-xl bg-bg px-3 py-2 font-editorial text-xs italic leading-relaxed text-ink">
                      “{b.openingLine}”
                    </blockquote>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      {b.openingLine && (
                        <button
                          type="button"
                          aria-expanded={previewOpen}
                          onClick={() =>
                            setOpenPreviews((prev) => ({ ...prev, [b.id]: !prev[b.id] }))
                          }
                          className="inline-flex items-center gap-1 text-muted transition-colors hover:text-ink"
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
                        aria-label="Remove imported book"
                        onClick={() => onDeleteCustomBook(b.id)}
                        className="inline-flex items-center gap-1 text-muted hover:text-ink"
                      >
                        <Trash2 size={13} strokeWidth={1.5} aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    ) : (
                      canCache && (
                        <div className="flex items-center gap-2">
                          {state.status === 'idle' && (
                            <button
                              type="button"
                              aria-label={`Save ${b.title} offline`}
                              onClick={() => void handleDownload(b)}
                              className="inline-flex items-center gap-1 text-muted transition-colors hover:text-ink"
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
                                onClick={() => void handleRemove(b)}
                                className="text-muted hover:text-ink"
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

      {/* Weekly reading insights below the catalog */}
      <section
        className="mt-10 rounded-2xl border border-line bg-card p-5"
        aria-label="Weekly summary"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold">Reading activity</h2>
          <p className="text-xs text-muted tabular-nums">{allTimeMins} min all-time</p>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-bg px-3 py-2.5">
            <p className="text-xl font-medium tabular-nums">{weekMins}</p>
            <p className="text-xs text-muted">Minutes this week</p>
          </div>
          <div className="rounded-xl bg-bg px-3 py-2.5">
            <p className="text-xl font-medium tabular-nums">{weekWords}</p>
            <p className="text-xs text-muted">Words learned</p>
          </div>
          <div className="rounded-xl bg-bg px-3 py-2.5">
            <p className="text-xl font-medium tabular-nums">{weekChaps}</p>
            <p className="text-xs text-muted">Chapters finished</p>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-muted">
            <span>Last 14 days</span>
            <span>Daily goal: {goalMinutes}m</span>
          </div>
          <div
            className="flex h-12 items-end gap-1"
            role="img"
            aria-label="14-day reading activity chart"
          >
            {activity.map((day, idx) => {
              const h =
                day.minutes > 0 ? Math.max(18, Math.round((day.minutes / maxBarMins) * 100)) : 8
              const barColor = day.metGoal
                ? 'bg-accent'
                : day.minutes > 0
                  ? 'bg-ink/35'
                  : 'bg-raised'
              return (
                <div
                  key={day.key}
                  className="flex flex-1 flex-col items-center gap-1"
                  title={`${day.key}: ${day.minutes} min`}
                >
                  <div className="flex h-8 w-full items-end">
                    <div className={`w-full rounded-sm ${barColor}`} style={{ height: `${h}%` }} />
                  </div>
                  <span className="min-h-[14px] text-[10px] leading-[14px] text-muted tabular-nums">
                    {idx === 0 || idx === 6 || idx === 13 ? day.label.slice(0, 1) : '\u00A0'}
                  </span>
                </div>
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
              className="font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
            >
              Overview
            </button>
          )}
          {onOpenOnboarding && (
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
            >
              Personalize desk
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAbout}
            className="font-medium text-ink underline-offset-2 hover:underline"
          >
            About &amp; licenses
          </button>
        </div>
      </footer>
    </main>
  )
}
