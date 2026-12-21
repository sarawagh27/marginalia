import {
  ArrowRight,
  BookOpen,
  Bookmark,
  Check,
  Cloud,
  Headphones,
  Languages,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { BookMeta } from '../../types'
import type { FontFamily, Theme } from '../../lib/sync/storage'
import BookCover from '../library/BookCover'
import BrandMark from '../ui/BrandMark'
import IntroBookplate from './IntroBookplate'
import IntroStudioShowcase from './IntroStudioShowcase'
import PaperAmbientShader from './PaperAmbientShader'

interface Props {
  books: BookMeta[]
  theme: Theme
  onChangeTheme: (theme: Theme) => void
  onOpenLibrary: () => void
  onStartBook: (bookId: string) => void
  onOpenAbout: () => void
}

type SpecimenWordKey = 'capricious' | 'despondency' | 'forsaking'

const SPECIMEN_FONTS: { id: FontFamily; label: string; stack: string }[] = [
  { id: 'serif', label: 'Newsreader', stack: "var(--font-serif)" },
  { id: 'sans', label: 'Instrument', stack: "var(--font-sans)" },
  { id: 'dyslexia', label: 'Atkinson', stack: "'Atkinson Hyperlegible', system-ui, sans-serif" },
]

const ROOMS: {
  id: Theme
  label: string
  note: string
  bg: string
  card: string
  ink: string
  muted: string
  accent: string
  line: string
}[] = [
  {
    id: 'light',
    label: 'Paper',
    note: 'Warm daylight',
    bg: '#f8f5ef',
    card: '#fcfaf6',
    ink: '#1e1a15',
    muted: '#5d5448',
    accent: '#8a3b2a',
    line: 'rgba(30, 26, 21, 0.14)',
  },
  {
    id: 'sepia',
    label: 'Sepia',
    note: 'Aged folio',
    bg: '#f3ebd9',
    card: '#faf4e8',
    ink: '#2c2218',
    muted: '#65533e',
    accent: '#944424',
    line: 'rgba(44, 34, 24, 0.15)',
  },
  {
    id: 'dark',
    label: 'Dark',
    note: 'Evening lamp',
    bg: '#171614',
    card: '#211f1c',
    ink: '#ebe5da',
    muted: '#a69d90',
    accent: '#d99b6c',
    line: 'rgba(235, 229, 218, 0.16)',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    note: 'Midnight slate',
    bg: '#0c0e14',
    card: '#141822',
    ink: '#e7ebf3',
    muted: '#939eb2',
    accent: '#95b5d8',
    line: 'rgba(231, 235, 243, 0.16)',
  },
]

const SPECIMEN_WORDS: Record<
  SpecimenWordKey,
  { pos: string; phonetic: string; def: string; source: string }
> = {
  capricious: {
    pos: 'adjective',
    phonetic: '/kəˈprɪʃ.əs/',
    def: 'Given to sudden, unaccountable shifts of mood or impulse.',
    source: 'Passage glossary',
  },
  despondency: {
    pos: 'noun',
    phonetic: '/dɪˈspɒn.dən.si/',
    def: 'A state of low spirits caused by loss of hope or courage.',
    source: 'WordNet 3.1 offline',
  },
  forsaking: {
    pos: 'verb',
    phonetic: '/fɔːˈseɪk.ɪŋ/',
    def: 'Leaving someone behind or turning away from them completely.',
    source: 'WordNet 3.1 offline',
  },
}

const FEATURED_IDS = [
  'white-nights',
  'pride-and-prejudice',
  'frankenstein',
  'dorian-gray',
  'romeo-and-juliet',
]

const PILLARS = [
  {
    icon: Languages,
    title: 'Layered margin help',
    body: 'Tap any word for instant meanings from per-chapter literary glossaries, the bundled 42,120-word WordNet 3.1 lexicon, and optional online lookup.',
  },
  {
    icon: BookOpen,
    title: 'Plain-English notes & guides',
    body: 'Toggle modern paraphrases off, on tap, or side by side alongside spoiler-safe character lists and chapter recaps.',
  },
  {
    icon: Headphones,
    title: 'Studio neural narration',
    body: 'Listen with natural neural voices or device speech, adjustable pacing, and active paragraph tracking.',
  },
  {
    icon: Cloud,
    title: 'Local-first & private',
    body: 'Works completely offline, imports your own .epub, .pdf, and .txt editions, saves vocabulary for spaced review, and syncs only if you sign in.',
  },
]

const SHORTCUTS = [
  { keys: ['j', 'k'], label: 'Chapters' },
  { keys: ['t'], label: 'Guide' },
  { keys: ['m'], label: 'Plain English' },
  { keys: ['/'], label: 'Search' },
  { keys: ['Esc'], label: 'Exit focus' },
]

function Reveal({
  children,
  className = '',
  delayMs = 0,
}: {
  children: ReactNode
  className?: string
  delayMs?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return true
    if (typeof IntersectionObserver === 'undefined') return true
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  })

  useEffect(() => {
    if (visible) return
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -32px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [visible])

  return (
    <div
      ref={ref}
      data-visible={visible ? 'true' : 'false'}
      className={`cr-reveal ${className}`}
      style={{ '--reveal-delay': `${delayMs}ms` } as React.CSSProperties}
    >
      {children}
    </div>
  )
}

export default function IntroView({
  books,
  theme,
  onChangeTheme,
  onOpenLibrary,
  onStartBook,
  onOpenAbout,
}: Props) {
  const [activeWord, setActiveWord] = useState<SpecimenWordKey>('capricious')
  const [showPlain, setShowPlain] = useState(false)
  const [specimenFont, setSpecimenFont] = useState<FontFamily>('serif')
  const [savedWords, setSavedWords] = useState<Record<SpecimenWordKey, boolean>>({
    capricious: false,
    despondency: false,
    forsaking: false,
  })

  const featured = FEATURED_IDS.map((id, idx) => ({
    book: books.find((b) => b.id === id),
    edition: idx + 1,
  })).filter((item): item is { book: BookMeta; edition: number } => Boolean(item.book))

  const hasWhiteNights = books.some((b) => b.id === 'white-nights')
  const fallbackBookId = books[0]?.id
  const primaryBookId = hasWhiteNights ? 'white-nights' : fallbackBookId
  const activeEntry = SPECIMEN_WORDS[activeWord]
  const isWordSaved = savedWords[activeWord]
  const savedCount = Object.values(savedWords).filter(Boolean).length
  const activeFontStack = SPECIMEN_FONTS.find((f) => f.id === specimenFont)?.stack ?? 'var(--font-serif)'

  const toggleSpecimenSave = () => {
    setSavedWords((prev) => ({ ...prev, [activeWord]: !prev[activeWord] }))
  }

  return (
    <div className="min-h-dvh bg-bg text-ink transition-colors duration-200">
      <IntroBookplate />
      {/* Quiet editorial header + scroll-driven reading progress line */}
      <header className="sticky top-0 z-20 border-b border-line bg-bg/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <button
            type="button"
            onClick={onOpenLibrary}
            className="flex items-center gap-2.5 rounded-lg py-1 text-left transition-opacity hover:opacity-80"
          >
            <BrandMark className="h-7 w-7 shrink-0" />
            <span className="font-editorial text-lg font-medium tracking-tight text-ink">
              Marginalia
            </span>
          </button>

          <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
            <a
              href="#rooms"
              className="hidden rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-raised hover:text-ink md:inline-flex"
            >
              Rooms
            </a>
            <a
              href="#features"
              className="hidden rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-raised hover:text-ink md:inline-flex"
            >
              Studio
            </a>
            <a
              href="#shelf"
              className="hidden rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-raised hover:text-ink md:inline-flex"
            >
              Shelf
            </a>
            <button
              type="button"
              onClick={onOpenAbout}
              className="hidden whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-raised hover:text-ink sm:inline-flex"
            >
              Licenses
            </button>
            <button
              type="button"
              onClick={onOpenLibrary}
              className="ml-1 inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-3.5 py-1.5 text-xs font-medium text-bg transition-transform duration-150 hover:opacity-90 active:scale-[0.98]"
            >
              <span>Open library</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
            </button>
          </nav>
        </div>
        <div
          aria-hidden="true"
          className="cr-scroll-progress pointer-events-none h-[2px] w-full bg-accent/80"
        />
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-6xl px-5 pb-16 pt-10 sm:px-8 sm:pt-14 lg:pt-16"
      >
        {/* Hero: Asymmetric editorial statement + Interactive folio spread */}
        <section className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-12">
          <div>
            <h1
              className="cr-enter font-editorial text-[clamp(2.35rem,1.45rem+2.5vw,3.5rem)] font-medium leading-[1.06] tracking-[-0.025em] text-ink"
              style={{ '--enter-delay': '0ms' } as React.CSSProperties}
            >
              Classic literature, with quiet help in the margins
            </h1>
            <p
              className="cr-enter mt-5 max-w-[34rem] text-pretty text-base leading-relaxed text-muted sm:text-[17px]"
              style={{ '--enter-delay': '70ms' } as React.CSSProperties}
            >
              Public-domain editions with instant offline definitions, plain-English notes, and studio narration.
            </p>

            <div
              className="cr-enter mt-7 flex flex-wrap items-center gap-3"
              style={{ '--enter-delay': '130ms' } as React.CSSProperties}
            >
              <button
                type="button"
                onClick={onOpenLibrary}
                className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-bg transition-transform duration-150 hover:opacity-90 active:scale-[0.98]"
              >
                <span>Open the library</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
              </button>

              {primaryBookId && (
                <button
                  type="button"
                  onClick={() => onStartBook(primaryBookId)}
                  className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl border border-line bg-card px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-raised active:scale-[0.98]"
                >
                  <span>{hasWhiteNights ? 'Read White Nights' : 'Start reading'}</span>
                </button>
              )}
            </div>

            <dl
              className="cr-enter mt-9 grid max-w-md grid-cols-3 gap-3 border-t border-line pt-5 sm:gap-4"
              style={{ '--enter-delay': '190ms' } as React.CSSProperties}
            >
              <div>
                <dt className="text-xs text-muted">Curated shelf</dt>
                <dd className="font-editorial mt-0.5 whitespace-nowrap text-base font-medium tabular-nums text-ink sm:text-lg">
                  {books.length} classics
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Offline lexicon</dt>
                <dd className="font-editorial mt-0.5 whitespace-nowrap text-base font-medium tabular-nums text-ink sm:text-lg">
                  42,120 words
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Your editions</dt>
                <dd className="font-editorial mt-0.5 whitespace-nowrap text-base font-medium text-ink sm:text-lg">
                  EPUB, PDF &amp; text
                </dd>
              </div>
            </dl>
          </div>

          {/* Interactive double-column reading desk spread */}
          <div
            aria-label="Interactive reading spread preview"
            className="cr-enter folio-shadow overflow-hidden rounded-2xl border border-line bg-card"
            style={{ '--enter-delay': '110ms' } as React.CSSProperties}
          >
            {/* Spread top bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-raised/45 px-4 py-2.5 sm:px-5">
              <div className="flex min-w-0 items-baseline gap-2">
                <span className="font-editorial truncate text-sm font-medium text-ink">
                  White Nights
                </span>
                <span className="text-xs text-muted">First Night</span>
              </div>

              <div className="flex items-center gap-1.5">
                <div
                  role="group"
                  aria-label="Preview typeface"
                  className="hidden items-center rounded-lg border border-line bg-bg/75 p-0.5 sm:inline-flex"
                >
                  {SPECIMEN_FONTS.map((f) => {
                    const active = specimenFont === f.id
                    return (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSpecimenFont(f.id)}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          active ? 'bg-card text-ink shadow-xs' : 'text-muted hover:text-ink'
                        }`}
                      >
                        {f.label}
                      </button>
                    )
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowPlain((v) => !v)}
                  aria-pressed={showPlain}
                  className={`inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    showPlain
                      ? 'border-accent/45 bg-accent-soft text-accent'
                      : 'border-line bg-card text-muted hover:text-ink'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>{showPlain ? 'Plain English: On' : 'Plain English'}</span>
                </button>
              </div>
            </div>

            {/* Spread body: Prose column + Live Margin Rail */}
            <div className="grid sm:grid-cols-[minmax(0,1fr)_14.75rem]">
              <div className="p-5 sm:p-6">
                <p
                  className="text-[17px] leading-[1.72] text-ink transition-opacity duration-150"
                  style={{ fontFamily: activeFontStack }}
                >
                  <span
                    aria-hidden="true"
                    className="float-left mr-1 mt-1 font-editorial text-[2.65rem] font-medium leading-[0.82] text-accent"
                  >
                    I
                  </span>
                  <span className="sr-only">I</span>t was a wonderful night, such a night as is only
                  possible when we are young, dear reader. The sky was so starry, so bright that
                  looking at it one could not help asking oneself whether ill-humoured and{' '}
                  <button
                    type="button"
                    onClick={() => setActiveWord('capricious')}
                    aria-pressed={activeWord === 'capricious'}
                    className={`rounded px-0.5 underline decoration-dotted decoration-[1.5px] underline-offset-4 transition-colors ${
                      activeWord === 'capricious'
                        ? 'bg-accent-soft text-accent decoration-accent'
                        : 'decoration-accent/60 hover:bg-accent-soft hover:text-accent'
                    }`}
                  >
                    capricious
                  </button>{' '}
                  people could live under it without shedding their{' '}
                  <button
                    type="button"
                    onClick={() => setActiveWord('despondency')}
                    aria-pressed={activeWord === 'despondency'}
                    className={`rounded px-0.5 underline decoration-dotted decoration-[1.5px] underline-offset-4 transition-colors ${
                      activeWord === 'despondency'
                        ? 'bg-accent-soft text-accent decoration-accent'
                        : 'decoration-accent/60 hover:bg-accent-soft hover:text-accent'
                    }`}
                  >
                    despondency
                  </button>
                  . From early morning it seemed as though everyone were{' '}
                  <button
                    type="button"
                    onClick={() => setActiveWord('forsaking')}
                    aria-pressed={activeWord === 'forsaking'}
                    className={`rounded px-0.5 underline decoration-dotted decoration-[1.5px] underline-offset-4 transition-colors ${
                      activeWord === 'forsaking'
                        ? 'bg-accent-soft text-accent decoration-accent'
                        : 'decoration-accent/60 hover:bg-accent-soft hover:text-accent'
                    }`}
                  >
                    forsaking
                  </button>{' '}
                  me.
                </p>

                {showPlain && (
                  <div className="cr-panel-enter mt-4 rounded-r-xl border-l-2 border-accent/55 bg-bg px-3.5 py-2.5 text-xs leading-relaxed text-muted">
                    <span className="block font-medium text-ink">In plain English</span>
                    It was such a bright, hopeful night that it felt hard to imagine grumpy or
                    gloomy people staying miserable beneath that sky. All day I felt as if everyone
                    around me was drifting away.
                  </div>
                )}

                <p className="mt-4 text-xs text-muted">
                  Tap any underlined word to inspect its margin note.
                </p>
              </div>

              {/* Margin rail */}
              <aside
                aria-label="Margin note preview"
                className="flex flex-col justify-between gap-4 border-t border-line bg-bg/55 p-4 sm:border-l sm:border-t-0 sm:p-5"
              >
                <div key={activeWord} className="cr-panel-enter">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-editorial text-xl font-medium text-ink">{activeWord}</h2>
                    <span className="text-[11px] text-muted">{activeEntry.phonetic}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted">{activeEntry.pos}</p>

                  <p className="mt-3 text-xs leading-relaxed text-ink">{activeEntry.def}</p>
                </div>

                <div className="space-y-3 border-t border-line pt-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                    <span>{activeEntry.source}</span>
                    {savedCount > 0 && (
                      <span className="tabular-nums text-accent">{savedCount} saved</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={toggleSpecimenSave}
                    aria-pressed={isWordSaved}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-[transform,background-color,border-color,opacity] duration-150 active:scale-[0.98] ${
                      isWordSaved
                        ? 'border border-line bg-card text-ink hover:bg-raised'
                        : 'bg-accent text-bg hover:opacity-90'
                    }`}
                  >
                    {isWordSaved ? (
                      <>
                        <Check className="h-3.5 w-3.5" strokeWidth={1.7} aria-hidden="true" />
                        <span>Saved to review</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                        <span>Save word</span>
                      </>
                    )}
                  </button>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* Four calibrated reading rooms */}
        <Reveal>
          <section
            id="rooms"
            className="relative mt-16 overflow-hidden rounded-3xl border border-line/80 px-5 py-10 sm:mt-20 sm:px-8 sm:py-12"
            style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto none auto 360px' }}
          >
            <PaperAmbientShader theme={theme} />
            <div className="relative z-10 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-editorial text-2xl font-medium tracking-tight text-ink sm:text-3xl">
                  Four calibrated reading rooms
                </h2>
                <p className="mt-1.5 max-w-xl text-pretty text-sm text-muted">
                  Select a paper and lighting palette to preview it live across this page.
                </p>
              </div>
            </div>

            <div className="relative z-10 mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
              {ROOMS.map((room) => {
                const selected = theme === room.id
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => onChangeTheme(room.id)}
                    aria-pressed={selected}
                    className="group flex flex-col justify-between rounded-2xl border p-5 text-left transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.985]"
                    style={{
                      backgroundColor: room.bg,
                      color: room.ink,
                      borderColor: selected ? room.accent : room.line,
                      boxShadow: selected ? `0 0 0 1px ${room.accent}` : undefined,
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium" style={{ color: room.ink }}>
                          {room.label}
                        </p>
                        <p className="mt-0.5 text-xs" style={{ color: room.muted }}>
                          {room.note}
                        </p>
                      </div>
                      {selected ? (
                        <span
                          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                          style={{ backgroundColor: room.accent, color: room.bg }}
                          aria-hidden="true"
                        >
                          <Check className="h-3 w-3" strokeWidth={2.4} />
                        </span>
                      ) : (
                        <span
                          className="font-editorial text-sm font-medium"
                          style={{ color: room.muted }}
                          aria-hidden="true"
                        >
                          Aa
                        </span>
                      )}
                    </div>

                    <p
                      className="font-editorial mt-5 border-t pt-3.5 text-[14px] leading-[1.55]"
                      style={{ borderColor: room.line, color: room.ink }}
                    >
                      The sky was so{' '}
                      <span
                        className="underline decoration-dotted decoration-[1.5px] underline-offset-4"
                        style={{ textDecorationColor: room.accent }}
                      >
                        starry
                      </span>
                      , so bright…
                    </p>
                  </button>
                )
              })}
            </div>
          </section>
        </Reveal>

        {/* Interactive Studio Showcase + Hairline Capabilities */}
        <Reveal>
          <section id="features" className="mt-16 border-t border-line pt-12 sm:mt-20">
            <div className="max-w-xl">
              <h2 className="font-editorial text-2xl font-medium tracking-tight text-ink sm:text-3xl">
                Built for deep reading, not feeds
              </h2>
              <p className="mt-2 text-pretty text-sm leading-relaxed text-muted">
                Open any book straight to the page with no account wall, no banners, and no network
                required once cached.
              </p>
            </div>

            <IntroStudioShowcase />

            <div className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:gap-x-14">
              {PILLARS.map(({ icon: Icon, title, body }) => (
                <div key={title} className="border-t border-line pt-5">
                  <div className="flex items-center gap-2.5">
                    <Icon
                      className="h-4 w-4 shrink-0 text-accent"
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />
                    <h3 className="font-editorial text-lg font-medium text-ink">{title}</h3>
                  </div>
                  <p className="mt-2 text-pretty text-sm leading-relaxed text-muted">{body}</p>
                </div>
              ))}
            </div>

            <div className="mt-8 hidden flex-wrap items-center justify-between gap-4 border-t border-line pt-4 sm:flex">
              <span className="text-xs font-medium text-muted">Desktop keyboard shortcuts</span>
              <ul className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted">
                {SHORTCUTS.map((item) => (
                  <li key={item.label} className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="inline-flex min-w-5 items-center justify-center rounded border border-line bg-card px-1.5 py-0.5 font-sans text-[11px] font-medium text-ink"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                    <span>{item.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </Reveal>

        {/* Curated shelf strip */}
        {featured.length > 0 && (
          <Reveal>
            <section id="shelf" className="mt-16 border-t border-line pt-12 sm:mt-20">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-2xl font-medium tracking-tight text-ink sm:text-3xl">
                    From the shelf
                  </h2>
                  <p className="mt-1.5 text-sm text-muted">
                    Public-domain editions ready to open immediately, online or offline.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenLibrary}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
                >
                  <span>Explore all {books.length}</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>

              <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 md:grid-cols-5 md:gap-x-6">
                {featured.map(({ book, edition }) => {
                  const mins = book.wordCount ? Math.max(1, Math.round(book.wordCount / 200)) : null
                  const hrs = mins && mins >= 60 ? Math.floor(mins / 60) : 0
                  const rem = mins ? mins % 60 : 0
                  const timeLabel = mins
                    ? hrs > 0
                      ? rem >= 10
                        ? `~${hrs}h ${rem}m`
                        : `~${hrs}h`
                      : `~${mins} min`
                    : null

                  return (
                    <button
                      key={book.id}
                      type="button"
                      onClick={() => onStartBook(book.id)}
                      className="group flex flex-col items-center rounded-2xl p-2 text-center last:col-span-2 sm:last:col-span-1 active:scale-[0.985]"
                    >
                      <div className="flex w-full justify-center transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-2">
                        <BookCover
                          bookId={book.id}
                          title={book.title}
                          author={book.author}
                          cover={book.cover}
                          edition={edition}
                          size="lg"
                        />
                      </div>
                      <p className="font-editorial mt-4 line-clamp-2 min-h-[2.45rem] text-[15px] font-medium leading-snug text-ink transition-colors group-hover:text-accent">
                        {book.title}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted">{book.author}</p>
                      <p className="mt-1 text-[11px] tabular-nums text-muted">
                        {timeLabel ? `${timeLabel} · ` : ''}
                        {book.chapters.length} ch.
                      </p>
                    </button>
                  )
                })}
              </div>
            </section>
          </Reveal>
        )}

        {/* Calm closing invitation */}
        <Reveal>
          <section className="mt-20 rounded-2xl border border-line bg-card px-6 py-8 sm:mt-24 sm:px-10 sm:py-10">
            <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-editorial text-2xl font-medium tracking-tight text-ink sm:text-3xl">
                  Open a book in seconds
                </h2>
                <p className="mt-2 max-w-lg text-pretty text-sm leading-relaxed text-muted">
                  Start reading immediately with zero sign-up. Your progress, highlights, and saved
                  vocabulary stay private on this device unless you choose to sync.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenLibrary}
                  className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-bg transition-transform duration-150 hover:opacity-90 active:scale-[0.98]"
                >
                  <span>Open library</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                </button>
                {primaryBookId && (
                  <button
                    type="button"
                    onClick={() => onStartBook(primaryBookId)}
                    className="inline-flex min-h-11 items-center whitespace-nowrap rounded-xl border border-line bg-bg px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-raised active:scale-[0.98]"
                  >
                    {hasWhiteNights ? 'Read White Nights' : 'Start reading'}
                  </button>
                )}
              </div>
            </div>
          </section>
        </Reveal>

        {/* Quiet colophon footer */}
        <footer className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-xs text-muted">
          <p>
            Marginalia, public-domain editions sourced via Project Gutenberg with{' '}
            <a
              href="https://wordnet.princeton.edu/"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-ink"
            >
              WordNet 3.1
            </a>
            .
          </p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onOpenAbout}
              className="font-medium text-muted underline-offset-2 hover:text-ink hover:underline"
            >
              About &amp; licenses
            </button>
            <button
              type="button"
              onClick={onOpenLibrary}
              className="font-medium text-ink underline-offset-2 hover:underline"
            >
              Open library
            </button>
          </div>
        </footer>
      </main>
    </div>
  )
}
