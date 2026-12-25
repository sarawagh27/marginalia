import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  HelpCircle,
  ImageDown,
  Layers,
  Pencil,
  Search,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import {
  buildQuizChoices,
  isDue,
  makeClozeSentence,
  masteryLabel,
  type VocabEntry,
} from '../../lib/reader/vocab'
import { assertImportSize } from '../../lib/books/importLimits'
import type { Bookmark } from '../../lib/sync/bookmarks'
import { HIGHLIGHT_COLORS, type Highlight, type HighlightColor } from '../../lib/sync/highlights'
import { downloadText, exportBackup, exportNotesMarkdown, exportVocabCsv, importBackup } from '../../lib/sync/backup'
import { type QuoteCardInput } from '../../lib/sync/quoteCard'
import { bookProgressPct, type CompletedChapter } from '../../lib/sync/stats'
import type { ShareLink } from '../../lib/sync/shares'
import type { BookMeta } from '../../types'
import { isSpeechSupported, speakSingleWord } from '../../lib/reader/speech'
import BookCover from '../library/BookCover'
import ModalDialog from './ModalDialog'
import QuoteCardModal from './QuoteCardModal'

interface Props {
  vocab: VocabEntry[]
  bookmarks: Bookmark[]
  highlights: Highlight[]
  shares: ShareLink[]
  onShared: (share: ShareLink) => void
  onDeleteShare: (share: ShareLink) => Promise<void>
  books?: BookMeta[]
  completed?: CompletedChapter[]
  totalMinutes?: number
  onGrade: (word: string, knewIt: boolean) => void
  onRemoveWord: (word: string) => void
  onRemoveBookmark: (id: string) => void
  onUpdateHighlight: (id: string, patch: { color?: HighlightColor; note?: string }) => void
  onRemoveHighlight: (id: string) => void
  onJump: (target: { bookId: string; chapter: number; paragraphId: string }) => void
  onClose: () => void
}

type Tab = 'words' | 'bookmarks' | 'highlights' | 'links' | 'ledger' | 'backup'
type StudyMode = 'flashcard' | 'quiz'
type WordFilter = 'all' | 'due' | 'learning' | 'mastered'

function Review({
  due,
  allVocab,
  mode,
  onGrade,
  onDone,
}: {
  due: VocabEntry[]
  allVocab: VocabEntry[]
  mode: StudyMode
  onGrade: (word: string, knewIt: boolean) => void
  onDone: () => void
}) {
  // Snapshot the due cards so they keep showing even after their due date moves.
  const [cards] = useState(() => new Map(due.map((v) => [v.word, v])))
  const [queue, setQueue] = useState<string[]>(() => due.map((v) => v.word))
  const [revealed, setRevealed] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const word = queue[0]
  const card = word ? cards.get(word) : undefined

  const cloze = useMemo(() => (card ? makeClozeSentence(card) : null), [card])
  const choices = useMemo(
    () => (card ? buildQuizChoices(card, allVocab, cloze?.answer ?? card.word) : []),
    [card, allVocab, cloze],
  )

  if (!card) {
    return (
      <div className="rounded-2xl border border-line bg-card p-6 text-center">
        <p className="font-editorial mb-4 text-xl font-medium">Review complete. Nice work</p>
        <button
          type="button"
          onClick={onDone}
          className="rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg"
        >
          Back to list
        </button>
      </div>
    )
  }

  const answerFlashcard = (knewIt: boolean) => {
    onGrade(card.word, knewIt)
    setRevealed(false)
    setPicked(null)
    setQueue((q) => (knewIt ? q.slice(1) : [...q.slice(1), q[0]]))
  }

  if (mode === 'quiz') {
    const expected = cloze?.answer ?? card.word
    const isCorrect = picked !== null && picked.toLowerCase() === expected.toLowerCase()

    return (
      <div className="rounded-2xl border border-line bg-card p-6">
        <div className="mb-4 flex items-center justify-between text-xs text-muted">
          <span className="tabular-nums">{queue.length} left in quiz</span>
          <span>{card.bookTitle}</span>
        </div>

        <p className="mb-2 text-xs font-medium text-accent">Complete the sentence</p>
        <p className="reading text-lg leading-relaxed text-ink">
          “{cloze ? cloze.prompt : card.meaning}”
        </p>
        <p className="mt-2 text-xs text-muted">Meaning: {card.meaning}</p>

        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {choices.map((choice) => {
            const chosen = picked === choice
            const rightChoice = choice.toLowerCase() === expected.toLowerCase()
            let style = 'border-line bg-bg text-ink hover:bg-raised'
            if (picked !== null) {
              if (rightChoice) style = 'border-accent bg-accent text-bg'
              else if (chosen) style = 'border-line bg-raised text-muted line-through'
              else style = 'border-line bg-bg text-muted opacity-60'
            }
            return (
              <button
                key={choice}
                type="button"
                disabled={picked !== null}
                onClick={() => setPicked(choice)}
                className={`rounded-xl border px-4 py-2.5 text-left text-sm font-medium transition-colors ${style}`}
              >
                {choice}
              </button>
            )
          })}
        </div>

        {picked !== null && (
          <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
            <p className="text-xs font-medium text-ink">
              {isCorrect ? 'Correct — scheduled for later review' : `Answer: ${expected}`}
            </p>
            <button
              type="button"
              onClick={() => answerFlashcard(isCorrect)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-medium text-bg"
            >
              Continue
              <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onDone}
          className="mt-5 block text-xs text-muted hover:text-ink"
        >
          End review
        </button>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-6">
      <div className="mb-4 flex items-center justify-between text-xs text-muted">
        <span className="tabular-nums">{queue.length} left in this session</span>
        <span className="rounded-md bg-bg px-2 py-0.5 text-ink">{masteryLabel(card)}</span>
      </div>

      <div className="flex items-center gap-2">
        <h3 className="font-editorial text-3xl font-medium">{card.word}</h3>
        {isSpeechSupported() && (
          <button
            type="button"
            onClick={() => speakSingleWord(card.word)}
            aria-label={`Pronounce ${card.word}`}
            className="rounded-lg border border-line bg-bg p-1.5 text-muted hover:bg-raised hover:text-ink"
          >
            <Volume2 size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        )}
      </div>

      <p className="reading mt-3 italic text-muted">“{card.context}”</p>

      {revealed ? (
        <>
          <p className="mt-5 rounded-xl bg-bg p-4 text-base leading-relaxed">{card.meaning}</p>
          <div className="mt-5 flex gap-3">
            <button
              type="button"
              onClick={() => answerFlashcard(false)}
              className="flex-1 rounded-xl border border-line px-4 py-2.5 text-sm font-medium hover:bg-raised"
            >
              Still learning
            </button>
            <button
              type="button"
              onClick={() => answerFlashcard(true)}
              className="flex-1 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-bg"
            >
              Got it
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="mt-5 rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-medium hover:bg-raised"
        >
          Show meaning
        </button>
      )}

      <button type="button" onClick={onDone} className="mt-6 block text-xs text-muted hover:text-ink">
        End review
      </button>
    </div>
  )
}

function Backup({
  vocab,
  highlights,
  bookmarks,
}: {
  vocab: VocabEntry[]
  highlights: Highlight[]
  bookmarks: Bookmark[]
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)

  const onImport = async (file: File | undefined) => {
    if (!file) return
    try {
      assertImportSize(file, 'backup')
      const count = importBackup(await file.text())
      setMessage(`Restored ${count} items. Reloading…`)
      window.setTimeout(() => window.location.reload(), 800)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not restore that file.')
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-2xl border border-line bg-card p-5 text-sm">
        <p className="leading-relaxed text-muted">
          Everything (your reading progress, saved words, highlights, notes, and imported books) is
          saved on this device only. Download a JSON backup to keep it safe or move it to another
          device.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => downloadText('marginalia-backup.json', exportBackup())}
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-xs font-medium text-bg"
          >
            <Download size={14} strokeWidth={1.5} aria-hidden="true" />
            Download backup
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-bg px-4 py-2.5 text-xs font-medium hover:bg-raised"
          >
            <Upload size={14} strokeWidth={1.5} aria-hidden="true" />
            Restore from file
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void onImport(e.target.files?.[0])}
          />
        </div>
        {message && (
          <p role="status" className="text-xs font-medium text-accent">
            {message}
          </p>
        )}
      </div>

      <div className="space-y-3 rounded-2xl border border-line bg-card p-5 text-sm">
        <h3 className="font-editorial text-lg font-medium text-ink">Study &amp; notes export</h3>
        <p className="text-xs leading-relaxed text-muted">
          Export your highlights and bookmarks as Markdown, or your saved vocabulary as an
          Anki-ready CSV file.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() =>
              downloadText(
                'marginalia-notes.md',
                exportNotesMarkdown(highlights, bookmarks),
                'text/markdown;charset=utf-8',
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-bg px-4 py-2.5 text-xs font-medium text-ink hover:bg-raised"
          >
            <Download size={14} strokeWidth={1.5} aria-hidden="true" />
            Export notes (.md)
          </button>
          <button
            type="button"
            onClick={() =>
              downloadText(
                'marginalia-vocabulary.csv',
                exportVocabCsv(vocab),
                'text/csv;charset=utf-8',
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-bg px-4 py-2.5 text-xs font-medium text-ink hover:bg-raised"
          >
            <Download size={14} strokeWidth={1.5} aria-hidden="true" />
            Export vocabulary (.csv)
          </button>
        </div>
      </div>
    </div>
  )
}

function SharedLinks({
  shares,
  onDelete,
}: {
  shares: ShareLink[]
  onDelete: (share: ShareLink) => Promise<void>
}) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const copy = async (share: ShareLink) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/p/${share.id}`)
      setMessage('Link copied.')
    } catch {
      setMessage('Could not copy the link.')
    }
  }

  const remove = async (share: ShareLink) => {
    if (!window.confirm('Delete this link? It will stop working for everyone who has it.')) return
    setBusyId(share.id)
    setMessage(null)
    try {
      await onDelete(share)
      setMessage('Link deleted.')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not delete the link.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      {message && (
        <p role="status" className="mb-3 text-xs font-medium text-accent">
          {message}
        </p>
      )}
      {shares.length === 0 && (
        <div className="rounded-2xl border border-line bg-card p-6 text-sm text-muted">
          No shared links. When you copy a passage link from a quote card, it appears here so you can
          delete it later.
        </div>
      )}
      <ul className="space-y-3">
        {shares.map((s) => (
          <li key={s.id} className="rounded-2xl border border-line bg-card p-4">
            <p className="reading text-sm italic">“{s.snippet}”</p>
            <p className="mt-2 text-xs text-muted">
              {s.bookTitle} · {s.chapterTitle} · Shared {new Date(s.savedAt).toLocaleDateString()}
            </p>
            <div className="mt-3 flex gap-4 text-xs font-medium">
              <button type="button" onClick={() => void copy(s)} className="text-accent hover:underline">
                Copy link
              </button>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void remove(s)}
                className="text-muted hover:text-ink disabled:opacity-50"
              >
                {busyId === s.id ? 'Deleting…' : 'Delete link'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

export default function MyStuffView({
  vocab,
  bookmarks,
  highlights,
  shares,
  onShared,
  onDeleteShare,
  books = [],
  completed = [],
  totalMinutes = 0,
  onGrade,
  onRemoveWord,
  onRemoveBookmark,
  onUpdateHighlight,
  onRemoveHighlight,
  onJump,
  onClose,
}: Props) {
  const [tab, setTab] = useState<Tab>('words')
  const [reviewing, setReviewing] = useState(false)
  const [studyMode, setStudyMode] = useState<StudyMode>('flashcard')
  const [wordQuery, setWordQuery] = useState('')
  const [wordFilter, setWordFilter] = useState<WordFilter>('all')
  const [editing, setEditing] = useState<Highlight | null>(null)
  const [editNote, setEditNote] = useState('')
  const [editColor, setEditColor] = useState<HighlightColor>('yellow')
  const [quoteCardInput, setQuoteCardInput] = useState<QuoteCardInput | null>(null)

  const due = useMemo(() => vocab.filter((v) => isDue(v)), [vocab])
  const speechOk = isSpeechSupported()

  const filteredVocab = useMemo(() => {
    const q = wordQuery.trim().toLowerCase()
    return vocab.filter((v) => {
      if (wordFilter === 'due' && !isDue(v)) return false
      if (wordFilter === 'learning' && (v.box ?? 0) >= 4) return false
      if (wordFilter === 'mastered' && (v.box ?? 0) < 4) return false
      if (q) {
        const hay = `${v.word} ${v.meaning} ${v.bookTitle}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [vocab, wordFilter, wordQuery])

  const tabs: { id: Tab; label: string }[] = [
    { id: 'words', label: `Words (${vocab.length})` },
    { id: 'bookmarks', label: `Bookmarks (${bookmarks.length})` },
    { id: 'highlights', label: `Highlights (${highlights.length})` },
    { id: 'links', label: `Shared links (${shares.length})` },
    { id: 'ledger', label: 'Ledger' },
    { id: 'backup', label: 'Backup' },
  ]

  const bookLedger = useMemo(() => {
    return books
      .map((b) => ({
        book: b,
        pct: bookProgressPct(b.id, b.chapters.length, completed),
      }))
      .filter((entry) => entry.pct > 0)
      .sort((a, b) => b.pct - a.pct)
  }, [books, completed])
  const finishedCount = bookLedger.filter((x) => x.pct >= 100).length

  return (
    <main id="main-content" className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="font-editorial text-3xl font-medium">Saved</h2>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-3 py-1.5 text-xs font-medium hover:bg-raised"
        >
          <ArrowLeft size={14} strokeWidth={1.5} aria-hidden="true" />
          Back
        </button>
      </div>

      <div role="tablist" aria-label="Saved collections" className="mb-6 flex gap-2 overflow-x-auto border-b border-line">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => {
              setTab(t.id)
              setReviewing(false)
            }}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors ${
              tab === t.id
                ? 'border-accent font-medium text-accent'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'words' && (
        <>
          {vocab.length === 0 && (
            <div className="rounded-2xl border border-line bg-card p-6 text-sm text-muted">
              No saved words yet. Tap any word while reading, then choose “Save word” to build
              your personal vocabulary deck.
            </div>
          )}

          {vocab.length > 0 && !reviewing && (
            <div className="mb-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card p-4">
                <div>
                  <p className="text-sm font-medium text-ink">
                    {due.length > 0
                      ? `${due.length} ${due.length === 1 ? 'word is' : 'words are'} ready to review`
                      : 'Nothing due to review right now'}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Spaced repetition moves words from Level 1 to Mastered.
                  </p>
                </div>
                {due.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setStudyMode('flashcard')
                        setReviewing(true)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-medium text-bg"
                    >
                      <Layers size={14} strokeWidth={1.5} aria-hidden="true" />
                      Review
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStudyMode('quiz')
                        setReviewing(true)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3.5 py-2 text-xs font-medium text-ink hover:bg-raised"
                    >
                      <HelpCircle size={14} strokeWidth={1.5} aria-hidden="true" />
                      Quiz mode
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'due', label: 'Due' },
                      { id: 'learning', label: 'Learning' },
                      { id: 'mastered', label: 'Mastered' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={wordFilter === f.id}
                      onClick={() => setWordFilter(f.id)}
                      className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                        wordFilter === f.id
                          ? 'border-accent bg-accent text-bg'
                          : 'border-line bg-card text-muted hover:text-ink'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-52">
                  <Search
                    size={13}
                    strokeWidth={1.5}
                    className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={wordQuery}
                    onChange={(e) => setWordQuery(e.target.value)}
                    placeholder="Filter saved words"
                    aria-label="Filter saved words"
                    className="w-full rounded-lg border border-line bg-card py-1.5 pl-8 pr-3 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {reviewing ? (
            <Review
              due={due}
              allVocab={vocab}
              mode={studyMode}
              onGrade={onGrade}
              onDone={() => setReviewing(false)}
            />
          ) : (
            <ul className="space-y-3">
              {filteredVocab.map((v) => (
                <li key={v.word} className="rounded-2xl border border-line bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <h3 className="font-editorial text-xl font-medium">{v.word}</h3>
                      <span className="inline-flex items-center gap-1 rounded-md bg-bg px-2 py-0.5 text-[11px] text-muted">
                        {(v.box ?? 0) >= 4 && (
                          <Check size={11} strokeWidth={1.75} className="text-accent" aria-hidden="true" />
                        )}
                        {masteryLabel(v)}
                      </span>
                      {speechOk && (
                        <button
                          type="button"
                          onClick={() => speakSingleWord(v.word)}
                          aria-label={`Pronounce ${v.word}`}
                          className="rounded-md p-1 text-muted hover:bg-raised hover:text-ink"
                        >
                          <Volume2 size={14} strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveWord(v.word)}
                      aria-label={`Remove ${v.word}`}
                      className="text-xs text-muted hover:text-ink"
                    >
                      Remove
                    </button>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed">{v.meaning}</p>
                  <p className="reading mt-2 text-sm italic text-muted">“{v.context}”</p>
                  <p className="mt-2 text-xs text-muted">
                    {v.bookTitle} · {v.chapter}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {tab === 'bookmarks' && (
        <>
          {bookmarks.length === 0 && (
            <div className="rounded-2xl border border-line bg-card p-6 text-sm text-muted">
              No bookmarks yet. Tap “Bookmark” under any paragraph while reading to save your place
              or a passage you want to return to.
            </div>
          )}
          <ul className="space-y-3">
            {bookmarks.map((b) => (
              <li key={b.id} className="rounded-2xl border border-line bg-card p-4">
                <p className="reading text-sm italic">“{b.snippet}”</p>
                <p className="mt-2 text-xs text-muted">
                  {b.bookTitle} · {b.chapterTitle}
                </p>
                <div className="mt-3 flex gap-4 text-xs font-medium">
                  <button type="button" onClick={() => onJump(b)} className="text-accent hover:underline">
                    Go to passage
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveBookmark(b.id)}
                    className="text-muted hover:text-ink"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === 'highlights' && (
        <>
          {highlights.length === 0 && (
            <div className="rounded-2xl border border-line bg-card p-6 text-sm text-muted">
              No highlights yet. Select any text while reading to highlight a passage or write a
              note.
            </div>
          )}
          <ul className="space-y-3">
            {highlights.map((h) => (
              <li key={h.id} className="rounded-2xl border border-line bg-card p-4">
                <p className={`reading inline rounded px-1.5 py-0.5 text-sm italic hl-${h.color}`}>
                  “{h.quote}”
                </p>
                {h.note && <p className="mt-2 text-sm text-ink">{h.note}</p>}
                <p className="mt-2 text-xs text-muted">
                  {h.bookTitle} · {h.chapterTitle}
                </p>
                <div className="mt-3 flex flex-wrap gap-4 text-xs font-medium">
                  <button type="button" onClick={() => onJump(h)} className="text-accent hover:underline">
                    Go to passage
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(h)
                      setEditNote(h.note ?? '')
                      setEditColor(h.color)
                    }}
                    className="inline-flex items-center gap-1 text-muted hover:text-ink"
                  >
                    <Pencil size={12} strokeWidth={1.5} aria-hidden="true" />
                    Edit note
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const book = books.find((b) => b.id === h.bookId)
                      // The note stays out: a passage link is public
                      setQuoteCardInput({
                        quote: h.quote,
                        bookTitle: h.bookTitle,
                        bookId: h.bookId,
                        author: book?.author,
                        cover: book?.cover,
                        chapterIndex: h.chapter,
                        chapterTitle: h.chapterTitle,
                        paragraphId: h.paragraphId,
                      })
                    }}
                    className="inline-flex items-center gap-1 text-muted hover:text-ink"
                  >
                    <ImageDown size={12} strokeWidth={1.5} aria-hidden="true" />
                    Quote card
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveHighlight(h.id)}
                    className="text-muted hover:text-ink"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === 'links' && <SharedLinks shares={shares} onDelete={onDeleteShare} />}

      {tab === 'ledger' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-line bg-card p-4">
              <p className="font-editorial text-2xl font-medium tabular-nums">{finishedCount}</p>
              <p className="mt-0.5 text-xs text-muted">Books finished</p>
            </div>
            <div className="rounded-2xl border border-line bg-card p-4">
              <p className="font-editorial text-2xl font-medium tabular-nums">{completed.length}</p>
              <p className="mt-0.5 text-xs text-muted">Chapters finished</p>
            </div>
            <div className="rounded-2xl border border-line bg-card p-4">
              <p className="font-editorial text-2xl font-medium tabular-nums">{totalMinutes}</p>
              <p className="mt-0.5 text-xs text-muted">Minutes read</p>
            </div>
            <div className="rounded-2xl border border-line bg-card p-4">
              <p className="font-editorial text-2xl font-medium tabular-nums">
                {highlights.length + bookmarks.length}
              </p>
              <p className="mt-0.5 text-xs text-muted">Notes &amp; bookmarks</p>
            </div>
          </div>

          {bookLedger.length === 0 ? (
            <div className="rounded-2xl border border-line bg-card p-6 text-sm text-muted">
              Your reading ledger fills in automatically as you finish chapters across books.
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {bookLedger.map(({ book, pct }) => (
                <li
                  key={book.id}
                  className="flex items-center gap-3.5 rounded-2xl border border-line bg-card p-4"
                >
                  <BookCover
                    bookId={book.id}
                    title={book.title}
                    author={book.author}
                    year={book.year}
                    cover={book.cover}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-editorial truncate text-base font-medium text-ink">
                      {book.title}
                    </p>
                    <p className="truncate text-xs text-muted">{book.author}</p>
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                      {pct >= 100 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-accent">
                          <Check size={12} strokeWidth={2} aria-hidden="true" />
                          Finished edition
                        </span>
                      ) : (
                        <span className="tabular-nums text-muted">{pct}% complete</span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onJump({ bookId: book.id, chapter: 0, paragraphId: '' })
                        }
                        className="font-medium text-accent hover:underline"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'backup' && <Backup vocab={vocab} highlights={highlights} bookmarks={bookmarks} />}

      <QuoteCardModal
        onShared={onShared}
        open={quoteCardInput !== null}
        input={quoteCardInput}
        onClose={() => setQuoteCardInput(null)}
      />

      <ModalDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        ariaLabel="Edit highlight note"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl shadow-xl"
      >
        {editing && (
          <form
            className="space-y-4 p-5 text-sm"
            onSubmit={(e) => {
              e.preventDefault()
              onUpdateHighlight(editing.id, { color: editColor, note: editNote })
              setEditing(null)
            }}
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h1 className="font-editorial text-lg font-medium">Edit note</h1>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close"
                className="rounded-lg p-1 text-muted hover:bg-raised hover:text-ink"
              >
                <X size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
            <p className="reading rounded-lg bg-bg px-3 py-2 text-xs italic text-muted">
              “{editing.quote}”
            </p>
            <textarea
              rows={3}
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              placeholder="Write a note about this passage"
              aria-label="Highlight note"
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink"
            />
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={`Color ${c.label}`}
                    aria-pressed={editColor === c.id}
                    onClick={() => setEditColor(c.id)}
                    className={`h-6 w-6 rounded-full border ${
                      editColor === c.id ? 'ring-2 ring-accent ring-offset-1' : 'border-line'
                    }`}
                    style={{ background: c.swatch }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onRemoveHighlight(editing.id)
                    setEditing(null)
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-xs text-muted hover:text-ink"
                >
                  <Trash2 size={13} strokeWidth={1.5} aria-hidden="true" />
                  Delete
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-bg"
                >
                  Save
                </button>
              </div>
            </div>
          </form>
        )}
      </ModalDialog>
    </main>
  )
}
