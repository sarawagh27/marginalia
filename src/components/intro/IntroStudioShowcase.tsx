import {
  BookOpenText,
  Check,
  ChevronDown,
  Headphones,
  Highlighter,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react'
import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { isSpeechSupported } from '../../lib/reader/speech'

type StudioTab = 'guide' | 'audio' | 'review'

const TABS: { id: StudioTab; label: string; icon: typeof BookOpenText }[] = [
  { id: 'guide', label: 'Chapter guide & highlights', icon: BookOpenText },
  { id: 'audio', label: 'Studio narration', icon: Headphones },
  { id: 'review', label: 'Spaced review', icon: Layers },
]

const HIGHLIGHT_SWATCHES: { id: 'yellow' | 'green' | 'blue' | 'pink'; label: string; cls: string; swatch: string }[] = [
  { id: 'yellow', label: 'Warm amber highlight', cls: 'hl-yellow', swatch: 'var(--hl-yellow)' },
  { id: 'green', label: 'Sage highlight', cls: 'hl-green', swatch: 'var(--hl-green)' },
  { id: 'blue', label: 'Slate highlight', cls: 'hl-blue', swatch: 'var(--hl-blue)' },
  { id: 'pink', label: 'Rose highlight', cls: 'hl-pink', swatch: 'var(--hl-pink)' },
]

const FLASHCARDS = [
  {
    word: 'capricious',
    pos: 'adjective',
    book: 'White Nights · First Night',
    sentence: '…whether ill-humoured and capricious people could live under such a sky.',
    meaning: 'Given to sudden, unaccountable shifts of mood or impulse.',
  },
  {
    word: 'acknowledged',
    pos: 'verb',
    book: 'Pride and Prejudice · Chapter I',
    sentence: 'It is a truth universally acknowledged, that a single man in possession of a good fortune…',
    meaning: 'Recognized or admitted to be true by general agreement.',
  },
  {
    word: 'obtrusive',
    pos: 'adjective',
    book: 'White Nights · First Night',
    sentence: '…the obtrusive gentleman had taken in the position and fallen back without a word.',
    meaning: 'Noticeable or intruding in an unwelcome, pushy way.',
  },
]

const AUDIO_SENTENCES = [
  'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
  'However little known the feelings or views of such a man may be on his first entering a neighbourhood…',
  '“My dear Mr. Bennet,” said his lady to him one day, “have you heard that Netherfield Park is let at last?”',
]

const NARRATOR_VOICES = [
  { id: 'fireside', label: 'Fireside Warm', kind: 'Instant preset' },
  { id: 'classic', label: 'British Classic', kind: 'HD Studio' },
  { id: 'evening', label: 'Quiet Evening', kind: 'HD Studio' },
]

export default function IntroStudioShowcase() {
  const baseId = useId()
  const [activeTab, setActiveTab] = useState<StudioTab>('guide')

  // Guide & Highlights tab state
  const [recapOpen, setRecapOpen] = useState(true)
  const [hlColor, setHlColor] = useState<'yellow' | 'green' | 'blue' | 'pink'>('yellow')

  // Audio tab state
  const [playing, setPlaying] = useState(false)
  const [sentenceIdx, setSentenceIdx] = useState(0)
  const [voiceId, setVoiceId] = useState('classic')
  const [rate, setRate] = useState(1)

  // Flashcard tab state
  const [cardIdx, setCardIdx] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [mastered, setMastered] = useState(1)

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      setSentenceIdx((i) => (i + 1) % AUDIO_SENTENCES.length)
    }, Math.round(3200 / rate))
    return () => window.clearInterval(timer)
  }, [playing, rate])

  useEffect(() => {
    return () => {
      if (isSpeechSupported()) window.speechSynthesis.cancel()
    }
  }, [])

  const togglePlay = () => {
    if (playing) {
      setPlaying(false)
      if (isSpeechSupported()) window.speechSynthesis.cancel()
      return
    }
    setPlaying(true)
    if (isSpeechSupported()) {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(AUDIO_SENTENCES[sentenceIdx])
      utter.rate = rate
      utter.onend = () => setPlaying(false)
      utter.onerror = () => setPlaying(false)
      window.speechSynthesis.speak(utter)
    }
  }

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = TABS.findIndex((t) => t.id === activeTab)
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      setActiveTab(TABS[(idx + 1) % TABS.length].id)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      setActiveTab(TABS[(idx - 1 + TABS.length) % TABS.length].id)
    }
  }

  const activeSw = HIGHLIGHT_SWATCHES.find((s) => s.id === hlColor) ?? HIGHLIGHT_SWATCHES[0]
  const card = FLASHCARDS[cardIdx]

  const advanceCard = (knewIt: boolean) => {
    if (knewIt) setMastered((m) => Math.min(FLASHCARDS.length, m + 1))
    setRevealed(false)
    setCardIdx((i) => (i + 1) % FLASHCARDS.length)
  }

  return (
    <div className="mt-10 overflow-hidden rounded-2xl border border-line bg-card folio-shadow">
      {/* Interactive Studio Tab Bar */}
      <div
        role="tablist"
        aria-label="Reading studio capabilities"
        onKeyDown={handleTabKeyDown}
        className="flex flex-wrap gap-1 border-b border-line bg-raised/45 p-2 sm:gap-1.5 sm:px-4 sm:py-2.5"
      >
        {TABS.map(({ id, label, icon: Icon }) => {
          const selected = activeTab === id
          return (
            <button
              key={id}
              id={`${baseId}-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(id)}
              className={`inline-flex min-h-9 items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors ${
                selected
                  ? 'bg-card text-ink shadow-xs ring-1 ring-line'
                  : 'text-muted hover:bg-raised/70 hover:text-ink'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${selected ? 'text-accent' : 'text-muted'}`}
                strokeWidth={1.6}
                aria-hidden="true"
              />
              <span>{label}</span>
            </button>
          )
        })}
      </div>

      {/* Tab Panels */}
      <div className="p-5 sm:p-7">
        {activeTab === 'guide' && (
          <div
            key="guide"
            id={`${baseId}-panel-guide`}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-guide`}
            className="cr-panel-enter grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start"
          >
            <div className="space-y-4">
              <div className="rounded-xl border border-line bg-bg/70 p-4">
                <button
                  type="button"
                  aria-expanded={recapOpen}
                  onClick={() => setRecapOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 text-left text-xs font-medium text-accent"
                >
                  <span>Before you read · Pride and Prejudice, Chapter I</span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-200 ${recapOpen ? 'rotate-180' : ''}`}
                    strokeWidth={1.6}
                    aria-hidden="true"
                  />
                </button>
                {recapOpen && (
                  <p className="cr-panel-enter mt-2.5 text-xs leading-relaxed text-muted">
                    Mrs. Bennet urges her husband to call on Mr. Bingley, a wealthy newcomer renting
                    Netherfield Park, hoping one of their five daughters will catch his eye.
                  </p>
                )}
              </div>

              <div className="space-y-3 pt-1">
                <p className="font-editorial text-[17px] leading-[1.7] text-ink">
                  <span className={activeSw.cls}>
                    “It is a truth universally acknowledged, that a single man in possession of a
                    good fortune, must be in want of a wife.”
                  </span>
                </p>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                  <div className="flex items-center gap-2">
                    <Highlighter className="h-3.5 w-3.5 text-muted" strokeWidth={1.6} aria-hidden="true" />
                    <span className="text-xs text-muted">Highlight ink</span>
                    <div className="flex items-center gap-1.5" role="group" aria-label="Highlight color">
                      {HIGHLIGHT_SWATCHES.map((sw) => {
                        const active = hlColor === sw.id
                        return (
                          <button
                            key={sw.id}
                            type="button"
                            aria-label={sw.label}
                            aria-pressed={active}
                            onClick={() => setHlColor(sw.id)}
                            className={`h-5 w-5 rounded-full border transition-transform ${
                              active ? 'scale-110 border-ink ring-1 ring-ink/30' : 'border-line hover:scale-105'
                            }`}
                            style={{ backgroundColor: sw.swatch }}
                          />
                        )
                      })}
                    </div>
                  </div>
                  <span className="text-[11px] text-muted">Exportable as a PNG quote card</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-line bg-bg/55 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-ink">Spoiler-safe character guide</span>
                <span className="text-[11px] tabular-nums text-muted">Chapter I</span>
              </div>
              <ul className="mt-3 space-y-2.5 text-xs">
                <li className="border-t border-line pt-2.5">
                  <span className="font-medium text-ink">Mr. Bennet</span>
                  <span className="block text-muted">
                    Dry, detached patriarch of Longbourn who teases his wife’s match-making.
                  </span>
                </li>
                <li className="border-t border-line pt-2.5">
                  <span className="font-medium text-ink">Mrs. Bennet</span>
                  <span className="block text-muted">
                    Single-minded about marrying off her five daughters before the estate is entailed.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'audio' && (
          <div
            key="audio"
            id={`${baseId}-panel-audio`}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-audio`}
            className="cr-panel-enter grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center"
          >
            <div className="space-y-3 rounded-xl border border-line bg-bg/65 p-4 sm:p-5">
              {AUDIO_SENTENCES.map((line, idx) => {
                const active = idx === sentenceIdx
                return (
                  <button
                    key={line}
                    type="button"
                    onClick={() => setSentenceIdx(idx)}
                    className={`block w-full rounded-xl border-l-2 px-3 py-2 text-left font-editorial text-[15px] leading-relaxed transition-colors ${
                      active
                        ? 'border-accent bg-card text-ink shadow-xs'
                        : 'border-transparent text-muted hover:text-ink'
                    }`}
                  >
                    {line}
                  </button>
                )
              })}
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-bg/65 p-3.5">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={playing ? 'Pause sample narration' : 'Play sample narration'}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-bg transition-transform active:scale-95"
                  >
                    {playing ? (
                      <Pause className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    ) : (
                      <Play className="ml-0.5 h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    )}
                  </button>
                  <div>
                    <p className="text-xs font-medium text-ink">
                      {playing ? 'Reading aloud…' : 'Preview active paragraph tracking'}
                    </p>
                    <p className="text-[11px] text-muted">
                      {NARRATOR_VOICES.find((v) => v.id === voiceId)?.label} · {rate}× pace
                    </p>
                  </div>
                </div>

                {/* Live animated waveform */}
                <div className="flex h-5 items-end gap-1" aria-hidden="true">
                  {[0, 180, 90, 260, 120].map((delay, i) => (
                    <span
                      key={i}
                      className={`w-1 rounded-full bg-accent ${playing ? 'cr-wave-bar h-5' : 'h-2 opacity-45'}`}
                      style={{ '--wave-delay': `${delay}ms` } as React.CSSProperties}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {NARRATOR_VOICES.map((v) => {
                  const selected = voiceId === v.id
                  return (
                    <button
                      key={v.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setVoiceId(v.id)}
                      className={`rounded-xl border p-2.5 text-left transition-colors ${
                        selected
                          ? 'border-accent bg-accent-soft text-ink'
                          : 'border-line bg-bg/65 text-muted hover:text-ink'
                      }`}
                    >
                      <span className="flex items-center gap-1 text-xs font-medium text-ink">
                        <Volume2 className="h-3 w-3 text-accent" strokeWidth={1.6} aria-hidden="true" />
                        {v.label}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted">{v.kind}</span>
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-muted">
                <span>Playback speed</span>
                <div className="flex items-center gap-1">
                  {[0.9, 1, 1.15, 1.3].map((r) => (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={rate === r}
                      onClick={() => setRate(r)}
                      className={`rounded-lg px-2 py-1 text-xs tabular-nums transition-colors ${
                        rate === r ? 'bg-accent text-bg font-medium' : 'bg-bg text-muted hover:text-ink'
                      }`}
                    >
                      {r}×
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'review' && (
          <div
            key="review"
            id={`${baseId}-panel-review`}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-review`}
            className="cr-panel-enter grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center"
          >
            <div
              key={`${card.word}-${revealed}`}
              className="cr-panel-enter rounded-xl border border-line bg-bg/70 p-5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] font-medium text-accent">{card.book}</span>
                <span className="text-[11px] tabular-nums text-muted">
                  Card {cardIdx + 1} of {FLASHCARDS.length}
                </span>
              </div>

              <h3 className="font-editorial mt-3 text-2xl font-medium text-ink">{card.word}</h3>
              <p className="mt-0.5 text-xs text-muted">{card.pos}</p>

              <p className="font-editorial mt-3 rounded-lg bg-card px-3 py-2 text-sm text-muted">
                “{card.sentence}”
              </p>

              {revealed ? (
                <div className="cr-panel-enter mt-4 border-t border-line pt-3">
                  <p className="text-sm leading-relaxed text-ink">{card.meaning}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => advanceCard(false)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:bg-raised"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                      <span>Review soon</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => advanceCard(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg transition-opacity hover:opacity-90"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      <span>Knew it</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 pt-1">
                  <button
                    type="button"
                    onClick={() => setRevealed(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg transition-opacity hover:opacity-90"
                  >
                    <BookOpenText className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                    <span>Reveal meaning</span>
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <h3 className="font-editorial text-xl font-medium text-ink">
                Words saved in context, remembered over time
              </h3>
              <p className="text-sm leading-relaxed text-muted">
                Every word you save stays anchored to the sentence where you met it. Review due
                words with Leitner flashcards or fill-in-the-blank quizzes directly in your Saved
                view.
              </p>
              <div className="space-y-2 rounded-xl border border-line bg-bg/55 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">Sample session mastery</span>
                  <span className="font-medium tabular-nums text-ink">
                    {mastered} of {FLASHCARDS.length} reviewed
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-raised">
                  <div
                    className="h-full w-full origin-left bg-accent transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ transform: `scaleX(${mastered / FLASHCARDS.length})` }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
