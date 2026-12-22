import type { User } from 'firebase/auth'
import { ArrowLeft, ArrowRight, Check, Cloud, Sparkles, Square, Volume2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { BookMeta } from '../../types'
import {
  getEnglishVoices,
  isSpeechSupported,
  resolveSystemSpeechParams,
} from '../../lib/reader/speech'
import type { FontFamily, ModernMode, Settings, Theme } from '../../lib/sync/storage'
import BookCover from '../library/BookCover'
import BrandMark from '../shared/BrandMark'
import VoiceSelect from '../reader/VoiceSelect'

interface Props {
  books: BookMeta[]
  settings: Settings
  user: User | null
  onChangeSettings: (next: Settings) => void
  onOpenAuth: () => void
  onStartBook: (bookId: string) => void
  onFinish: () => void
}

const THEMES: { id: Theme; label: string; note: string; bg: string; ink: string; accent: string }[] = [
  { id: 'light', label: 'Paper', note: 'Warm daylight', bg: '#f8f5ef', ink: '#1e1a15', accent: '#8a3b2a' },
  { id: 'sepia', label: 'Sepia', note: 'Warm parchment', bg: '#f3ebd9', ink: '#2c2218', accent: '#944424' },
  { id: 'dark', label: 'Dark', note: 'Evening lamp', bg: '#171614', ink: '#ebe5da', accent: '#d99b6c' },
  { id: 'midnight', label: 'Midnight', note: 'Moonlit slate', bg: '#0c0e14', ink: '#e7ebf3', accent: '#95b5d8' },
]

const FONTS: { id: FontFamily; label: string; faceName: string; stack: string; note: string }[] = [
  {
    id: 'serif',
    label: 'Serif',
    faceName: 'Newsreader',
    stack: "'Newsreader', Georgia, serif",
    note: 'Classic print elegance',
  },
  {
    id: 'sans',
    label: 'Sans',
    faceName: 'Instrument',
    stack: "'Instrument Sans', system-ui, sans-serif",
    note: 'Clean modern clarity',
  },
  {
    id: 'dyslexia',
    label: 'Dyslexia',
    faceName: 'Atkinson',
    stack: "'Atkinson Hyperlegible', system-ui, sans-serif",
    note: 'High letter distinction',
  },
]

const SIZES = [16, 19, 22, 25]

const GOALS: { mins: number; words: string }[] = [
  { mins: 5, words: '~1,000 words daily' },
  { mins: 10, words: '~2,000 words daily' },
  { mins: 20, words: '~4,000 words daily' },
  { mins: 30, words: '~6,000 words daily' },
]

const MODERN_OPTIONS: { id: ModernMode; label: string; detail: string }[] = [
  { id: 'tap', label: 'On tap', detail: 'Compare plain English paragraph by paragraph' },
  { id: 'always', label: 'Side by side', detail: 'Keep plain English open beside original prose' },
  { id: 'off', label: 'Original only', detail: 'Read classic prose with dictionary taps' },
]

const GENRE_CARDS: { genre: string; subtitle: string }[] = [
  { genre: 'Romance & Satire', subtitle: 'Social wit, sharp dialogue, Regency manners' },
  { genre: 'Russian Classic', subtitle: 'Intimate confession, longing, St. Petersburg' },
  { genre: 'Psychological Thriller', subtitle: 'Guilt, conscience, moral suspense' },
  { genre: 'Philosophical Gothic', subtitle: 'Aestheticism, vanity, Victorian London' },
  { genre: 'Gothic Sci-Fi', subtitle: 'Ambition, creation, haunting solitude' },
  { genre: 'Detective Fiction', subtitle: 'Fast mysteries, deduction, Baker Street' },
  { genre: 'Fantasy', subtitle: 'Wordplay, riddles, surreal wonder' },
  { genre: 'American Classic', subtitle: 'Jazz Age longing, independence, classic prose' },
  { genre: 'Tragedy · Play', subtitle: 'Early Modern verse, dialogue, dramatic scenes' },
]

export default function OnboardingView({
  books,
  settings,
  user,
  onChangeSettings,
  onOpenAuth,
  onStartBook,
  onFinish,
}: Props) {
  const [step, setStep] = useState(0)
  const [sampling, setSampling] = useState(false)

  const pickedGenres = useMemo(() => settings.preferredGenres ?? [], [settings.preferredGenres])

  useEffect(() => {
    return () => {
      if (isSpeechSupported()) window.speechSynthesis.cancel()
    }
  }, [])

  const matchingBooks = useMemo(() => {
    if (pickedGenres.length === 0) return books.slice(0, 2)
    const matched = books.filter((b) => Boolean(b.genre && pickedGenres.includes(b.genre)))
    return (matched.length > 0 ? matched : books).slice(0, 2)
  }, [books, pickedGenres])

  const specimenBook = matchingBooks[0] ?? books[0]
  const activeFont = FONTS.find((f) => f.id === settings.fontFamily) ?? FONTS[0]
  const activeTheme = THEMES.find((t) => t.id === settings.theme) ?? THEMES[0]

  const toggleGenre = (genre: string) => {
    const exists = pickedGenres.includes(genre)
    const next = exists ? pickedGenres.filter((g) => g !== genre) : [...pickedGenres, genre]
    onChangeSettings({ ...settings, preferredGenres: next })
  }

  const toggleSampleVoice = () => {
    if (!isSpeechSupported()) return
    if (sampling) {
      window.speechSynthesis.cancel()
      setSampling(false)
      return
    }
    const sampleText =
      specimenBook?.openingLine ??
      'It was a wonderful night, such a night as is only possible when we are young, dear reader.'
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(sampleText)
    const params = resolveSystemSpeechParams(
      settings.readAloudVoice,
      settings.readAloudRate,
      getEnglishVoices(),
    )
    utter.rate = params.rate
    utter.pitch = params.pitch
    if (params.voice) utter.voice = params.voice
    utter.onend = () => setSampling(false)
    utter.onerror = () => setSampling(false)
    setSampling(true)
    window.speechSynthesis.speak(utter)
  }

  const STEP_LABELS = ['Mood', 'Paper', 'Voice', 'Ready']

  return (
    <div className="flex min-h-[100svh] flex-col bg-bg text-ink">
      <header className="border-b border-line bg-bg/95">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-7 w-7 shrink-0" />
            <span className="font-editorial text-lg font-medium">Marginalia</span>
          </div>

          <nav aria-label="Setup steps" className="hidden items-center gap-1.5 sm:flex">
            {STEP_LABELS.map((label, idx) => {
              const current = idx === step
              const done = idx < step
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStep(idx)}
                  aria-current={current ? 'step' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs transition-colors ${
                    current
                      ? 'bg-raised font-medium text-ink'
                      : done
                        ? 'text-accent hover:bg-raised/60'
                        : 'text-muted hover:bg-raised/60 hover:text-ink'
                  }`}
                >
                  <span className="tabular-nums opacity-70">{idx + 1}.</span>
                  <span>{label}</span>
                </button>
              )
            })}
          </nav>

          <button
            type="button"
            onClick={onFinish}
            className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            Skip to library
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-10">
        {step === 0 && (
          <section aria-labelledby="ob-step-1" className="space-y-6">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                <Sparkles size={13} strokeWidth={1.6} aria-hidden="true" />
                Welcome to your reading desk
              </p>
              <h1 id="ob-step-1" className="font-editorial mt-2 text-3xl font-medium sm:text-4xl">
                What do you feel like reading?
              </h1>
              <p className="mt-2 text-sm text-muted">
                Pick one or more moods to personalize your starting shelf.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {GENRE_CARDS.map((card) => {
                const selected = pickedGenres.includes(card.genre)
                const bookCount = books.filter((b) => b.genre === card.genre).length
                const sampleTitle = books.find((b) => b.genre === card.genre)?.title
                return (
                  <button
                    key={card.genre}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleGenre(card.genre)}
                    className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                      selected
                        ? 'border-accent bg-raised shadow-xs'
                        : 'border-line bg-card hover:border-accent/60 hover:bg-raised/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-editorial text-base font-medium text-ink">
                          {card.genre}
                        </span>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs ${
                            selected
                              ? 'border-accent bg-accent text-bg'
                              : 'border-line bg-bg text-transparent'
                          }`}
                          aria-hidden="true"
                        >
                          <Check size={12} strokeWidth={2.2} />
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">{card.subtitle}</p>
                    </div>
                    {sampleTitle && (
                      <p className="mt-3 border-t border-line pt-2 text-[11px] text-muted">
                        Includes {sampleTitle}
                        {bookCount > 1 ? ` + ${bookCount - 1} more` : ''}
                      </p>
                    )}
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {step === 1 && (
          <section aria-labelledby="ob-step-2" className="space-y-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-accent">Step 2 of 4 · Appearance</p>
              <h1 id="ob-step-2" className="font-editorial mt-1.5 text-3xl font-medium sm:text-4xl">
                Choose your paper and typeface
              </h1>
              <p className="mt-2 text-sm text-muted">
                The entire room shifts live as you pick. Fine-tune anytime under Aa.
              </p>
            </div>

            <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start">
              <div className="space-y-5">
                <div>
                  <span className="mb-2 block text-xs font-medium text-muted">Paper theme</span>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {THEMES.map((t) => {
                      const active = settings.theme === t.id
                      return (
                        <button
                          key={t.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeSettings({ ...settings, theme: t.id })}
                          className={`flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-colors ${
                            active
                              ? 'border-accent bg-raised ring-1 ring-accent/25'
                              : 'border-line bg-card hover:border-accent/50 hover:bg-raised/50'
                          }`}
                        >
                          <span
                            className="flex h-7 w-11 items-center justify-center rounded-md border border-line font-editorial text-xs font-medium"
                            style={{ background: t.bg, color: t.ink }}
                            aria-hidden="true"
                          >
                            Aa
                          </span>
                          <span>
                            <span className="block text-xs font-medium text-ink">{t.label}</span>
                            <span className="block text-[11px] text-muted">{t.note}</span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <span className="mb-2 block text-xs font-medium text-muted">Typeface</span>
                  <div className="grid grid-cols-3 gap-2.5">
                    {FONTS.map((f) => {
                      const active = settings.fontFamily === f.id
                      return (
                        <button
                          key={f.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeSettings({ ...settings, fontFamily: f.id })}
                          className={`rounded-xl border p-3 text-left transition-colors ${
                            active
                              ? 'border-accent bg-raised ring-1 ring-accent/25'
                              : 'border-line bg-card hover:border-accent/50 hover:bg-raised/50'
                          }`}
                        >
                          <span
                            className={`block text-xl font-medium leading-tight ${
                              active ? 'text-accent' : 'text-ink'
                            }`}
                            style={{ fontFamily: f.stack }}
                          >
                            Aa
                          </span>
                          <span className="mt-1.5 block text-xs font-medium text-ink">
                            {f.label}
                          </span>
                          <span className="block text-[11px] text-muted">{f.faceName}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-muted">Text size</span>
                    <span className="tabular-nums text-muted">{settings.fontSize}px</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 rounded-xl border border-line bg-card p-1">
                    {SIZES.map((sz) => {
                      const active = settings.fontSize === sz
                      return (
                        <button
                          key={sz}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeSettings({ ...settings, fontSize: sz })}
                          className={`rounded-lg py-2 text-xs font-medium tabular-nums transition-colors ${
                            active
                              ? 'bg-accent text-bg'
                              : 'text-muted hover:bg-raised hover:text-ink'
                          }`}
                        >
                          {sz}px
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-line bg-card p-6 shadow-sm sm:p-7">
                <div className="mb-4 flex items-center justify-between gap-2 border-b border-line pb-3 text-xs text-muted">
                  <span className="font-medium text-ink">
                    {specimenBook ? specimenBook.title : 'Pride and Prejudice'}
                  </span>
                  <span className="tabular-nums">
                    {activeTheme.label} · {activeFont.faceName} · {settings.fontSize}px
                  </span>
                </div>

                <p
                  className="leading-[1.7] text-ink"
                  style={{
                    fontFamily: activeFont.stack,
                    fontSize: `${settings.fontSize}px`,
                  }}
                >
                  {(() => {
                    const words = (
                      specimenBook?.openingLine ??
                      'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.'
                    ).split(' ')
                    const matchIdx = words.findIndex((w) =>
                      [
                        'vulnerable',
                        'acknowledged',
                        'despondency',
                        'capricious',
                        'possession',
                        'possible',
                      ].includes(
                        w.replace(/[^a-z]/gi, '').toLowerCase(),
                      ),
                    )
                    const sampleIdx = matchIdx >= 0 ? matchIdx : Math.min(5, words.length - 1)
                    return words.map((word, idx) => (
                      <span key={`${idx}-${word}`}>
                        {idx === sampleIdx ? (
                          <span className="rounded bg-accent/15 px-1 underline decoration-accent/60 decoration-dotted underline-offset-4">
                            {word}
                          </span>
                        ) : (
                          word
                        )}
                        {idx < words.length - 1 ? ' ' : ''}
                      </span>
                    ))
                  })()}
                </p>

                <div className="mt-5 border-l-2 border-accent/30 pl-3.5 text-xs">
                  <span className="font-medium text-accent">In the margin</span>
                  <p className="mt-0.5 leading-relaxed text-muted">
                    Tap any highlighted or unfamiliar word for instant offline definitions and
                    plain-English notes right beside the page.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {step === 2 && (
          <section aria-labelledby="ob-step-3" className="space-y-6">
            <div className="max-w-2xl">
              <h1 id="ob-step-3" className="font-editorial text-3xl font-medium sm:text-4xl">
                Set your daily pace and narrator
              </h1>
              <p className="mt-2 text-sm text-muted">
                Keep a quiet daily habit and pick the voice you like for Read Aloud.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-5 rounded-2xl border border-line bg-card p-6">
                <div>
                  <span className="mb-2 block text-xs font-medium text-muted">
                    Daily reading goal
                  </span>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {GOALS.map((g) => {
                      const active = settings.goalMinutes === g.mins
                      return (
                        <button
                          key={g.mins}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeSettings({ ...settings, goalMinutes: g.mins })}
                          className={`rounded-xl border p-3 text-left transition-colors ${
                            active
                              ? 'border-accent bg-raised'
                              : 'border-line bg-bg hover:border-accent/60'
                          }`}
                        >
                          <span className="font-editorial block text-xl font-medium tabular-nums text-ink">
                            {g.mins} min
                          </span>
                          <span className="mt-0.5 block text-[11px] text-muted">{g.words}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="border-t border-line pt-4">
                  <span className="mb-2 block text-xs font-medium text-muted">
                    Plain-English companion
                  </span>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {MODERN_OPTIONS.map((m) => {
                      const active = settings.modern === m.id
                      return (
                        <button
                          key={m.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangeSettings({ ...settings, modern: m.id })}
                          className={`rounded-xl border p-3 text-left transition-colors ${
                            active
                              ? 'border-accent bg-raised'
                              : 'border-line bg-bg hover:border-accent/60'
                          }`}
                        >
                          <span className="block text-xs font-medium text-ink">{m.label}</span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-muted">
                            {m.detail}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              <div className="flex flex-col justify-between space-y-5 rounded-2xl border border-line bg-card p-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-muted">
                    <Volume2 size={14} strokeWidth={1.6} className="text-accent" aria-hidden="true" />
                    <span>Read-aloud narrator voice</span>
                  </div>

                  <div>
                    <label htmlFor="ob-voice-select" className="mb-1.5 block text-xs text-muted">
                      Choose a narrator style, HD studio voice, or device voice
                    </label>
                    <VoiceSelect
                      id="ob-voice-select"
                      value={settings.readAloudVoice}
                      onChange={(readAloudVoice) =>
                        onChangeSettings({ ...settings, readAloudVoice })
                      }
                      className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-xs text-ink"
                    />
                  </div>

                  {isSpeechSupported() && (
                    <button
                      type="button"
                      onClick={toggleSampleVoice}
                      className="inline-flex items-center gap-2 rounded-xl border border-line bg-bg px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-raised"
                    >
                      {sampling ? (
                        <Square size={12} fill="currentColor" aria-hidden="true" />
                      ) : (
                        <Volume2 size={13} strokeWidth={1.6} aria-hidden="true" />
                      )}
                      {sampling ? 'Stop sample' : 'Hear sample line'}
                    </button>
                  )}
                </div>

                <p className="border-t border-line pt-4 text-xs leading-relaxed text-muted">
                  Instant narrator styles work offline immediately; HD studio voices download once
                  to your browser cache when selected during reading.
                </p>
              </div>
            </div>
          </section>
        )}

        {step === 3 && (
          <section aria-labelledby="ob-step-4" className="space-y-6">
            <div className="max-w-2xl">
              <h1 id="ob-step-4" className="font-editorial text-3xl font-medium sm:text-4xl">
                Your reading desk is ready
              </h1>
              <p className="mt-2 text-sm text-muted">
                {pickedGenres.length > 0
                  ? 'Here is where to begin based on your taste, or browse the full shelf.'
                  : 'Open a recommended classic right away, or browse the full shelf.'}
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
              <div className="grid gap-4 sm:grid-cols-2">
                {matchingBooks.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-col justify-between rounded-2xl border border-line bg-card p-5"
                  >
                    <div className="flex items-start gap-4">
                      <BookCover
                        bookId={b.id}
                        title={b.title}
                        author={b.author}
                        year={b.year}
                        cover={b.cover}
                        edition={b.edition}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-medium text-accent">{b.genre}</span>
                        <h2 className="font-editorial mt-0.5 text-lg font-medium leading-snug text-ink">
                          {b.title}
                        </h2>
                        <p className="text-xs text-muted">{b.author}</p>
                      </div>
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-muted">{b.blurb}</p>
                    <button
                      type="button"
                      onClick={() => onStartBook(b.id)}
                      aria-label={`Start ${b.title}`}
                      className="mt-4 inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-4 py-2.5 text-xs font-medium text-bg transition-opacity hover:opacity-90"
                    >
                      Start reading
                      <ArrowRight size={14} strokeWidth={1.6} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6">
                <div>
                  <h2 className="font-editorial text-lg font-medium text-ink">Your setup</h2>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between gap-2 border-b border-line pb-2">
                      <dt className="text-muted">Theme</dt>
                      <dd className="font-medium text-ink">{activeTheme.label}</dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-line pb-2">
                      <dt className="text-muted">Typeface</dt>
                      <dd className="font-medium text-ink">
                        {activeFont.faceName}, {settings.fontSize}px
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2 border-b border-line pb-2">
                      <dt className="text-muted">Daily goal</dt>
                      <dd className="font-medium tabular-nums text-ink">
                        {settings.goalMinutes} min
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Preferred shelf</dt>
                      <dd className="text-right font-medium text-ink">
                        {pickedGenres.length > 0 ? `${pickedGenres.length} selected` : 'All books'}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-6 space-y-2.5 border-t border-line pt-4">
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-line bg-bg px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-raised"
                  >
                    <Cloud size={14} strokeWidth={1.6} className="text-accent" aria-hidden="true" />
                    {user
                      ? `Synced as ${user.displayName || user.email || 'reader'}`
                      : 'Sign in to sync across devices'}
                  </button>
                  <button
                    type="button"
                    onClick={onFinish}
                    className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-raised px-4 py-2.5 text-xs font-medium text-ink transition-colors hover:bg-accent hover:text-bg"
                  >
                    Enter full library
                    <ArrowRight size={14} strokeWidth={1.6} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-line bg-bg/95">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-line bg-card px-4 py-2 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-raised"
            >
              <ArrowLeft size={14} strokeWidth={1.5} aria-hidden="true" />
              Back
            </button>
          ) : (
            <span className="text-xs text-muted">
              {pickedGenres.length > 0
                ? `${pickedGenres.length} ${pickedGenres.length === 1 ? 'genre' : 'genres'} selected`
                : 'Select any or continue'}
            </span>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(3, s + 1))}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-5 py-2.5 text-xs font-medium text-bg transition-opacity hover:opacity-90"
            >
              Continue
              <ArrowRight size={14} strokeWidth={1.6} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onFinish}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-accent px-5 py-2.5 text-xs font-medium text-bg transition-opacity hover:opacity-90"
            >
              Open library
              <ArrowRight size={14} strokeWidth={1.6} aria-hidden="true" />
            </button>
          )}
        </div>
      </footer>
    </div>
  )
}
