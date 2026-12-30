import { Bookmark, BookOpenText, Flag, Highlighter, MoreHorizontal, Pencil, Split, Volume2 } from 'lucide-react'
import { useState } from 'react'
import type { Character, Paragraph } from '../../types'
import type { ModernMode } from '../../lib/sync/storage'
import type { Highlight } from '../../lib/sync/highlights'
import { cleanWord, variants } from '../../lib/reader/dictionary'
import { breakIntoClauses, isCharacterToken, isSceneBreak } from '../../lib/reader/literaryGuide'
import { reportUrl } from '../../config'

interface Props {
  paragraph: Paragraph
  isFirst?: boolean
  dropCap?: boolean
  modernMode: ModernMode
  activeKey: string | null
  bookmarked: boolean
  highlights?: Highlight[]
  glossary?: Record<string, string>
  characters?: Character[]
  highlightGlossary?: boolean
  savedWords?: Set<string>
  isSpeaking?: boolean
  isRulerDimmed?: boolean
  isRulerActive?: boolean
  speechSupported?: boolean
  focusMode?: boolean
  hideDesktopNotes?: boolean
  reportRef: string
  onFocusParagraph?: () => void
  onWord: (key: string, word: string, paragraphText: string) => void
  onToggleBookmark: () => void
  onEditHighlight: (highlight: Highlight) => void
  onSpeakFromHere?: () => void
}

const WORD_RE = /([A-Za-z][A-Za-z'’-]*)/

function hasGlossaryEntry(word: string, glossary?: Record<string, string>): boolean {
  if (!glossary) return false
  const cleaned = cleanWord(word)
  if (!cleaned) return false
  return variants(cleaned).some((v) => Boolean(glossary[v]))
}

function normalizeForCompare(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '')
}

export default function ParagraphBlock({
  paragraph,
  isFirst = false,
  dropCap = true,
  modernMode,
  activeKey,
  bookmarked,
  highlights = [],
  glossary,
  characters,
  highlightGlossary = true,
  savedWords,
  isSpeaking = false,
  isRulerDimmed = false,
  isRulerActive = false,
  speechSupported = false,
  focusMode = false,
  hideDesktopNotes = false,
  reportRef,
  onFocusParagraph,
  onWord,
  onToggleBookmark,
  onEditHighlight,
  onSpeakFromHere,
}: Props) {
  const [open, setOpen] = useState(false)
  const [showClauses, setShowClauses] = useState(false)

  const modernText = paragraph.modern?.trim() ?? ''
  const hasMeaningfulModern =
    modernText.length > 0 &&
    normalizeForCompare(modernText) !== normalizeForCompare(paragraph.text)
  const showModern =
    hasMeaningfulModern && (modernMode === 'always' || (modernMode === 'tap' && open))

  const keepBarVisible = bookmarked || open || showClauses || isRulerActive || isSpeaking

  const clauses = !hasMeaningfulModern && paragraph.text.length > 130 ? breakIntoClauses(paragraph.text) : []
  const canBreakClauses = clauses.length > 1

  // The first paragraph always shows its tools, so readers know they exist. On the others, phones fold
  // them behind one button, a mouse reveals them on hover, and larger touch screens keep them visible
  const toolsOpen = keepBarVisible || isFirst

  const report = showModern ? reportUrl(reportRef) : null

  if (isSceneBreak(paragraph.text)) {
    return (
      <div
        id={`para-${paragraph.id}`}
        role="separator"
        className={`my-9 flex scroll-mt-24 justify-center gap-4 text-muted transition-opacity ${
          isRulerDimmed ? 'opacity-40' : 'opacity-100'
        }`}
      >
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-1 w-1 rounded-full bg-current" />
        ))}
      </div>
    )
  }

  if (paragraph.kind === 'stage') {
    return (
      <div
        id={`para-${paragraph.id}`}
        onMouseEnter={onFocusParagraph}
        className={`my-5 scroll-mt-24 rounded-lg px-3 py-2 text-center font-sans text-sm italic text-muted transition-opacity ${
          isSpeaking ? 'bg-raised' : ''
        } ${isRulerDimmed ? 'opacity-40' : 'opacity-100'}`}
      >
        [{paragraph.text}]
      </div>
    )
  }

  const parts = paragraph.text.split(WORD_RE)
  const offsets: number[] = []
  let cursor = 0
  for (const part of parts) {
    offsets.push(cursor)
    cursor += part.length
  }

  const notes = highlights.filter((h) => h.note)
  const bareHighlights = highlights.filter((h) => !h.note)

  return (
    <div
      id={`para-${paragraph.id}`}
      onMouseEnter={onFocusParagraph}
      className={`group relative mb-4 scroll-mt-24 rounded-xl border-l-2 py-1 pl-3 max-md:-ml-3.5 transition-[opacity,background-color,border-color] ${
        isSpeaking || isRulerActive
          ? 'border-accent bg-raised/55'
          : bookmarked
            ? 'border-accent/60'
            : 'border-transparent'
      } ${isRulerDimmed ? 'opacity-40' : 'opacity-100'} ${
        showModern && modernMode === 'always' ? 'md:grid md:grid-cols-2 md:gap-8' : ''
      }`}
    >
      <div>
        {paragraph.speaker && (
          <p className="mb-0.5 font-sans text-xs font-semibold text-accent">
            {paragraph.speaker}
          </p>
        )}
        <p
          className={`mb-1.5 ${paragraph.speaker ? 'whitespace-pre-line' : ''} ${
            isFirst && dropCap && !paragraph.speaker
              ? 'first-letter:font-editorial first-letter:float-left first-letter:mr-[3px] first-letter:mt-[3px] first-letter:text-[2.6em] first-letter:font-medium first-letter:leading-[0.82] first-letter:text-accent'
              : ''
          }`}
          data-para-text={paragraph.id}
        >
          {parts.map((part, i) => {
            const start = offsets[i]
            const end = start + part.length
            const hl = highlights.find((h) => start < h.end && end > h.start)
            const hlClass = hl ? `hl-${hl.color}` : ''
            if (i % 2 === 0) {
              return (
                <span key={i} className={hlClass || undefined}>
                  {part}
                </span>
              )
            }
            const key = `${paragraph.id}:${i}`
            const cleaned = cleanWord(part)
            const inGlossary = highlightGlossary && hasGlossaryEntry(part, glossary)
            const isChar = highlightGlossary && isCharacterToken(part, characters)
            const isSavedWord = Boolean(savedWords?.has(cleaned))
            return (
              <span
                key={i}
                role="button"
                tabIndex={0}
                aria-label={`${part}, look up definition`}
                aria-expanded={activeKey === key}
                className={`word ${hlClass}`.trim()}
                data-active={activeKey === key}
                data-glossary={inGlossary ? 'true' : undefined}
                data-character={!inGlossary && isChar ? 'true' : undefined}
                data-saved={isSavedWord ? 'true' : undefined}
                onClick={() => {
                  const sel = window.getSelection()
                  if (sel && !sel.isCollapsed) return
                  onWord(key, part, paragraph.text)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onWord(key, part, paragraph.text)
                  }
                }}
              >
                {part}
              </span>
            )
          })}
          {!focusMode && !toolsOpen && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label={
                modernMode === 'tap' && hasMeaningfulModern
                  ? 'Show modern English and paragraph tools'
                  : 'Paragraph tools'
              }
              className="cr-tap ml-1.5 inline-flex h-5 w-7 items-center justify-center rounded-md bg-raised align-middle text-muted md:hidden"
            >
              {modernMode === 'tap' && hasMeaningfulModern ? (
                <BookOpenText size={13} strokeWidth={1.6} aria-hidden="true" />
              ) : (
                <MoreHorizontal size={14} strokeWidth={1.6} aria-hidden="true" />
              )}
            </button>
          )}
        </p>
      </div>

      {showModern && (
        <div
          className={
            modernMode === 'always'
              ? 'mb-2 border-l-2 border-accent/25 pl-4 py-0.5 text-[0.9em] leading-relaxed text-muted md:mb-0'
              : 'mb-2 rounded-xl border border-line bg-card px-4 py-3 text-[0.9em] leading-relaxed text-muted md:mb-0'
          }
        >
          <span className="mb-1 block font-sans text-[11px] font-medium text-accent">
            Modern English
          </span>
          {modernText}
        </div>
      )}

      {showClauses && (
        <div className="mb-2 rounded-xl border border-line bg-card px-4 py-3 font-sans text-xs leading-relaxed text-ink md:col-span-2">
          <span className="mb-1.5 block font-medium text-accent">Sentence breakdown</span>
          <ul className="space-y-1.5">
            {clauses.map((c, idx) => (
              <li key={idx} className="flex gap-2">
                <span className="text-muted tabular-nums">{idx + 1}.</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!focusMode && (notes.length > 0 || bareHighlights.length > 0) && (
        <div
          className={`mb-2 space-y-1.5 font-sans text-xs md:col-span-2 ${
            hideDesktopNotes ? 'xl:hidden' : ''
          }`}
        >
          {notes.map((n) => (
            <div
              key={n.id}
              className={`flex items-start justify-between gap-2 rounded-lg px-3 py-1.5 hl-${n.color}`}
            >
              <p className="text-ink">
                <span className="font-semibold">Note:</span> {n.note}
              </p>
              <button
                type="button"
                onClick={() => onEditHighlight(n)}
                aria-label="Edit highlight note"
                className="shrink-0 rounded p-1 text-muted hover:text-ink"
              >
                <Pencil size={13} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          ))}
          {bareHighlights.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {bareHighlights.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onEditHighlight(h)}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-ink hl-${h.color}`}
                >
                  <Highlighter size={11} strokeWidth={1.5} aria-hidden="true" />
                  Edit highlight
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {!focusMode && (
        <div
          className={`flex-wrap items-center gap-x-2 gap-y-1 font-sans text-[11px] text-muted transition-opacity max-md:gap-x-4 max-md:py-1 max-md:text-xs md:flex md:col-span-2 ${
            toolsOpen ? 'flex' : 'hidden'
          } ${
            toolsOpen
              ? 'opacity-100'
              : 'pointer-fine:md:opacity-0 pointer-fine:md:group-hover:opacity-100 pointer-fine:md:group-focus-within:opacity-100'
          }`}
        >
          {modernMode === 'tap' && hasMeaningfulModern && (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="cr-tap inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-accent hover:bg-raised"
            >
              <BookOpenText size={12} strokeWidth={1.5} aria-hidden="true" />
              {open ? 'Hide modern English' : 'Show modern English'}
            </button>
          )}
          {!hasMeaningfulModern && canBreakClauses && (
            <button
              type="button"
              onClick={() => setShowClauses((v) => !v)}
              className="cr-tap inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-accent hover:bg-raised"
            >
              <Split size={12} strokeWidth={1.5} aria-hidden="true" />
              {showClauses ? 'Hide breakdown' : 'Break into clauses'}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleBookmark}
            aria-pressed={bookmarked}
            aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark paragraph'}
            className={`cr-tap inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-raised hover:text-ink ${
              bookmarked ? 'font-medium text-accent' : ''
            }`}
          >
            <Bookmark
              size={12}
              strokeWidth={1.5}
              fill={bookmarked ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            {bookmarked && <span>Bookmarked</span>}
          </button>
          {speechSupported && onSpeakFromHere && (
            <button
              type="button"
              onClick={onSpeakFromHere}
              aria-label="Read aloud from this paragraph"
              className="cr-tap inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-raised hover:text-ink"
            >
              <Volume2 size={12} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
          {report && (
            <a
              href={report}
              target="_blank"
              rel="noreferrer"
              aria-label="Report a problem"
              className="cr-tap inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-raised hover:text-ink"
            >
              <Flag size={11} strokeWidth={1.5} aria-hidden="true" />
              Report
            </a>
          )}
        </div>
      )}
    </div>
  )
}
