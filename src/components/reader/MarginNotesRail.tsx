import { Highlighter, ImageDown, Pencil } from 'lucide-react'
import { useMemo } from 'react'
import type { Character } from '../../types'
import { cleanWord, variants, type Lookup } from '../../lib/reader/dictionary'
import { HIGHLIGHT_COLORS, type Highlight } from '../../lib/sync/highlights'
import WordDefinitionContent from './WordDefinitionContent'

interface ActiveWord {
  key: string
  word: string
  sentence: string
}

interface Props {
  paragraphId: string
  paragraphText: string
  highlights?: Highlight[]
  glossary?: Record<string, string>
  active: ActiveWord | null
  lookupLoading: boolean
  activeResult: Lookup | null
  characterMatch?: Character | null
  activeSaved: boolean
  onSelectGloss: (key: string, word: string, paragraphText: string) => void
  onEditHighlight: (highlight: Highlight) => void
  onDownloadCard: (quote: string) => void
  onToggleSaveWord: () => void
  onCloseWord: () => void
}

const TOKEN_RE = /[A-Za-z][A-Za-z'’-]{2,}/g

function findParagraphGlosses(
  text: string,
  glossary?: Record<string, string>,
  limit = 2,
): Array<{ term: string; meaning: string }> {
  if (!glossary) return []
  const seen = new Set<string>()
  const out: Array<{ term: string; meaning: string }> = []

  // Also check multi-word glossary keys directly
  const lowerText = text.toLowerCase()
  for (const [term, meaning] of Object.entries(glossary)) {
    if (term.includes(' ') && lowerText.includes(term)) {
      seen.add(term)
      out.push({ term, meaning })
      if (out.length >= limit) return out
    }
  }

  for (const m of text.matchAll(TOKEN_RE)) {
    const cleaned = cleanWord(m[0])
    if (!cleaned) continue
    for (const v of variants(cleaned)) {
      const meaning = glossary[v]
      if (meaning && !seen.has(v)) {
        seen.add(v)
        out.push({ term: v, meaning })
        if (out.length >= limit) return out
        break
      }
    }
  }
  return out
}

export default function MarginNotesRail({
  paragraphId,
  paragraphText,
  highlights = [],
  glossary,
  active,
  lookupLoading,
  activeResult,
  characterMatch,
  activeSaved,
  onSelectGloss,
  onEditHighlight,
  onDownloadCard,
  onToggleSaveWord,
  onCloseWord,
}: Props) {
  const isWordInThisPara = Boolean(active && active.key.startsWith(`${paragraphId}:`))
  const notes = highlights.filter((h) => h.note)
  const bareHighlights = highlights.filter((h) => !h.note)

  const glosses = useMemo(
    () => findParagraphGlosses(paragraphText, glossary, 2),
    [paragraphText, glossary],
  )

  const visibleGlosses = isWordInThisPara
    ? glosses.filter((g) => g.term !== active?.word.toLowerCase())
    : glosses

  if (!isWordInThisPara && notes.length === 0 && bareHighlights.length === 0 && visibleGlosses.length === 0) {
    return null
  }

  return (
    <aside
      aria-label={`Margin notes for paragraph ${paragraphId}`}
      className="hidden space-y-2.5 pt-1 font-sans xl:block"
    >
      {isWordInThisPara && active && (
        <div
          role="region"
          aria-label={`Margin definition for ${active.word}`}
          className="rounded-2xl border border-accent/35 bg-card p-3.5 shadow-sm"
        >
          <WordDefinitionContent
            word={active.word}
            sentence={active.sentence}
            loading={lookupLoading}
            result={activeResult}
            characterMatch={characterMatch}
            saved={activeSaved}
            compact
            onToggleSave={onToggleSaveWord}
            onClose={onCloseWord}
          />
        </div>
      )}

      {notes.map((n) => {
        const swatch = HIGHLIGHT_COLORS.find((c) => c.id === n.color)?.swatch ?? 'var(--accent)'
        return (
          <div
            key={n.id}
            className="rounded-xl border border-line bg-card p-3 text-xs"
            style={{ borderLeftWidth: 3, borderLeftColor: swatch }}
          >
            <p className="reading line-clamp-2 italic text-muted">“{n.quote}”</p>
            <p className="mt-1.5 leading-relaxed text-ink">{n.note}</p>
            <div className="mt-2 flex items-center gap-3 text-[11px] text-muted">
              <button
                type="button"
                onClick={() => onEditHighlight(n)}
                className="inline-flex items-center gap-1 hover:text-ink"
              >
                <Pencil size={11} strokeWidth={1.5} aria-hidden="true" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => onDownloadCard(n.quote)}
                className="inline-flex items-center gap-1 hover:text-ink"
              >
                <ImageDown size={11} strokeWidth={1.5} aria-hidden="true" />
                Card
              </button>
            </div>
          </div>
        )
      })}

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
              Add note
            </button>
          ))}
        </div>
      )}

      {visibleGlosses.length > 0 && (
        <div className="space-y-0.5 border-l border-line pl-3">
          {visibleGlosses.map((g) => (
            <button
              key={g.term}
              type="button"
              onClick={() => onSelectGloss(`${paragraphId}:gloss:${g.term}`, g.term, paragraphText)}
              className="block min-h-6 w-full text-left text-[11px] leading-snug text-muted transition-colors hover:text-ink"
            >
              <span className="font-medium text-ink">{g.term}</span>: {g.meaning}
            </button>
          ))}
        </div>
      )}
    </aside>
  )
}
